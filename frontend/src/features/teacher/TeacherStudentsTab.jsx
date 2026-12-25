import { BookOpen, ClipboardCheck, UserMinus, Users, Video } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

import { ErrorAlert } from '../../shared/ui/ErrorAlert';
import { Modal } from '../../shared/ui/Modal';
import { useToast } from '../../shared/ui/toastContext';
import { formatDateTime } from '../../shared/utils/formatters';
import { courseService } from '../courses/services/courseService';
import { quizService } from '../quizzes/services/quizService';

function StatCard({ icon: Icon, label, value }) {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-slate-300 bg-white p-4">
      <div className="flex h-9 w-9 items-center justify-center rounded-md border border-blue-200 bg-blue-50 text-blue-700">
        <Icon className="h-4 w-4" />
      </div>
      <div>
        <p className="text-xs text-slate-600">{label}</p>
        <p className="text-lg font-semibold text-slate-950">{value}</p>
      </div>
    </div>
  );
}

export function TeacherStudentsTab({
  courseId,
  students = [],
  lectures = [],
  quizzes = [],
  onOpenVideo,
  onStudentsChanged,
}) {
  const toast = useToast();
  const [resultsByQuiz, setResultsByQuiz] = useState({});
  const [error, setError] = useState(null);
  const [removingStudent, setRemovingStudent] = useState(null);
  const [removing, setRemoving] = useState(false);
  const quizKey = quizzes.map((q) => q.id).join(',');

  const handleConfirmRemove = async () => {
    if (!removingStudent || !courseId) return;
    setRemoving(true);
    try {
      await courseService.removeStudent(courseId, removingStudent.id);
      toast.success(`Đã gỡ học viên "${removingStudent.full_name}" khỏi lớp`);
      setRemovingStudent(null);
      await onStudentsChanged?.();
    } catch (err) {
      toast.error(err.message || 'Không thể gỡ học viên khỏi lớp');
    } finally {
      setRemoving(false);
    }
  };

  useEffect(() => {
    let active = true;
    Promise.all(
      quizzes.map((q) =>
        quizService.getQuizResults(q.id).then((res) => [q.id, res.results || []]),
      ),
    )
      .then((entries) => {
        if (active) setResultsByQuiz(Object.fromEntries(entries));
      })
      .catch((err) => {
        if (active) setError(err);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quizKey]);

  // Điểm cao nhất của mỗi học viên cho từng bài kiểm tra
  const progress = useMemo(() => {
    const map = {};
    for (const [quizId, results] of Object.entries(resultsByQuiz)) {
      for (const r of results) {
        const key = r.user_id;
        map[key] ??= {};
        const prev = map[key][quizId];
        const ratio = r.max_score ? r.score / r.max_score : 0;
        if (!prev || ratio > prev.ratio) map[key][quizId] = { ...r, ratio };
      }
    }
    return map;
  }, [resultsByQuiz]);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard icon={Users} label="Học viên ghi danh" value={students.length} />
        <StatCard icon={BookOpen} label="Bài giảng" value={lectures.length} />
        <StatCard icon={ClipboardCheck} label="Bài kiểm tra" value={quizzes.length} />
      </div>

      <div className="space-y-4 rounded-lg border border-slate-300 bg-white p-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h3 className="text-base font-semibold text-slate-950">
              Danh sách học viên ({students.length})
            </h3>
            <p className="text-xs text-slate-600">
              Tiến độ = số bài kiểm tra đã nộp / tổng số bài kiểm tra (kèm điểm cao nhất).
            </p>
          </div>
          {onOpenVideo ? (
            <button
              type="button"
              onClick={onOpenVideo}
              className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800"
            >
              <Video className="h-4 w-4" /> Mở lớp học video
            </button>
          ) : null}
        </div>

        {error ? <ErrorAlert error={error} /> : null}

        {students.length === 0 ? (
          <p className="rounded-md border border-dashed border-slate-300 p-6 text-center text-sm text-slate-600">
            Chưa có học viên nào đăng ký khóa học này.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-md border border-slate-300">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold tracking-wide text-slate-700 uppercase">
                <tr>
                  <th className="px-4 py-3">Họ và tên</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Ngày ghi danh</th>
                  <th className="px-4 py-3">Tiến độ khóa học</th>
                  <th className="px-4 py-3">Tiến độ kiểm tra</th>
                  {quizzes.map((q) => (
                    <th key={q.id} className="px-4 py-3 normal-case">
                      {q.title}
                    </th>
                  ))}
                  {courseId ? <th className="px-4 py-3 text-right">Thao tác</th> : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {students.map((st) => {
                  const done = Object.keys(progress[st.id] || {}).length;
                  const pct = quizzes.length ? Math.round((done / quizzes.length) * 100) : 0;
                  const overallPct = st.progress_percent ?? pct;
                  const doneLecs = st.completed_lectures ?? 0;
                  const totalLecs = st.total_lectures ?? lectures.length;
                  return (
                    <tr key={st.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-medium text-slate-950">{st.full_name}</td>
                      <td className="px-4 py-3 text-slate-700">{st.email || '—'}</td>
                      <td className="px-4 py-3 text-slate-700">{formatDateTime(st.enrolled_at)}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div className="h-2 w-20 overflow-hidden rounded bg-slate-200">
                            <div
                              className={`h-full ${overallPct === 100 ? 'bg-emerald-600' : 'bg-blue-700'}`}
                              style={{ width: `${overallPct}%` }}
                            />
                          </div>
                          <span className="text-xs font-medium text-slate-700">
                            {overallPct}% ({doneLecs}/{totalLecs} bài)
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div className="h-2 w-24 overflow-hidden rounded bg-slate-200">
                            <div className="h-full bg-blue-600" style={{ width: `${pct}%` }} />
                          </div>
                          <span className="text-xs text-slate-700">
                            {done}/{quizzes.length}
                          </span>
                        </div>
                      </td>
                      {quizzes.map((q) => {
                        const best = progress[st.id]?.[q.id];
                        return (
                          <td key={q.id} className="px-4 py-3 text-slate-700">
                            {best ? `${best.score}/${best.max_score}` : '—'}
                          </td>
                        );
                      })}
                      {courseId ? (
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => setRemovingStudent(st)}
                            className="inline-flex items-center gap-1 rounded border border-rose-200 bg-white px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
                          >
                            <UserMinus className="h-3.5 w-3.5" /> Gỡ
                          </button>
                        </td>
                      ) : null}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        isOpen={Boolean(removingStudent)}
        onClose={() => setRemovingStudent(null)}
        title="Xác nhận gỡ học viên"
        maxWidth="max-w-md"
      >
        <p className="text-sm text-slate-700">
          Bạn có chắc muốn gỡ học viên{' '}
          <span className="font-semibold text-slate-950">{removingStudent?.full_name}</span> khỏi
          khóa học này?
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setRemovingStudent(null)}
            className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={removing}
            onClick={handleConfirmRemove}
            className="rounded-md bg-rose-700 px-4 py-2 text-sm font-medium text-white hover:bg-rose-800 disabled:opacity-60"
          >
            {removing ? 'Đang gỡ...' : 'Gỡ khỏi lớp'}
          </button>
        </div>
      </Modal>
    </div>
  );
}
