import { Video } from 'lucide-react';

export function VideoCallTab({ courseId }) {
  return (
    <div className="rounded-lg border border-dashed border-slate-300 bg-white p-10 text-center">
      <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-md border border-blue-200 bg-blue-50 text-blue-700">
        <Video className="h-5 w-5" />
      </div>
      <h3 className="text-base font-semibold text-slate-950">
        Phòng học Video trực tuyến (Module TV5 — T5.2 &amp; T5.3)
      </h3>
      <p className="mx-auto mt-1.5 max-w-lg text-sm text-slate-600">
        Khu vực này được giữ chỗ sẵn cho TV5 tích hợp LiveKit React SDK kết nối phòng{' '}
        <code>course_{courseId}</code> qua Contract 4 (
        <code>POST /api/courses/{courseId}/video-calls/token</code>).
      </p>
    </div>
  );
}
