import { BookOpen, CheckCircle2, Edit3, FileText, Lock, PlayCircle, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';

import { EmptyState } from '../../../shared/ui/EmptyState';
import { Modal } from '../../../shared/ui/Modal';
import { useToast } from '../../../shared/ui/toastContext';
import { lectureService } from '../services/lectureService';
import { LectureFormModal } from './LectureFormModal';
import { LectureViewer } from './LectureViewer';

export function LecturesTab({
  courseId,
  lectures = [],
  isCourseTeacher,
  isEnrolled,
  userRole,
  initialLectureId = null,
  onLecturesChanged,
  onEnrollRequest,
}) {
  const toast = useToast();
  const sortedLectures = [...lectures].sort(
    (a, b) => (a.order_index || 0) - (b.order_index || 0),
  );

  const [selectedId, setSelectedId] = useState(
    initialLectureId ? Number(initialLectureId) : sortedLectures[0]?.id || null,
  );
  const [formOpen, setFormOpen] = useState(false);
  const [editingLecture, setEditingLecture] = useState(null);
  const [deletingLecture, setDeletingLecture] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [togglingComplete, setTogglingComplete] = useState(false);

  const effectiveSelectedId = sortedLectures.some((l) => l.id === selectedId)
    ? selectedId
    : sortedLectures[0]?.id ?? null;

  const canViewContent = isCourseTeacher || userRole === 'admin' || isEnrolled;

  if (!canViewContent) {
    return (
      <div className="flex flex-col items-center justify-center rounded-lg border border-slate-300 bg-white px-6 py-12 text-center">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-md border border-amber-300 bg-amber-50 text-amber-700">
          <Lock className="h-6 w-6" />
        </div>
        <h3 className="text-base font-semibold text-slate-950">
          Bạn chưa ghi danh vào khóa học này
        </h3>
        <p className="mt-1 max-w-md text-sm text-slate-700">
          Hãy đăng ký khóa học để xem toàn bộ {sortedLectures.length} bài giảng, làm bài kiểm
          tra và tham gia thảo luận.
        </p>
        {onEnrollRequest ? (
          <button
            type="button"
            onClick={onEnrollRequest}
            className="mt-5 rounded-md bg-blue-700 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-800"
          >
            Đăng ký khóa học ngay
          </button>
        ) : null}
      </div>
    );
  }

  const selectedLecture = sortedLectures.find((l) => l.id === effectiveSelectedId) || null;

  const handleOpenCreate = () => {
    setEditingLecture(null);
    setFormOpen(true);
  };

  const handleOpenEdit = (lecture, e) => {
    e.stopPropagation();
    setEditingLecture(lecture);
    setFormOpen(true);
  };

  const handleSaveLecture = async (payload) => {
    if (editingLecture) {
      const res = await lectureService.updateLecture(editingLecture.id, payload);
      toast.success('Đã cập nhật bài giảng');
      setSelectedId(res.lecture?.id || editingLecture.id);
    } else {
      const res = await lectureService.createLecture(courseId, payload);
      toast.success('Đã thêm bài giảng mới');
      if (res.lecture?.id) {
        setSelectedId(res.lecture.id);
      }
    }
    await onLecturesChanged?.();
  };

  const handleConfirmDelete = async () => {
    if (!deletingLecture) return;
    setDeleting(true);
    try {
      await lectureService.deleteLecture(deletingLecture.id);
      toast.success(`Đã xóa "${deletingLecture.title}"`);
      setDeletingLecture(null);
      await onLecturesChanged?.();
    } catch (err) {
      toast.error(err.message || 'Không thể xóa bài giảng');
    } finally {
      setDeleting(false);
    }
  };

  const handleToggleComplete = async (lecture) => {
    setTogglingComplete(true);
    try {
      if (lecture.is_completed) {
        await lectureService.uncompleteLecture(lecture.id);
        toast.info('Đã bỏ đánh dấu hoàn thành bài giảng');
      } else {
        const res = await lectureService.completeLecture(lecture.id);
        toast.success(
          `Hoàn thành bài giảng! Tiến độ khóa học: ${res.progress?.progress_percent ?? 0}%`,
        );
      }
      await onLecturesChanged?.();
    } catch (err) {
      toast.error(err.message || 'Không thể cập nhật tiến độ');
    } finally {
      setTogglingComplete(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-950">
            Nội dung bài giảng ({sortedLectures.length})
          </h3>
          <p className="text-xs text-slate-600">
            Lộ trình học tập được sắp xếp theo thứ tự giảng viên thiết lập
          </p>
        </div>

        {isCourseTeacher ? (
          <button
            type="button"
            onClick={handleOpenCreate}
            className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-800"
          >
            <Plus className="h-4 w-4" />
            Thêm bài giảng
          </button>
        ) : null}
      </div>

      {sortedLectures.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="Chưa có bài giảng nào"
          description={
            isCourseTeacher
              ? 'Hãy bấm "Thêm bài giảng" để đăng video hoặc tài liệu đầu tiên cho khóa học.'
              : 'Giảng viên chưa đăng tải bài giảng nào cho khóa học này.'
          }
          action={
            isCourseTeacher ? (
              <button
                type="button"
                onClick={handleOpenCreate}
                className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800"
              >
                <Plus className="h-4 w-4" />
                Đăng bài giảng đầu tiên
              </button>
            ) : null
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-2 lg:col-span-4 xl:col-span-3">
            {sortedLectures.map((lecture, idx) => {
              const active = lecture.id === selectedLecture?.id;
              const isVideo = lecture.content_type === 'video';
              return (
                <div
                  key={lecture.id}
                  onClick={() => setSelectedId(lecture.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedId(lecture.id);
                    }
                  }}
                  className={`group flex cursor-pointer items-start justify-between gap-2 rounded-md border p-3.5 transition-colors ${
                    active
                      ? 'border-blue-600 bg-blue-50'
                      : 'border-slate-300 bg-white hover:border-slate-400 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex min-w-0 items-start gap-2.5">
                    <span
                      className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded text-xs font-semibold ${
                        active
                          ? 'bg-blue-700 text-white'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {lecture.order_index || idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p
                        className={`line-clamp-2 text-sm font-medium ${
                          active ? 'text-blue-950' : 'text-slate-900'
                        }`}
                      >
                        {lecture.title}
                      </p>
                      <span className="mt-1 inline-flex items-center gap-1 text-xs text-slate-600">
                        {isVideo ? (
                          <>
                            <PlayCircle className="h-3.5 w-3.5 text-blue-700" /> Video
                          </>
                        ) : (
                          <>
                            <FileText className="h-3.5 w-3.5 text-emerald-700" /> Bài viết
                          </>
                        )}
                        {userRole === 'learner' && isEnrolled && lecture.is_completed ? (
                          <span className="ml-1 inline-flex items-center gap-0.5 font-medium text-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Xong
                          </span>
                        ) : null}
                      </span>
                    </div>
                  </div>

                  {isCourseTeacher ? (
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={(e) => handleOpenEdit(lecture, e)}
                        className="rounded p-1.5 text-slate-500 transition-colors hover:bg-white hover:text-blue-700"
                        title="Sửa bài giảng"
                        aria-label={`Sửa ${lecture.title}`}
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeletingLecture(lecture);
                        }}
                        className="rounded p-1.5 text-slate-500 transition-colors hover:bg-white hover:text-rose-700"
                        title="Xóa bài giảng"
                        aria-label={`Xóa ${lecture.title}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>

          <div className="lg:col-span-8 xl:col-span-9">
            <LectureViewer
              lecture={selectedLecture}
              canToggleComplete={userRole === 'learner' && isEnrolled}
              togglingComplete={togglingComplete}
              onToggleComplete={handleToggleComplete}
            />
          </div>
        </div>
      )}

      <LectureFormModal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        onSubmit={handleSaveLecture}
        initialLecture={editingLecture}
        defaultOrderIndex={sortedLectures.length + 1}
      />

      <Modal
        isOpen={Boolean(deletingLecture)}
        onClose={() => setDeletingLecture(null)}
        title="Xác nhận xóa bài giảng"
        maxWidth="max-w-md"
      >
        <p className="text-sm text-slate-700">
          Bạn có chắc muốn xóa bài giảng{' '}
          <span className="font-semibold text-slate-950">
            &ldquo;{deletingLecture?.title}&rdquo;
          </span>
          ? Hành động này không thể hoàn tác.
        </p>
        <div className="mt-5 flex justify-end gap-2.5">
          <button
            type="button"
            autoFocus
            onClick={() => setDeletingLecture(null)}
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
            {deleting ? 'Đang xóa...' : 'Xóa bài giảng'}
          </button>
        </div>
      </Modal>
    </div>
  );
}
