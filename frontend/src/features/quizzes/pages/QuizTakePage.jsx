import {
  ArrowLeft,
  Award,
  CheckCircle2,
  Clock,
  Eye,
  History,
  RotateCcw,
  Send,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';

import { Badge } from '../../../shared/ui/Badge';
import { ErrorAlert } from '../../../shared/ui/ErrorAlert';
import { Modal } from '../../../shared/ui/Modal';
import { Spinner } from '../../../shared/ui/Spinner';
import { useToast } from '../../../shared/ui/toastContext';
import { formatDateTime } from '../../../shared/utils/formatters';
import { useAuth } from '../../auth/context/authContext';
import { quizService } from '../services/quizService';

const OPTION_LABELS = ['A', 'B', 'C', 'D'];

function formatCountdown(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function QuizTakePage() {
  const { courseId, quizId } = useParams();
  const { user } = useAuth();
  const userRole = user?.role;
  const toast = useToast();

  const [quiz, setQuiz] = useState(null);
  const [resultsHistory, setResultsHistory] = useState([]);
  const [answers, setAnswers] = useState({});
  const [remainingSeconds, setRemainingSeconds] = useState(null);
  const [attemptId, setAttemptId] = useState(null);
  const [latestResult, setLatestResult] = useState(null);
  const [reviewData, setReviewData] = useState(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [loadingReview, setLoadingReview] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState(null);

  const autoSubmittedRef = useRef(false);
  const draftKey = `quiz_draft_${quizId}_${user?.id || 'anon'}`;

  const applyQuizData = useCallback(
    (loadedQuiz, loadedResults, serverAttempt = null) => {
      setQuiz(loadedQuiz);
      let restoredAnswers = {};
      try {
        const rawDraft = sessionStorage.getItem(draftKey);
        if (rawDraft) {
          const parsed = JSON.parse(rawDraft);
          if (parsed.answers) restoredAnswers = parsed.answers;
        }
      } catch {
        // Bỏ qua lỗi storage nếu bị chặn
      }

      setAnswers(restoredAnswers);
      if (serverAttempt) {
        setAttemptId(serverAttempt.attempt_id);
        setRemainingSeconds(Math.max(0, Number(serverAttempt.remaining_seconds) || 0));
      } else {
        setAttemptId(null);
        setRemainingSeconds((Number(loadedQuiz.duration_minutes) || 10) * 60);
      }
      autoSubmittedRef.current = false;
      setResultsHistory(loadedResults || []);
    },
    [draftKey],
  );

  const openAttemptReview = async (targetAttemptId) => {
    setLoadingReview(true);
    setReviewOpen(true);
    setReviewData(null);
    try {
      const detail = await quizService.getAttemptDetail(quizId, targetAttemptId);
      setReviewData(detail);
    } catch (err) {
      toast.error(err.message || 'Không thể tải chi tiết lượt làm bài');
      setReviewOpen(false);
    } finally {
      setLoadingReview(false);
    }
  };

  const loadQuizAndResults = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const quizRes = await quizService.getQuiz(quizId);
      let results = [];
      try {
        const resData = await quizService.getQuizResults(quizId);
        results = resData.results || [];
      } catch {
        results = [];
      }
      let serverAttempt = null;
      if (userRole === 'learner') {
        try {
          serverAttempt = await quizService.startQuizAttempt(quizId);
        } catch {
          serverAttempt = null;
        }
      }
      applyQuizData(quizRes.quiz, results, serverAttempt);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [quizId, applyQuizData, userRole]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const quizRes = await quizService.getQuiz(quizId);
        let results = [];
        try {
          const resData = await quizService.getQuizResults(quizId);
          results = resData.results || [];
        } catch {
          results = [];
        }
        let serverAttempt = null;
        if (userRole === 'learner') {
          try {
            serverAttempt = await quizService.startQuizAttempt(quizId);
          } catch {
            serverAttempt = null;
          }
        }
        if (active) {
          setError(null);
          applyQuizData(quizRes.quiz, results, serverAttempt);
        }
      } catch (err) {
        if (active) setError(err);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [quizId, applyQuizData, userRole]);

  const submitAttempt = useCallback(
    async (isAuto = false) => {
      if (!quiz || submitting) return;
      setConfirmOpen(false);
      setSubmitting(true);
      setError(null);

      try {
        const formattedAnswers = (quiz.questions || [])
          .filter((q) => answers[q.id] !== undefined)
          .map((q) => ({
            question_id: q.id,
            selected_index: Number(answers[q.id]),
          }));

        const payload = { answers: formattedAnswers };
        if (attemptId) {
          payload.attempt_id = attemptId;
        }
        const res = await quizService.submitQuizAttempt(quiz.id, payload);

        try {
          sessionStorage.removeItem(draftKey);
        } catch {
          // ignore
        }

        setLatestResult(res);
        setAttemptId(null);
        toast.success(
          isAuto
            ? 'Hết giờ! Hệ thống đã tự động nộp bài kiểm tra.'
            : 'Nộp bài kiểm tra thành công!',
        );

        try {
          const resData = await quizService.getQuizResults(quiz.id);
          setResultsHistory(resData.results || []);
        } catch {
          // ignore
        }
      } catch (err) {
        setError(err);
      } finally {
        setSubmitting(false);
      }
    },
    [quiz, submitting, answers, attemptId, draftKey, toast],
  );

  useEffect(() => {
    if (!quiz || latestResult || remainingSeconds === null) return undefined;

    if (remainingSeconds <= 0) {
      if (!autoSubmittedRef.current && userRole === 'learner') {
        autoSubmittedRef.current = true;
        submitAttempt(true);
      }
      return undefined;
    }

    const timer = setInterval(() => {
      setRemainingSeconds((prev) => (prev !== null && prev > 0 ? prev - 1 : 0));
    }, 1000);

    return () => clearInterval(timer);
  }, [quiz, latestResult, remainingSeconds, submitAttempt, userRole]);

  const handleSelectOption = (questionId, optionIndex) => {
    setAnswers((prev) => {
      const next = { ...prev, [questionId]: optionIndex };
      try {
        const existing = JSON.parse(sessionStorage.getItem(draftKey) || '{}');
        sessionStorage.setItem(
          draftKey,
          JSON.stringify({
            startedAt: existing.startedAt || Date.now(),
            answers: next,
          }),
        );
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleRetake = () => {
    try {
      sessionStorage.removeItem(draftKey);
    } catch {
      // ignore
    }
    setLatestResult(null);
    loadQuizAndResults();
  };

  if (loading) {
    return <Spinner size="lg" label="Đang tải đề kiểm tra..." />;
  }

  if (error && !quiz) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <Link
          to={`/courses/${courseId}?tab=quizzes`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-700 hover:text-blue-700"
        >
          <ArrowLeft className="h-4 w-4" /> Quay lại khóa học
        </Link>
        <ErrorAlert error={error} onRetry={loadQuizAndResults} />
      </div>
    );
  }

  const questions = quiz?.questions || [];
  const answeredCount = questions.filter((q) => answers[q.id] !== undefined).length;
  const isTeacherOrAdmin = userRole === 'teacher' || userRole === 'admin';

  return (
    <div className="space-y-6">
      <div className="sticky top-15 z-20 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-300 bg-white/95 px-6 py-4 backdrop-blur-xs">
        <div className="min-w-0">
          <Link
            to={`/courses/${courseId}?tab=quizzes`}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-blue-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Quay lại khóa học
          </Link>
          <h1 className="mt-1 truncate text-xl font-semibold text-slate-950">{quiz?.title}</h1>
        </div>

        {!latestResult ? (
          <div className="flex items-center gap-3">
            <div
              className={`inline-flex items-center gap-2 rounded-md border px-3.5 py-2 font-mono text-sm font-semibold ${
                remainingSeconds <= 20
                  ? 'border-rose-400 bg-rose-50 text-rose-800'
                  : remainingSeconds <= 60
                    ? 'border-amber-400 bg-amber-50 text-amber-900'
                    : 'border-slate-300 bg-slate-50 text-slate-900'
              }`}
            >
              <Clock className="h-4 w-4" />
              {formatCountdown(remainingSeconds || 0)}
            </div>

            {!isTeacherOrAdmin ? (
              <button
                type="button"
                disabled={submitting}
                onClick={() => setConfirmOpen(true)}
                className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-60"
              >
                <Send className="h-4 w-4" />
                Nộp bài ({answeredCount}/{questions.length})
              </button>
            ) : (
              <Badge variant="blue">Chế độ xem đề Giảng viên</Badge>
            )}
          </div>
        ) : null}
      </div>

      <ErrorAlert error={error} />

      {latestResult ? (
        <div className="mx-auto max-w-2xl rounded-lg border border-slate-300 bg-white p-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-md border border-blue-200 bg-blue-50 text-blue-700">
            <Award className="h-7 w-7" />
          </div>
          <h2 className="text-2xl font-semibold text-slate-950">Hoàn thành bài kiểm tra!</h2>
          <p className="mt-1 text-sm text-slate-600">
            Nộp lúc {formatDateTime(latestResult.submitted_at)} · Mã lượt làm #
            {latestResult.attempt_id}
          </p>

          <div className="my-6 rounded-md border border-slate-300 bg-slate-50 p-6">
            <p className="text-xs font-semibold tracking-wider text-slate-600 uppercase">
              Điểm số đạt được
            </p>
            <p className="mt-2 text-4xl font-bold text-blue-700">
              {latestResult.score} / {latestResult.max_score}
            </p>
            <p className="mt-1 text-sm font-medium text-slate-700">
              Tỷ lệ chính xác:{' '}
              {latestResult.max_score > 0
                ? Math.round((latestResult.score / latestResult.max_score) * 100)
                : 0}
              %
            </p>
          </div>

          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => openAttemptReview(latestResult.attempt_id)}
              className="inline-flex items-center gap-2 rounded-md border border-blue-300 bg-blue-50 px-4 py-2.5 text-sm font-medium text-blue-800 hover:bg-blue-100"
            >
              <Eye className="h-4 w-4" />
              Xem chi tiết bài làm
            </button>
            <button
              type="button"
              onClick={handleRetake}
              className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50"
            >
              <RotateCcw className="h-4 w-4" />
              Làm lại bài kiểm tra
            </button>
            <Link
              to={`/courses/${courseId}?tab=quizzes`}
              className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-800"
            >
              Quay về khóa học
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-8 xl:col-span-9">
            {questions.map((q, qIdx) => (
              <div
                key={q.id}
                id={`question-${q.id}`}
                className="rounded-lg border border-slate-300 bg-white p-6"
              >
                <div className="mb-3 flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold tracking-wide text-blue-700 uppercase">
                    Câu {qIdx + 1} / {questions.length}
                  </span>
                  {answers[q.id] !== undefined ? (
                    <Badge variant="blue">Đã chọn</Badge>
                  ) : (
                    <Badge variant="slate">Chưa chọn</Badge>
                  )}
                </div>

                <p className="mb-4 text-base font-medium text-slate-950">{q.question_text}</p>

                <div className="space-y-2.5">
                  {(q.options || []).map((opt, optIdx) => {
                    const selected = answers[q.id] === optIdx;
                    const isTeacherCorrect =
                      isTeacherOrAdmin && q.correct_index === optIdx;
                    return (
                      <button
                        key={optIdx}
                        type="button"
                        disabled={isTeacherOrAdmin}
                        onClick={() => handleSelectOption(q.id, optIdx)}
                        className={`flex w-full items-center justify-between rounded-md border px-4 py-3 text-left text-sm transition-colors ${
                          selected
                            ? 'border-blue-700 bg-blue-50 font-medium text-blue-950'
                            : isTeacherCorrect
                              ? 'border-emerald-500 bg-emerald-50 text-emerald-950'
                              : 'border-slate-300 bg-white text-slate-800 hover:border-slate-400 hover:bg-slate-50'
                        }`}
                      >
                        <span className="flex items-center gap-3">
                          <span
                            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded text-xs font-semibold ${
                              selected
                                ? 'bg-blue-700 text-white'
                                : isTeacherCorrect
                                  ? 'bg-emerald-700 text-white'
                                  : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {OPTION_LABELS[optIdx]}
                          </span>
                          <span>{opt}</span>
                        </span>
                        {isTeacherCorrect ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-800">
                            <CheckCircle2 className="h-4 w-4" /> Đáp án đúng
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          <aside className="space-y-4 lg:col-span-4 xl:col-span-3">
            <div className="rounded-lg border border-slate-300 bg-white p-5">
              <h2 className="text-sm font-semibold text-slate-950">
                Mục lục câu hỏi ({answeredCount}/{questions.length})
              </h2>
              <div className="mt-3 grid grid-cols-5 gap-2">
                {questions.map((q, idx) => {
                  const answered = answers[q.id] !== undefined;
                  return (
                    <a
                      key={q.id}
                      href={`#question-${q.id}`}
                      className={`flex h-9 items-center justify-center rounded border text-xs font-semibold transition-colors ${
                        answered
                          ? 'border-blue-700 bg-blue-700 text-white'
                          : 'border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100'
                      }`}
                    >
                      {idx + 1}
                    </a>
                  );
                })}
              </div>

              {!isTeacherOrAdmin ? (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setConfirmOpen(true)}
                  className="mt-5 flex w-full items-center justify-center gap-2 rounded-md bg-blue-700 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-60"
                >
                  <Send className="h-4 w-4" />
                  {submitting ? 'Đang chấm điểm...' : 'Nộp bài kiểm tra'}
                </button>
              ) : null}
            </div>

            {resultsHistory.length > 0 ? (
              <div className="rounded-lg border border-slate-300 bg-white p-5">
                <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-950">
                  <History className="h-4 w-4 text-blue-700" />
                  Lịch sử nộp bài ({resultsHistory.length})
                </h2>
                <div className="space-y-2.5">
                  {resultsHistory.map((item) => (
                    <button
                      type="button"
                      key={item.attempt_id}
                      onClick={() => openAttemptReview(item.attempt_id)}
                      className="flex w-full items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-left text-xs transition-colors hover:border-blue-400 hover:bg-blue-50"
                    >
                      <div>
                        {isTeacherOrAdmin && item.student_name ? (
                          <p className="font-medium text-slate-950">{item.student_name}</p>
                        ) : null}
                        <p className="text-slate-600">{formatDateTime(item.submitted_at)}</p>
                        <p className="mt-0.5 text-[11px] font-medium text-blue-700">Xem chi tiết →</p>
                      </div>
                      <Badge variant="emerald">
                        {item.score}/{item.max_score}
                      </Badge>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </aside>
        </div>
      )}

      <Modal
        isOpen={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Xác nhận nộp bài kiểm tra"
        maxWidth="max-w-md"
      >
        <p className="text-sm text-slate-700">
          Bạn đã trả lời{' '}
          <span className="font-semibold text-slate-950">
            {answeredCount} / {questions.length}
          </span>{' '}
          câu hỏi. Bạn có chắc muốn nộp bài để hệ thống chấm điểm ngay không?
        </p>
        <div className="mt-5 flex justify-end gap-2.5">
          <button
            type="button"
            autoFocus
            onClick={() => setConfirmOpen(false)}
            className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
          >
            Làm tiếp
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => submitAttempt(false)}
            className="rounded-md bg-blue-700 px-5 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60"
          >
            {submitting ? 'Đang nộp...' : 'Xác nhận nộp bài'}
          </button>
        </div>
      </Modal>

      <Modal
        isOpen={reviewOpen}
        onClose={() => setReviewOpen(false)}
        title={reviewData ? `Chi tiết lượt làm #${reviewData.attempt_id} — ${reviewData.student_name}` : 'Đang tải chi tiết bài làm...'}
        maxWidth="max-w-3xl"
      >
        {loadingReview || !reviewData ? (
          <Spinner label="Đang tải kết quả chi tiết..." />
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-4 py-3 text-sm">
              <span className="text-slate-700">
                Nộp lúc: <strong>{formatDateTime(reviewData.submitted_at)}</strong>
              </span>
              <Badge variant="blue">
                Điểm: {reviewData.score} / {reviewData.max_score}
              </Badge>
            </div>
            {(reviewData.questions || []).map((q, idx) => (
              <div
                key={q.id}
                className={`space-y-2 rounded-md border p-4 ${
                  q.is_correct ? 'border-emerald-300 bg-emerald-50/40' : 'border-rose-300 bg-rose-50/40'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-medium text-slate-950">
                    Câu {idx + 1}: {q.question_text}
                  </p>
                  {q.is_correct ? (
                    <Badge variant="emerald">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Đúng
                    </Badge>
                  ) : (
                    <Badge variant="rose">
                      <XCircle className="h-3.5 w-3.5" /> Sai
                    </Badge>
                  )}
                </div>
                <div className="space-y-1.5 text-xs">
                  {(q.options || []).map((opt, optIdx) => {
                    const isPicked = q.selected_index === optIdx;
                    const isRight = q.correct_index === optIdx;
                    return (
                      <div
                        key={optIdx}
                        className={`flex items-center justify-between rounded border px-3 py-2 ${
                          isRight
                            ? 'border-emerald-500 bg-emerald-100/70 font-medium text-emerald-950'
                            : isPicked
                              ? 'border-rose-400 bg-rose-100/70 text-rose-950'
                              : 'border-slate-200 bg-white text-slate-700'
                        }`}
                      >
                        <span>
                          <strong>{OPTION_LABELS[optIdx]}.</strong> {opt}
                        </span>
                        <span className="text-[11px]">
                          {isRight ? 'Đáp án đúng' : isPicked ? 'Bạn đã chọn' : ''}
                        </span>
                      </div>
                    );
                  })}
                  {q.selected_index === null || q.selected_index === undefined ? (
                    <p className="text-[11px] italic text-slate-600">Chưa trả lời câu này</p>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
