import { MessageSquare } from 'lucide-react';

export function DiscussionsTab({ courseId }) {
  return (
    <div className="rounded-lg border border-dashed border-slate-300 bg-white p-10 text-center">
      <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-md border border-blue-200 bg-blue-50 text-blue-700">
        <MessageSquare className="h-5 w-5" />
      </div>
      <h3 className="text-base font-semibold text-slate-950">
        Thảo luận khóa học #{courseId} (Module TV5 — T5.1)
      </h3>
      <p className="mx-auto mt-1.5 max-w-lg text-sm text-slate-600">
        Khu vực này được giữ chỗ sẵn cho TV5 tích hợp giao diện Hỏi-Đáp &amp; Bình luận theo
        Contract 4 (<code>/api/courses/{courseId}/discussions</code>) mà không gây xung đột mã nguồn.
      </p>
    </div>
  );
}
