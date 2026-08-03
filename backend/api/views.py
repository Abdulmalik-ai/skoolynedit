import uuid, json, random, string, datetime
from django.db import transaction
from django.db.models import Count, Q, Sum, Avg
from django.utils import timezone
from django.conf import settings
from django.shortcuts import get_object_or_404
from django.contrib.auth import authenticate as django_authenticate
from rest_framework.decorators import api_view, parser_classes, permission_classes
from rest_framework.permissions import IsAuthenticated, AllowAny
from rest_framework.parsers import JSONParser, MultiPartParser, FormParser
from rest_framework.response import Response
from rest_framework import status
from rest_framework_simplejwt.views import TokenObtainPairView
from .models import *
from .serializers import *
from .utils import generate_code, send_email, paystack_initialize, paystack_verify, verify_paystack_signature, get_paystack_secret_key
from .backends import EmailBackend

# Helper function to convert string to boolean
def to_bool(value):
    """Convert various string representations to boolean"""
    if isinstance(value, bool):
        return value
    if isinstance(value, str):
        return value.lower() in ('true', '1', 'yes', 'on')
    return bool(value)

class CustomTokenObtainPairView(TokenObtainPairView):
    serializer_class = CustomTokenObtainPairSerializer

@api_view(['POST'])
@permission_classes([AllowAny])
def login_view(request):
    email = request.data.get('email', '').strip().lower()
    password = request.data.get('password', '')

    if not email or not password:
        return Response({'success': False, 'message': 'Email and password are required'}, status=400)

    user = django_authenticate(request, email=email, password=password)

    if not user:
        return Response({'success': False, 'message': 'Invalid email or password'}, status=400)

    if not user.is_active:
        return Response({'success': False, 'message': 'Account is inactive'}, status=403)

    if user.is_suspended:
        return Response({'success': False, 'message': 'Account has been suspended'}, status=403)

    if not user.is_verified:
        return Response({'success': False, 'message': 'Please verify your email first', 'requiresVerification': True}, status=403)

    from rest_framework_simplejwt.tokens import RefreshToken
    refresh = RefreshToken.for_user(user)
    refresh['id'] = str(user.id)
    refresh['role'] = user.role
    refresh['email'] = user.email
    refresh['name'] = user.name

    response = Response({
        'success': True,
        'data': {
            'access': str(refresh.access_token),
            'refresh': str(refresh),
            'user': {
                'id': str(user.id),
                'email': user.email,
                'name': user.name,
                'role': user.role,
                'avatar': user.avatar.url if user.avatar else None,
            },
            'redirect': f'/{user.role.lower()}/dashboard'
        }
    })
    
    response.set_cookie(
        'skoolyn_token',
        str(refresh.access_token),
        max_age=7*24*60*60,
        path='/',
        httponly=False,
        samesite='Lax',
        secure=False
    )
    
    return response

# =================== AUTH ===================

@api_view(['POST'])
@parser_classes([JSONParser, MultiPartParser, FormParser])
@permission_classes([AllowAny])
def register(request):
    data = request.data
    email = data.get('email', '').strip().lower()
    name = data.get('name', '').strip()
    password = data.get('password', '')
    role = data.get('role', 'STUDENT').upper()
    phone = data.get('phone', '')

    if not email or not name or not password:
        return Response({'success': False, 'message': 'All fields are required'}, status=400)
    if len(password) < 6:
        return Response({'success': False, 'message': 'Password too short'}, status=400)
    if role not in ['STUDENT', 'TEACHER']:
        return Response({'success': False, 'message': 'Invalid role'}, status=400)
    if User.objects.filter(email=email).exists():
        return Response({'success': False, 'message': 'Email already registered'}, status=409)

    code = generate_code()
    try:
        with transaction.atomic():
            user = User.objects.create_user(
                email=email, 
                name=name, 
                password=password, 
                role=role, 
                phone=phone, 
                confirmation_code=code, 
                is_verified=False
            )
            
            if request.FILES.get('avatar'):
                user.avatar = request.FILES['avatar']
                user.save()

            if role == 'TEACHER':
                TeacherProfile.objects.create(user=user, status='PENDING')
            else:
                StudentProfile.objects.create(user=user)

            email_sent = send_email('Your Skoolyn Verification Code', f'Your code is: {code}', [email])
            
            if not email_sent:
                print(f"⚠️ Warning: Could not send verification email to {email}")
                
    except Exception as e:
        print(f"❌ Registration error: {e}")
        return Response({
            'success': False, 
            'message': 'Registration failed. Please try again later.'
        }, status=500)

    return Response({
        'success': True, 
        'message': 'Registration successful. Please check your email for verification code.',
        'data': {
            'email': email, 
            'requiresVerification': True,
            'code': code
        }
    }, status=201)

@api_view(['POST'])
@permission_classes([AllowAny])
def verify_code(request):
    data = request.data
    email = data.get('email', '').strip().lower()
    code = data.get('code', '')
    try:
        user = User.objects.get(email=email, confirmation_code=code)
    except User.DoesNotExist:
        return Response({'success': False, 'message': 'Invalid code'}, status=400)
    user.is_verified = True
    user.confirmation_code = None
    user.save()
    from rest_framework_simplejwt.tokens import RefreshToken
    refresh = RefreshToken.for_user(user)
    refresh['id'] = str(user.id)
    refresh['role'] = user.role
    refresh['email'] = user.email
    refresh['name'] = user.name
    return Response({
        'success': True, 
        'data': {
            'access': str(refresh.access_token), 
            'refresh': str(refresh), 
            'user': {
                'id': str(user.id), 
                'email': user.email, 
                'name': user.name, 
                'role': user.role, 
                'avatar': user.avatar.url if user.avatar else None
            }, 
            'redirect': f'/{user.role.lower()}/dashboard'
        }
    }, status=200)

@api_view(['POST'])
@permission_classes([AllowAny])
def forgot_password(request):
    email = request.data.get('email', '').strip().lower()
    try:
        user = User.objects.get(email=email)
    except User.DoesNotExist:
        return Response({'success': False, 'message': 'User not found'}, status=404)
    token = generate_code(10)
    user.confirmation_code = token
    user.save()
    send_email('Password Reset', f'Your reset token is: {token}', [email])
    return Response({'success': True, 'message': 'Reset token sent to email'})

@api_view(['POST'])
@permission_classes([AllowAny])
def reset_password(request):
    data = request.data
    token = data.get('token', '')
    password = data.get('password', '')
    try:
        user = User.objects.get(confirmation_code=token)
    except User.DoesNotExist:
        return Response({'success': False, 'message': 'Invalid token'}, status=400)
    if len(password) < 6:
        return Response({'success': False, 'message': 'Password too short'}, status=400)
    user.set_password(password)
    user.confirmation_code = None
    user.save()
    return Response({'success': True, 'message': 'Password reset successful'})

@api_view(['POST'])
@permission_classes([AllowAny])
def google_login(request):
    credential = request.data.get('credential', '')
    if not credential:
        return Response({'success': False, 'message': 'No credential'}, status=400)
    try:
        import jwt
        payload = jwt.decode(credential, options={"verify_signature": False})
        email = payload.get('email', '').lower()
        name = payload.get('name', '')
        google_id = payload.get('sub', '')
    except Exception:
        return Response({'success': False, 'message': 'Invalid credential'}, status=400)
    user, created = User.objects.get_or_create(
        email=email, 
        defaults={
            'name': name, 
            'google_id': google_id, 
            'role': 'STUDENT', 
            'is_verified': True
        }
    )
    if not created and not user.google_id:
        user.google_id = google_id
        user.save()
    from rest_framework_simplejwt.tokens import RefreshToken
    refresh = RefreshToken.for_user(user)
    refresh['id'] = str(user.id)
    refresh['role'] = user.role
    refresh['email'] = user.email
    refresh['name'] = user.name
    
    response = Response({
        'success': True, 
        'data': {
            'access': str(refresh.access_token), 
            'refresh': str(refresh), 
            'user': {
                'id': str(user.id), 
                'email': user.email, 
                'name': user.name, 
                'role': user.role, 
                'avatar': user.avatar.url if user.avatar else None
            }, 
            'redirect': f'/{user.role.lower()}/dashboard'
        }
    })
    
    response.set_cookie(
        'skoolyn_token',
        str(refresh.access_token),
        max_age=7*24*60*60,
        path='/',
        httponly=False,
        samesite='Lax',
        secure=False
    )
    
    return response

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def me(request):
    user = request.user
    return Response({
        'success': True, 
        'data': {
            'id': str(user.id), 
            'email': user.email, 
            'name': user.name, 
            'phone': user.phone, 
            'avatar': user.avatar.url if user.avatar else None, 
            'role': user.role
        }
    })

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def logout(request):
    response = Response({'success': True})
    response.delete_cookie('skoolyn_token', path='/', samesite='Lax')
    return response

# =================== ADMIN ===================

def require_admin(user):
    return user.role == 'ADMIN'

@api_view(['GET', 'PUT', 'DELETE'])
@permission_classes([IsAuthenticated])
def admin_users(request):
    if not require_admin(request.user):
        return Response({'success': False, 'message': 'Forbidden'}, status=403)
    if request.method == 'GET':
        search = request.query_params.get('search', '')
        qs = User.objects.all().annotate(enrollment_count=Count('enrollments')).order_by('-created_at')
        if search:
            qs = qs.filter(Q(name__icontains=search) | Q(email__icontains=search))
        data = [{
            'id': str(u.id), 
            'name': u.name, 
            'email': u.email, 
            'role': u.role, 
            'is_verified': u.is_verified, 
            'is_suspended': u.is_suspended, 
            'created_at': u.created_at.isoformat(), 
            'avatar': u.avatar.url if u.avatar else None, 
            'phone': u.phone, 
            '_count': {'enrollments': u.enrollment_count}
        } for u in qs]
        return Response({'success': True, 'data': data})
    if request.method == 'PUT':
        user_id = request.data.get('id')
        try:
            u = User.objects.get(id=user_id)
        except User.DoesNotExist:
            return Response({'success': False, 'message': 'User not found'}, status=404)
        if 'name' in request.data: u.name = request.data['name']
        if 'email' in request.data: u.email = request.data['email']
        if 'role' in request.data: u.role = request.data['role']
        if 'is_suspended' in request.data: u.is_suspended = to_bool(request.data['is_suspended'])
        u.save()
        return Response({
            'success': True, 
            'data': {
                'id': str(u.id), 
                'name': u.name, 
                'email': u.email, 
                'role': u.role, 
                'is_suspended': u.is_suspended
            }
        })
    if request.method == 'DELETE':
        user_id = request.query_params.get('id')
        try:
            u = User.objects.get(id=user_id)
            u.delete()
            return Response({'success': True, 'message': 'User deleted'})
        except User.DoesNotExist:
            return Response({'success': False, 'message': 'User not found'}, status=404)

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def admin_suspend_user(request, id):
    if not require_admin(request.user):
        return Response({'success': False, 'message': 'Forbidden'}, status=403)
    try:
        u = User.objects.get(id=id)
        u.is_suspended = not u.is_suspended
        u.save()
        return Response({'success': True, 'data': {'is_suspended': u.is_suspended}})
    except User.DoesNotExist:
        return Response({'success': False, 'message': 'User not found'}, status=404)

@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated])
def admin_teachers(request):
    if not require_admin(request.user):
        return Response({'success': False, 'message': 'Forbidden'}, status=403)
    if request.method == 'GET':
        status_filter = request.query_params.get('status', '')
        qs = TeacherProfile.objects.all().select_related('user').order_by('-created_at')
        if status_filter:
            qs = qs.filter(status=status_filter)
        data = []
        for t in qs:
            d = {
                'id': str(t.id), 
                'bio': t.bio, 
                'subjects': t.subjects, 
                'status': t.status, 
                'years_experience': t.years_experience, 
                'education': t.education, 
                'created_at': t.created_at.isoformat(), 
                'user': {
                    'id': str(t.user.id), 
                    'name': t.user.name, 
                    'email': t.user.email, 
                    'avatar': t.user.avatar.url if t.user.avatar else None
                }
            }
            data.append(d)
        return Response({'success': True, 'data': data})
    if request.method == 'POST':
        data = request.data
        tid = data.get('id')
        action = data.get('action')
        reason = data.get('reason', '')
        try:
            t = TeacherProfile.objects.get(id=tid)
        except TeacherProfile.DoesNotExist:
            return Response({'success': False, 'message': 'Teacher not found'}, status=404)
        if action == 'approve':
            t.status = 'APPROVED'
            t.save()
            send_email('Teacher Application Approved', 'Congratulations! Your teacher application has been approved.', [t.user.email])
        elif action == 'reject':
            t.status = 'REJECTED'
            t.rejection_reason = reason
            t.save()
            send_email('Teacher Application Update', f'Your application was rejected. Reason: {reason}', [t.user.email])
        return Response({'success': True})

# =================== ADMIN COURSES (FIXED BOOLEAN ISSUE) ===================

@api_view(['GET', 'POST'])
@parser_classes([JSONParser, MultiPartParser, FormParser])
@permission_classes([IsAuthenticated])
def admin_courses(request):
    if not require_admin(request.user):
        return Response({'success': False, 'message': 'Forbidden'}, status=403)
    if request.method == 'GET':
        qs = Course.objects.all().select_related('teacher__user').annotate(
            enrollment_count=Count('enrollments'), 
            module_count=Count('modules')
        ).order_by('-created_at')
        data = []
        for c in qs:
            thumbnail_url = request.build_absolute_uri(c.thumbnail.url) if c.thumbnail else None
            d = {
                'id': str(c.id), 
                'title': c.title, 
                'description': c.description, 
                'thumbnail': thumbnail_url, 
                'category': c.category, 
                'price': float(c.price), 
                'is_free': c.is_free, 
                'free_until': c.free_until.isoformat() if c.free_until else None, 
                'is_published': c.is_published, 
                'duration': c.duration, 
                'created_at': c.created_at.isoformat(), 
                'teacher': {'id': str(c.teacher.id), 'user': {'name': c.teacher.user.name}}, 
                '_count': {'enrollments': c.enrollment_count, 'modules': c.module_count}
            }
            data.append(d)
        return Response({'success': True, 'data': data})
    
    if request.method == 'POST':
        data = request.data
        try:
            teacher = TeacherProfile.objects.get(id=data.get('teacherId'))
        except TeacherProfile.DoesNotExist:
            return Response({'success': False, 'message': 'Teacher not found'}, status=404)
        except (TypeError, ValueError):
            return Response({'success': False, 'message': 'Invalid teacher ID'}, status=400)
        
        thumbnail = None
        if request.FILES.get('thumbnail'):
            thumbnail = request.FILES.get('thumbnail')
        
        # Convert boolean values properly
        is_free = to_bool(data.get('is_free', False))
        is_published = to_bool(data.get('is_published', True))
        
        # Handle price
        try:
            price = float(data.get('price', 0))
        except (TypeError, ValueError):
            price = 0
        
        # Create the course
        c = Course.objects.create(
            title=data.get('title', ''),
            description=data.get('description', ''),
            category=data.get('category', ''),
            price=price,
            is_free=is_free,
            free_until=data.get('free_until'),
            thumbnail=thumbnail,
            duration=data.get('duration'),
            teacher=teacher,
            is_published=is_published
        )
        
        thumbnail_url = None
        if c.thumbnail:
            thumbnail_url = request.build_absolute_uri(c.thumbnail.url)
        
        return Response({
            'success': True, 
            'data': {
                'id': str(c.id), 
                'thumbnail_url': thumbnail_url
            }
        }, status=201)

# =================== ADMIN COURSE DETAIL (FIXED BOOLEAN ISSUE) ===================

@api_view(['GET', 'PUT', 'DELETE'])
@parser_classes([JSONParser, MultiPartParser, FormParser])
@permission_classes([IsAuthenticated])
def admin_course_detail(request, id):
    if not require_admin(request.user):
        return Response({'success': False, 'message': 'Forbidden'}, status=403)
    try:
        c = Course.objects.get(id=id)
    except Course.DoesNotExist:
        return Response({'success': False, 'message': 'Course not found'}, status=404)
    
    if request.method == 'GET':
        return Response({
            'success': True, 
            'data': {
                'id': str(c.id), 
                'title': c.title, 
                'description': c.description, 
                'category': c.category, 
                'price': float(c.price), 
                'is_free': c.is_free, 
                'free_until': c.free_until.isoformat() if c.free_until else None, 
                'is_published': c.is_published, 
                'duration': c.duration, 
                'thumbnail': c.thumbnail.url if c.thumbnail else None, 
                'teacher_id': str(c.teacher_id)
            }
        })
    
    if request.method == 'PUT':
        data = request.data
        
        if 'title' in data:
            c.title = data['title']
        if 'description' in data:
            c.description = data['description']
        if 'category' in data:
            c.category = data['category']
        if 'price' in data:
            try:
                c.price = float(data['price'])
            except (TypeError, ValueError):
                pass
        if 'is_free' in data:
            c.is_free = to_bool(data['is_free'])
        if 'free_until' in data:
            c.free_until = data['free_until']
        if 'is_published' in data:
            c.is_published = to_bool(data['is_published'])
        if 'duration' in data:
            c.duration = data['duration']
        if 'teacherId' in data:
            try:
                c.teacher = TeacherProfile.objects.get(id=data['teacherId'])
            except TeacherProfile.DoesNotExist:
                return Response({'success': False, 'message': 'Teacher not found'}, status=404)
        if request.FILES.get('thumbnail'):
            c.thumbnail = request.FILES['thumbnail']
        
        c.save()
        return Response({'success': True, 'data': {'id': str(c.id)}})
    
    if request.method == 'DELETE':
        c.delete()
        return Response({'success': True, 'message': 'Course deleted'})

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def admin_analytics(request):
    if not require_admin(request.user):
        return Response({'success': False, 'message': 'Forbidden'}, status=403)
    total_users = User.objects.count()
    total_students = User.objects.filter(role='STUDENT').count()
    total_teachers = User.objects.filter(role='TEACHER').count()
    total_courses = Course.objects.count()
    total_enrollments = Enrollment.objects.count()
    total_payments = Payment.objects.count()
    total_revenue = sum(float(p.amount) for p in Payment.objects.filter(status='SUCCESS'))
    active_classes = LiveClass.objects.filter(status='LIVE').count()
    pending_teachers = TeacherProfile.objects.filter(status='PENDING').count()
    completion_rate = round((Enrollment.objects.filter(completed_at__isnull=False).count() / max(Enrollment.objects.count(), 1)) * 100, 2)
    recent_signups = User.objects.filter(created_at__gte=timezone.now() - datetime.timedelta(days=30)).count()
    monthly_revenue = {}
    for p in Payment.objects.filter(status='SUCCESS'):
        month = p.created_at.strftime('%Y-%m')
        monthly_revenue[month] = monthly_revenue.get(month, 0) + float(p.amount)
    return Response({
        'success': True, 
        'data': {
            'total_users': total_users, 
            'total_students': total_students, 
            'total_teachers': total_teachers, 
            'total_courses': total_courses, 
            'total_enrollments': total_enrollments, 
            'total_payments': total_payments, 
            'total_revenue': total_revenue, 
            'active_classes': active_classes, 
            'pending_teachers': pending_teachers, 
            'completion_rate': completion_rate, 
            'recent_signups': recent_signups, 
            'monthly_revenue': monthly_revenue
        }
    })

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def admin_payments(request):
    if not require_admin(request.user):
        return Response({'success': False, 'message': 'Forbidden'}, status=403)
    qs = Payment.objects.all().order_by('-created_at')[:200]
    data = [{
        'id': str(p.id), 
        'reference': p.reference, 
        'amount': float(p.amount), 
        'status': p.status, 
        'paid_at': p.paid_at.isoformat() if p.paid_at else None, 
        'created_at': p.created_at.isoformat()
    } for p in qs]
    return Response({'success': True, 'data': data})

@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated])
def admin_announcements(request):
    if not require_admin(request.user):
        return Response({'success': False, 'message': 'Forbidden'}, status=403)
    if request.method == 'GET':
        qs = Announcement.objects.all().select_related('created_by').order_by('-created_at')
        data = [{
            'id': str(a.id), 
            'title': a.title, 
            'body': a.body, 
            'target': a.target, 
            'is_broadcast': a.is_broadcast, 
            'created_at': a.created_at.isoformat(), 
            'created_by': {'name': a.created_by.name}
        } for a in qs]
        return Response({'success': True, 'data': data})
    if request.method == 'POST':
        data = request.data
        a = Announcement.objects.create(
            title=data['title'], 
            body=data['body'], 
            target=data.get('target', 'ALL'), 
            created_by=request.user
        )
        users = User.objects.all()
        if a.target != 'ALL':
            users = users.filter(role=a.target.rstrip('S') if a.target in ['STUDENTS', 'TEACHERS', 'ADMINS'] else a.target)
        notifications = [Notification(user=u, title='New Announcement', body=a.title, type='announcement', data={'announcement_id': str(a.id)}) for u in users]
        Notification.objects.bulk_create(notifications)
        return Response({'success': True, 'data': {'id': str(a.id)}}, status=201)

@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated])
def admin_settings(request):
    if not require_admin(request.user):
        return Response({'success': False, 'message': 'Forbidden'}, status=403)
    if request.method == 'GET':
        settings_list = {s.key: s.value for s in Settings.objects.all()}
        return Response({'success': True, 'data': settings_list})
    if request.method == 'POST':
        for key, value in request.data.items():
            Settings.objects.update_or_create(key=key, defaults={'value': str(value), 'updated_by': request.user})
        return Response({'success': True, 'data': {s.key: s.value for s in Settings.objects.all()}})

# =================== TEACHER ===================

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def teacher_profile(request):
    if request.user.role not in ['TEACHER', 'ADMIN']:
        return Response({'success': False, 'message': 'Forbidden'}, status=403)
    try:
        profile = TeacherProfile.objects.get(user=request.user)
    except TeacherProfile.DoesNotExist:
        return Response({'success': False, 'message': 'Not a teacher'}, status=404)
    courses = Course.objects.filter(teacher=profile).annotate(enrollments_count=Count('enrollments'))
    live_classes = LiveClass.objects.filter(teacher=profile).order_by('-scheduled_at')
    assignments = Assignment.objects.filter(course__teacher=profile).annotate(submissions_count=Count('submissions'))
    tests = Test.objects.filter(course__teacher=profile).annotate(questions_count=Count('questions'), results_count=Count('results'))
    students = User.objects.filter(enrollments__course__teacher=profile).distinct()

    data = {
        'courses': [{'id': str(c.id), 'title': c.title, 'enrollments': c.enrollments_count, 'modules': c.modules.count(), 'thumbnail': request.build_absolute_uri(c.thumbnail.url) if c.thumbnail else None} for c in courses],
        'live_classes': [{'id': str(l.id), 'title': l.title, 'scheduled_at': l.scheduled_at.isoformat(), 'status': l.status, 'duration': l.duration} for l in live_classes],
        'assignments': [{'id': str(a.id), 'title': a.title, 'due_date': a.due_date.isoformat(), 'max_score': a.max_score, 'course': {'title': a.course.title}, 'submissions': a.submissions_count} for a in assignments],
        'tests': [{'id': str(t.id), 'title': t.title, 'time_limit': t.time_limit, 'max_score': t.max_score, 'course': {'title': t.course.title}, 'questions': t.questions_count, 'results': t.results_count} for t in tests],
        'students': [{'id': str(s.id), 'name': s.name, 'email': s.email} for s in students],
    }
    return Response({'success': True, 'data': data})

# =================== TEACHER COURSES (FIXED BOOLEAN ISSUE) ===================

@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated])
def teacher_courses(request):
    if request.user.role not in ['TEACHER', 'ADMIN']:
        return Response({'success': False, 'message': 'Forbidden'}, status=403)
    try:
        profile = TeacherProfile.objects.get(user=request.user)
    except TeacherProfile.DoesNotExist:
        return Response({'success': False, 'message': 'Not a teacher'}, status=403)
    if request.method == 'GET':
        qs = Course.objects.filter(teacher=profile).annotate(
            enrollments_count=Count('enrollments'), 
            modules_count=Count('modules')
        ).order_by('-created_at')
        data = []
        for c in qs:
            modules_data = []
            for m in c.modules.all().order_by('order'):
                lessons_data = []
                for l in m.lessons.all().order_by('created_at'):
                    lessons_data.append({
                        'id': str(l.id),
                        'title': l.title,
                        'type': l.type,
                        'url': l.url,
                        'filePath': l.file.url if l.file else None,
                        'file_url': request.build_absolute_uri(l.file.url) if l.file else None,
                        'duration': l.duration,
                    })
                modules_data.append({
                    'id': str(m.id),
                    'title': m.title,
                    'order': m.order,
                    'lessons': lessons_data,
                })
            thumbnail_url = request.build_absolute_uri(c.thumbnail.url) if c.thumbnail else None
            data.append({
                'id': str(c.id),
                'title': c.title,
                'description': c.description,
                'category': c.category,
                'price': float(c.price),
                'is_free': c.is_free,
                'is_published': c.is_published,
                'duration': c.duration,
                'thumbnail': thumbnail_url,
                'created_at': c.created_at.isoformat(),
                'modules': modules_data,
                '_count': {'enrollments': c.enrollments_count, 'modules': c.modules_count}
            })
        return Response({'success': True, 'data': data})
    
    if request.method == 'POST':
        data = request.data
        
        # Convert boolean values properly
        is_free = to_bool(data.get('is_free', False))
        
        # Handle price
        try:
            price = float(data.get('price', 0))
        except (TypeError, ValueError):
            price = 0
        
        c = Course.objects.create(
            title=data.get('title', ''),
            description=data.get('description', ''),
            category=data.get('category', ''),
            price=price,
            is_free=is_free,
            free_until=data.get('free_until'),
            duration=data.get('duration'),
            thumbnail=request.FILES.get('thumbnail'),
            teacher=profile,
            is_published=False  # Teachers create draft courses
        )
        return Response({'success': True, 'data': {'id': str(c.id)}}, status=201)

# =================== TEACHER COURSE DETAIL (FIXED BOOLEAN ISSUE) ===================

@api_view(['GET', 'PUT', 'DELETE'])
@permission_classes([IsAuthenticated])
def teacher_course_detail(request, id):
    if request.user.role not in ['TEACHER', 'ADMIN']:
        return Response({'success': False, 'message': 'Forbidden'}, status=403)
    try:
        c = Course.objects.get(id=id)
    except Course.DoesNotExist:
        return Response({'success': False, 'message': 'Course not found'}, status=404)
    if request.user.role == 'TEACHER' and c.teacher.user_id != request.user.id:
        return Response({'success': False, 'message': 'Forbidden'}, status=403)
    
    if request.method == 'GET':
        data = {
            'id': str(c.id), 
            'title': c.title, 
            'description': c.description, 
            'category': c.category, 
            'price': float(c.price), 
            'is_free': c.is_free, 
            'is_published': c.is_published, 
            'duration': c.duration, 
            'thumbnail': c.thumbnail.url if c.thumbnail else None, 
            'modules': [{
                'id': str(m.id), 
                'title': m.title, 
                'order': m.order, 
                'lessons': [{
                    'id': str(l.id), 
                    'title': l.title, 
                    'type': l.type, 
                    'duration': l.duration, 
                    'url': l.url
                } for l in m.lessons.all()]
            } for m in c.modules.all()]
        }
        return Response({'success': True, 'data': data})
    
    if request.method == 'PUT':
        data = request.data
        
        if 'title' in data:
            c.title = data['title']
        if 'description' in data:
            c.description = data['description']
        if 'category' in data:
            c.category = data['category']
        if 'price' in data:
            try:
                c.price = float(data['price'])
            except (TypeError, ValueError):
                pass
        if 'is_free' in data:
            c.is_free = to_bool(data['is_free'])
        if 'free_until' in data:
            c.free_until = data['free_until']
        if 'is_published' in data:
            c.is_published = to_bool(data['is_published'])
        if 'duration' in data:
            c.duration = data['duration']
        
        c.save()
        return Response({'success': True, 'data': {'id': str(c.id)}})
    
    if request.method == 'DELETE':
        c.delete()
        return Response({'success': True, 'message': 'Course deleted'})

@api_view(['GET', 'POST'])
@parser_classes([MultiPartParser, FormParser])
@permission_classes([IsAuthenticated])
def teacher_course_materials(request, id):
    if request.user.role not in ['TEACHER', 'ADMIN']:
        return Response({'success': False, 'message': 'Forbidden'}, status=403)
    try:
        course = Course.objects.get(id=id)
    except Course.DoesNotExist:
        return Response({'success': False, 'message': 'Course not found'}, status=404)
    if request.user.role == 'TEACHER' and course.teacher.user_id != request.user.id:
        return Response({'success': False, 'message': 'Forbidden'}, status=403)
    
    if request.method == 'GET':
        materials = Lesson.objects.filter(module__course=course).select_related('module').order_by('module__order', 'created_at')
        data = [{
            'id': str(m.id),
            'title': m.title,
            'type': m.type,
            'url': m.url,
            'file': m.file.url if m.file else None,
            'duration': m.duration,
            'module': m.module.title if m.module else None,
            'module_id': str(m.module.id) if m.module else None,
            'created_at': m.created_at.isoformat(),
        } for m in materials]
        return Response({'success': True, 'data': data})
    
    if request.method == 'POST':
        data = request.data
        module_id = data.get('module_id')
        
        if module_id:
            try:
                module = Module.objects.get(id=module_id, course=course)
            except Module.DoesNotExist:
                return Response({'success': False, 'message': 'Module not found'}, status=404)
        else:
            module, _ = Module.objects.get_or_create(
                course=course,
                title='Default Materials',
                defaults={'order': 0}
            )
        
        lesson = Lesson.objects.create(
            title=data.get('title', 'Untitled Material'),
            type=data.get('type', 'VIDEO'),
            url=data.get('url', ''),
            file=request.FILES.get('file') if request.FILES else None,
            duration=data.get('duration'),
            module=module
        )
        
        return Response({'success': True, 'data': {'id': str(lesson.id), 'title': lesson.title, 'type': lesson.type}}, status=201)

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def student_course_materials(request, id):
    try:
        course = Course.objects.get(id=id)
    except Course.DoesNotExist:
        return Response({'success': False, 'message': 'Course not found'}, status=404)
    
    try:
        Enrollment.objects.get(student=request.user, course=course)
    except Enrollment.DoesNotExist:
        return Response({'success': False, 'message': 'Not enrolled in this course'}, status=403)
    
    modules = Module.objects.filter(course=course).prefetch_related('lessons').order_by('order')
    
    modules_data = []
    for module in modules:
        lessons = []
        for lesson in module.lessons.all():
            lesson_data = {
                'id': str(lesson.id),
                'title': lesson.title,
                'type': lesson.type,
                'url': lesson.url,
                'file_url': request.build_absolute_uri(lesson.file.url) if lesson.file else None,
                'duration': lesson.duration,
            }
            lessons.append(lesson_data)
        
        if lessons:
            modules_data.append({
                'id': str(module.id),
                'title': module.title,
                'order': module.order,
                'lessons': lessons,
            })
    
    return Response({'success': True, 'data': {'modules': modules_data}})

@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated])
def teacher_assignments(request):
    if request.user.role not in ['TEACHER', 'ADMIN']:
        return Response({'success': False, 'message': 'Forbidden'}, status=403)
    try:
        profile = TeacherProfile.objects.get(user=request.user)
    except TeacherProfile.DoesNotExist:
        return Response({'success': False, 'message': 'Not a teacher'}, status=403)
    if request.method == 'GET':
        qs = Assignment.objects.filter(course__teacher=profile).annotate(submissions_count=Count('submissions')).order_by('-created_at')
        data = [{
            'id': str(a.id), 
            'title': a.title, 
            'description': a.description, 
            'due_date': a.due_date.isoformat(), 
            'max_score': a.max_score, 
            'course': {'title': a.course.title}, 
            'submissions': a.submissions_count
        } for a in qs]
        return Response({'success': True, 'data': data})
    if request.method == 'POST':
        data = request.data
        try:
            course = Course.objects.get(id=data['courseId'], teacher=profile)
        except Course.DoesNotExist:
            return Response({'success': False, 'message': 'Course not found'}, status=404)
        a = Assignment.objects.create(
            title=data['title'], 
            description=data['description'], 
            due_date=data['due_date'], 
            max_score=data.get('max_score', 100), 
            course=course
        )
        return Response({'success': True, 'data': {'id': str(a.id)}}, status=201)

@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated])
def teacher_tests(request):
    if request.user.role not in ['TEACHER', 'ADMIN']:
        return Response({'success': False, 'message': 'Forbidden'}, status=403)
    try:
        profile = TeacherProfile.objects.get(user=request.user)
    except TeacherProfile.DoesNotExist:
        return Response({'success': False, 'message': 'Not a teacher'}, status=403)
    if request.method == 'GET':
        qs = Test.objects.filter(course__teacher=profile).annotate(
            questions_count=Count('questions'), 
            results_count=Count('results')
        ).order_by('-created_at')
        data = [{
            'id': str(t.id), 
            'title': t.title, 
            'description': t.description, 
            'time_limit': t.time_limit, 
            'max_score': t.max_score, 
            'course': {'title': t.course.title}, 
            'questions': t.questions_count, 
            'results': t.results_count
        } for t in qs]
        return Response({'success': True, 'data': data})
    if request.method == 'POST':
        data = request.data
        try:
            course = Course.objects.get(id=data['courseId'], teacher=profile)
        except Course.DoesNotExist:
            return Response({'success': False, 'message': 'Course not found'}, status=404)
        t = Test.objects.create(
            title=data['title'], 
            description=data.get('description'), 
            time_limit=data['timeLimit'], 
            max_score=data.get('maxScore', 100), 
            course=course
        )
        for idx, q in enumerate(data.get('questions', [])):
            question = Question.objects.create(
                test=t, 
                text=q['text'], 
                option_a=q['optionA'], 
                option_b=q['optionB'], 
                option_c=q['optionC'], 
                option_d=q['optionD'], 
                option_e=q['optionE'], 
                correct_answer=q['correctAnswer'], 
                points=q.get('points', 1), 
                order=q.get('order', idx)
            )
            # Handle image upload if provided
            if request.FILES.get(f'question_{idx}_image'):
                question.image = request.FILES[f'question_{idx}_image']
                question.save()
            elif q.get('imageUrl'):
                question.image_url = q.get('imageUrl')
                question.save()
        return Response({'success': True, 'data': {'id': str(t.id)}}, status=201)

@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated])
def teacher_live_classes(request):
    if request.user.role not in ['TEACHER', 'ADMIN']:
        return Response({'success': False, 'message': 'Forbidden'}, status=403)
    try:
        profile = TeacherProfile.objects.get(user=request.user)
    except TeacherProfile.DoesNotExist:
        return Response({'success': False, 'message': 'Not a teacher'}, status=403)
    if request.method == 'GET':
        qs = LiveClass.objects.filter(teacher=profile).select_related('course').order_by('-scheduled_at')
        data = [{
            'id': str(l.id), 
            'title': l.title, 
            'description': l.description, 
            'scheduled_at': l.scheduled_at.isoformat(), 
            'duration': l.duration, 
            'status': l.status, 
            'meeting_url': l.meeting_url, 
            'course': {'title': l.course.title}
        } for l in qs]
        return Response({'success': True, 'data': data})
    if request.method == 'POST':
        data = request.data
        try:
            course = Course.objects.get(id=data['courseId'], teacher=profile)
        except Course.DoesNotExist:
            return Response({'success': False, 'message': 'Course not found'}, status=404)
        l = LiveClass.objects.create(
            title=data['title'], 
            description=data.get('description'), 
            scheduled_at=data['scheduledAt'], 
            duration=data.get('duration', 60), 
            course=course, 
            teacher=profile, 
            meeting_url=data.get('meeting_url', f'https://meet.jit.si/skoolyn-{uuid.uuid4()}')
        )
        return Response({'success': True, 'data': {'id': str(l.id)}}, status=201)

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def teacher_students(request):
    if request.user.role not in ['TEACHER', 'ADMIN']:
        return Response({'success': False, 'message': 'Forbidden'}, status=403)
    try:
        profile = TeacherProfile.objects.get(user=request.user)
    except TeacherProfile.DoesNotExist:
        return Response({'success': False, 'message': 'Not a teacher'}, status=403)
    enrollments = Enrollment.objects.filter(course__teacher=profile).select_related('student', 'course').order_by('-enrolled_at')
    data = [{
        'id': str(e.student.id), 
        'name': e.student.name, 
        'email': e.student.email, 
        'progress': float(e.progress), 
        'courseTitle': e.course.title, 
        'enrolled_at': e.enrolled_at.isoformat()
    } for e in enrollments]
    return Response({'success': True, 'data': data})

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def teacher_analytics(request):
    if request.user.role not in ['TEACHER', 'ADMIN']:
        return Response({'success': False, 'message': 'Forbidden'}, status=403)
    try:
        profile = TeacherProfile.objects.get(user=request.user)
    except TeacherProfile.DoesNotExist:
        return Response({'success': False, 'message': 'Not a teacher'}, status=403)
    total_courses = Course.objects.filter(teacher=profile).count()
    total_students = Enrollment.objects.filter(course__teacher=profile).count()
    total_classes = LiveClass.objects.filter(teacher=profile).count()
    top_course = Course.objects.filter(teacher=profile).annotate(ec=Count('enrollments')).order_by('-ec').first()
    return Response({
        'success': True, 
        'data': {
            'total_courses': total_courses, 
            'total_students': total_students, 
            'total_classes': total_classes, 
            'average_rating': 0, 
            'total_revenue': 0, 
            'top_course': {'title': top_course.title, 'enrollments': top_course.ec} if top_course else None
        }
    })

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def teacher_apply(request):
    if request.user.role not in ['TEACHER', 'ADMIN']:
        return Response({'success': False, 'message': 'Forbidden'}, status=403)
    try:
        profile = TeacherProfile.objects.get(user=request.user)
    except TeacherProfile.DoesNotExist:
        profile = TeacherProfile.objects.create(user=request.user, status='PENDING')
    data = request.data
    profile.bio = data.get('bio', profile.bio)
    profile.subjects = data.get('subjects', profile.subjects)
    profile.education = data.get('education', profile.education)
    profile.years_experience = data.get('yearsExperience', profile.years_experience)
    if request.FILES.get('resume'):
        profile.resume = request.FILES['resume']
    profile.save()
    return Response({'success': True, 'data': {'id': str(profile.id), 'status': profile.status}})

@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated])
def teacher_modules(request):
    if request.method == 'POST':
        if request.user.role not in ['TEACHER', 'ADMIN']:
            return Response({'success': False, 'message': 'Forbidden'}, status=403)
        try:
            profile = TeacherProfile.objects.get(user=request.user)
        except TeacherProfile.DoesNotExist:
            return Response({'success': False, 'message': 'Not a teacher'}, status=403)
        data = request.data
        try:
            course = Course.objects.get(id=data['courseId'], teacher=profile)
        except Course.DoesNotExist:
            return Response({'success': False, 'message': 'Course not found'}, status=404)
        m = Module.objects.create(title=data['title'], order=data.get('order', 0), course=course)
        return Response({'success': True, 'data': {'id': str(m.id)}}, status=201)
    return Response({'success': False, 'message': 'Not implemented'}, status=400)

@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated])
def teacher_lessons(request):
    if request.method == 'POST':
        if request.user.role not in ['TEACHER', 'ADMIN']:
            return Response({'success': False, 'message': 'Forbidden'}, status=403)
        try:
            profile = TeacherProfile.objects.get(user=request.user)
        except TeacherProfile.DoesNotExist:
            return Response({'success': False, 'message': 'Not a teacher'}, status=403)
        data = request.data
        try:
            module = Module.objects.get(id=data['moduleId'], course__teacher=profile)
        except Module.DoesNotExist:
            return Response({'success': False, 'message': 'Module not found'}, status=404)
        l = Lesson.objects.create(
            title=data['title'], 
            type=data['type'], 
            url=data.get('url', ''), 
            module=module, 
            duration=data.get('duration')
        )
        if request.FILES.get('file'):
            l.file = request.FILES['file']
            l.save()
        return Response({'success': True, 'data': {'id': str(l.id)}}, status=201)
    return Response({'success': False, 'message': 'Not implemented'}, status=400)

@api_view(['DELETE'])
@permission_classes([IsAuthenticated])
def delete_module(request, id):
    if request.user.role not in ['TEACHER', 'ADMIN']:
        return Response({'success': False, 'message': 'Forbidden'}, status=403)
    try:
        profile = TeacherProfile.objects.get(user=request.user)
    except TeacherProfile.DoesNotExist:
        return Response({'success': False, 'message': 'Not a teacher'}, status=403)
    try:
        module = Module.objects.get(id=id, course__teacher=profile)
    except Module.DoesNotExist:
        return Response({'success': False, 'message': 'Module not found'}, status=404)
    module.delete()
    return Response({'success': True, 'message': 'Module deleted successfully'}, status=200)

@api_view(['DELETE'])
@permission_classes([IsAuthenticated])
def delete_lesson(request, id):
    if request.user.role not in ['TEACHER', 'ADMIN']:
        return Response({'success': False, 'message': 'Forbidden'}, status=403)
    try:
        profile = TeacherProfile.objects.get(user=request.user)
    except TeacherProfile.DoesNotExist:
        return Response({'success': False, 'message': 'Not a teacher'}, status=403)
    try:
        lesson = Lesson.objects.get(id=id, module__course__teacher=profile)
    except Lesson.DoesNotExist:
        return Response({'success': False, 'message': 'Lesson not found'}, status=404)
    if lesson.file:
        lesson.file.delete()
    lesson.delete()
    return Response({'success': True, 'message': 'Lesson deleted successfully'}, status=200)

@api_view(['DELETE'])
@permission_classes([IsAuthenticated])
def delete_live_class(request, id):
    if request.user.role not in ['TEACHER', 'ADMIN']:
        return Response({'success': False, 'message': 'Forbidden'}, status=403)
    try:
        profile = TeacherProfile.objects.get(user=request.user)
    except TeacherProfile.DoesNotExist:
        return Response({'success': False, 'message': 'Not a teacher'}, status=403)
    try:
        live_class = LiveClass.objects.get(id=id, teacher=profile)
    except LiveClass.DoesNotExist:
        return Response({'success': False, 'message': 'Live class not found'}, status=404)
    live_class.delete()
    return Response({'success': True, 'message': 'Live class deleted successfully'}, status=200)

# =================== STUDENT ===================

@api_view(['GET'])
@permission_classes([AllowAny])
def public_courses(request):
    """Public endpoint for courses - no authentication required"""
    try:
        course_id = request.query_params.get('id')
        if course_id:
            try:
                c = Course.objects.get(id=course_id, is_published=True)
            except Course.DoesNotExist:
                return Response({'success': False, 'message': 'Course not found'}, status=404)
            
            thumbnail_url = request.build_absolute_uri(c.thumbnail.url) if c.thumbnail else None
            data = {
                'id': str(c.id), 
                'title': c.title, 
                'description': c.description, 
                'category': c.category, 
                'price': float(c.price), 
                'is_free': c.is_free, 
                'rating': float(c.rating), 
                'total_reviews': c.total_reviews, 
                'thumbnail_url': thumbnail_url, 
                'teacher': {'user': {'name': c.teacher.user.name}}, 
                'modules': [{
                    'id': str(m.id), 
                    'title': m.title, 
                    'order': m.order, 
                    'lessons': [{
                        'id': str(l.id), 
                        'title': l.title, 
                        'type': l.type, 
                        'duration': l.duration, 
                        'url': l.url, 
                        'file_url': request.build_absolute_uri(l.file.url) if l.file else None
                    } for l in m.lessons.all()]
                } for m in c.modules.all()], 
                'enrollments': c.enrollments.count()
            }
            return Response({'success': True, 'data': data})
        
        # Get all published courses
        qs = Course.objects.filter(is_published=True).annotate(enrollments_count=Count('enrollments')).order_by('-created_at')
        search = request.query_params.get('search', '')
        category = request.query_params.get('category', '')
        is_free = request.query_params.get('isFree', '')
        
        if search:
            qs = qs.filter(Q(title__icontains=search) | Q(description__icontains=search))
        if category and category != 'all':
            qs = qs.filter(category=category)
        if is_free:
            qs = qs.filter(is_free=is_free == 'true')
        
        data = [{
            'id': str(c.id), 
            'title': c.title, 
            'description': c.description, 
            'category': c.category, 
            'price': float(c.price), 
            'is_free': c.is_free, 
            'rating': float(c.rating), 
            'thumbnail_url': request.build_absolute_uri(c.thumbnail.url) if c.thumbnail else None,
            'teacher': {
                'user': {
                    'name': c.teacher.user.name, 
                    'avatar': request.build_absolute_uri(c.teacher.user.avatar.url) if c.teacher.user.avatar else None
                }
            }, 
            'enrollment_count': c.enrollments_count
        } for c in qs[:20]]  # Limit to 20 for homepage
        
        return Response({
            'success': True, 
            'data': data, 
            'meta': {'page': 1, 'limit': 20, 'total': qs.count()}
        })
    except Exception as e:
        import traceback
        traceback.print_exc()
        return Response({'success': False, 'message': str(e), 'error': 'Failed to fetch courses'}, status=500)

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def student_courses(request):
    if request.method == 'GET':
        course_id = request.query_params.get('id')
        if course_id:
            try:
                c = Course.objects.get(id=course_id, is_published=True)
            except Course.DoesNotExist:
                return Response({'success': False, 'message': 'Course not found'}, status=404)
            is_enrolled = Enrollment.objects.filter(course=c, student=request.user).exists()
            thumbnail_url = request.build_absolute_uri(c.thumbnail.url) if c.thumbnail else None
            data = {
                'id': str(c.id), 
                'title': c.title, 
                'description': c.description, 
                'category': c.category, 
                'price': float(c.price), 
                'is_free': c.is_free, 
                'rating': float(c.rating), 
                'total_reviews': c.total_reviews, 
                'thumbnail': thumbnail_url, 
                'teacher': {'user': {'name': c.teacher.user.name}}, 
                'modules': [{
                    'id': str(m.id), 
                    'title': m.title, 
                    'order': m.order, 
                    'lessons': [{
                        'id': str(l.id), 
                        'title': l.title, 
                        'type': l.type, 
                        'duration': l.duration, 
                        'url': l.url, 
                        'file_url': request.build_absolute_uri(l.file.url) if l.file else None
                    } for l in m.lessons.all()]
                } for m in c.modules.all()], 
                'enrollments': c.enrollments.count(), 
                'isEnrolled': is_enrolled
            }
            return Response({'success': True, 'data': data})
        qs = Course.objects.filter(is_published=True).annotate(enrollments_count=Count('enrollments')).order_by('-created_at')
        search = request.query_params.get('search', '')
        category = request.query_params.get('category', '')
        is_free = request.query_params.get('isFree', '')
        if search:
            qs = qs.filter(Q(title__icontains=search) | Q(description__icontains=search))
        if category and category != 'all':
            qs = qs.filter(category=category)
        if is_free:
            qs = qs.filter(is_free=is_free == 'true')
        data = [{
            'id': str(c.id), 
            'title': c.title, 
            'description': c.description, 
            'category': c.category, 
            'price': float(c.price), 
            'is_free': c.is_free, 
            'rating': float(c.rating), 
            'thumbnail': request.build_absolute_uri(c.thumbnail.url) if c.thumbnail else None,
            'teacher': {
                'user': {
                    'name': c.teacher.user.name, 
                    'avatar': request.build_absolute_uri(c.teacher.user.avatar.url) if c.teacher.user.avatar else None
                }
            }, 
            'enrollments_count': c.enrollments_count, 
            '_count': {'enrollments': c.enrollments_count},
            'isEnrolled': Enrollment.objects.filter(course=c, student=request.user).exists()
        } for c in qs]
        return Response({
            'success': True, 
            'data': data, 
            'meta': {'page': 1, 'limit': 20, 'total': qs.count(), 'total_pages': 1}
        })

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def student_enroll(request):
    data = request.data
    try:
        course = Course.objects.get(id=data['courseId'])
    except Course.DoesNotExist:
        return Response({'success': False, 'message': 'Course not found'}, status=404)
    if Enrollment.objects.filter(course=course, student=request.user).exists():
        return Response({'success': False, 'message': 'Already enrolled'}, status=400)
    is_free = course.is_free or (course.free_until and course.free_until > timezone.now())
    if is_free:
        e = Enrollment.objects.create(course=course, student=request.user, is_paid=True, amount_paid=0)
        return Response({'success': True, 'data': {'id': str(e.id)}, 'is_free': True})
    return Response({
        'success': False, 
        'message': 'Payment required', 
        'requiresPayment': True, 
        'amount': float(course.price)
    })

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def student_enrollments(request):
    enrollments = Enrollment.objects.filter(student=request.user).select_related('course').order_by('-enrolled_at')
    data = []
    for enrollment in enrollments:
        c = enrollment.course
        if c.is_published:
            modules_data = []
            for module in c.modules.all().order_by('order'):
                lessons = []
                for lesson in module.lessons.all():
                    # Get video URL from either external URL or uploaded file
                    video_url = lesson.url
                    if not video_url and lesson.file:
                        video_url = request.build_absolute_uri(lesson.file.url)
                    
                    lesson_data = {
                        'id': str(lesson.id),
                        'title': lesson.title,
                        'type': lesson.type,
                        'url': video_url,
                        'file_url': request.build_absolute_uri(lesson.file.url) if lesson.file else None,
                        'duration': lesson.duration,
                    }
                    lessons.append(lesson_data)
                
                if lessons:
                    modules_data.append({
                        'id': str(module.id),
                        'title': module.title,
                        'order': module.order,
                        'lessons': lessons,
                    })
            
            course_data = {
                'id': str(c.id),
                'title': c.title,
                'description': c.description,
                'category': c.category,
                'price': float(c.price),
                'is_free': c.is_free,
                'thumbnail': request.build_absolute_uri(c.thumbnail.url) if c.thumbnail else None,
                'teacher': {'id': str(c.teacher.id), 'user': {'name': c.teacher.user.name}},
                'modules': modules_data,
                'enrollments': c.enrollments.count(),
            }
            data.append(course_data)
    
    return Response({'success': True, 'data': data})

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def student_assignments(request):
    course_ids = list(Enrollment.objects.filter(student=request.user).values_list('course_id', flat=True))
    qs = Assignment.objects.filter(course_id__in=course_ids).select_related('course').order_by('due_date')
    data = [{
        'id': str(a.id), 
        'title': a.title, 
        'description': a.description, 
        'due_date': a.due_date.isoformat(), 
        'max_score': a.max_score, 
        'course': {'title': a.course.title}, 
        'submission': {'status': s.status, 'score': s.score} if (s := a.submissions.filter(student=request.user).first()) else None
    } for a in qs]
    return Response({'success': True, 'data': data})

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def student_tests(request):
    course_ids = list(Enrollment.objects.filter(student=request.user).values_list('course_id', flat=True))
    qs = Test.objects.filter(course_id__in=course_ids).select_related('course').order_by('-created_at')
    data = [{
        'id': str(t.id), 
        'title': t.title, 
        'description': t.description, 
        'time_limit': t.time_limit, 
        'max_score': t.max_score, 
        'course': {'title': t.course.title}, 
        'result': {'score': r.score, 'percentage': float(r.percentage)} if (r := t.results.filter(student=request.user).first()) else None
    } for t in qs]
    return Response({'success': True, 'data': data})

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def student_live_classes(request):
    course_ids = list(Enrollment.objects.filter(student=request.user).values_list('course_id', flat=True))
    qs = LiveClass.objects.filter(course_id__in=course_ids).select_related('course', 'teacher__user').order_by('-scheduled_at')
    data = [{
        'id': str(l.id), 
        'title': l.title, 
        'description': l.description, 
        'scheduled_at': l.scheduled_at.isoformat(), 
        'duration': l.duration, 
        'status': l.status, 
        'meeting_url': l.meeting_url, 
        'course': {'title': l.course.title}, 
        'teacher': {'user': {'name': l.teacher.user.name}}
    } for l in qs]
    return Response({'success': True, 'data': data})

@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated])
def student_groups(request):
    if request.method == 'GET':
        qs = Group.objects.annotate(member_count=Count('members')).order_by('-created_at')
        data = [{
            'id': str(g.id), 
            'name': g.name, 
            'description': g.description, 
            'course_name': g.course_name, 
            'members': g.member_count, 
            'is_member': g.members.filter(user=request.user).exists()
        } for g in qs]
        return Response({'success': True, 'data': data})
    if request.method == 'POST':
        data = request.data
        g = Group.objects.create(
            name=data['name'], 
            description=data.get('description'), 
            course_id=data.get('courseId'), 
            course_name=data.get('courseName')
        )
        GroupMember.objects.create(group=g, user=request.user, role='admin')
        return Response({'success': True, 'data': {'id': str(g.id)}}, status=201)

@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated])
def student_group_detail(request, id):
    try:
        g = Group.objects.annotate(member_count=Count('members')).get(id=id)
    except Group.DoesNotExist:
        return Response({'success': False, 'message': 'Group not found'}, status=404)
    if request.method == 'GET':
        members = [{'id': str(m.id), 'user_id': str(m.user.id), 'user': {'name': m.user.name}} for m in g.members.all()]
        posts = [{
            'id': str(p.id), 
            'content': p.content, 
            'image_url': p.image_url, 
            'created_at': p.created_at.isoformat(), 
            'author': {'name': p.author.name}
        } for p in g.posts.all().order_by('-created_at')]
        data = {
            'id': str(g.id), 
            'name': g.name, 
            'description': g.description, 
            'members': members, 
            'posts': posts, 
            'isMember': g.members.filter(user=request.user).exists()
        }
        return Response({'success': True, 'data': data})
    if request.method == 'POST':
        data = request.data
        p = GroupPost.objects.create(group=g, author=request.user, content=data.get('content', ''))
        return Response({'success': True, 'data': {'id': str(p.id)}}, status=201)

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def student_group_join(request, id):
    try:
        g = Group.objects.get(id=id)
    except Group.DoesNotExist:
        return Response({'success': False, 'message': 'Group not found'}, status=404)
    if GroupMember.objects.filter(group=g, user=request.user).exists():
        return Response({'success': False, 'message': 'Already a member'}, status=400)
    GroupMember.objects.create(group=g, user=request.user, role='member')
    return Response({'success': True})

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def student_dashboard(request):
    enrollments = Enrollment.objects.filter(student=request.user).select_related('course', 'course__teacher__user').order_by('-enrolled_at')
    upcoming_classes = LiveClass.objects.filter(
        course__enrollments__student=request.user, 
        scheduled_at__gte=timezone.now()
    ).select_related('course').order_by('scheduled_at')[:5]
    pending_assignments = Assignment.objects.filter(
        course__enrollments__student=request.user
    ).select_related('course').order_by('due_date')[:5]
    recent_tests = TestResult.objects.filter(
        student=request.user
    ).select_related('test', 'test__course').order_by('-completed_at')[:5]
    
    enrollment_data = []
    for e in enrollments:
        materials = Lesson.objects.filter(module__course=e.course).select_related('module').order_by('module__order', '-created_at')
        thumbnail_url = request.build_absolute_uri(e.course.thumbnail.url) if e.course.thumbnail else None
        enrollment_data.append({
            'id': str(e.id), 
            'progress': float(e.progress), 
            'course': {
                'id': str(e.course.id), 
                'title': e.course.title, 
                'thumbnail': thumbnail_url,
                'teacher': {'user': {'name': e.course.teacher.user.name}},
                'materials': [{
                    'id': str(m.id),
                    'title': m.title,
                    'type': m.type,
                    'url': m.url,
                    'file': m.file.url if m.file else None,
                    'file_url': request.build_absolute_uri(m.file.url) if m.file else None,
                    'duration': m.duration,
                    'module': m.module.title,
                } for m in materials]
            }
        })
    
    data = {
        'enrollments': enrollment_data,
        'upcoming_classes': [{
            'id': str(l.id), 
            'title': l.title, 
            'scheduled_at': l.scheduled_at.isoformat(), 
            'course': {'title': l.course.title}
        } for l in upcoming_classes],
        'pending_assignments': [{
            'id': str(a.id), 
            'title': a.title, 
            'due_date': a.due_date.isoformat(), 
            'course': {'title': a.course.title}
        } for a in pending_assignments],
        'recent_tests': [{
            'id': str(r.id), 
            'test': {'title': r.test.title}, 
            'score': r.score, 
            'percentage': float(r.percentage)
        } for r in recent_tests],
    }
    return Response({'success': True, 'data': data})

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def student_payments(request):
    qs = Payment.objects.filter(metadata__contains=str(request.user.id)).order_by('-created_at')[:50]
    data = [{
        'id': str(p.id), 
        'reference': p.reference, 
        'amount': float(p.amount), 
        'status': p.status, 
        'paid_at': p.paid_at.isoformat() if p.paid_at else None, 
        'created_at': p.created_at.isoformat()
    } for p in qs]
    return Response({'success': True, 'data': data})

@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated])
def student_community(request):
    if request.method == 'GET':
        qs = GroupPost.objects.filter(group_id=None).select_related('author').order_by('-created_at')[:50]
        data = [{
            'id': str(p.id), 
            'content': p.content, 
            'created_at': p.created_at.isoformat(), 
            'author': {'name': p.author.name}
        } for p in qs]
        return Response({'success': True, 'data': data})
    if request.method == 'POST':
        data = request.data
        p = GroupPost.objects.create(author=request.user, content=data.get('content', ''), group_id=None)
        return Response({'success': True, 'data': {'id': str(p.id)}}, status=201)

# =================== PAYMENTS ===================

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def payments_initialize(request):
    try:
        data = request.data
        courseId = data.get('courseId')
        if not courseId:
            return Response({'success': False, 'message': 'courseId is required'}, status=400)
        
        try:
            course = Course.objects.get(id=courseId)
        except Course.DoesNotExist:
            return Response({'success': False, 'message': 'Course not found'}, status=404)
        
        is_already_enrolled = Enrollment.objects.filter(course=course, student=request.user).exists()
        if is_already_enrolled:
            return Response({
                'success': True, 
                'isFree': True, 
                'data': {'message': 'Already enrolled in this course'}
            })
        
        is_free = (
            course.is_free or 
            float(course.price) <= 0 or 
            (course.free_until and course.free_until > timezone.now())
        )
        
        if is_free:
            print(f"🎁 Processing FREE course enrollment for: {course.title}")
            
            enrollment, created = Enrollment.objects.get_or_create(
                course=course, 
                student=request.user,
                defaults={
                    'is_paid': True, 
                    'amount_paid': 0,
                    'progress': 0
                }
            )
            
            if not created:
                enrollment.is_paid = True
                enrollment.amount_paid = 0
                enrollment.save()
            
            try:
                Notification.objects.create(
                    user=request.user,
                    title='Free Course Enrolled',
                    body=f'You have successfully enrolled in {course.title} for free!',
                    type='enrollment'
                )
            except Exception as e:
                print(f"⚠️ Error creating notification: {e}")
            
            return Response({
                'success': True, 
                'isFree': True, 
                'data': {
                    'id': str(enrollment.id), 
                    'message': 'Successfully enrolled in free course',
                    'courseTitle': course.title
                }
            })
        
        try:
            amount_naira = float(course.price)
            if amount_naira <= 0:
                return Response({
                    'success': False, 
                    'message': 'Invalid course price. Please contact support.'
                }, status=400)
        except (TypeError, ValueError):
            return Response({
                'success': False, 
                'message': 'Invalid course price format'
            }, status=400)
        
        paystack_secret = get_paystack_secret_key()
        
        if not paystack_secret:
            print("❌ ERROR: Paystack secret key not configured")
            return Response({
                'success': False, 
                'message': 'Payment gateway not configured. Please contact support.'
            }, status=500)
        
        timestamp = str(int(timezone.now().timestamp()))
        random_digits = random.randint(1000, 9999)
        reference = f'skoolyn_{timestamp}_{random_digits}'
        amount_kobo = int(amount_naira * 100)
        
        if amount_kobo <= 0:
            return Response({
                'success': False, 
                'message': f'Invalid payment amount: ₦{amount_naira}'
            }, status=400)
        
        app_url = getattr(settings, 'NEXT_PUBLIC_APP_URL', 'http://localhost:3000')
        callback_url = f"{app_url}/student/payments/verify"
        
        metadata = {
            'courseId': str(course.id), 
            'courseTitle': course.title,
            'userId': str(request.user.id),
            'userEmail': request.user.email
        }
        
        print(f"💳 Initializing Paystack payment: amount={amount_naira} NGN, user={request.user.email}")
        result = paystack_initialize(
            email=request.user.email,
            amount=amount_kobo,
            reference=reference,
            callback_url=callback_url,
            metadata=metadata
        )
        
        if not result:
            print(f"❌ Paystack initialization returned None")
            return Response({
                'success': False, 
                'message': 'Payment gateway did not respond. Please try again later.'
            }, status=500)
        
        if not result.get('status'):
            error_msg = result.get('message', 'Unknown error')
            print(f"❌ Paystack status false: {error_msg}")
            return Response({
                'success': False, 
                'message': f'Payment initialization failed: {error_msg}'
            }, status=500)
        
        try:
            Payment.objects.create(
                reference=reference, 
                amount=amount_naira, 
                status='PENDING', 
                metadata=metadata,
                user=request.user
            )
        except Exception as e:
            print(f"⚠️ Error creating payment record: {e}")
        
        paystack_data = result.get('data', {})
        authorization_url = paystack_data.get('authorization_url')
        
        if not authorization_url:
            print(f"❌ No authorization URL in Paystack response")
            return Response({
                'success': False, 
                'message': 'Payment initialization incomplete. Please try again.'
            }, status=500)
        
        print(f"✅ Paystack payment initialized successfully: {reference}")
        return Response({
            'success': True, 
            'isFree': False,
            'data': {
                'authorization_url': authorization_url,
                'reference': reference,
                'amount': amount_naira
            }
        })
        
    except Exception as e:
        print(f"❌ Unexpected error in payments_initialize: {str(e)}")
        import traceback
        traceback.print_exc()
        return Response({
            'success': False, 
            'message': f'Payment processing error. Please try again later.'
        }, status=500)

@api_view(['GET'])
@permission_classes([AllowAny])
def payments_verify(request):
    reference = request.query_params.get('reference', '')
    if not reference:
        return Response({'success': False, 'message': 'No reference'}, status=400)
    
    secret = get_paystack_secret_key()
    if not secret:
        return Response({'success': False, 'message': 'Payment gateway not configured'}, status=500)
    
    result = paystack_verify(reference)
    if not result or not result.get('status'):
        return Response({'success': False, 'message': 'Verification failed'}, status=400)
    
    data = result.get('data', {})
    paystack_status = data.get('status', '')
    
    Payment.objects.filter(reference=reference).update(
        status='SUCCESS' if paystack_status == 'success' else 'FAILED',
        paystack_data=data,
        paid_at=timezone.now() if paystack_status == 'success' else None
    )
    
    if paystack_status == 'success':
        meta = data.get('metadata', {})
        course_id = meta.get('courseId')
        user_id = meta.get('userId')
        
        if course_id and user_id:
            try:
                e, created = Enrollment.objects.get_or_create(
                    course_id=course_id, 
                    student_id=user_id,
                    defaults={
                        'is_paid': True, 
                        'amount_paid': float(data.get('amount', 0)) / 100,
                        'progress': 0
                    }
                )
                
                if not created:
                    e.is_paid = True
                    e.amount_paid = float(data.get('amount', 0)) / 100
                    e.save()
                
                try:
                    user = User.objects.get(id=user_id)
                    course = Course.objects.get(id=course_id)
                    Notification.objects.create(
                        user=user,
                        title='Payment Successful',
                        body=f'You have successfully enrolled in {course.title}!',
                        type='enrollment'
                    )
                except Exception as e:
                    print(f"Error creating notification: {e}")
                    
            except Exception as e:
                print(f"Error creating enrollment: {e}")
    
    return Response({'success': True, 'data': data})

@api_view(['POST'])
@permission_classes([AllowAny])
def payments_webhook(request):
    body = request.body.decode('utf-8')
    signature = request.headers.get('x-paystack-signature', '')
    
    secret = get_paystack_secret_key()
    
    if secret and signature:
        if not verify_paystack_signature(body, signature, secret):
            print("⚠️ Invalid Paystack webhook signature")
            return Response({'success': False}, status=400)
    
    try:
        event = json.loads(body)
    except json.JSONDecodeError:
        print("❌ Invalid JSON in webhook")
        return Response({'success': False}, status=400)
    
    print(f"📨 Webhook received: {event.get('event')}")
    
    ref = event.get('data', {}).get('reference')
    if ref:
        paystack_status = event['data'].get('status', '')
        
        Payment.objects.filter(reference=ref).update(
            status='SUCCESS' if paystack_status == 'success' else 'FAILED',
            paystack_data=event.get('data'),
            paid_at=timezone.now() if paystack_status == 'success' else None
        )
        
        if paystack_status == 'success':
            meta = event['data'].get('metadata', {})
            course_id = meta.get('courseId')
            user_id = meta.get('userId')
            
            if course_id and user_id:
                try:
                    e, created = Enrollment.objects.get_or_create(
                        course_id=course_id, 
                        student_id=user_id,
                        defaults={
                            'is_paid': True, 
                            'amount_paid': float(event['data'].get('amount', 0)) / 100,
                            'progress': 0
                        }
                    )
                    
                    if not created:
                        e.is_paid = True
                        e.amount_paid = float(event['data'].get('amount', 0)) / 100
                        e.save()
                    
                    try:
                        user = User.objects.get(id=user_id)
                        course = Course.objects.get(id=course_id)
                        Notification.objects.create(
                            user=user,
                            title='Payment Successful',
                            body=f'You have successfully enrolled in {course.title}!',
                            type='enrollment'
                        )
                    except Exception as e:
                        print(f"Error creating notification: {e}")
                        
                except Exception as e:
                    print(f"Error creating enrollment from webhook: {e}")
    
    return Response({'success': True})

# =================== UPLOADS ===================

@api_view(['POST'])
@parser_classes([MultiPartParser, FormParser])
@permission_classes([IsAuthenticated])
def upload_resume(request):
    if 'file' not in request.FILES:
        return Response({'success': False, 'message': 'No file'}, status=400)
    f = request.FILES['file']
    try:
        profile = TeacherProfile.objects.get(user=request.user)
    except TeacherProfile.DoesNotExist:
        return Response({'success': False, 'message': 'Not a teacher'}, status=403)
    profile.resume = f
    profile.save()
    return Response({'success': True, 'data': {'url': request.build_absolute_uri(profile.resume.url)}})

@api_view(['POST'])
@parser_classes([MultiPartParser, FormParser])
@permission_classes([IsAuthenticated])
def upload_lesson(request):
    if 'file' not in request.FILES:
        return Response({'success': False, 'message': 'No file'}, status=400)
    f = request.FILES['file']
    file_path = f'lessons/{uuid.uuid4().hex}_{f.name}'
    from django.core.files.storage import default_storage
    saved_path = default_storage.save(file_path, f)
    file_url = request.build_absolute_uri(f'{settings.MEDIA_URL}{saved_path}')
    return Response({
        'success': True, 
        'data': {
            'url': file_url, 
            'filePath': saved_path, 
            'type': request.data.get('type', 'VIDEO')
        }
    })

@api_view(['POST'])
@parser_classes([MultiPartParser, FormParser])
@permission_classes([IsAuthenticated])
def upload_assignment(request):
    if 'file' not in request.FILES:
        return Response({'success': False, 'message': 'No file'}, status=400)
    f = request.FILES['file']
    file_path = f'assignments/{uuid.uuid4().hex}_{f.name}'
    from django.core.files.storage import default_storage
    saved_path = default_storage.save(file_path, f)
    file_url = request.build_absolute_uri(f'{settings.MEDIA_URL}{saved_path}')
    return Response({'success': True, 'data': {'url': file_url, 'filePath': saved_path}})

@api_view(['POST'])
@parser_classes([MultiPartParser, FormParser])
@permission_classes([IsAuthenticated])
def upload_thumbnail(request):
    if 'file' not in request.FILES:
        return Response({'success': False, 'message': 'No file'}, status=400)
    f = request.FILES['file']
    file_path = f'thumbnails/{uuid.uuid4().hex}_{f.name}'
    from django.core.files.storage import default_storage
    saved_path = default_storage.save(file_path, f)
    file_url = request.build_absolute_uri(f'{settings.MEDIA_URL}{saved_path}')
    return Response({'success': True, 'data': {'url': file_url, 'filePath': saved_path}})

@api_view(['POST'])
@parser_classes([MultiPartParser, FormParser])
@permission_classes([IsAuthenticated])
def upload_submission(request):
    f = request.FILES.get('file')
    assignment_id = request.data.get('assignmentId', '')
    text_content = request.data.get('textContent', '')
    sub = Submission.objects.create(
        assignment_id=assignment_id, 
        student=request.user, 
        text_content=text_content
    )
    if f:
        sub.file = f
        sub.save()
    return Response({'success': True, 'data': {'id': str(sub.id)}})

# =================== USER & NOTIFICATIONS ===================

@api_view(['GET', 'PATCH'])
@parser_classes([JSONParser, MultiPartParser, FormParser])
@permission_classes([IsAuthenticated])
def user_profile(request):
    user = request.user
    if request.method == 'GET':
        avatar_url = request.build_absolute_uri(user.avatar.url) if user.avatar else None
        return Response({
            'success': True, 
            'data': {
                'name': user.name, 
                'email': user.email, 
                'phone': user.phone, 
                'avatar': avatar_url, 
                'role': user.role
            }
        })
    if request.method == 'PATCH':
        if 'name' in request.data: user.name = request.data['name']
        if 'phone' in request.data: user.phone = request.data['phone']
        if request.FILES.get('avatar'):
            user.avatar = request.FILES['avatar']
        user.save()
        avatar_url = request.build_absolute_uri(user.avatar.url) if user.avatar else None
        return Response({
            'success': True, 
            'data': {
                'name': user.name, 
                'phone': user.phone, 
                'avatar': avatar_url
            }
        })

@api_view(['POST'])
@parser_classes([JSONParser])
@permission_classes([IsAuthenticated])
def change_password(request):
    user = request.user
    current_password = request.data.get('currentPassword', '')
    new_password = request.data.get('newPassword', '')
    
    if not current_password or not new_password:
        return Response({
            'success': False, 
            'message': 'Current password and new password are required'
        }, status=400)
    
    if len(new_password) < 6:
        return Response({
            'success': False, 
            'message': 'New password must be at least 6 characters'
        }, status=400)
    
    if not user.check_password(current_password):
        return Response({
            'success': False, 
            'message': 'Current password is incorrect'
        }, status=400)
    
    user.set_password(new_password)
    user.save()
    
    return Response({'success': True, 'message': 'Password changed successfully'})

@api_view(['GET', 'PATCH'])
@permission_classes([IsAuthenticated])
def notifications(request):
    if request.method == 'GET':
        qs = Notification.objects.filter(user=request.user).order_by('-created_at')[:50]
        data = [{
            'id': str(n.id), 
            'title': n.title, 
            'body': n.body, 
            'type': n.type, 
            'is_read': n.is_read, 
            'created_at': n.created_at.isoformat()
        } for n in qs]
        return Response({'success': True, 'data': data})
    if request.method == 'PATCH':
        nid = request.data.get('id', '')
        if nid == 'all':
            Notification.objects.filter(user=request.user, is_read=False).update(is_read=True)
        else:
            Notification.objects.filter(id=nid, user=request.user).update(is_read=True)
        return Response({'success': True})

# =================== LIVE CLASS & TESTS ===================

@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated])
def live_class_detail(request, id):
    try:
        lc = LiveClass.objects.select_related('course', 'teacher__user').get(id=id)
    except LiveClass.DoesNotExist:
        return Response({'success': False, 'message': 'Live class not found'}, status=404)
    if request.method == 'GET':
        enrollments = Enrollment.objects.filter(course=lc.course).count()
        messages = ChatMessage.objects.filter(live_class=lc).select_related('user').order_by('created_at')[:100]
        data = {
            'id': str(lc.id), 
            'title': lc.title, 
            'description': lc.description, 
            'scheduled_at': lc.scheduled_at.isoformat(), 
            'duration': lc.duration, 
            'status': lc.status, 
            'meeting_url': lc.meeting_url, 
            'course': {'title': lc.course.title}, 
            'teacher': {
                'user': {
                    'name': lc.teacher.user.name, 
                    'avatar': lc.teacher.user.avatar.url if lc.teacher.user.avatar else None
                }
            }, 
            'enrollments': enrollments, 
            'chat_messages': [{
                'id': str(m.id), 
                'content': m.content, 
                'type': m.type, 
                'file_url': m.file_url, 
                'created_at': m.created_at.isoformat(), 
                'user': {'name': m.user.name}
            } for m in messages]
        }
        return Response({'success': True, 'data': data})
    if request.method == 'POST':
        data = request.data
        m = ChatMessage.objects.create(
            live_class=lc, 
            user=request.user, 
            content=data.get('content', ''), 
            type=data.get('type', 'text')
        )
        return Response({'success': True, 'data': {'id': str(m.id)}})

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def submit_test(request, id):
    try:
        test = Test.objects.prefetch_related('questions').get(id=id)
    except Test.DoesNotExist:
        return Response({'success': False, 'message': 'Test not found'}, status=404)
    data = request.data
    answers = data.get('answers', {})
    time_taken = data.get('timeTaken', 0)
    score = 0
    max_score = 0
    for q in test.questions.all():
        max_score += q.points
        if answers.get(str(q.id)) == q.correct_answer:
            score += q.points
    percentage = round((score / max_score) * 100, 2) if max_score > 0 else 0
    result, _ = TestResult.objects.update_or_create(
        test=test, 
        student=request.user,
        defaults={
            'answers': answers, 
            'score': score, 
            'percentage': percentage, 
            'time_taken': time_taken
        }
    )
    return Response({
        'success': True, 
        'data': {
            'score': score, 
            'percentage': percentage, 
            'max_score': max_score
        }
    })