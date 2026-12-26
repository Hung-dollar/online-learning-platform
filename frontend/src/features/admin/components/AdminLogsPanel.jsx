import { History, RefreshCw, Search } from 'lucide-react';
import { useState } from 'react';

import { Badge } from '../../../shared/ui/Badge';
import { formatDateTime } from '../../../shared/utils/formatters';

export function AdminLogsPanel({
  logs,
  onRefresh,
  refreshing,
  searchTerm = '',
  onSearchChange = null,
  pagination = null,
  onPageChange = null,
}) {
  const [localQuery, setLocalQuery] = useState('');
  const activeQuery = onSearchChange ? searchTerm : localQuery;
  const setActiveQuery = onSearchChange || setLocalQuery;

  const filteredLogs = onSearchChange
    ? logs
    : logs.filter((log) => {
        const q = activeQuery.trim().toLowerCase();
        if (!q) return true;
        return (
          (log.actor_email || '').toLowerCase().includes(q) ||
          (log.action || '').toLowerCase().includes(q) ||
          (log.target || '').toLowerCase().includes(q)
        );
      });

  return (
    <div className="rounded-lg border border-slate-300 bg-white p-6">
      <div className="mb-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-md border border-blue-200 bg-blue-50 text-blue-700">
            <History className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-950">
              Nhật ký hệ thống (Audit Logs)
            </h2>
            <p className="text-xs text-slate-600">
              Theo dõi các thao tác tạo khóa học và thay đổi phân quyền người dùng
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={activeQuery}
              onChange={(e) => setActiveQuery(e.target.value)}
              placeholder="Lọc email, action, đối tượng..."
              className="w-full rounded-md border border-slate-300 py-2 pr-3 pl-9 text-sm text-slate-950 placeholder:text-slate-400 outline-none transition-colors focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
            />
          </div>
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-800 transition-colors hover:border-blue-400 hover:bg-blue-50 hover:text-blue-800 disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            Làm mới
          </button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-md border border-slate-300">
        <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
          <thead className="bg-slate-50 text-xs font-semibold tracking-wide text-slate-700 uppercase">
            <tr>
              <th className="px-4 py-3">ID</th>
              <th className="px-4 py-3">Người thực hiện</th>
              <th className="px-4 py-3">Hành động</th>
              <th className="px-4 py-3">Đối tượng</th>
              <th className="px-4 py-3">Thời gian</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 bg-white">
            {filteredLogs.map((log) => (
              <tr key={log.id} className="hover:bg-slate-50">
                <td className="px-4 py-3 font-mono text-xs text-slate-600">#{log.id}</td>
                <td className="px-4 py-3 font-medium text-slate-950">
                  {log.actor_email || 'Hệ thống'}
                </td>
                <td className="px-4 py-3">
                  <Badge variant={log.action?.startsWith('CREATE') ? 'emerald' : 'blue'}>
                    {log.action}
                  </Badge>
                </td>
                <td className="px-4 py-3 font-mono text-xs text-slate-800">{log.target}</td>
                <td className="px-4 py-3 text-slate-700">{formatDateTime(log.created_at)}</td>
              </tr>
            ))}
            {filteredLogs.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-sm text-slate-600">
                  Chưa có bản ghi nhật ký nào phù hợp
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      {pagination && onPageChange && pagination.total_pages > 1 ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-700">
          <span>
            Trang <strong>{pagination.page}</strong> / {pagination.total_pages} (tổng{' '}
            {pagination.total} bản ghi)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={pagination.page <= 1}
              onClick={() => onPageChange(pagination.page - 1)}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 font-medium hover:bg-slate-50 disabled:opacity-50"
            >
              ← Trước
            </button>
            <button
              type="button"
              disabled={pagination.page >= pagination.total_pages}
              onClick={() => onPageChange(pagination.page + 1)}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 font-medium hover:bg-slate-50 disabled:opacity-50"
            >
              Sau →
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
