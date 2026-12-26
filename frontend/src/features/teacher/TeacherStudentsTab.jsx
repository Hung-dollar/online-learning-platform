import {
  BarChart3,
  BookOpen,
  ClipboardCheck,
  Download,
  Eye,
  UserMinus,
  Users,
} from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';

import { Badge } from '../../shared/ui/Badge';
import { ErrorAlert } from '../../shared/ui/ErrorAlert';
import { Modal } from '../../shared/ui/Modal';
import { Spinner } from '../../shared/ui/Spinner';
import { useToast } from '../../shared/ui/toastContext';
import { formatDateTime } from '../../shared/utils/formatters';
import { courseService } from '../courses/services/courseService';
import { QuizAttemptReviewModal } from '../quizzes/components/QuizAttemptReviewModal';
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

function escapeCsvCell(value) {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function buildStudentQuizSummary(resultsByQuiz) {
  const summary = {};
  for (const [quizId, results] of Object.entries(resultsByQuiz)) {
    for (const r of results) {
      const uid = r.user_id;
      summary[uid] ??= {};
      const existing = summary[uid][quizId];
      const ratio = r.max_score ? r.score / r.max_score : 0;
      if (!existing) {
        summary[uid][quizId] = {
          attempts: 1,
          best: { ...r, ratio },
          latestSubmittedAt: r.submitted_at,
        };
      } else {
        existing.attempts += 1;
        if (ratio > existing.best.ratio) {
          existing.best = { ...r, ratio };
        }
        if (
          r.submitted_at &&
          (!existing.latestSubmittedAt || r.submitted_at > existing.latestSubmittedAt)
        ) {
          existing.latestSubmittedAt = r.submitted_at;
        }
      }
    }
  }
  return summary;
}

export function TeacherStudentsTab({
  courseId,
  students = [],
  lectures = [],
  quizzes = [],
  onStudentsChanged,
}) {
  const toast = useToast();
  const [resultsByQuiz, setResultsByQuiz] = useState({});
  const [loadingQuizMap, setLoadingQuizMap] = useState(false);
  const [selectedQuizId, setSelectedQuizId] = useState('all');
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState(null);

  const [detailStudent, setDetailStudent] = useState(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [loadingReview, setLoadingReview] = useState(false);
  const [reviewData, setReviewData] = useState(null);

  const [removingStudent, setRemovingStudent] = useState(null);
  const [removing, setRemoving] = useState(false);

  const ensureQuizResults = useCallback(
    async (targetQuizzes) => {
      const missing = targetQuizzes.filter((q) => !resultsByQuiz[q.id]);
      if (missing.length === 0) {
        return resultsByQuiz;
      }
      setLoadingQuizMap(true);
      setError(null);
      try {
        const entries = await Promise.all(
          missing.map((q) =>
            quizService.getQuizResults(q.id).then((res) => [q.id, res.results || []]),
          ),
        );
        const merged = { ...resultsByQuiz, ...Object.fromEntries(entries) };
        setResultsByQuiz(merged);
        return merged;
      } catch (err) {
        setError(err);
        throw err;
      } finally {
        setLoadingQuizMap(false);
      }
    },
    [resultsByQuiz],
  );

  const summaryByStudent = useMemo(
    () => buildStudentQuizSummary(resultsByQuiz),
    [resultsByQuiz],
  );

  const selectedQuiz = useMemo(
    () =>
      selectedQuizId === 'all'
        ? null
        : quizzes.find((q) => String(q.id) === selectedQuizId) || null,
    [quizzes, selectedQuizId],
  );

  const handleQuizFilterChange = async (e) => {
    const val = e.target.value;
    setSelectedQuizId(val);
    if (val === 'all') return;
    const quiz = quizzes.find((q) => String(q.id) === val);
    if (quiz) {
      try {
        await ensureQuizResults([quiz]);
      } catch {
        // ErrorAlert đã hiển thị lỗi
      }
    }
  };

  const handleOpenDetail = async (student) => {
    setDetailStudent(student);
    if (quizzes.length > 0) {
      try {
        await ensureQuizResults(quizzes);
      } catch {
        // ErrorAlert đã hiển thị lỗi
      }
    }
  };

  const handleOpenAttemptReview = async (quizId, attemptId) => {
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

  const handleExportCsv = async () => {
    if (students.length === 0) return;
    setExporting(true);
    try {
      const map = quizzes.length > 0 ? await ensureQuizResults(quizzes) : {};
      const summary = buildStudentQuizSummary(map);
      const header = [
        'Họ và tên',
        'Email',
        'Ngày ghi danh',
        'Bài giảng hoàn thành',
        'Tổng bài giảng',
        'Tiến độ (%)',
        'Bài kiểm tra đã làm',
        'Tổng bài kiểm tra',
        'Điểm TB (%)',
        ...quizzes.map((q) => `Quiz: ${q.title}`),
      ];
      const rows = students.map((st) => {
        const doneLecs = st.completed_lectures ?? 0;
        const totalLecs = st.total_lectures ?? lectures.length;
        const doneQuizzes = st.completed_quizzes ?? 0;
        const totalQuizzes = st.total_quizzes ?? quizzes.length;
        const avgLabel =
          st.avg_score !== null && st.avg_score !== undefined ? `${st.avg_score}` : '';
        return [
          st.full_name,
          st.email || '',
          formatDateTime(st.enrolled_at),
          doneLecs,
          totalLecs,
          st.progress_percent ?? 0,
          doneQuizzes,
          totalQuizzes,
          avgLabel,
          ...quizzes.map((q) => {
            const best = summary[st.id]?.[q.id]?.best;
            return best ? `${best.score}/${best.max_score}` : '';
          }),
        ];
      });
      const csv = `\uFEFF${[header, ...rows]
        .map((r) => r.map(escapeCsvCell).join(','))
        .join('\r\n')}\r\n`;
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `bang_diem_khoa_${courseId || 'lop'}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      toast.success('Đã xuất bảng điểm CSV');
    } catch (err) {
      toast.error(err?.message || 'Không thể xuất bảng điểm CSV');
    } finally {
      setExporting(false);
    }
  };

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

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard icon={Users} label="Học viên ghi danh" value={students.length} />
        <StatCard icon={BookOpen} label="Bài giảng" value={lectures.length} />
        <StatCard icon={ClipboardCheck} label="Bài kiểm tra" value={quizzes.length} />
      </div>

      <div className="space-y-4 rounded-lg border border-slate-300 bg-white p-6">
        <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
          <div>
            <h3 className="text-base font-semibold text-slate-950">
              Danh sách học viên ({students.length})
            </h3>
            <p className="text-xs text-slate-600">
              Bảng hiển thị cột cố định giúp quản lý gọn gàng ngay cả khi có nhiều bài kiểm tra.
              Bấm <strong>Chi tiết</strong> để xem điểm từng bài của học viên.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {quizzes.length > 0 ? (
              <select
                value={selectedQuizId}
                onChange={handleQuizFilterChange}
                aria-label="Lọc theo bài kiểm tra"
                className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-blue-700"
              >
                <option value="all">Tổng quan tất cả bài kiểm tra</option>
                {quizzes.map((q) => (
                  <option key={q.id} value={String(q.id)}>
                    Lọc: {q.title}
                  </option>
                ))}
              </select>
            ) : null}

            {students.length > 0 ? (
              <button
                type="button"
                disabled={exporting}
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60"
              >
                <Download className="h-3.5 w-3.5" />
                {exporting ? 'Đang xuất...' : 'Xuất CSV'}
              </button>
            ) : null}
          </div>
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
                  <th className="px-4 py-3">Bài kiểm tra</th>
                  <th className="px-4 py-3">Điểm TB</th>
                  {selectedQuiz ? (
                    <th className="px-4 py-3 normal-case">
                      <span className="line-clamp-1 max-w-[180px]" title={selectedQuiz.title}>
                        {selectedQuiz.title}
                      </span>
                    </th>
                  ) : null}
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {students.map((st) => {
                  const doneLecs = st.completed_lectures ?? 0;
                  const totalLecs = st.total_lectures ?? lectures.length;
                  const doneQuizzes = st.completed_quizzes ?? 0;
                  const totalQuizzes = st.total_quizzes ?? quizzes.length;
                  const overallPct = st.progress_percent ?? 0;
                  const quizPct = totalQuizzes ? Math.round((doneQuizzes / totalQuizzes) * 100) : 0;
                  const selectedEntry = selectedQuiz
                    ? summaryByStudent[st.id]?.[selectedQuiz.id]
                    : null;

                  return (
                    <tr key={st.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-medium text-slate-950">{st.full_name}</td>
                      <td className="px-4 py-3 text-slate-700">{st.email || '—'}</td>
                      <td className="px-4 py-3 text-xs text-slate-700">
                        {formatDateTime(st.enrolled_at)}
                      </td>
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
                          <div className="h-2 w-16 overflow-hidden rounded bg-slate-200">
                            <div className="h-full bg-blue-600" style={{ width: `${quizPct}%` }} />
                          </div>
                          <span className="text-xs text-slate-700">
                            {doneQuizzes}/{totalQuizzes}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {st.avg_score !== null && st.avg_score !== undefined ? (
                          <Badge variant={st.avg_score >= 80 ? 'emerald' : st.avg_score >= 50 ? 'blue' : 'amber'}>
                            {st.avg_score}%
                          </Badge>
                        ) : (
                          <span className="text-xs text-slate-500">—</span>
                        )}
                      </td>
                      {selectedQuiz ? (
                        <td className="px-4 py-3 text-xs text-slate-800">
                          {loadingQuizMap && !resultsByQuiz[selectedQuiz.id] ? (
                            <span className="text-slate-400">Đang tải...</span>
                          ) : selectedEntry ? (
                            <span className="font-medium">
                              {selectedEntry.best.score}/{selectedEntry.best.max_score}{' '}
                              <span className="font-normal text-slate-500">
                                ({selectedEntry.attempts} lần)
                              </span>
                            </span>
                          ) : (
                            <span className="text-slate-400">Chưa nộp</span>
                          )}
                        </td>
                      ) : null}
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {quizzes.length > 0 ? (
                            <button
                              type="button"
                              onClick={() => handleOpenDetail(st)}
                              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:border-blue-400 hover:bg-blue-50 hover:text-blue-800"
                            >
                              <BarChart3 className="h-3.5 w-3.5" /> Chi tiết
                            </button>
                          ) : null}
                          {courseId ? (
                            <button
                              type="button"
                              onClick={() => setRemovingStudent(st)}
                              className="inline-flex items-center gap-1 rounded border border-rose-200 bg-white px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
                            >
                              <UserMinus className="h-3.5 w-3.5" /> Gỡ
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal chi tiết điểm theo chiều dọc */}
      <Modal
        isOpen={Boolean(detailStudent)}
        onClose={() => setDetailStudent(null)}
        title={`Chi tiết điểm — ${detailStudent?.full_name || ''}`}
        maxWidth="max-w-2xl"
      >
        {detailStudent ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700">
              <span>{detailStudent.email || '—'}</span>
              <span>
                Tiến độ: <strong>{detailStudent.progress_percent ?? 0}%</strong> · Điểm TB:{' '}
                <strong>
                  {detailStudent.avg_score !== null && detailStudent.avg_score !== undefined
                    ? `${detailStudent.avg_score}%`
                    : '—'}
                </strong>
              </span>
            </div>

            {loadingQuizMap && quizzes.some((q) => !resultsByQuiz[q.id]) ? (
              <Spinner label="Đang tải điểm các bài kiểm tra..." />
            ) : (
              <ul className="divide-y divide-slate-200 rounded-md border border-slate-200">
                {quizzes.map((q) => {
                  const entry = summaryByStudent[detailStudent.id]?.[q.id];
                  return (
                    <li
                      key={q.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-slate-950">{q.title}</p>
                        {entry ? (
                          <p className="text-xs text-slate-600">
                            {entry.attempts} lượt nộp · Gần nhất{' '}
                            {formatDateTime(entry.latestSubmittedAt)}
                          </p>
                        ) : (
                          <p className="text-xs text-slate-500">Chưa làm bài kiểm tra này</p>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {entry ? (
                          <>
                            <Badge variant="emerald">
                              Cao nhất: {entry.best.score}/{entry.best.max_score}
                            </Badge>
                            <button
                              type="button"
                              onClick={() =>
                                handleOpenAttemptReview(q.id, entry.best.attempt_id)
                              }
                              className="inline-flex items-center gap-1 rounded border border-blue-300 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-800 hover:bg-blue-100"
                            >
                              <Eye className="h-3.5 w-3.5" /> Xem bài làm
                            </button>
                          </>
                        ) : (
                          <Badge variant="slate">Chưa nộp</Badge>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ) : null}
      </Modal>

      <QuizAttemptReviewModal
        isOpen={reviewOpen}
        onClose={() => setReviewOpen(false)}
        loading={loadingReview}
        reviewData={reviewData}
      />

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
