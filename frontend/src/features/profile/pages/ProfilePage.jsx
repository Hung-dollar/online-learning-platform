import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  KeyRound,
  User,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import { Badge } from '../../../shared/ui/Badge';
import { ErrorAlert } from '../../../shared/ui/ErrorAlert';
import { Spinner } from '../../../shared/ui/Spinner';
import { useToast } from '../../../shared/ui/toastContext';
import { formatDateTime, getRoleBadgeVariant, getRoleLabel } from '../../../shared/utils/formatters';
import { useAuth } from '../../auth/context/authContext';
import { authService } from '../../auth/services/authService';
import { QuizAttemptReviewModal } from '../../quizzes/components/QuizAttemptReviewModal';
import { quizService } from '../../quizzes/services/quizService';
import { profileService } from '../services/profileService';

function StatBox({ icon: Icon, label, value }) {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-slate-300 bg-white p-4">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-blue-200 bg-blue-50 text-blue-700">
        <Icon className="h-5 w-5" />
      </div>
      <div>
        <p className="text-xs font-medium text-slate-600">{label}</p>
        <p className="text-xl font-semibold text-slate-950">{value}</p>
      </div>

      <QuizAttemptReviewModal
        isOpen={reviewOpen}
        onClose={() => setReviewOpen(false)}
        loading={loadingReview}
        reviewData={reviewData}
      />
    </div>
  );
}

export function ProfilePage() {
  const { user, updateUser } = useAuth();
  const toast = useToast();

  const [dashboard, setDashboard] = useState(null);
  const [loadingDash, setLoadingDash] = useState(true);
  const [dashError, setDashError] = useState(null);

  const [draftFullName, setDraftFullName] = useState(null);
  const fullName = draftFullName ?? user?.full_name ?? '';
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState(null);

  const [reviewOpen, setReviewOpen] = useState(false);
  const [loadingReview, setLoadingReview] = useState(false);
  const [reviewData, setReviewData] = useState(null);

  const openAttemptReview = async (quizId, attemptId) => {
    setLoadingReview(true);
    setReviewOpen(true);
    setReviewData(null);
    try {
      const detail = await quizService.getAttemptDetail(quizId, attemptId);
      setReviewData(detail);
    } catch (err) {
      toast.error(err.message || 'Không thể tải chi tiết lượt làm bài');
      setReviewOpen(false);
    } finally {
      setLoadingReview(false);
    }
  };

  const loadDashboard = useCallback(async () => {
    setDashError(null);
    try {
      const data = await profileService.getDashboard();
      setDashboard(data);
    } catch (err) {
      setDashError(err);
    } finally {
      setLoadingDash(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    profileService
      .getDashboard()
      .then((data) => {
        if (active) setDashboard(data);
      })
      .catch((err) => {
        if (active) setDashError(err);
      })
      .finally(() => {
        if (active) setLoadingDash(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setProfileError(null);
    if (fullName.trim().length < 2) {
      setProfileError('Họ và tên phải có ít nhất 2 ký tự');
      return;
    }
    setSavingProfile(true);
    try {
      const res = await authService.updateProfile({ full_name: fullName.trim() });
      updateUser(res.user);
      setDraftFullName(null);
      toast.success('Đã cập nhật thông tin cá nhân');
    } catch (err) {
      setProfileError(err);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPasswordError(null);
    if (!currentPassword || !newPassword) {
      setPasswordError('Vui lòng nhập đầy đủ mật khẩu hiện tại và mật khẩu mới');
      return;
    }
    if (newPassword.length < 6) {
      setPasswordError('Mật khẩu mới phải có ít nhất 6 ký tự');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('Xác nhận mật khẩu mới không khớp');
      return;
    }
    setChangingPassword(true);
    try {
      await authService.changePassword({
        current_password: currentPassword,
        new_password: newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast.success('Đổi mật khẩu thành công (đã làm mới phiên bảo mật)');
    } catch (err) {
      setPasswordError(err);
    } finally {
      setChangingPassword(false);
    }
  };

  const initials = (user?.full_name || user?.email || 'U')
    .split(/\s+/)
    .filter(Boolean)
    .slice(-2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-300 pb-5">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-blue-700 text-lg font-bold text-white">
            {initials || 'U'}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight text-slate-950">
                {user?.full_name}
              </h1>
              <Badge variant={getRoleBadgeVariant(user?.role)}>
                {getRoleLabel(user?.role)}
              </Badge>
            </div>
            <p className="text-sm text-slate-600">{user?.email}</p>
          </div>
        </div>
      </div>

      {/* Dashboard overview by role */}
      {loadingDash ? (
        <Spinner label="Đang tải tổng quan cá nhân..." />
      ) : dashError ? (
        <ErrorAlert error={dashError} onRetry={loadDashboard} />
      ) : dashboard?.role === 'learner' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatBox icon={BookOpen} label="Khóa học đang học" value={dashboard.stats.enrolled_count} />
            <StatBox icon={Clock} label="Chờ giáo viên duyệt" value={dashboard.stats.pending_count} />
            <StatBox icon={CheckCircle2} label="Khóa hoàn thành 100%" value={dashboard.stats.completed_courses_count} />
            <StatBox
              icon={Award}
              label="Điểm TB kiểm tra"
              value={dashboard.stats.avg_quiz_score !== null ? `${dashboard.stats.avg_quiz_score}%` : '—'}
            />
          </div>

          <section className="space-y-3 rounded-lg border border-slate-300 bg-white p-6">
            <h2 className="text-base font-semibold text-slate-950">
              Khóa học đang tham gia ({dashboard.enrolled_courses.length})
            </h2>
            {dashboard.enrolled_courses.length === 0 ? (
              <p className="text-sm text-slate-600">
                Bạn chưa tham gia khóa học nào.{' '}
                <Link to="/courses" className="font-medium text-blue-700 hover:underline">
                  Khám phá khóa học ngay
                </Link>
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {dashboard.enrolled_courses.map((c) => {
                  const prog = c.progress || { progress_percent: 0, completed_lectures: 0, total_lectures: 0, completed_quizzes: 0, total_quizzes: 0 };
                  const continueUrl = prog.next_lecture_id
                    ? `/courses/${c.id}?tab=lectures&lecture=${prog.next_lecture_id}`
                    : `/courses/${c.id}`;
                  return (
                    <div key={c.id} className="rounded-md border border-slate-300 bg-slate-50/50 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-semibold text-slate-950">{c.title}</h3>
                        <Badge variant={prog.progress_percent === 100 ? 'emerald' : 'blue'}>
                          {prog.progress_percent}%
                        </Badge>
                      </div>
                      <div className="mt-3 h-2 w-full overflow-hidden rounded bg-slate-200">
                        <div
                          className={`h-full transition-all ${prog.progress_percent === 100 ? 'bg-emerald-600' : 'bg-blue-700'}`}
                          style={{ width: `${prog.progress_percent}%` }}
                        />
                      </div>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                        <span>
                          Bài giảng {prog.completed_lectures}/{prog.total_lectures} · Quiz{' '}
                          {prog.completed_quizzes}/{prog.total_quizzes}
                        </span>
                        <Link
                          to={continueUrl}
                          className="inline-flex items-center gap-1 font-medium text-blue-700 hover:text-blue-800"
                        >
                          {prog.next_lecture_id ? 'Học tiếp' : 'Xem lại'}
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {dashboard.pending_courses.length > 0 ? (
            <section className="space-y-3 rounded-lg border border-amber-300 bg-amber-50/40 p-5">
              <h2 className="text-sm font-semibold text-amber-950">
                Yêu cầu vào lớp đang chờ duyệt ({dashboard.pending_courses.length})
              </h2>
              <div className="flex flex-wrap gap-2">
                {dashboard.pending_courses.map((c) => (
                  <Link
                    key={c.id}
                    to={`/courses/${c.id}`}
                    className="rounded-md border border-amber-300 bg-white px-3 py-1.5 text-sm font-medium text-amber-900 hover:bg-amber-100"
                  >
                    {c.title}
                  </Link>
                ))}
              </div>
            </section>
          ) : null}

          <section className="space-y-3 rounded-lg border border-slate-300 bg-white p-6">
            <h2 className="text-base font-semibold text-slate-950">
              Lịch sử làm bài kiểm tra gần đây
            </h2>
            {dashboard.recent_attempts.length === 0 ? (
              <p className="text-sm text-slate-600">Bạn chưa nộp bài kiểm tra nào.</p>
            ) : (
              <div className="overflow-x-auto rounded-md border border-slate-200">
                <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-semibold text-slate-700 uppercase">
                    <tr>
                      <th className="px-4 py-2.5">Bài kiểm tra</th>
                      <th className="px-4 py-2.5">Khóa học</th>
                      <th className="px-4 py-2.5">Điểm</th>
                      <th className="px-4 py-2.5">Thời gian</th>
                      <th className="px-4 py-2.5 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {dashboard.recent_attempts.map((a) => (
                      <tr key={a.attempt_id}>
                        <td className="px-4 py-2.5 font-medium text-slate-950">{a.quiz_title}</td>
                        <td className="px-4 py-2.5 text-slate-700">{a.course_title}</td>
                        <td className="px-4 py-2.5">
                          <Badge variant="emerald">
                            {a.score}/{a.max_score}
                          </Badge>
                        </td>
                        <td className="px-4 py-2.5 text-xs text-slate-600">
                          {formatDateTime(a.submitted_at)}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => openAttemptReview(a.quiz_id, a.attempt_id)}
                            className="text-xs font-medium text-blue-700 hover:underline"
                          >
                            Xem lại
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      ) : dashboard?.role === 'teacher' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatBox icon={BookOpen} label="Khóa phụ trách" value={dashboard.stats.teaching_courses_count} />
            <StatBox icon={Users} label="Tổng học viên" value={dashboard.stats.total_students} />
            <StatBox icon={Clock} label="Yêu cầu chờ duyệt" value={dashboard.stats.pending_requests_count} />
            <StatBox icon={ClipboardCheck} label="Tổng bài kiểm tra" value={dashboard.stats.total_quizzes} />
          </div>

          <section className="space-y-3 rounded-lg border border-slate-300 bg-white p-6">
            <h2 className="text-base font-semibold text-slate-950">
              Khóa học đang giảng dạy ({dashboard.teaching_courses.length})
            </h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {dashboard.teaching_courses.map((c) => (
                <div key={c.id} className="rounded-md border border-slate-300 bg-slate-50/50 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-semibold text-slate-950">{c.title}</h3>
                    {c.pending_count > 0 ? (
                      <Badge variant="amber">{c.pending_count} chờ duyệt</Badge>
                    ) : null}
                  </div>
                  <p className="mt-2 text-xs text-slate-600">
                    {c.student_count} học viên · {c.lecture_count} bài giảng · {c.quiz_count} bài kiểm tra
                  </p>
                  <div className="mt-3 flex flex-wrap gap-3 text-xs">
                    <Link
                      to={`/courses/${c.id}`}
                      className="font-medium text-blue-700 hover:underline"
                    >
                      Quản lý khóa học →
                    </Link>
                    {c.pending_count > 0 ? (
                      <Link
                        to={`/courses/${c.id}?tab=students`}
                        className="font-medium text-amber-800 hover:underline"
                      >
                        Duyệt học viên →
                      </Link>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      ) : dashboard?.role === 'admin' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatBox icon={Users} label="Tổng tài khoản" value={dashboard.stats.total_users} />
            <StatBox icon={BookOpen} label="Tổng khóa học" value={dashboard.stats.total_courses} />
            <StatBox icon={CheckCircle2} label="Lượt ghi danh" value={dashboard.stats.total_enrollments} />
            <StatBox icon={ClipboardCheck} label="Lượt nộp bài thi" value={dashboard.stats.total_attempts} />
          </div>
          <div className="rounded-lg border border-slate-300 bg-white p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-950">Nhật ký gần đây</h2>
              <Link to="/admin" className="text-xs font-medium text-blue-700 hover:underline">
                Mở trang Quản trị →
              </Link>
            </div>
            <ul className="divide-y divide-slate-200 text-sm">
              {dashboard.recent_logs.map((log) => (
                <li key={log.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span>
                    <span className="font-medium text-slate-900">{log.actor_email}</span>{' '}
                    <span className="font-mono text-xs text-blue-800">{log.action}</span>{' '}
                    <span className="text-slate-600">({log.target})</span>
                  </span>
                  <span className="text-xs text-slate-500">{formatDateTime(log.created_at)}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}

      {/* Account forms */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-lg border border-slate-300 bg-white p-6">
          <div className="mb-4 flex items-center gap-2">
            <User className="h-5 w-5 text-blue-700" />
            <h2 className="text-base font-semibold text-slate-950">Thông tin cá nhân</h2>
          </div>
          <ErrorAlert error={profileError} className="mb-4" />
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div>
              <label htmlFor="profileEmail" className="mb-1 block text-sm font-medium text-slate-700">
                Email (không thể thay đổi)
              </label>
              <input
                id="profileEmail"
                type="email"
                disabled
                value={user?.email || ''}
                className="w-full rounded-md border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-600"
              />
            </div>
            <div>
              <label htmlFor="profileFullName" className="mb-1 block text-sm font-medium text-slate-800">
                Họ và tên
              </label>
              <input
                id="profileFullName"
                type="text"
                value={fullName}
                onChange={(e) => setDraftFullName(e.target.value)}
                maxLength={255}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-950 focus:border-blue-700 focus:ring-2 focus:ring-blue-100 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={savingProfile}
              className="rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60"
            >
              {savingProfile ? 'Đang lưu...' : 'Lưu thay đổi'}
            </button>
          </form>
        </section>

        <section className="rounded-lg border border-slate-300 bg-white p-6">
          <div className="mb-4 flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-blue-700" />
            <h2 className="text-base font-semibold text-slate-950">Đổi mật khẩu</h2>
          </div>
          <ErrorAlert error={passwordError} className="mb-4" />
          <form onSubmit={handleChangePassword} className="space-y-4">
            <div>
              <label htmlFor="currPw" className="mb-1 block text-sm font-medium text-slate-800">
                Mật khẩu hiện tại
              </label>
              <input
                id="currPw"
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-950 focus:border-blue-700 focus:ring-2 focus:ring-blue-100 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="newPw" className="mb-1 block text-sm font-medium text-slate-800">
                Mật khẩu mới (tối thiểu 6 ký tự)
              </label>
              <input
                id="newPw"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-950 focus:border-blue-700 focus:ring-2 focus:ring-blue-100 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="confirmPw" className="mb-1 block text-sm font-medium text-slate-800">
                Xác nhận mật khẩu mới
              </label>
              <input
                id="confirmPw"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-950 focus:border-blue-700 focus:ring-2 focus:ring-blue-100 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={changingPassword}
              className="rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60"
            >
              {changingPassword ? 'Đang cập nhật...' : 'Đổi mật khẩu'}
            </button>
          </form>
        </section>
      </div>

      <QuizAttemptReviewModal
        isOpen={reviewOpen}
        onClose={() => setReviewOpen(false)}
        loading={loadingReview}
        reviewData={reviewData}
      />
    </div>
  );
}
