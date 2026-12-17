import { ArrowRight, ClipboardCheck, Clock, HelpCircle, Lock, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';

import { Badge } from '../../../shared/ui/Badge';
import { EmptyState } from '../../../shared/ui/EmptyState';
import { useToast } from '../../../shared/ui/toastContext';
import { quizService } from '../services/quizService';
import { QuizBuilderModal } from './QuizBuilderModal';

export function QuizzesTab({
  courseId,
  quizzes = [],
  isCourseTeacher,
  isEnrolled,
  userRole,
  onQuizzesChanged,
  onEnrollRequest,
}) {
  const toast = useToast();
  const [builderOpen, setBuilderOpen] = useState(false);

  const canAccess = isCourseTeacher || userRole === 'admin' || isEnrolled;

  const handleCreateQuiz = async (payload) => {
    const res = await quizService.createQuiz(courseId, payload);
    toast.success(`Đã tạo bài kiểm tra "${res.quiz?.title || payload.title}"`);
    await onQuizzesChanged?.();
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
            {isCourseTeacher
              ? 'Tạo mới đề thi và quản lý các bài kiểm tra thuộc khóa học bạn phụ trách'
              : 'Làm bài tính giờ và xem kết quả chấm điểm tự động ngay sau khi nộp'}
          </p>
        </div>

        {isCourseTeacher ? (
          <button
            type="button"
            onClick={() => setBuilderOpen(true)}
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
            isCourseTeacher
              ? 'Tạo đề kiểm tra trắc nghiệm đầu tiên để đánh giá kiến thức học viên.'
              : 'Giảng viên chưa mở bài kiểm tra nào trong khóa học này.'
          }
          action={
            isCourseTeacher ? (
              <button
                type="button"
                onClick={() => setBuilderOpen(true)}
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
            return (
              <div
                key={quiz.id}
                className="flex flex-col justify-between rounded-lg border border-slate-300 bg-white p-5 transition-colors hover:border-blue-500"
              >
                <div>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <Badge variant="blue">Trắc nghiệm</Badge>
                    <span className="font-mono text-xs text-slate-600">QUIZ #{quiz.id}</span>
                  </div>
                  <h4 className="text-base font-semibold text-slate-950">{quiz.title}</h4>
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
                  </div>
                </div>

                <div className="mt-5 border-t border-slate-200 pt-4">
                  <Link
                    to={`/courses/${courseId}/quizzes/${quiz.id}`}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-800"
                  >
                    {isCourseTeacher ? 'Xem đề & Kết quả' : 'Bắt đầu làm bài'}
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <QuizBuilderModal
        isOpen={builderOpen}
        onClose={() => setBuilderOpen(false)}
        onSubmit={handleCreateQuiz}
      />
    </div>
  );
}
