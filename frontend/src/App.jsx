import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';

import { AdminDashboardPage } from './features/admin/pages/AdminDashboardPage';
import { ProtectedRoute } from './features/auth/components/ProtectedRoute';
import { RoleRoute } from './features/auth/components/RoleRoute';
import { AuthProvider } from './features/auth/context/AuthProvider';
import { getHomeRouteByRole, useAuth } from './features/auth/context/authContext';
import { LoginPage } from './features/auth/pages/LoginPage';
import { RegisterPage } from './features/auth/pages/RegisterPage';
import { CourseDetailPage } from './features/courses/pages/CourseDetailPage';
import { CoursesPage } from './features/courses/pages/CoursesPage';
import { ProfilePage } from './features/profile/pages/ProfilePage';
import { QuizTakePage } from './features/quizzes/pages/QuizTakePage';
import { AppLayout } from './shared/layout/AppLayout';
import { ForbiddenPage } from './shared/pages/ForbiddenPage';
import { NotFoundPage } from './shared/pages/NotFoundPage';
import { ToastProvider } from './shared/ui/ToastProvider';

function RoleHomeRedirect() {
  const { user } = useAuth();
  return <Navigate to={getHomeRouteByRole(user?.role)} replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <Routes>
            {/* Public routes */}
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />

            {/* Authenticated routes */}
            <Route element={<ProtectedRoute />}>
              <Route element={<AppLayout />}>
                <Route path="/" element={<RoleHomeRedirect />} />

                <Route element={<RoleRoute allowedRoles={['admin']} />}>
                  <Route path="/admin" element={<AdminDashboardPage />} />
                </Route>

                <Route path="/courses" element={<CoursesPage />} />
                <Route path="/courses/:courseId" element={<CourseDetailPage />} />
                <Route path="/courses/:courseId/quizzes/:quizId" element={<QuizTakePage />} />
                <Route path="/profile" element={<ProfilePage />} />
                <Route path="/403" element={<ForbiddenPage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Route>
            </Route>
          </Routes>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
