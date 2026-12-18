import { Users } from 'lucide-react';

import { formatDateTime } from '../../shared/utils/formatters';

export function TeacherStudentsTab({ students = [] }) {
  return (
    <div className="space-y-4 rounded-lg border border-slate-300 bg-white p-6">
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-md border border-blue-200 bg-blue-50 text-blue-700">
            <Users className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-slate-950">
              Danh sách học viên đã ghi danh ({students.length})
            </h3>
            <p className="text-xs text-slate-600">
              Slot sẵn cho TV5 (T5.4) mở rộng thêm tiến độ quiz &amp; nút mở phòng học nhanh
            </p>
          </div>
        </div>
      </div>

      {students.length === 0 ? (
        <p className="rounded-md border border-dashed border-slate-300 p-6 text-center text-sm text-slate-600">
          Chưa có học viên nào đăng ký khóa học này.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-md border border-slate-300">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold tracking-wide text-slate-700 uppercase">
              <tr>
                <th className="px-4 py-3">ID</th>
                <th className="px-4 py-3">Họ và tên</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Ngày ghi danh</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white">
              {students.map((st) => (
                <tr key={st.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono text-xs text-slate-600">#{st.id}</td>
                  <td className="px-4 py-3 font-medium text-slate-950">{st.full_name}</td>
                  <td className="px-4 py-3 text-slate-700">{st.email || '—'}</td>
                  <td className="px-4 py-3 text-slate-700">{formatDateTime(st.enrolled_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
