import {
  BookOpen,
  BookPlus,
  History,
  LayoutDashboard,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';

import { ErrorAlert } from '../../../shared/ui/ErrorAlert';
import { Spinner } from '../../../shared/ui/Spinner';
import { Tabs } from '../../../shared/ui/Tabs';
import { courseService } from '../../courses/services/courseService';
import { AdminCourseForm } from '../components/AdminCourseForm';
import { AdminCoursesPanel } from '../components/AdminCoursesPanel';
import { AdminLogsPanel } from '../components/AdminLogsPanel';
import { AdminOverviewPanel } from '../components/AdminOverviewPanel';
import { AdminUsersPanel } from '../components/AdminUsersPanel';
import { adminService } from '../services/adminService';

const TABS = [
  { id: 'overview', label: 'Tổng quan', icon: LayoutDashboard },
  { id: 'courses', label: 'Quản lý khóa học', icon: BookOpen },
  { id: 'create-course', label: 'Tạo khóa học mới', icon: BookPlus },
  { id: 'users', label: 'Quản lý tài khoản & Quyền', icon: Users },
  { id: 'logs', label: 'Nhật ký hệ thống', icon: History },
];

const PAGE_LIMIT = 15;

export function AdminDashboardPage() {
  const [activeTab, setActiveTab] = useState('overview');
  const [overview, setOverview] = useState(null);
  const [allUsers, setAllUsers] = useState([]);
  const [pagedUsers, setPagedUsers] = useState([]);
  const [usersPagination, setUsersPagination] = useState(null);
  const [usersSearch, setUsersSearch] = useState('');
  const [debouncedUsersQuery, setDebouncedUsersQuery] = useState('');
  const [usersPage, setUsersPage] = useState(1);

  const [courses, setCourses] = useState([]);
  const [usersUnsupported, setUsersUnsupported] = useState(false);

  const [logs, setLogs] = useState([]);
  const [logsPagination, setLogsPagination] = useState(null);
  const [logsSearch, setLogsSearch] = useState('');
  const [debouncedLogsQuery, setDebouncedLogsQuery] = useState('');
  const [logsPage, setLogsPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [refreshingLogs, setRefreshingLogs] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    const id = setTimeout(() => {
      setDebouncedUsersQuery(usersSearch.trim());
      setUsersPage(1);
    }, 250);
    return () => clearTimeout(id);
  }, [usersSearch]);

  useEffect(() => {
    const id = setTimeout(() => {
      setDebouncedLogsQuery(logsSearch.trim());
      setLogsPage(1);
    }, 250);
    return () => clearTimeout(id);
  }, [logsSearch]);

  const loadCoreData = useCallback(async () => {
    setError(null);
    try {
      const [overviewRes, allUsersRes, coursesRes] = await Promise.all([
        adminService.getOverview(),
        adminService.listUsers(),
        courseService.getCourses(),
      ]);
      setOverview(overviewRes);
      setAllUsers(allUsersRes.users || []);
      setUsersUnsupported(Boolean(allUsersRes.unsupported));
      setCourses(coursesRes.courses || []);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadUsersPage = useCallback(async () => {
    try {
      const res = await adminService.listUsers({
        q: debouncedUsersQuery,
        page: usersPage,
        limit: PAGE_LIMIT,
      });
      setPagedUsers(res.users || []);
      setUsersPagination(res.pagination || null);
      setUsersUnsupported(Boolean(res.unsupported));
    } catch (err) {
      setError(err);
    }
  }, [debouncedUsersQuery, usersPage]);

  const loadLogsPage = useCallback(async () => {
    setRefreshingLogs(true);
    try {
      const res = await adminService.getAuditLogs({
        q: debouncedLogsQuery,
        page: logsPage,
        limit: PAGE_LIMIT,
      });
      setLogs(res.logs || []);
      setLogsPagination(res.pagination || null);
    } catch (err) {
      setError(err);
    } finally {
      setRefreshingLogs(false);
    }
  }, [debouncedLogsQuery, logsPage]);

  const reloadAll = useCallback(async () => {
    await Promise.all([loadCoreData(), loadUsersPage(), loadLogsPage()]);
  }, [loadCoreData, loadUsersPage, loadLogsPage]);

  useEffect(() => {
    let active = true;
    Promise.all([
      adminService.getOverview(),
      adminService.listUsers(),
      courseService.getCourses(),
    ])
      .then(([overviewRes, allUsersRes, coursesRes]) => {
        if (!active) return;
        setOverview(overviewRes);
        setAllUsers(allUsersRes.users || []);
        setUsersUnsupported(Boolean(allUsersRes.unsupported));
        setCourses(coursesRes.courses || []);
        setError(null);
      })
      .catch((err) => {
        if (active) setError(err);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    adminService
      .listUsers({
        q: debouncedUsersQuery,
        page: usersPage,
        limit: PAGE_LIMIT,
      })
      .then((res) => {
        if (!active) return;
        setPagedUsers(res.users || []);
        setUsersPagination(res.pagination || null);
        setUsersUnsupported(Boolean(res.unsupported));
      })
      .catch((err) => {
        if (active) setError(err);
      });
    return () => {
      active = false;
    };
  }, [debouncedUsersQuery, usersPage]);

  useEffect(() => {
    let active = true;
    adminService
      .getAuditLogs({
        q: debouncedLogsQuery,
        page: logsPage,
        limit: PAGE_LIMIT,
      })
      .then((res) => {
        if (!active) return;
        setLogs(res.logs || []);
        setLogsPagination(res.pagination || null);
      })
      .catch((err) => {
        if (active) setError(err);
      })
      .finally(() => {
        if (active) setRefreshingLogs(false);
      });
    return () => {
      active = false;
    };
  }, [debouncedLogsQuery, logsPage]);

  if (loading) {
    return <Spinner size="lg" label="Đang tải bảng điều khiển Admin..." />;
  }

  const teacherCount = allUsers.filter((u) => u.role === 'teacher').length;
  const learnerCount = allUsers.filter((u) => u.role === 'learner').length;
  const totalLogsCount = logsPagination?.total ?? logs.length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-300 pb-5 sm:flex-row sm:items-end">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-blue-700 uppercase">
            <ShieldCheck className="h-4 w-4" />
            Quản trị viên
          </div>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">
            Dashboard Quản trị EduPlatform
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Giám sát toàn hệ thống, quản lý khóa học, kiểm duyệt thảo luận và phòng học trực tuyến.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-3 text-center">
          <div className="rounded-md border border-slate-300 bg-slate-50 px-4 py-2.5">
            <p className="text-lg font-semibold text-slate-950">
              {usersUnsupported ? '—' : teacherCount}
            </p>
            <p className="text-xs font-medium text-slate-600">Giảng viên</p>
          </div>
          <div className="rounded-md border border-slate-300 bg-slate-50 px-4 py-2.5">
            <p className="text-lg font-semibold text-slate-950">
              {usersUnsupported ? '—' : learnerCount}
            </p>
            <p className="text-xs font-medium text-slate-600">Học viên</p>
          </div>
          <div className="rounded-md border border-slate-300 bg-slate-50 px-4 py-2.5">
            <p className="text-lg font-semibold text-slate-950">{totalLogsCount}</p>
            <p className="text-xs font-medium text-slate-600">Audit logs</p>
          </div>
        </div>
      </div>

      <ErrorAlert error={error} onRetry={reloadAll} />

      <Tabs
        tabs={TABS}
        activeTab={activeTab}
        onChange={setActiveTab}
        ariaLabel="Các mục quản trị hệ thống"
      />

      <div role="tabpanel" aria-labelledby={`tab-${activeTab}`} tabIndex={0}>
        {activeTab === 'overview' ? (
          <AdminOverviewPanel
            overview={overview}
            onChanged={reloadAll}
            onNavigateTab={setActiveTab}
          />
        ) : null}

        {activeTab === 'create-course' ? (
          <AdminCourseForm
            users={allUsers}
            usersUnsupported={usersUnsupported}
            onCourseCreated={reloadAll}
          />
        ) : null}

        {activeTab === 'courses' ? (
          <AdminCoursesPanel courses={courses} users={allUsers} onChanged={reloadAll} />
        ) : null}

        {activeTab === 'users' ? (
          <AdminUsersPanel
            users={pagedUsers}
            usersUnsupported={usersUnsupported}
            onRoleUpdated={reloadAll}
            searchTerm={usersSearch}
            onSearchChange={setUsersSearch}
            pagination={usersPagination}
            onPageChange={setUsersPage}
          />
        ) : null}

        {activeTab === 'logs' ? (
          <AdminLogsPanel
            logs={logs}
            onRefresh={loadLogsPage}
            refreshing={refreshingLogs}
            searchTerm={logsSearch}
            onSearchChange={setLogsSearch}
            pagination={logsPagination}
            onPageChange={setLogsPage}
          />
        ) : null}
      </div>
    </div>
  );
}
