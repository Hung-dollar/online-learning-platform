import { BookOpen, Edit3, MessageSquare, Trash2, Video } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';

import { ErrorAlert } from '../../../shared/ui/ErrorAlert';
import { Modal } from '../../../shared/ui/Modal';
import { useToast } from '../../../shared/ui/toastContext';
import { adminService } from '../services/adminService';

export function AdminCoursesPanel({ courses = [], users = [], onChanged }) {
  const toast = useToast();
  const [editing, setEditing] = useState(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [teacherIds, setTeacherIds] = useState([]);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const [busyDelete, setBusyDelete] = useState(false);
  const [error, setError] = useState(null);

  const teachers = users.filter((u) => u.role === 'teacher');

  const openEdit = (course) => {
    setError(null);
    setEditing(course);
    setTitle(course.title || '');
    setDescription(course.description || '');
    setTeacherIds((course.teachers || []).map((t) => t.id));
  };

  const toggleTeacher = (id) => {
    setTeacherIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!editing || !title.trim()) {
      setError('Tiêu đề khóa học là bắt buộc');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await adminService.updateCourse(editing.id, {
        title: title.trim(),
        description: description.trim(),
        teacher_ids: teacherIds,
      });
      toast.success(`Đã cập nhật khóa học "${title.trim()}"`);
      setEditing(null);
      await onChanged?.();
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setBusyDelete(true);
    try {
      await adminService.deleteCourse(deleting.id);
      toast.success(`Đã xóa khóa học "${deleting.title}"`);
      setDeleting(null);
      await onChanged?.();
    } catch (err) {
      toast.error(err.message || 'Không thể xóa khóa học');
    } finally {
      setBusyDelete(false);
    }
  };

  return (
    <div className="rounded-lg border border-slate-300 bg-white p-6">
      <div className="mb-4 flex items-center gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-md border border-blue-200 bg-blue-50 text-blue-700">
          <BookOpen className="h-4 w-4" />
        </div>
        <div>
          <h2 className="text-base font-semibold text-slate-950">
            Quản lý danh sách khóa học ({courses.length})
          </h2>
          <p className="text-xs text-slate-600">
            Chỉnh sửa thông tin, phân công lại giảng viên hoặc xóa khóa học
          </p>
        </div>
      </div>

      {courses.length === 0 ? (
        <p className="rounded-md border border-dashed border-slate-300 p-6 text-center text-sm text-slate-600">
          Chưa có khóa học nào trong hệ thống.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-md border border-slate-300">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold text-slate-700 uppercase">
              <tr>
                <th className="px-4 py-3">ID</th>
                <th className="px-4 py-3">Tên khóa học</th>
                <th className="px-4 py-3">Giảng viên phụ trách</th>
                <th className="px-4 py-3">Nội dung</th>
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white">
              {courses.map((course) => (
                <tr key={course.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono text-xs text-slate-600">#{course.id}</td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-950">{course.title}</p>
                    <p className="line-clamp-1 text-xs text-slate-600">{course.description}</p>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-700">
                    {(course.teachers || []).length > 0
                      ? course.teachers.map((t) => t.full_name).join(', ')
                      : 'Chưa phân công'}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {course.lecture_count ?? 0} bài · {course.quiz_count ?? 0} quiz
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                      <Link
                        to={`/courses/${course.id}?tab=discussions`}
                        className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-800 hover:border-blue-400 hover:bg-blue-50 hover:text-blue-800"
                        title="Quản lý thảo luận khóa học"
                      >
                        <MessageSquare className="h-3.5 w-3.5" /> Thảo luận
                      </Link>
                      <Link
                        to={`/courses/${course.id}?tab=video`}
                        className="inline-flex items-center gap-1 rounded border border-blue-300 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-800 hover:bg-blue-100"
                        title="Vào phòng học trực tuyến"
                      >
                        <Video className="h-3.5 w-3.5" /> Video
                      </Link>
                      <button
                        type="button"
                        onClick={() => openEdit(course)}
                        className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-800 hover:border-blue-400 hover:bg-blue-50 hover:text-blue-800"
                      >
                        <Edit3 className="h-3.5 w-3.5" /> Sửa
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleting(course)}
                        className="inline-flex items-center gap-1 rounded border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Xóa
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        isOpen={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={`Chỉnh sửa khóa học #${editing?.id || ''}`}
        maxWidth="max-w-lg"
      >
        <ErrorAlert error={error} className="mb-4" />
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label htmlFor="editCourseTitle" className="mb-1 block text-sm font-medium text-slate-800">
              Tiêu đề khóa học
            </label>
            <input
              id="editCourseTitle"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="editCourseDesc" className="mb-1 block text-sm font-medium text-slate-800">
              Mô tả
            </label>
            <textarea
              id="editCourseDesc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
            />
          </div>
          <div>
            <p className="mb-2 text-sm font-medium text-slate-800">Giảng viên phụ trách</p>
            {teachers.length === 0 ? (
              <p className="text-xs text-slate-500">Chưa có tài khoản giảng viên nào.</p>
            ) : (
              <div className="space-y-1.5 rounded-md border border-slate-200 bg-slate-50 p-3">
                {teachers.map((t) => (
                  <label key={t.id} className="flex cursor-pointer items-center gap-2 text-sm text-slate-800">
                    <input
                      type="checkbox"
                      checked={teacherIds.includes(t.id)}
                      onChange={() => toggleTeacher(t.id)}
                      className="h-4 w-4 rounded border-slate-300"
                    />
                    <span>
                      {t.full_name} <span className="text-xs text-slate-500">({t.email})</span>
                      {t.is_banned ? (
                        <span className="ml-1.5 text-xs font-medium text-rose-700">(Đã cấm)</span>
                      ) : null}
                    </span>
                  </label>
                ))}
              </div>
            )}
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60"
            >
              {saving ? 'Đang lưu...' : 'Lưu thay đổi'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title="Xác nhận xóa khóa học"
        maxWidth="max-w-md"
      >
        <p className="text-sm text-slate-700">
          Bạn có chắc muốn xóa khóa học{' '}
          <span className="font-semibold text-slate-950">{deleting?.title}</span>? Mọi bài giảng,
          bài kiểm tra, thảo luận và ghi danh thuộc khóa học sẽ bị xóa.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setDeleting(null)}
            className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={busyDelete}
            onClick={handleDelete}
            className="rounded-md bg-rose-700 px-4 py-2 text-sm font-medium text-white hover:bg-rose-800 disabled:opacity-60"
          >
            {busyDelete ? 'Đang xóa...' : 'Xóa khóa học'}
          </button>
        </div>
      </Modal>
    </div>
  );
}
