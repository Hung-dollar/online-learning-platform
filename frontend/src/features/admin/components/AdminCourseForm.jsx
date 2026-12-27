import { AlertCircle, BookPlus, Check } from 'lucide-react';
import { useState } from 'react';

import { ErrorAlert } from '../../../shared/ui/ErrorAlert';
import { useToast } from '../../../shared/ui/toastContext';
import { adminService } from '../services/adminService';

export function AdminCourseForm({ users, usersUnsupported, onCourseCreated }) {
  const toast = useToast();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [selectedTeacherIds, setSelectedTeacherIds] = useState([]);
  const [manualTeacherIds, setManualTeacherIds] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const teachers = users.filter((u) => u.role === 'teacher' && !u.is_banned);

  const toggleTeacher = (id) => {
    setSelectedTeacherIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (!title.trim()) {
      setError('Vui lòng nhập tên khóa học');
      return;
    }

    const teacherIds = usersUnsupported
      ? manualTeacherIds
          .split(',')
          .map((s) => Number(s.trim()))
          .filter((n) => Number.isInteger(n) && n > 0)
      : selectedTeacherIds;

    setSubmitting(true);
    try {
      const res = await adminService.createCourse({
        title: title.trim(),
        description: description.trim(),
        teacher_ids: teacherIds,
      });
      toast.success(`Đã tạo khóa học "${res.course?.title || title.trim()}"`);
      setTitle('');
      setDescription('');
      setSelectedTeacherIds([]);
      setManualTeacherIds('');
      onCourseCreated?.(res.course);
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rounded-lg border border-slate-300 bg-white p-6">
      <div className="mb-5 flex items-center gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-md border border-blue-200 bg-blue-50 text-blue-700">
          <BookPlus className="h-4 w-4" />
        </div>
        <div>
          <h2 className="text-base font-semibold text-slate-950">Tạo khóa học mới</h2>
          <p className="text-xs text-slate-600">
            Khởi tạo khóa học và gán phạm vi giảng viên phụ trách (course_teachers)
          </p>
        </div>
      </div>

      <ErrorAlert error={error} className="mb-5" />

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <div>
              <label htmlFor="courseTitle" className="mb-1.5 block text-sm font-medium text-slate-800">
                Tên khóa học <span className="text-rose-600">*</span>
              </label>
              <input
                id="courseTitle"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ví dụ: IT4409 — Công nghệ Web và Dịch vụ Trực tuyến"
                className="w-full rounded-md border border-slate-300 px-3.5 py-2.5 text-sm text-slate-950 placeholder:text-slate-400 outline-none transition-colors focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <div>
              <label htmlFor="courseDesc" className="mb-1.5 block text-sm font-medium text-slate-800">
                Mô tả khóa học
              </label>
              <textarea
                id="courseDesc"
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Mục tiêu môn học, nội dung chính và yêu cầu..."
                className="w-full rounded-md border border-slate-300 px-3.5 py-2.5 text-sm text-slate-950 placeholder:text-slate-400 outline-none transition-colors focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
              />
            </div>
          </div>

          <div className="lg:col-span-5">
            <span className="mb-1.5 block text-sm font-medium text-slate-800">
              Gán giảng viên phụ trách
            </span>

            {usersUnsupported ? (
              <div className="space-y-2.5">
                <div className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    Backend TV1 chưa có endpoint <code>GET /api/admin/users</code> nên chưa thể tải
                    danh sách giảng viên tự động. Hãy nhập danh sách ID giảng viên cách nhau bởi dấu
                    phẩy.
                  </span>
                </div>
                <input
                  type="text"
                  value={manualTeacherIds}
                  onChange={(e) => setManualTeacherIds(e.target.value)}
                  placeholder="Ví dụ: 2, 3"
                  className="w-full rounded-md border border-slate-300 px-3.5 py-2.5 text-sm text-slate-950 outline-none transition-colors focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
                />
              </div>
            ) : teachers.length === 0 ? (
              <p className="rounded-md border border-dashed border-slate-300 p-4 text-sm text-slate-600">
                Chưa có tài khoản nào mang vai trò Giảng viên. Hãy nâng quyền ở tab &ldquo;Quản lý
                tài khoản&rdquo; trước.
              </p>
            ) : (
              <div className="space-y-2">
                {teachers.map((teacher) => {
                  const checked = selectedTeacherIds.includes(teacher.id);
                  return (
                    <button
                      key={teacher.id}
                      type="button"
                      onClick={() => toggleTeacher(teacher.id)}
                      className={`flex w-full items-center justify-between rounded-md border p-3 text-left transition-colors ${
                        checked
                          ? 'border-blue-600 bg-blue-50'
                          : 'border-slate-300 bg-white hover:border-slate-400'
                      }`}
                    >
                      <div className="min-w-0 pr-3">
                        <p className="truncate text-sm font-medium text-slate-950">
                          {teacher.full_name}
                        </p>
                        <p className="truncate text-xs text-slate-600">
                          #{teacher.id} · {teacher.email}
                        </p>
                      </div>
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                          checked
                            ? 'border-blue-700 bg-blue-700 text-white'
                            : 'border-slate-400 bg-white'
                        }`}
                      >
                        {checked ? <Check className="h-3.5 w-3.5" /> : null}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="flex justify-end border-t border-slate-200 pt-4">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-60"
          >
            <BookPlus className="h-4 w-4" />
            {submitting ? 'Đang tạo khóa học...' : 'Tạo khóa học'}
          </button>
        </div>
      </form>
    </div>
  );
}
