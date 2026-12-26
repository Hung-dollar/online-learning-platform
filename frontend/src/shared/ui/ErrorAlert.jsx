import { AlertTriangle } from 'lucide-react';

const FRIENDLY_HINTS = {
  UNAUTHORIZED: 'Vui lòng kiểm tra lại thông tin đăng nhập hoặc thử đăng nhập lại.',
  FORBIDDEN: 'Tài khoản của bạn không có quyền thực hiện thao tác này.',
  CSRF_ERROR: 'Phiên làm việc đã thay đổi. Vui lòng tải lại trang và thử lại.',
  NETWORK_ERROR: 'Vui lòng kiểm tra kết nối mạng và thử lại sau giây lát.',
  TIMEOUT: 'Máy chủ phản hồi chậm. Vui lòng thử lại sau.',
  TIME_EXPIRED: 'Thời gian làm bài đã hết theo đồng hồ hệ thống.',
  QUIZ_CLOSED: 'Bài kiểm tra này đã đóng vì quá hạn nộp.',
  ALREADY_SUBMITTED: 'Bài làm này đã được nộp trước đó.',
};

export function ErrorAlert({ error, onRetry = null, className = '' }) {
  if (!error) return null;
  const message = typeof error === 'string' ? error : error.message || 'Đã xảy ra lỗi';
  const code = typeof error === 'object' ? error.code : null;
  const rawHint = code ? FRIENDLY_HINTS[code] : null;
  const hint =
    rawHint && !message.toLowerCase().includes(rawHint.toLowerCase()) ? rawHint : null;

  return (
    <div
      role="alert"
      className={`flex items-start gap-3 rounded-md border border-rose-300 bg-rose-50 p-4 text-rose-950 ${className}`}
    >
      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-700" />
      <div className="flex-1 text-sm">
        <p className="font-medium">{message}</p>
        {hint ? <p className="mt-0.5 text-xs text-rose-800">{hint}</p> : null}
      </div>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="rounded border border-rose-300 bg-white px-3 py-1 text-xs font-medium text-rose-800 transition-colors hover:bg-rose-100"
        >
          Thử lại
        </button>
      ) : null}
    </div>
  );
}
