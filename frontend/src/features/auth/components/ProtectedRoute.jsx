import { Navigate, Outlet, useLocation } from 'react-router-dom';

import { Spinner } from '../../../shared/ui/Spinner';
import { useAuth } from '../context/authContext';

export function ProtectedRoute() {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <Spinner size="lg" label="Đang khôi phục phiên đăng nhập..." />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <Outlet />;
}
