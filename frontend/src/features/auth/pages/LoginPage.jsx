import { GraduationCap, LogIn } from 'lucide-react';
import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';

import { getApiModeInfo, USE_MOCK_AUTH } from '../../../shared/config/env';
import { Badge } from '../../../shared/ui/Badge';
import { ErrorAlert } from '../../../shared/ui/ErrorAlert';
import { Spinner } from '../../../shared/ui/Spinner';
import { useToast } from '../../../shared/ui/toastContext';
import { getHomeRouteByRole, useAuth } from '../context/authContext';

const DEMO_ACCOUNTS = [
  { label: 'Admin', email: 'admin@hust.edu.vn', role: 'Quản trị viên' },
  { label: 'Teacher 1', email: 'teacher1@hust.edu.vn', role: 'Giảng viên' },
  { label: 'Learner 1', email: 'learner1@hust.edu.vn', role: 'Học viên' },
];

export function LoginPage() {
  const { user, loading, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const apiMode = getApiModeInfo();

  const [email, setEmail] = useState(location.state?.email || '');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <Spinner size="lg" label="Đang kiểm tra phiên đăng nhập..." />
      </div>
    );
  }

  if (user) {
    return <Navigate to={getHomeRouteByRole(user.role)} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (!email.trim() || !password) {
      setError('Vui lòng nhập đầy đủ email và mật khẩu');
      return;
    }

    setSubmitting(true);
    try {
      const loggedUser = await login({ email: email.trim(), password });
      toast.success(`Chào mừng ${loggedUser.full_name}!`);
      const target = location.state?.from?.pathname || getHomeRouteByRole(loggedUser.role);
      navigate(target, { replace: true });
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoFill = async (demoEmail) => {
    setEmail(demoEmail);
    setPassword('123456');
    setError(null);
    setSubmitting(true);
    try {
      const loggedUser = await login({ email: demoEmail, password: '123456' });
      toast.success(`Đăng nhập nhanh với ${loggedUser.full_name}`);
      navigate(getHomeRouteByRole(loggedUser.role), { replace: true });
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-white px-4 py-12">
      <div className="mx-auto w-full max-w-md">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-md bg-blue-700 text-white">
            <GraduationCap className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-950">
            Đăng nhập EduPlatform
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Hệ thống học tập trực tuyến IT4409
          </p>
          <div className="mt-3 flex justify-center">
            <Badge variant={apiMode.tone}>Chế độ: {apiMode.label}</Badge>
          </div>
        </div>

        <div className="rounded-lg border border-slate-300 bg-white p-6 sm:p-8">
          <ErrorAlert error={error} className="mb-5" />

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="email" className="mb-1.5 block text-sm font-medium text-slate-800">
                Email
              </label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@hust.edu.vn"
                className="w-full rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-950 placeholder:text-slate-400 outline-none transition-colors focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <div>
              <label htmlFor="password" className="mb-1.5 block text-sm font-medium text-slate-800">
                Mật khẩu
              </label>
              <input
                id="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-950 placeholder:text-slate-400 outline-none transition-colors focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-md bg-blue-700 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <LogIn className="h-4 w-4" />
              {submitting ? 'Đang đăng nhập...' : 'Đăng nhập'}
            </button>
          </form>

          {USE_MOCK_AUTH ? (
            <div className="mt-6 border-t border-slate-200 pt-5">
              <p className="mb-2.5 text-xs font-semibold tracking-wide text-slate-600 uppercase">
                Đăng nhập nhanh (Mật khẩu: 123456)
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    disabled={submitting}
                    onClick={() => handleDemoFill(acc.email)}
                    className="rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-left transition-colors hover:border-blue-500 hover:bg-blue-50"
                  >
                    <span className="block text-xs font-semibold text-slate-950">{acc.label}</span>
                    <span className="block truncate text-[11px] text-slate-600">{acc.role}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <p className="mt-6 text-center text-sm text-slate-700">
            Chưa có tài khoản?{' '}
            <Link to="/register" className="font-semibold text-blue-700 hover:text-blue-800">
              Đăng ký học viên
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
