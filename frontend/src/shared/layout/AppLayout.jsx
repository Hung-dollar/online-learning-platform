import {
  BookOpen,
  GraduationCap,
  LogOut,
  RotateCcw,
  ShieldCheck,
  UserCircle,
} from 'lucide-react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';

import { useAuth } from '../../features/auth/context/authContext';
import { resetMockStore } from '../../mocks/mockStore';
import { getApiModeInfo, IS_ANY_MOCK } from '../config/env';
import { Badge } from '../ui/Badge';
import { useToast } from '../ui/toastContext';
import { getRoleBadgeVariant, getRoleLabel } from '../utils/formatters';

export function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const apiMode = getApiModeInfo();

  const handleLogout = async () => {
    await logout();
    toast.info('Đã đăng xuất khỏi hệ thống');
    navigate('/login', { replace: true });
  };

  const handleResetMock = () => {
    resetMockStore();
    toast.success('Đã khôi phục dữ liệu mẫu mặc định');
    window.location.reload();
  };

  const navItems = [
    ...(user?.role === 'admin'
      ? [
          {
            to: '/admin',
            label: 'Quản trị hệ thống',
            icon: ShieldCheck,
          },
        ]
      : []),
    {
      to: '/courses',
      label: user?.role === 'teacher' ? 'Khóa học giảng dạy' : 'Khóa học',
      icon: BookOpen,
    },
    {
      to: '/profile',
      label: 'Trang cá nhân',
      icon: UserCircle,
    },
  ];

  return (
    <div className="min-h-screen bg-white text-slate-950">
      <header className="sticky top-0 z-30 border-b border-slate-300 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex h-15 w-full max-w-[1600px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-6">
            <NavLink to="/" className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded bg-blue-700 text-white">
                <GraduationCap className="h-4 w-4" />
              </div>
              <div className="leading-tight">
                <span className="block text-sm font-bold tracking-tight text-slate-950">
                  EduPlatform
                </span>
                <span className="hidden text-[11px] font-medium text-slate-600 sm:block">
                  IT4409
                </span>
              </div>
            </NavLink>

            <nav aria-label="Điều hướng chính" className="hidden items-center gap-1 md:flex">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) =>
                      `inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                        isActive
                          ? 'bg-blue-50 text-blue-800 ring-1 ring-blue-300 ring-inset'
                          : 'text-slate-700 hover:bg-slate-100 hover:text-slate-950'
                      }`
                    }
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </NavLink>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden items-center gap-2 sm:flex" title={apiMode.description}>
              <Badge variant={apiMode.tone}>{apiMode.label}</Badge>
              {IS_ANY_MOCK ? (
                <button
                  type="button"
                  onClick={handleResetMock}
                  className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-blue-400 hover:bg-blue-50 hover:text-blue-800"
                  title="Đặt lại dữ liệu giả lập về trạng thái ban đầu"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset Mock
                </button>
              ) : null}
            </div>

            {user ? (
              <div className="flex items-center gap-3 border-l border-slate-300 pl-3">
                <NavLink to="/profile" className="hidden text-right transition-opacity hover:opacity-80 sm:block">
                  <p className="text-sm font-semibold text-slate-950">{user.full_name}</p>
                  <p className="text-xs text-slate-600">{user.email}</p>
                </NavLink>
                <Badge variant={getRoleBadgeVariant(user.role)}>
                  {getRoleLabel(user.role)}
                </Badge>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-800 transition-colors hover:border-rose-400 hover:bg-rose-50 hover:text-rose-800"
                >
                  <LogOut className="h-4 w-4" />
                  <span className="hidden sm:inline">Đăng xuất</span>
                </button>
              </div>
            ) : null}
          </div>
        </div>

        {/* Mobile navigation */}
        <nav
          aria-label="Điều hướng di động"
          className="flex items-center gap-1 border-t border-slate-200 px-4 py-2 md:hidden"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    isActive
                      ? 'bg-blue-50 text-blue-800 ring-1 ring-blue-300 ring-inset'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`
                }
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </NavLink>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto w-full max-w-[1600px] px-4 py-6 sm:px-6 lg:px-8">
        <Outlet />
      </main>
    </div>
  );
}
