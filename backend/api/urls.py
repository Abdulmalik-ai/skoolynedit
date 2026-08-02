from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView
from . import views

urlpatterns = [
    # Auth
    path('auth/register', views.register),
    path('auth/login', views.login_view),
    path('auth/refresh', TokenRefreshView.as_view()),
    path('auth/verify-code', views.verify_code),
    path('auth/forgot-password', views.forgot_password),
    path('auth/reset-password', views.reset_password),
    path('auth/google', views.google_login),
    path('auth/me', views.me),
    path('auth/logout', views.logout),

    # Admin
    path('admin/users', views.admin_users),
    path('admin/users/<str:id>/suspend', views.admin_suspend_user),
    path('admin/teachers', views.admin_teachers),
    path('admin/courses', views.admin_courses),
    path('admin/courses/<str:id>', views.admin_course_detail),
    path('admin/analytics', views.admin_analytics),
    path('admin/payments', views.admin_payments),
    path('admin/announcements', views.admin_announcements),
    path('admin/settings', views.admin_settings),

    # Teacher
    path('teacher/profile', views.teacher_profile),
    path('teacher/courses', views.teacher_courses),
    path('teacher/courses/<str:id>', views.teacher_course_detail),
    path('teacher/courses/<str:id>/materials', views.teacher_course_materials),
    path('teacher/lessons', views.teacher_lessons),
    path('teacher/lessons/<str:id>/delete', views.delete_lesson),
    path('teacher/modules', views.teacher_modules),
    path('teacher/modules/<str:id>/delete', views.delete_module),
    path('teacher/assignments', views.teacher_assignments),
    path('teacher/tests', views.teacher_tests),
    path('teacher/live-classes', views.teacher_live_classes),
    path('teacher/live-classes/<str:id>/delete', views.delete_live_class),
    path('teacher/students', views.teacher_students),
    path('teacher/analytics', views.teacher_analytics),
    path('teacher/apply', views.teacher_apply),

    # Student
    path('student/courses', views.student_courses),
    path('courses', views.public_courses),  # Public endpoint - no auth required
    path('student/enrollments', views.student_enrollments),
    path('student/courses/<str:id>/materials', views.student_course_materials),
    path('student/enroll', views.student_enroll),
    path('student/assignments', views.student_assignments),
    path('student/tests', views.student_tests),
    path('student/live-classes', views.student_live_classes),
    path('student/groups', views.student_groups),
    path('student/groups/<str:id>', views.student_group_detail),
    path('student/groups/<str:id>/join', views.student_group_join),
    path('student/dashboard', views.student_dashboard),
    path('student/payments', views.student_payments),
    path('student/community', views.student_community),

    # Payments
    path('payments/initialize', views.payments_initialize),
    path('payments/verify', views.payments_verify),
    path('payments/webhook', views.payments_webhook),

    # Upload
    path('upload/resume', views.upload_resume),
    path('upload/thumbnail', views.upload_thumbnail),
    path('upload/lesson', views.upload_lesson),
    path('upload/assignment', views.upload_assignment),
    path('upload/submission', views.upload_submission),

    # User
    path('user/profile', views.user_profile),
    path('user/change-password', views.change_password),
    path('notifications', views.notifications),

    # Live class detail
    path('student/live-classes/<str:id>', views.live_class_detail),
    path('teacher/live-classes/<str:id>', views.live_class_detail),

    # Test submit
    path('student/tests/<str:id>/submit', views.submit_test),
]
