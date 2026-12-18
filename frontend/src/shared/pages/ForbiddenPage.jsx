import { ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';

export function ForbiddenPage() {
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center px-4 text-center">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-lg border border-rose-300 bg-rose-50 text-rose-700">
        <ShieldAlert className="h-7 w-7" />
      </div>
      <p className="text-xs font-semibold tracking-wider text-rose-700 uppercase">Lỗi 403</p>
      <h1 className="mt-2 text-2xl font-semibold text-slate-950">Không có quyền truy cập</h1>
      <p className="mt-2 max-w-md text-sm text-slate-700">
        Tài khoản của bạn không có quyền mở trang hoặc thao tác trên tài nguyên này.
      </p>
      <Link
        to="/"
        className="mt-6 inline-flex items-center rounded-md bg-blue-700 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-800"
      >
        Quay về trang chính
      </Link>
    </div>
  );
}
