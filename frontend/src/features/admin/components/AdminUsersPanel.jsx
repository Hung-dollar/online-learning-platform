import { AlertCircle, ArrowDownUp, Search, UserCog } from 'lucide-react';
import { useState } from 'react';

import { Badge } from '../../../shared/ui/Badge';
import { ErrorAlert } from '../../../shared/ui/ErrorAlert';
import { useToast } from '../../../shared/ui/toastContext';
import { getRoleBadgeVariant, getRoleLabel } from '../../../shared/utils/formatters';
import { adminService } from '../services/adminService';

export function AdminUsersPanel({
  users,
  usersUnsupported,
  onRoleUpdated,
  searchTerm = '',
  onSearchChange = null,
  pagination = null,
  onPageChange = null,
}) {
  const toast = useToast();
  const [localSearch, setLocalSearch] = useState('');
  const [updatingId, setUpdatingId] = useState(null);
  const [error, setError] = useState(null);

  const [manualUserId, setManualUserId] = useState('');
  const [manualRole, setManualRole] = useState('teacher');

  const activeSearch = onSearchChange ? searchTerm : localSearch;
  const setActiveSearch = onSearchChange || setLocalSearch;

  const handleChangeRole = async (userId, nextRole) => {
    setError(null);
    setUpdatingId(userId);
    try {
      const res = await adminService.updateUserRole(userId, nextRole);
      toast.success(
        `Đã cập nhật quyền user #${userId} thành ${getRoleLabel(res.user?.role || nextRole)}`,
      );
      onRoleUpdated?.();
    } catch (err) {
      setError(err);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleManualSubmit = async (e) => {
    e.preventDefault();
    const id = Number(manualUserId.trim());
    if (!Number.isInteger(id) || id <= 0) {
      setError('Vui lòng nhập User ID hợp lệ (số nguyên dương)');
      return;
    }
    await handleChangeRole(id, manualRole);
    setManualUserId('');
  };

  const filteredUsers = onSearchChange
    ? users
    : users.filter((u) => {
        const q = activeSearch.trim().toLowerCase();
        if (!q) return true;
        return (
          u.full_name.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          String(u.id) === q
        );
      });

  return (
    <div className="rounded-lg border border-slate-300 bg-white p-6">
      <div className="mb-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-md border border-blue-200 bg-blue-50 text-blue-700">
            <UserCog className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-950">
              Quản lý tài khoản &amp; Phân quyền
            </h2>
            <p className="text-xs text-slate-600">
              Nâng quyền Học viên lên Giảng viên hoặc điều chỉnh vai trò hệ thống
            </p>
          </div>
        </div>

        {!usersUnsupported ? (
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={activeSearch}
              onChange={(e) => setActiveSearch(e.target.value)}
              placeholder="Tìm tên, email..."
              className="w-full rounded-md border border-slate-300 py-2 pr-3 pl-9 text-sm text-slate-950 placeholder:text-slate-400 outline-none transition-colors focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
            />
          </div>
        ) : null}
      </div>

      <ErrorAlert error={error} className="mb-5" />

      {usersUnsupported ? (
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-md border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
            <div>
              <p className="font-semibold">Backend chưa có endpoint GET /api/admin/users</p>
              <p className="mt-0.5 text-xs text-amber-900">
                Hiện bạn vẫn có thể gọi trực tiếp <code>PATCH /api/admin/users/&lt;id&gt;/role</code>{' '}
                bằng biểu mẫu nhập User ID thủ công dưới đây.
              </p>
            </div>
          </div>

          <form
            onSubmit={handleManualSubmit}
            className="grid grid-cols-1 gap-3 rounded-md border border-slate-300 bg-slate-50 p-4 sm:grid-cols-3"
          >
            <div>
              <label htmlFor="manualUserId" className="mb-1 block text-xs font-medium text-slate-800">
                User ID
              </label>
              <input
                id="manualUserId"
                type="number"
                min={1}
                value={manualUserId}
                onChange={(e) => setManualUserId(e.target.value)}
                placeholder="Ví dụ: 2"
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 outline-none focus:border-blue-700"
              />
            </div>

            <div>
              <label htmlFor="manualRole" className="mb-1 block text-xs font-medium text-slate-800">
                Vai trò mới
              </label>
              <select
                id="manualRole"
                value={manualRole}
                onChange={(e) => setManualRole(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 outline-none focus:border-blue-700"
              >
                <option value="teacher">Giảng viên (teacher)</option>
                <option value="learner">Học viên (learner)</option>
              </select>
            </div>

            <div className="flex items-end">
              <button
                type="submit"
                disabled={updatingId !== null}
                className="w-full rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-60"
              >
                Cập nhật quyền
              </button>
            </div>
          </form>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="overflow-x-auto rounded-md border border-slate-300">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold tracking-wide text-slate-700 uppercase">
                <tr>
                  <th className="px-4 py-3">ID</th>
                  <th className="px-4 py-3">Họ và tên</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Vai trò</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {filteredUsers.map((item) => {
                  const isUpdating = updatingId === item.id;
                  const nextRole = item.role === 'learner' ? 'teacher' : 'learner';
                  return (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">#{item.id}</td>
                      <td className="px-4 py-3 font-medium text-slate-950">{item.full_name}</td>
                      <td className="px-4 py-3 text-slate-700">{item.email}</td>
                      <td className="px-4 py-3">
                        <Badge variant={getRoleBadgeVariant(item.role)}>
                          {getRoleLabel(item.role)}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {item.role === 'admin' ? (
                          <span className="text-xs text-slate-600">Quản trị cố định</span>
                        ) : (
                          <button
                            type="button"
                            disabled={isUpdating}
                            onClick={() => handleChangeRole(item.id, nextRole)}
                            className={`inline-flex items-center gap-1.5 rounded border px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 ${
                              item.role === 'learner'
                                ? 'border-blue-300 bg-blue-50 text-blue-800 hover:bg-blue-100'
                                : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                            }`}
                          >
                            <ArrowDownUp className="h-3.5 w-3.5" />
                            {isUpdating
                              ? 'Đang lưu...'
                              : item.role === 'learner'
                                ? 'Nâng lên Giảng viên'
                                : 'Hạ về Học viên'}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-sm text-slate-600">
                      Không tìm thấy tài khoản phù hợp
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>

          {pagination && onPageChange && pagination.total_pages > 1 ? (
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-700">
              <span>
                Trang <strong>{pagination.page}</strong> / {pagination.total_pages} (tổng{' '}
                {pagination.total} tài khoản)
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
      )}
    </div>
  );
}
