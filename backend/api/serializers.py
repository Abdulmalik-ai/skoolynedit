from rest_framework import serializers
from .models import *

class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ['id', 'email', 'name', 'phone', 'avatar', 'role', 'is_verified', 'is_suspended', 'created_at']
        read_only_fields = ['id', 'created_at']

class UserCreateSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=6)

    class Meta:
        model = User
        fields = ['email', 'name', 'phone', 'password', 'role']

class TeacherProfileSerializer(serializers.ModelSerializer):
    user = UserSerializer(read_only=True)
    class Meta:
        model = TeacherProfile
        fields = '__all__'

class StudentProfileSerializer(serializers.ModelSerializer):
    user = UserSerializer(read_only=True)
    class Meta:
        model = StudentProfile
        fields = '__all__'

class LessonSerializer(serializers.ModelSerializer):
    file_url = serializers.SerializerMethodField()
    class Meta:
        model = Lesson
        fields = ['id', 'title', 'type', 'url', 'file', 'file_url', 'duration', 'module', 'created_at', 'updated_at']
    def get_file_url(self, obj):
        if obj.file:
            return self.context.get('request').build_absolute_uri(obj.file.url) if self.context.get('request') else obj.file.url
        return obj.url

class ModuleSerializer(serializers.ModelSerializer):
    lessons = LessonSerializer(many=True, read_only=True)
    class Meta:
        model = Module
        fields = ['id', 'title', 'order', 'course', 'lessons']

class CourseSerializer(serializers.ModelSerializer):
    teacher = TeacherProfileSerializer(read_only=True)
    teacher_id = serializers.UUIDField(write_only=True)
    modules = ModuleSerializer(many=True, read_only=True)
    enrollment_count = serializers.SerializerMethodField()
    module_count = serializers.SerializerMethodField()
    thumbnail_url = serializers.SerializerMethodField()

    class Meta:
        model = Course
        fields = ['id', 'title', 'description', 'thumbnail', 'thumbnail_url', 'category', 'price', 'is_free', 'free_until', 'rating', 'total_reviews', 'duration', 'is_published', 'created_at', 'updated_at', 'teacher', 'teacher_id', 'modules', 'enrollment_count', 'module_count']

    def get_enrollment_count(self, obj):
        return obj.enrollments.count()
    def get_module_count(self, obj):
        return obj.modules.count()
    def get_thumbnail_url(self, obj):
        if obj.thumbnail:
            return self.context.get('request').build_absolute_uri(obj.thumbnail.url) if self.context.get('request') else obj.thumbnail.url
        return None

class CourseListSerializer(serializers.ModelSerializer):
    teacher = TeacherProfileSerializer(read_only=True)
    enrollment_count = serializers.SerializerMethodField()
    module_count = serializers.SerializerMethodField()
    thumbnail_url = serializers.SerializerMethodField()

    class Meta:
        model = Course
        fields = ['id', 'title', 'description', 'thumbnail', 'thumbnail_url', 'category', 'price', 'is_free', 'free_until', 'rating', 'total_reviews', 'duration', 'is_published', 'created_at', 'updated_at', 'teacher', 'enrollment_count', 'module_count']

    def get_enrollment_count(self, obj): return obj.enrollments.count()
    def get_module_count(self, obj): return obj.modules.count()
    def get_thumbnail_url(self, obj):
        if obj.thumbnail:
            request = self.context.get('request')
            if request:
                return request.build_absolute_uri(obj.thumbnail.url)
            else:
                # Fallback if no request context
                return f"{settings.MEDIA_URL}{obj.thumbnail.name}"
        return None

class AssignmentSerializer(serializers.ModelSerializer):
    course = CourseListSerializer(read_only=True)
    submission_count = serializers.SerializerMethodField()
    class Meta:
        model = Assignment
        fields = '__all__'
    def get_submission_count(self, obj): return obj.submissions.count()

class SubmissionSerializer(serializers.ModelSerializer):
    student = UserSerializer(read_only=True)
    class Meta:
        model = Submission
        fields = '__all__'

class QuestionSerializer(serializers.ModelSerializer):
    image_url = serializers.SerializerMethodField()
    
    class Meta:
        model = Question
        fields = ['id', 'text', 'option_a', 'option_b', 'option_c', 'option_d', 'option_e', 'correct_answer', 'points', 'order', 'test', 'image', 'image_url']
    
    def get_image_url(self, obj):
        if obj.image:
            request = self.context.get('request')
            if request:
                return request.build_absolute_uri(obj.image.url)
            return obj.image.url
        return obj.image_url

class TestSerializer(serializers.ModelSerializer):
    questions = QuestionSerializer(many=True, read_only=True)
    course = CourseListSerializer(read_only=True)
    result_count = serializers.SerializerMethodField()
    class Meta:
        model = Test
        fields = '__all__'
    def get_result_count(self, obj): return obj.results.count()

class TestResultSerializer(serializers.ModelSerializer):
    class Meta:
        model = TestResult
        fields = '__all__'

class EnrollmentSerializer(serializers.ModelSerializer):
    course = CourseListSerializer(read_only=True)
    class Meta:
        model = Enrollment
        fields = '__all__'

class LiveClassSerializer(serializers.ModelSerializer):
    teacher = TeacherProfileSerializer(read_only=True)
    course = CourseListSerializer(read_only=True)
    class Meta:
        model = LiveClass
        fields = '__all__'

class ChatMessageSerializer(serializers.ModelSerializer):
    user = UserSerializer(read_only=True)
    class Meta:
        model = ChatMessage
        fields = '__all__'

class GroupMemberSerializer(serializers.ModelSerializer):
    user = UserSerializer(read_only=True)
    class Meta:
        model = GroupMember
        fields = '__all__'

class GroupPostSerializer(serializers.ModelSerializer):
    author = UserSerializer(read_only=True)
    class Meta:
        model = GroupPost
        fields = '__all__'

class GroupSerializer(serializers.ModelSerializer):
    members = GroupMemberSerializer(many=True, read_only=True)
    posts = GroupPostSerializer(many=True, read_only=True)
    member_count = serializers.SerializerMethodField()
    class Meta:
        model = Group
        fields = '__all__'
    def get_member_count(self, obj): return obj.members.count()

class PostCommentSerializer(serializers.ModelSerializer):
    author = UserSerializer(read_only=True)
    class Meta:
        model = PostComment
        fields = '__all__'

class ReviewSerializer(serializers.ModelSerializer):
    student = UserSerializer(read_only=True)
    class Meta:
        model = Review
        fields = '__all__'

class PaymentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Payment
        fields = '__all__'

class TeacherEarningSerializer(serializers.ModelSerializer):
    class Meta:
        model = TeacherEarning
        fields = '__all__'

class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = '__all__'

class AnnouncementSerializer(serializers.ModelSerializer):
    created_by = UserSerializer(read_only=True)
    class Meta:
        model = Announcement
        fields = '__all__'

class AdminActionSerializer(serializers.ModelSerializer):
    admin = UserSerializer(read_only=True)
    class Meta:
        model = AdminAction
        fields = '__all__'

class SettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = Settings
        fields = '__all__'

from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

class CustomTokenObtainPairSerializer(TokenObtainPairSerializer):
    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        token['id'] = str(user.id)
        token['role'] = user.role
        token['email'] = user.email
        token['name'] = user.name
        return token
