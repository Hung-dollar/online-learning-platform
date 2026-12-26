import {
  ArrowRight,
  CalendarClock,
  ClipboardCheck,
  Clock,
  Edit3,
  Eye,
  HelpCircle,
  Lock,
  Plus,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';

import { Badge } from '../../../shared/ui/Badge';
import { EmptyState } from '../../../shared/ui/EmptyState';
import { Modal } from '../../../shared/ui/Modal';
import { useToast } from '../../../shared/ui/toastContext';
import { formatDateTime } from '../../../shared/utils/formatters';
import { quizService } from '../services/quizService';
import { QuizAttemptReviewModal } from './QuizAttemptReviewModal';
import { QuizBuilderModal } from './QuizBuilderModal';

export function QuizzesTab({
  courseId,
  quizzes = [],
  lectures = [],
  isCourseTeacher,
  isEnrolled,
  userRole,
  onQuizzesChanged,
  onEnrollRequest,
}) {
  const toast = useToast();
  const canManage = isCourseTeacher || userRole === 'admin';
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [editingQuiz, setEditingQuiz] = useState(null);
  const [editingLocked, setEditingLocked] = useState(false);
  const [loadingEditId, setLoadingEditId] = useState(null);
  const [deletingQuiz, setDeletingQuiz] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [fallbackAttemptsByQuiz, setFallbackAttemptsByQuiz] = useState({});
  const [pickerQuiz, setPickerQuiz] = useState(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [loadingReview, setLoadingReview] = useState(false);
  const [reviewData, setReviewData] = useState(null);

  const canAccess = canManage || isEnrolled;
  const missingAttemptsKey = quizzes
    .filter((q) => !Array.isArray(q.my_attempts))
    .map((q) => q.id)
    .join(',');

  const existingChapters = useMemo(() => {
    const names = new Set();
    for (const lec of lectures) {
      const ch = (lec.chapter || '').trim();
      if (ch) names.add(ch);
    }
    for (const q of quizzes) {
      const ch = (q.chapter || '').trim();
      if (ch) names.add(ch);
    }
    return Array.from(names);
  }, [lectures, quizzes]);

  useEffect(() => {
    if (userRole !== 'learner' || !isEnrolled || !missingAttemptsKey) return undefined;
    let active = true;
    const ids = missingAttemptsKey.split(',').map(Number);
    Promise.all(
      ids.map((id) =>
        quizService
          .getQuizResults(id)
          .then((res) => [id, res.results || []])
          .catch(() => [id, []]),
      ),
    ).then((entries) => {
      if (active) setFallbackAttemptsByQuiz(Object.fromEntries(entries));
    });
    return () => {
      active = false;
    };
  }, [userRole, isEnrolled, missingAttemptsKey]);

  const openAttemptReview = async (targetQuizId, attemptId) => {
    setPickerQuiz(null);
    setLoadingReview(true);
    setReviewOpen(true);
    setReviewData(null);
    try {
      const detail = await quizService.getAttemptDetail(targetQuizId, attemptId);
      setReviewData(detail);
    } catch (err) {
      toast.error(err.message || 'Không thể tải chi tiết lượt làm bài');
      setReviewOpen(false);
    } finally {
      setLoadingReview(false);
    }
  };

  const handleReviewClick = (quiz, attempts) => {
    if (!attempts.length) return;
    if (attempts.length === 1) {
      openAttemptReview(quiz.id, attempts[0].attempt_id);
      return;
    }
    setPickerQuiz({ quiz, attempts });
  };

  const handleCreateOrUpdateQuiz = async (payload) => {
    if (editingQuiz) {
      await quizService.updateQuiz(editingQuiz.id, payload);
      toast.success(`Đã cập nhật bài kiểm tra "${payload.title}"`);
      setEditingQuiz(null);
    } else {
      const res = await quizService.createQuiz(courseId, payload);
      toast.success(`Đã tạo bài kiểm tra "${res.quiz?.title || payload.title}"`);
    }
    await onQuizzesChanged?.();
  };

  const handleOpenEdit = async (quiz) => {
    const locked = (quiz.attempt_count ?? 0) > 0;
    setEditingLocked(locked);
    if (locked) {
      setEditingQuiz(quiz);
      setBuilderOpen(true);
      return;
    }
    setLoadingEditId(quiz.id);
    try {
      const res = await quizService.getQuiz(quiz.id);
      setEditingQuiz(res.quiz);
      setBuilderOpen(true);
    } catch (err) {
      toast.error(err.message || 'Không thể tải nội dung bài kiểm tra');
    } finally {
      setLoadingEditId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingQuiz) return;
    setDeleting(true);
    try {
      await quizService.deleteQuiz(deletingQuiz.id);
      toast.success(`Đã xóa bài kiểm tra "${deletingQuiz.title}"`);
      setDeletingQuiz(null);
      await onQuizzesChanged?.();
    } catch (err) {
      toast.error(err.message || 'Không thể xóa bài kiểm tra');
    } finally {
      setDeleting(false);
    }
  };

  if (!canAccess) {
    return (
      <div className="flex flex-col items-center justify-center rounded-lg border border-slate-300 bg-white px-6 py-12 text-center">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-md border border-amber-300 bg-amber-50 text-amber-700">
          <Lock className="h-6 w-6" />
        </div>
        <h3 className="text-base font-semibold text-slate-950">
          Đăng ký khóa học để mở khóa bài kiểm tra
        </h3>
        <p className="mt-1 max-w-md text-sm text-slate-700">
          Khóa học hiện có {quizzes.length} bài kiểm tra trắc nghiệm. Hãy ghi danh để làm bài và
          nhận điểm tự động.
        </p>
        {onEnrollRequest ? (
          <button
            type="button"
            onClick={onEnrollRequest}
            className="mt-5 rounded-md bg-blue-700 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-800"
          >
            Đăng ký khóa học ngay
          </button>
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-950">
            Bài kiểm tra trắc nghiệm ({quizzes.length})
          </h3>
          <p className="text-xs text-slate-600">
            {canManage
              ? 'Tạo mới đề thi và quản lý các bài kiểm tra thuộc khóa học'
              : 'Làm bài tính giờ và xem kết quả chấm điểm tự động ngay sau khi nộp'}
          </p>
        </div>

        {canManage ? (
          <button
            type="button"
            onClick={() => {
              setEditingQuiz(null);
              setEditingLocked(false);
              setBuilderOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-800"
          >
            <Plus className="h-4 w-4" />
            Tạo bài kiểm tra
          </button>
        ) : null}
      </div>

      {quizzes.length === 0 ? (
        <EmptyState
          icon={ClipboardCheck}
          title="Chưa có bài kiểm tra nào"
          description={
            canManage
              ? 'Tạo đề kiểm tra trắc nghiệm đầu tiên để đánh giá kiến thức học viên.'
              : 'Giảng viên chưa mở bài kiểm tra nào trong khóa học này.'
          }
          action={
            canManage ? (
              <button
                type="button"
                onClick={() => {
                  setEditingQuiz(null);
                  setEditingLocked(false);
                  setBuilderOpen(true);
                }}
                className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800"
              >
                <Plus className="h-4 w-4" />
                Tạo bài kiểm tra đầu tiên
              </button>
            ) : null
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {quizzes.map((quiz) => {
            const count = quiz.question_count ?? quiz.questions?.length;
            const attempts =
              userRole === 'learner'
                ? Array.isArray(quiz.my_attempts)
                  ? quiz.my_attempts
                  : fallbackAttemptsByQuiz[quiz.id] || []
                : [];
            const hasAttempts = attempts.length > 0;
            const isOverdue = Boolean(
              quiz.due_at && new Date(quiz.due_at).getTime() < nowMs,
            );
            const isLockedForLearner = userRole === 'learner' && isOverdue;
            return (
              <div
                key={quiz.id}
                className="flex flex-col justify-between rounded-lg border border-slate-300 bg-white p-5 transition-colors hover:border-blue-500"
              >
                <div>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="blue">Trắc nghiệm</Badge>
                      {isOverdue ? <Badge variant="rose">Quá hạn</Badge> : null}
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="font-mono text-xs text-slate-600">QUIZ #{quiz.id}</span>
                      {canManage ? (
                        <>
                          <button
                            type="button"
                            disabled={loadingEditId === quiz.id}
                            onClick={() => handleOpenEdit(quiz)}
                            className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-blue-700"
                            title="Sửa bài kiểm tra"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingQuiz(quiz)}
                            className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-rose-700"
                            title="Xóa bài kiểm tra"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      ) : null}
                    </div>
                  </div>
                  <h4 className="text-base font-semibold text-slate-950">{quiz.title}</h4>
                  {quiz.chapter ? (
                    <p className="mt-1 text-xs font-medium text-slate-500">{quiz.chapter}</p>
                  ) : null}
                  <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate-700">
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="h-4 w-4 text-blue-700" />
                      {quiz.duration_minutes} phút
                    </span>
                    {count !== undefined ? (
                      <span className="inline-flex items-center gap-1.5">
                        <HelpCircle className="h-4 w-4 text-emerald-700" />
                        {count} câu hỏi
                      </span>
                    ) : null}
                    {canManage && quiz.attempt_count !== undefined ? (
                      <span className="text-slate-500">{quiz.attempt_count} lượt nộp</span>
                    ) : null}
                  </div>
                  {quiz.due_at ? (
                    <p
                      className={`mt-2 inline-flex items-center gap-1.5 text-xs ${
                        isOverdue ? 'font-medium text-rose-700' : 'text-slate-600'
                      }`}
                    >
                      <CalendarClock className="h-3.5 w-3.5 shrink-0" />
                      Hạn nộp: {formatDateTime(quiz.due_at)}
                    </p>
                  ) : null}
                  {hasAttempts ? (
                    <div className="mt-3">
                      <Badge variant="emerald">
                        Đã nộp {attempts.length} lần · Gần nhất {attempts[0].score}/
                        {attempts[0].max_score}
                      </Badge>
                    </div>
                  ) : null}
                </div>

                <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-200 pt-4">
                  {hasAttempts ? (
                    <button
                      type="button"
                      onClick={() => handleReviewClick(quiz, attempts)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md border border-blue-300 bg-blue-50 px-3 py-2 text-sm font-medium text-blue-800 transition-colors hover:bg-blue-100"
                    >
                      <Eye className="h-4 w-4" />
                      Xem lại bài làm
                    </button>
                  ) : null}
                  {isLockedForLearner ? (
                    <button
                      type="button"
                      disabled
                      className={`inline-flex cursor-not-allowed items-center justify-center gap-2 rounded-md bg-slate-200 px-4 py-2 text-sm font-medium text-slate-600 ${
                        hasAttempts ? 'flex-1' : 'w-full'
                      }`}
                    >
                      Đã quá hạn nộp
                    </button>
                  ) : (
                    <Link
                      to={`/courses/${courseId}/quizzes/${quiz.id}`}
                      className={`inline-flex items-center justify-center gap-2 rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-800 ${
                        hasAttempts ? 'flex-1' : 'w-full'
                      }`}
                    >
                      {canManage
                        ? 'Xem đề & Kết quả'
                        : hasAttempts
                          ? 'Làm lại bài'
                          : 'Bắt đầu làm bài'}
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <QuizBuilderModal
        isOpen={builderOpen}
        onClose={() => {
          setBuilderOpen(false);
          setEditingQuiz(null);
          setEditingLocked(false);
        }}
        onSubmit={handleCreateOrUpdateQuiz}
        initialQuiz={editingQuiz}
        questionsLocked={editingLocked}
        existingChapters={existingChapters}
      />

      <Modal
        isOpen={Boolean(deletingQuiz)}
        onClose={() => setDeletingQuiz(null)}
        title="Xác nhận xóa bài kiểm tra"
        maxWidth="max-w-md"
      >
        <p className="text-sm text-slate-700">
          Bạn có chắc muốn xóa bài kiểm tra{' '}
          <span className="font-semibold text-slate-950">{deletingQuiz?.title}</span>? Toàn bộ
          câu hỏi và lịch sử nộp bài liên quan sẽ bị xóa.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setDeletingQuiz(null)}
            className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={handleConfirmDelete}
            className="rounded-md bg-rose-700 px-4 py-2 text-sm font-medium text-white hover:bg-rose-800 disabled:opacity-60"
          >
            {deleting ? 'Đang xóa...' : 'Xóa bài kiểm tra'}
          </button>
        </div>
      </Modal>
      <Modal
        isOpen={Boolean(pickerQuiz)}
        onClose={() => setPickerQuiz(null)}
        title={`Lịch sử làm bài — ${pickerQuiz?.quiz?.title || ''}`}
        maxWidth="max-w-md"
      >
        <div className="space-y-2">
          {(pickerQuiz?.attempts || []).map((item) => (
            <button
              key={item.attempt_id}
              type="button"
              onClick={() => openAttemptReview(pickerQuiz.quiz.id, item.attempt_id)}
              className="flex w-full items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-left text-sm transition-colors hover:border-blue-400 hover:bg-blue-50"
            >
              <div>
                <p className="font-medium text-slate-900">Lượt làm #{item.attempt_id}</p>
                <p className="text-xs text-slate-600">{formatDateTime(item.submitted_at)}</p>
              </div>
              <Badge variant="emerald">
                {item.score}/{item.max_score}
              </Badge>
            </button>
          ))}
        </div>
      </Modal>

      <QuizAttemptReviewModal
        isOpen={reviewOpen}
        onClose={() => setReviewOpen(false)}
        loading={loadingReview}
        reviewData={reviewData}
      />
    </div>
  );
}
