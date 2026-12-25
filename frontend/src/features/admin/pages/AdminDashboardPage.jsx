import { BookOpen, BookPlus, History, ShieldCheck, Users } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';

import { ErrorAlert } from '../../../shared/ui/ErrorAlert';
import { Spinner } from '../../../shared/ui/Spinner';
import { Tabs } from '../../../shared/ui/Tabs';
import { courseService } from '../../courses/services/courseService';
import { AdminCourseForm } from '../components/AdminCourseForm';
import { AdminCoursesPanel } from '../components/AdminCoursesPanel';
import { AdminLogsPanel } from '../components/AdminLogsPanel';
import { AdminUsersPanel } from '../components/AdminUsersPanel';
import { adminService } from '../services/adminService';

const TABS = [
  { id: 'create-course', label: 'Tạo khóa học mới', icon: BookPlus },
  { id: 'courses', label: 'Quản lý khóa học', icon: BookOpen },
  { id: 'users', label: 'Quản lý tài khoản & Quyền', icon: Users },
  { id: 'logs', label: 'Nhật ký hệ thống', icon: History },
];

export function AdminDashboardPage() {
  const [activeTab, setActiveTab] = useState('create-course');
  const [users, setUsers] = useState([]);
  const [courses, setCourses] = useState([]);
  const [usersUnsupported, setUsersUnsupported] = useState(false);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshingLogs, setRefreshingLogs] = useState(false);
  const [error, setError] = useState(null);

  const loadData = useCallback(async () => {
    setError(null);
    try {
      const [usersRes, logsRes, coursesRes] = await Promise.all([
        adminService.listUsers(),
        adminService.getAuditLogs(),
        courseService.getCourses(),
      ]);
      setUsers(usersRes.users || []);
      setUsersUnsupported(Boolean(usersRes.unsupported));
      setLogs(logsRes.logs || []);
      setCourses(coursesRes.courses || []);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      adminService.listUsers(),
      adminService.getAuditLogs(),
      courseService.getCourses(),
    ])
      .then(([usersRes, logsRes, coursesRes]) => {
        if (!active) return;
        setUsers(usersRes.users || []);
        setUsersUnsupported(Boolean(usersRes.unsupported));
        setLogs(logsRes.logs || []);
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

  const refreshLogs = async () => {
    setRefreshingLogs(true);
    try {
      const res = await adminService.getAuditLogs();
      setLogs(res.logs || []);
    } catch (err) {
      setError(err);
    } finally {
      setRefreshingLogs(false);
    }
  };

  if (loading) {
    return <Spinner size="lg" label="Đang tải bảng điều khiển Admin..." />;
  }

  const teacherCount = users.filter((u) => u.role === 'teacher').length;
  const learnerCount = users.filter((u) => u.role === 'learner').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-300 pb-5 sm:flex-row sm:items-end">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-blue-700 uppercase">
            <ShieldCheck className="h-4 w-4" />
            Quản trị viên
          </div>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">
            Quản trị Hệ thống EduPlatform
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Tạo khóa học mới, phân công giảng viên và theo dõi nhật ký hệ thống.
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
            <p className="text-lg font-semibold text-slate-950">{logs.length}</p>
            <p className="text-xs font-medium text-slate-600">Audit logs</p>
          </div>
        </div>
      </div>

      <ErrorAlert error={error} onRetry={loadData} />

      <Tabs
        tabs={TABS}
        activeTab={activeTab}
        onChange={setActiveTab}
        ariaLabel="Các mục quản trị hệ thống"
      />

      <div role="tabpanel" aria-labelledby={`tab-${activeTab}`} tabIndex={0}>
        {activeTab === 'create-course' ? (
          <AdminCourseForm
            users={users}
            usersUnsupported={usersUnsupported}
            onCourseCreated={loadData}
          />
        ) : null}

        {activeTab === 'courses' ? (
          <AdminCoursesPanel courses={courses} users={users} onChanged={loadData} />
        ) : null}

        {activeTab === 'users' ? (
          <AdminUsersPanel
            users={users}
            usersUnsupported={usersUnsupported}
            onRoleUpdated={loadData}
          />
        ) : null}

        {activeTab === 'logs' ? (
          <AdminLogsPanel logs={logs} onRefresh={refreshLogs} refreshing={refreshingLogs} />
        ) : null}
      </div>
    </div>
  );
}
