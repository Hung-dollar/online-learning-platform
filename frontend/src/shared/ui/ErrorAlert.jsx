import { AlertTriangle } from 'lucide-react';

export function ErrorAlert({ error, onRetry = null, className = '' }) {
  if (!error) return null;
  const message = typeof error === 'string' ? error : error.message || 'Đã xảy ra lỗi';
  const code = typeof error === 'object' ? error.code : null;

  return (
    <div
      role="alert"
      className={`flex items-start gap-3 rounded-md border border-rose-300 bg-rose-50 p-4 text-rose-950 ${className}`}
    >
      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-700" />
      <div className="flex-1 text-sm">
        <p className="font-medium">{message}</p>
        {code ? <p className="mt-0.5 text-xs text-rose-800">Mã lỗi: {code}</p> : null}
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
