import { CheckCircle2, XCircle } from 'lucide-react';

import { Badge } from '../../../shared/ui/Badge';
import { Modal } from '../../../shared/ui/Modal';
import { Spinner } from '../../../shared/ui/Spinner';
import { formatDateTime } from '../../../shared/utils/formatters';

const OPTION_LABELS = ['A', 'B', 'C', 'D'];

export function QuizAttemptReviewModal({ isOpen, onClose, loading, reviewData }) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        reviewData
          ? `Chi tiết lượt làm #${reviewData.attempt_id} — ${reviewData.student_name}`
          : 'Đang tải chi tiết bài làm...'
      }
      maxWidth="max-w-3xl"
    >
      {loading || !reviewData ? (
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
  );
}
