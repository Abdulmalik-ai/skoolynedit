from django.core.management.base import BaseCommand
from django.utils import timezone
from api.models import *
import uuid

class Command(BaseCommand):
    help = 'Seed the database with demo data'

    def handle(self, *args, **kwargs):
        self.stdout.write('Seeding database...')
        # Create admin
        admin, _ = User.objects.get_or_create(email='admin@skoolyn.com', defaults={'name': 'System Admin', 'role': 'ADMIN', 'is_verified': True, 'phone': '+2348000000001'})
        admin.set_password('admin123')
        admin.save()

        # Create teacher
        teacher_user, _ = User.objects.get_or_create(email='teacher@skoolyn.com', defaults={'name': 'Jane Doe', 'role': 'TEACHER', 'is_verified': True, 'phone': '+2348000000002'})
        teacher_user.set_password('teacher123')
        teacher_user.save()
        teacher_profile, _ = TeacherProfile.objects.get_or_create(user=teacher_user, defaults={'status': 'APPROVED', 'bio': 'Experienced software engineer with 10+ years teaching.', 'subjects': ['Programming', 'Web Development'], 'years_experience': 10, 'education': 'MSc Computer Science'})

        # Create student
        student_user, _ = User.objects.get_or_create(email='student@skoolyn.com', defaults={'name': 'John Smith', 'role': 'STUDENT', 'is_verified': True, 'phone': '+2348000000003'})
        student_user.set_password('student123')
        student_user.save()
        StudentProfile.objects.get_or_create(user=student_user, defaults={'grade_level': 'University', 'interests': ['Programming', 'Design']})

        self.stdout.write(self.style.SUCCESS('Seed completed!'))
        self.stdout.write('Admin: admin@skoolyn.com / admin123')
        self.stdout.write('Teacher: teacher@skoolyn.com / teacher123')
        self.stdout.write('Student: student@skoolyn.com / student123')
