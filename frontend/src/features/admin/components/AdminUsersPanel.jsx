import {
  AlertCircle,
  ArrowDownUp,
  Ban,
  CheckCircle2,
  Search,
  Trash2,
  UserCog,
  UserPlus,
} from 'lucide-react';
import { useState } from 'react';

import { Badge } from '../../../shared/ui/Badge';
import { ErrorAlert } from '../../../shared/ui/ErrorAlert';
import { Modal } from '../../../shared/ui/Modal';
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

  const [createOpen, setCreateOpen] = useState(false);
  const [newFullName, setNewFullName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState('learner');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState(null);

  const [deletingUser, setDeletingUser] = useState(null);
  const [deleting, setDeleting] = useState(false);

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

  const handleToggleBan = async (item) => {
    setError(null);
    setUpdatingId(item.id);
    const nextBanned = !item.is_banned;
    try {
      await adminService.updateUserStatus(item.id, nextBanned);
      toast.success(
        nextBanned
          ? `Đã cấm tài khoản ${item.email}`
          : `Đã mở khóa tài khoản ${item.email}`,
      );
      onRoleUpdated?.();
    } catch (err) {
      setError(err);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingUser) return;
    setError(null);
    setDeleting(true);
    try {
      await adminService.deleteUser(deletingUser.id);
      toast.success(`Đã xóa vĩnh viễn tài khoản ${deletingUser.email}`);
      setDeletingUser(null);
      onRoleUpdated?.();
    } catch (err) {
      setError(err);
    } finally {
      setDeleting(false);
    }
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setCreateError(null);
    if (newFullName.trim().length < 2) {
      setCreateError('Họ và tên phải có ít nhất 2 ký tự');
      return;
    }
    if (!newEmail.trim()) {
      setCreateError('Vui lòng nhập email');
      return;
    }
    if (newPassword.length < 6) {
      setCreateError('Mật khẩu khởi tạo phải có ít nhất 6 ký tự');
      return;
    }

    setCreating(true);
    try {
      const res = await adminService.createUser({
        full_name: newFullName.trim(),
        email: newEmail.trim(),
        password: newPassword,
        role: newRole,
      });
      toast.success(
        `Đã tạo tài khoản ${getRoleLabel(res.user?.role || newRole)}: ${res.user?.email}`,
      );
      setCreateOpen(false);
      setNewFullName('');
      setNewEmail('');
      setNewPassword('');
      setNewRole('learner');
      onRoleUpdated?.();
    } catch (err) {
      setCreateError(err);
    } finally {
      setCreating(false);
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
              Tạo mới Học viên/Giảng viên, đổi vai trò, cấm hoặc xóa vĩnh viễn tài khoản
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!usersUnsupported ? (
            <div className="relative w-full sm:w-64">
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

          <button
            type="button"
            onClick={() => {
              setCreateError(null);
              setCreateOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-800"
          >
            <UserPlus className="h-4 w-4" />
            Tạo tài khoản
          </button>
        </div>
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
                  <th className="px-4 py-3">Trạng thái</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {filteredUsers.map((item) => {
                  const isUpdating = updatingId === item.id;
                  const nextRole = item.role === 'learner' ? 'teacher' : 'learner';
                  const isBanned = Boolean(item.is_banned);
                  return (
                    <tr key={item.id} className={isBanned ? 'bg-rose-50/40' : 'hover:bg-slate-50'}>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">#{item.id}</td>
                      <td className="px-4 py-3 font-medium text-slate-950">{item.full_name}</td>
                      <td className="px-4 py-3 text-slate-700">{item.email}</td>
                      <td className="px-4 py-3">
                        <Badge variant={getRoleBadgeVariant(item.role)}>
                          {getRoleLabel(item.role)}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        {isBanned ? (
                          <Badge variant="rose">Đã cấm</Badge>
                        ) : (
                          <Badge variant="emerald">Hoạt động</Badge>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {item.role === 'admin' ? (
                          <span className="text-xs text-slate-600">Quản trị cố định</span>
                        ) : (
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            <button
                              type="button"
                              disabled={isUpdating}
                              onClick={() => handleChangeRole(item.id, nextRole)}
                              className={`inline-flex items-center gap-1 rounded border px-2.5 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 ${
                                item.role === 'learner'
                                  ? 'border-blue-300 bg-blue-50 text-blue-800 hover:bg-blue-100'
                                  : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                              }`}
                            >
                              <ArrowDownUp className="h-3.5 w-3.5" />
                              {item.role === 'learner' ? 'Lên GV' : 'Về HV'}
                            </button>

                            <button
                              type="button"
                              disabled={isUpdating}
                              onClick={() => handleToggleBan(item)}
                              title={isBanned ? 'Mở khóa tài khoản' : 'Cấm tài khoản đăng nhập'}
                              className={`inline-flex items-center gap-1 rounded border px-2.5 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 ${
                                isBanned
                                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                                  : 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                              }`}
                            >
                              {isBanned ? (
                                <>
                                  <CheckCircle2 className="h-3.5 w-3.5" /> Mở khóa
                                </>
                              ) : (
                                <>
                                  <Ban className="h-3.5 w-3.5" /> Cấm
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              disabled={isUpdating}
                              onClick={() => setDeletingUser(item)}
                              title="Xóa vĩnh viễn tài khoản"
                              className="inline-flex items-center gap-1 rounded border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" /> Xóa
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-sm text-slate-600">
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

      {/* Modal tạo trực tiếp tài khoản */}
      <Modal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Tạo tài khoản mới"
        maxWidth="max-w-md"
      >
        <ErrorAlert error={createError} className="mb-4" />
        <form onSubmit={handleCreateUser} className="space-y-4">
          <div>
            <label htmlFor="newUserFullName" className="mb-1 block text-sm font-medium text-slate-800">
              Họ và tên <span className="text-rose-600">*</span>
            </label>
            <input
              id="newUserFullName"
              type="text"
              value={newFullName}
              onChange={(e) => setNewFullName(e.target.value)}
              placeholder="Ví dụ: Teacher 03 hoặc Learner 13"
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-950 focus:border-blue-700 focus:ring-2 focus:ring-blue-100 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="newUserEmail" className="mb-1 block text-sm font-medium text-slate-800">
              Email <span className="text-rose-600">*</span>
            </label>
            <input
              id="newUserEmail"
              type="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="name@hust.edu.vn"
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-950 focus:border-blue-700 focus:ring-2 focus:ring-blue-100 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="newUserPassword" className="mb-1 block text-sm font-medium text-slate-800">
              Mật khẩu khởi tạo <span className="text-rose-600">*</span>
            </label>
            <input
              id="newUserPassword"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Tối thiểu 6 ký tự"
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-950 focus:border-blue-700 focus:ring-2 focus:ring-blue-100 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="newUserRole" className="mb-1 block text-sm font-medium text-slate-800">
              Vai trò
            </label>
            <select
              id="newUserRole"
              value={newRole}
              onChange={(e) => setNewRole(e.target.value)}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 focus:border-blue-700 focus:ring-2 focus:ring-blue-100 focus:outline-none"
            >
              <option value="learner">Học viên (learner)</option>
              <option value="teacher">Giảng viên (teacher)</option>
            </select>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={creating}
              className="rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60"
            >
              {creating ? 'Đang tạo...' : 'Tạo tài khoản'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal xác nhận xóa vĩnh viễn tài khoản */}
      <Modal
        isOpen={Boolean(deletingUser)}
        onClose={() => setDeletingUser(null)}
        title="Xác nhận xóa vĩnh viễn tài khoản"
        maxWidth="max-w-md"
      >
        <p className="text-sm text-slate-700">
          Bạn có chắc muốn xóa vĩnh viễn tài khoản{' '}
          <span className="font-semibold text-slate-950">
            {deletingUser?.full_name} ({deletingUser?.email})
          </span>
          ? Toàn bộ ghi danh, lịch sử làm bài và bình luận liên quan của người dùng này sẽ bị xóa và
          không thể khôi phục.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setDeletingUser(null)}
            className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={handleConfirmDelete}
            className="rounded-md bg-rose-700 px-4 py-2 text-sm font-medium text-white hover:bg-rose-800 disabled:opacity-60"
          >
            {deleting ? 'Đang xóa...' : 'Xóa vĩnh viễn'}
          </button>
        </div>
      </Modal>
    </div>
  );
}
