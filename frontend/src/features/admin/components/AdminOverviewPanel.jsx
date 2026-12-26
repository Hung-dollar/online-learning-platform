import {
  ArrowRight,
  BookOpen,
  ClipboardCheck,
  Clock,
  ExternalLink,
  FileText,
  History,
  MessageSquare,
  Pin,
  Trash2,
  UserCheck,
  Users,
  Video,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';

import { Badge } from '../../../shared/ui/Badge';
import { Modal } from '../../../shared/ui/Modal';
import { useToast } from '../../../shared/ui/toastContext';
import { formatDateTime } from '../../../shared/utils/formatters';
import { discussionService } from '../../discussions/services/discussionService';

function KpiCard({ icon: Icon, label, value, sub, tone = 'blue' }) {
  const toneStyles = {
    blue: 'border-blue-200 bg-blue-50 text-blue-700',
    emerald: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    amber: 'border-amber-200 bg-amber-50 text-amber-700',
    rose: 'border-rose-200 bg-rose-50 text-rose-700',
  };

  return (
    <div className="rounded-lg border border-slate-300 bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-600">{label}</p>
          <p className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">{value}</p>
          {sub ? <p className="mt-1 truncate text-xs text-slate-500">{sub}</p> : null}
        </div>
        <div
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md border ${
            toneStyles[tone] || toneStyles.blue
          }`}
        >
          <Icon className="h-4 w-4" />
        </div>
      </div>
    </div>
  );
}

export function AdminOverviewPanel({
  overview,
  onChanged,
  onNavigateTab,
}) {
  const toast = useToast();
  const [busyTopicId, setBusyTopicId] = useState(null);
  const [deletingTopic, setDeletingTopic] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const stats = overview?.stats || {};
  const coursesOverview = overview?.courses_overview || [];
  const recentDiscussions = overview?.recent_discussions || [];
  const recentVideoSessions = overview?.recent_video_sessions || [];
  const recentLogs = overview?.recent_logs || [];

  const totalUsers = stats.total_users || 0;
  const adminPct = totalUsers ? Math.round(((stats.admin_count || 0) / totalUsers) * 100) : 0;
  const teacherPct = totalUsers ? Math.round(((stats.teacher_count || 0) / totalUsers) * 100) : 0;
  const learnerPct = totalUsers ? Math.max(0, 100 - adminPct - teacherPct) : 0;

  const handleTogglePin = async (disc) => {
    setBusyTopicId(disc.id);
    try {
      await discussionService.pinDiscussion(disc.id, !disc.is_pinned);
      toast.success(disc.is_pinned ? 'Đã bỏ ghim chủ đề' : 'Đã ghim chủ đề thảo luận');
      await onChanged?.();
    } catch (err) {
      toast.error(err?.message || 'Không thể cập nhật trạng thái ghim');
    } finally {
      setBusyTopicId(null);
    }
  };

  const handleConfirmDeleteTopic = async () => {
    if (!deletingTopic) return;
    setDeleting(true);
    try {
      await discussionService.deleteDiscussion(deletingTopic.id);
      toast.success(`Đã xóa chủ đề "${deletingTopic.title}"`);
      setDeletingTopic(null);
      await onChanged?.();
    } catch (err) {
      toast.error(err?.message || 'Không thể xóa chủ đề thảo luận');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          icon={Users}
          label="Tổng tài khoản"
          value={stats.total_users ?? 0}
          sub={`${stats.admin_count ?? 0} QTV · ${stats.teacher_count ?? 0} GV · ${stats.learner_count ?? 0} HV`}
          tone="blue"
        />
        <KpiCard
          icon={BookOpen}
          label="Khóa học đang mở"
          value={stats.total_courses ?? 0}
          sub={`${stats.total_lectures ?? 0} bài giảng · ${stats.total_materials ?? 0} slide PDF`}
          tone="emerald"
        />
        <KpiCard
          icon={UserCheck}
          label="Lượt ghi danh"
          value={stats.total_enrollments ?? 0}
          sub={
            (stats.pending_requests ?? 0) > 0
              ? `${stats.pending_requests} yêu cầu đang chờ duyệt`
              : 'Không có yêu cầu tồn đọng'
          }
          tone={(stats.pending_requests ?? 0) > 0 ? 'amber' : 'emerald'}
        />
        <KpiCard
          icon={ClipboardCheck}
          label="Bài kiểm tra & Nộp bài"
          value={stats.total_attempts ?? 0}
          sub={`Trên tổng số ${stats.total_quizzes ?? 0} bài kiểm tra`}
          tone="blue"
        />
        <KpiCard
          icon={MessageSquare}
          label="Chủ đề thảo luận"
          value={stats.total_discussions ?? 0}
          sub={`${stats.total_replies ?? 0} câu trả lời trong diễn đàn`}
          tone="blue"
        />
        <KpiCard
          icon={Video}
          label="Buổi học Video trực tuyến"
          value={stats.total_video_sessions ?? 0}
          sub={
            (stats.active_video_sessions ?? 0) > 0
              ? `${stats.active_video_sessions} phòng đang diễn ra`
              : 'Chưa có phòng đang mở'
          }
          tone={(stats.active_video_sessions ?? 0) > 0 ? 'emerald' : 'amber'}
        />
        <KpiCard
          icon={FileText}
          label="Học liệu & Slide PDF"
          value={(stats.total_lectures ?? 0) + (stats.total_materials ?? 0)}
          sub={`${stats.total_lectures ?? 0} bài học · ${stats.total_materials ?? 0} tài liệu`}
          tone="emerald"
        />
        <KpiCard
          icon={Clock}
          label="Yêu cầu chờ duyệt"
          value={stats.pending_requests ?? 0}
          sub="Admin có thể duyệt trực tiếp ở từng khóa"
          tone={(stats.pending_requests ?? 0) > 0 ? 'rose' : 'blue'}
        />
      </div>

      {/* Role distribution bar */}
      <section className="rounded-lg border border-slate-300 bg-white p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-950">Phân bổ vai trò người dùng</h2>
            <p className="text-xs text-slate-600">
              Tỷ lệ Quản trị viên, Giảng viên và Học viên trên toàn hệ thống
            </p>
          </div>
          {onNavigateTab ? (
            <button
              type="button"
              onClick={() => onNavigateTab('users')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline"
            >
              Quản lý tài khoản <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
        <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100">
          {adminPct > 0 ? (
            <div
              className="bg-rose-600 transition-all"
              style={{ width: `${adminPct}%` }}
              title={`Quản trị viên: ${stats.admin_count ?? 0} (${adminPct}%)`}
            />
          ) : null}
          {teacherPct > 0 ? (
            <div
              className="bg-blue-600 transition-all"
              style={{ width: `${teacherPct}%` }}
              title={`Giảng viên: ${stats.teacher_count ?? 0} (${teacherPct}%)`}
            />
          ) : null}
          {learnerPct > 0 ? (
            <div
              className="bg-emerald-600 transition-all"
              style={{ width: `${learnerPct}%` }}
              title={`Học viên: ${stats.learner_count ?? 0} (${learnerPct}%)`}
            />
          ) : null}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-5 text-xs text-slate-700">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-600" />
            Quản trị viên: <strong>{stats.admin_count ?? 0}</strong> ({adminPct}%)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-blue-600" />
            Giảng viên: <strong>{stats.teacher_count ?? 0}</strong> ({teacherPct}%)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
            Học viên: <strong>{stats.learner_count ?? 0}</strong> ({learnerPct}%)
          </span>
        </div>
      </section>

      {/* Course activity & quick-access to Discussions / Video Classroom */}
      <section className="rounded-lg border border-slate-300 bg-white p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-950">
              Hoạt động các khóa học ({coursesOverview.length})
            </h2>
            <p className="text-xs text-slate-600">
              Truy cập nhanh để giám sát thảo luận, vào phòng học trực tuyến hoặc duyệt học viên
            </p>
          </div>
          {onNavigateTab ? (
            <button
              type="button"
              onClick={() => onNavigateTab('create-course')}
              className="rounded-md bg-blue-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-800"
            >
              + Tạo khóa học mới
            </button>
          ) : null}
        </div>

        {coursesOverview.length === 0 ? (
          <p className="rounded-md border border-dashed border-slate-300 p-6 text-center text-sm text-slate-600">
            Chưa có khóa học nào trong hệ thống.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-md border border-slate-300">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-700 uppercase">
                <tr>
                  <th className="px-4 py-3">Khóa học</th>
                  <th className="px-4 py-3">Giảng viên</th>
                  <th className="px-4 py-3">Học viên</th>
                  <th className="px-4 py-3">Nội dung</th>
                  <th className="px-4 py-3">Thảo luận &amp; Video</th>
                  <th className="px-4 py-3 text-right">Truy cập nhanh</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {coursesOverview.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <Link
                        to={`/courses/${c.id}`}
                        className="font-medium text-slate-950 hover:text-blue-700"
                      >
                        {c.title}
                      </Link>
                      <span className="ml-1.5 font-mono text-xs text-slate-500">#{c.id}</span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      {(c.teachers || []).length > 0
                        ? c.teachers.map((t) => t.full_name).join(', ')
                        : 'Chưa phân công'}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <span className="font-medium text-slate-900">{c.student_count}</span>
                      {c.pending_count > 0 ? (
                        <Link
                          to={`/courses/${c.id}?tab=students`}
                          className="ml-1.5 inline-flex"
                        >
                          <Badge variant="amber">{c.pending_count} chờ duyệt</Badge>
                        </Link>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {c.lecture_count} bài · {c.quiz_count} quiz
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span>{c.discussion_count} chủ đề</span>
                        <span>·</span>
                        <span>{c.total_video_sessions} buổi</span>
                        {c.active_video_sessions > 0 ? (
                          <Badge variant="emerald">Đang live</Badge>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        <Link
                          to={`/courses/${c.id}?tab=discussions`}
                          className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:border-blue-400 hover:bg-blue-50 hover:text-blue-800"
                        >
                          <MessageSquare className="h-3.5 w-3.5" /> Thảo luận
                        </Link>
                        <Link
                          to={`/courses/${c.id}?tab=video`}
                          className="inline-flex items-center gap-1 rounded border border-blue-300 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-800 hover:bg-blue-100"
                        >
                          <Video className="h-3.5 w-3.5" /> Phòng Video
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Two-column lower section: Global Discussions Moderation + Video/Logs */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-lg border border-slate-300 bg-white p-5 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-blue-700" />
              <h2 className="text-base font-semibold text-slate-950">
                Kiểm duyệt thảo luận mới nhất
              </h2>
            </div>
            <span className="text-xs text-slate-500">
              {recentDiscussions.length} chủ đề gần nhất
            </span>
          </div>

          {recentDiscussions.length === 0 ? (
            <p className="rounded-md border border-dashed border-slate-300 p-6 text-center text-sm text-slate-600">
              Chưa có chủ đề thảo luận nào trên hệ thống.
            </p>
          ) : (
            <ul className="divide-y divide-slate-200">
              {recentDiscussions.map((disc) => (
                <li key={disc.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {disc.is_pinned ? (
                          <Badge variant="amber">
                            <Pin className="h-3 w-3" /> Ghim
                          </Badge>
                        ) : null}
                        <Link
                          to={`/courses/${disc.course_id}?tab=discussions`}
                          className="truncate text-sm font-semibold text-slate-950 hover:text-blue-700"
                        >
                          {disc.title}
                        </Link>
                      </div>
                      <p className="mt-0.5 line-clamp-1 text-xs text-slate-600">{disc.content}</p>
                      <p className="mt-1 text-[11px] text-slate-500">
                        <span className="font-medium text-slate-700">{disc.course_title}</span> ·{' '}
                        {disc.author?.full_name} · {disc.reply_count} trả lời ·{' '}
                        {formatDateTime(disc.created_at)}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        disabled={busyTopicId === disc.id}
                        onClick={() => handleTogglePin(disc)}
                        title={disc.is_pinned ? 'Bỏ ghim chủ đề' : 'Ghim chủ đề'}
                        className="rounded border border-slate-300 bg-white p-1.5 text-slate-600 hover:border-amber-400 hover:bg-amber-50 hover:text-amber-800 disabled:opacity-50"
                      >
                        <Pin className="h-3.5 w-3.5" />
                      </button>
                      <Link
                        to={`/courses/${disc.course_id}?tab=discussions`}
                        title="Mở diễn đàn khóa học"
                        className="rounded border border-slate-300 bg-white p-1.5 text-slate-600 hover:border-blue-400 hover:bg-blue-50 hover:text-blue-700"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => setDeletingTopic(disc)}
                        title="Xóa chủ đề"
                        className="rounded border border-rose-200 bg-white p-1.5 text-rose-700 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="space-y-6 lg:col-span-5">
          <section className="rounded-lg border border-slate-300 bg-white p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Video className="h-4 w-4 text-blue-700" />
                <h2 className="text-base font-semibold text-slate-950">Phòng học trực tuyến</h2>
              </div>
              <Badge variant={(stats.active_video_sessions ?? 0) > 0 ? 'emerald' : 'slate'}>
                {stats.active_video_sessions ?? 0} đang mở
              </Badge>
            </div>
            {recentVideoSessions.length === 0 ? (
              <p className="text-sm text-slate-600">
                Chưa có buổi học video nào được ghi nhận. Bạn có thể bấm &ldquo;Phòng Video&rdquo; ở
                bảng khóa học để mở hoặc kiểm tra phòng trực tuyến.
              </p>
            ) : (
              <ul className="divide-y divide-slate-200">
                {recentVideoSessions.map((vs) => (
                  <li key={vs.id} className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-950">
                        {vs.course_title}
                      </p>
                      <p className="text-xs text-slate-600">
                        {vs.started_by?.full_name} · {formatDateTime(vs.started_at)}
                        {vs.duration_minutes ? ` · ${vs.duration_minutes} phút` : ''}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <Badge variant={vs.is_active ? 'emerald' : 'slate'}>
                        {vs.is_active ? 'Live' : 'Kết thúc'}
                      </Badge>
                      <Link
                        to={`/courses/${vs.course_id}?tab=video`}
                        className="rounded border border-blue-300 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-800 hover:bg-blue-100"
                      >
                        Vào phòng
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-lg border border-slate-300 bg-white p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-blue-700" />
                <h2 className="text-base font-semibold text-slate-950">Nhật ký hệ thống gần đây</h2>
              </div>
              {onNavigateTab ? (
                <button
                  type="button"
                  onClick={() => onNavigateTab('logs')}
                  className="text-xs font-medium text-blue-700 hover:underline"
                >
                  Xem tất cả →
                </button>
              ) : null}
            </div>
            {recentLogs.length === 0 ? (
              <p className="text-sm text-slate-600">Chưa có bản ghi nhật ký nào.</p>
            ) : (
              <ul className="divide-y divide-slate-200 text-xs">
                {recentLogs.map((log) => (
                  <li key={log.id} className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <span className="font-medium text-slate-900">{log.actor_email}</span>{' '}
                      <span className="font-mono text-blue-800">{log.action}</span>{' '}
                      <span className="text-slate-600">({log.target})</span>
                    </div>
                    <span className="shrink-0 text-slate-500">{formatDateTime(log.created_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      <Modal
        isOpen={Boolean(deletingTopic)}
        onClose={() => setDeletingTopic(null)}
        title="Xác nhận xóa chủ đề thảo luận"
        maxWidth="max-w-md"
      >
        <p className="text-sm text-slate-700">
          Bạn có chắc muốn xóa chủ đề{' '}
          <span className="font-semibold text-slate-950">{deletingTopic?.title}</span> thuộc khóa{' '}
          <span className="font-medium">{deletingTopic?.course_title}</span>? Toàn bộ bình luận bên
          trong cũng sẽ bị xóa.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setDeletingTopic(null)}
            className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={handleConfirmDeleteTopic}
            className="rounded-md bg-rose-700 px-4 py-2 text-sm font-medium text-white hover:bg-rose-800 disabled:opacity-60"
          >
            {deleting ? 'Đang xóa...' : 'Xóa chủ đề'}
          </button>
        </div>
      </Modal>
    </div>
  );
}
