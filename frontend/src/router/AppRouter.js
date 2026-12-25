// SPDX-License-Identifier: MIT
/**
 * App Router Configuration
 * Defines all application routes with role-based protection
 */
import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { ProtectedRoute } from '../components';
import { DashboardLayout } from '../layouts';

// Auth Pages
import { Login, Register, ForgotPassword, ResetPassword } from '../pages/auth';

// Shared Pages
import {
  Materials,
  Profile,
  AITutor,
  AdaptiveTutorRecommendations,
  CourseStream,
  CourseAssignments,
  QuizList,
  Notifications,
} from '../pages/shared';

// Student Pages
import {
  StudentDashboard,
  SearchMaterials,
  SubmitFeedback,
  MyFeedbacks,
  MyCourses,
  AssignmentSubmit,
  MyGrades,
  MyEventRegistrations,
  TakeQuiz,
  MyQuizAttempts,
} from '../pages/student';

// Teacher Pages
import {
  TeacherDashboard,
  UploadMaterial,
  TeacherFeedbacks,
  CourseStudents,
  AssignmentDetail,
  CourseInvitations,
  CreateEvent,
  MyEvents,
  EventDetail,
  QuizGenerator,
  ManualQuizCreator,
  TeacherQuizDashboard,
  QuizResults,
  QuizEdit,
} from '../pages/teacher';

// Admin Pages
import {
  AdminDashboard,
  UserManagement,
  AdminFeedbacks,
  CourseManagement,
  SyntheticDataLab,
} from '../pages/admin';

// Landing Page
import LandingPage from '../pages/LandingPage';

// Other Pages
import NotFound from '../pages/NotFound';

const AppRouter = () => {
  return (
    <Routes>
      {/* Landing Page */}
      <Route path="/" element={<LandingPage />} />

      {/* Public Routes */}
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />

      {/* Student Routes */}
      <Route
        path="/student"
        element={
          <ProtectedRoute allowedRoles={['student']}>
            <DashboardLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to="/student/dashboard" replace />} />
        <Route path="dashboard" element={<StudentDashboard />} />
        <Route path="my-courses" element={<MyCourses />} />
        <Route path="materials" element={<Materials />} />
        <Route path="search" element={<SearchMaterials />} />
        <Route path="profile" element={<Profile />} />
        <Route path="ai-tutor" element={<AITutor />} />
        <Route path="adaptive-recommendations" element={<AdaptiveTutorRecommendations />} />
        <Route path="feedback/new" element={<SubmitFeedback />} />
        <Route path="feedbacks" element={<MyFeedbacks />} />
        <Route path="my-grades" element={<MyGrades />} />
        <Route path="notifications" element={<Notifications />} />
        <Route path="events" element={<MyEventRegistrations />} />
        <Route path="courses/:courseId/stream" element={<CourseStream />} />
        <Route path="courses/:courseId/assignments" element={<CourseAssignments />} />
        <Route path="courses/:courseId/assignments/:assignmentId/submit" element={<AssignmentSubmit />} />
        <Route path="courses/:courseId/quizzes" element={<QuizList />} />
        <Route path="quizzes/:quizId/take" element={<TakeQuiz />} />
        <Route path="my-quizzes" element={<MyQuizAttempts />} />
      </Route>

      {/* Teacher Routes */}
      <Route
        path="/teacher"
        element={
          <ProtectedRoute allowedRoles={['teacher']}>
            <DashboardLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to="/teacher/dashboard" replace />} />
        <Route path="dashboard" element={<TeacherDashboard />} />
        <Route path="materials" element={<Materials />} />
        <Route path="profile" element={<Profile />} />
        <Route path="ai-tutor" element={<AITutor />} />
        <Route path="adaptive-recommendations" element={<AdaptiveTutorRecommendations />} />
        <Route path="materials/upload" element={<UploadMaterial />} />
        <Route path="courses" element={<CourseManagement />} />
        <Route path="courses/:courseId/students" element={<CourseStudents />} />
        <Route path="courses/:courseId/stream" element={<CourseStream />} />
        <Route path="courses/:courseId/assignments" element={<CourseAssignments />} />
        <Route path="courses/:courseId/assignments/:assignmentId" element={<AssignmentDetail />} />
        <Route path="feedbacks" element={<TeacherFeedbacks />} />
        <Route path="search" element={<SearchMaterials />} />
        <Route path="notifications" element={<Notifications />} />
        <Route path="invitations" element={<CourseInvitations />} />
        <Route path="events" element={<MyEvents />} />
        <Route path="events/create" element={<CreateEvent />} />
        <Route path="events/:eventId" element={<EventDetail />} />
        <Route path="courses/:courseId/quizzes" element={<QuizList />} />
        <Route path="quizzes" element={<TeacherQuizDashboard />} />
        <Route path="quizzes/generate" element={<QuizGenerator />} />
        <Route path="quizzes/create" element={<ManualQuizCreator />} />
        <Route path="quizzes/:quizId/results" element={<QuizResults />} />
        <Route path="quizzes/:quizId/edit" element={<QuizEdit />} />
      </Route>

      {/* Admin Routes */}
      <Route
        path="/admin"
        element={
          <ProtectedRoute allowedRoles={['admin']}>
            <DashboardLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to="/admin/dashboard" replace />} />
        <Route path="dashboard" element={<AdminDashboard />} />
        <Route path="materials" element={<Materials />} />
        <Route path="users" element={<UserManagement />} />
        <Route path="synthetic-data" element={<SyntheticDataLab />} />
        <Route path="feedbacks" element={<AdminFeedbacks />} />
        <Route path="courses" element={<CourseManagement />} />
        <Route path="courses/:courseId/students" element={<CourseStudents />} />
        <Route path="courses/:courseId/stream" element={<CourseStream />} />
        <Route path="courses/:courseId/assignments" element={<CourseAssignments />} />
        <Route path="courses/:courseId/assignments/:assignmentId" element={<AssignmentDetail />} />
        <Route path="materials/upload" element={<UploadMaterial />} />
        <Route path="search" element={<SearchMaterials />} />
        <Route path="notifications" element={<Notifications />} />
        <Route path="profile" element={<Profile />} />
        <Route path="ai-tutor" element={<AITutor />} />
        <Route path="adaptive-recommendations" element={<AdaptiveTutorRecommendations />} />
        <Route path="courses/:courseId/quizzes" element={<QuizList />} />
        <Route path="quizzes" element={<TeacherQuizDashboard />} />
        <Route path="quizzes/generate" element={<QuizGenerator />} />
        <Route path="quizzes/create" element={<ManualQuizCreator />} />
        <Route path="quizzes/:quizId/results" element={<QuizResults />} />
        <Route path="quizzes/:quizId/edit" element={<QuizEdit />} />
      </Route>

      {/* 404 - Not Found */}
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
};

export default AppRouter;
