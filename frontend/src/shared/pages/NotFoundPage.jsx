import { Compass } from 'lucide-react';
import { Link } from 'react-router-dom';

export function NotFoundPage() {
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center px-4 text-center">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-lg border border-slate-300 bg-slate-50 text-blue-700">
        <Compass className="h-7 w-7" />
      </div>
      <p className="text-xs font-semibold tracking-wider text-blue-700 uppercase">Lỗi 404</p>
      <h1 className="mt-2 text-2xl font-semibold text-slate-950">Không tìm thấy trang</h1>
      <p className="mt-2 max-w-md text-sm text-slate-700">
        Đường dẫn bạn vừa truy cập không tồn tại hoặc đã được thay đổi.
      </p>
      <Link
        to="/"
        className="mt-6 inline-flex items-center rounded-md bg-blue-700 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-800"
      >
        Về trang chủ
      </Link>
    </div>
  );
}
