import { useState } from 'react';

import { ErrorAlert } from '../../../shared/ui/ErrorAlert';
import { Modal } from '../../../shared/ui/Modal';

function LectureFormBody({ onClose, onSubmit, initialLecture, defaultOrderIndex }) {
  const isEditing = Boolean(initialLecture);
  const [title, setTitle] = useState(initialLecture?.title || '');
  const [contentType, setContentType] = useState(initialLecture?.content_type || 'article');
  const [contentUrl, setContentUrl] = useState(initialLecture?.content_url || '');
  const [body, setBody] = useState(initialLecture?.body || '');
  const [orderIndex, setOrderIndex] = useState(initialLecture?.order_index || defaultOrderIndex);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (!title.trim()) {
      setError('Vui lòng nhập tiêu đề bài giảng');
      return;
    }
    if (contentType === 'video' && !contentUrl.trim()) {
      setError('Bài giảng dạng Video cần nhập đường dẫn (YouTube hoặc URL video)');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        title: title.trim(),
        content_type: contentType,
        content_url: contentType === 'video' ? contentUrl.trim() : '',
        body: body.trim(),
        order_index: Number(orderIndex) || 1,
      });
      onClose();
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <ErrorAlert error={error} className="mb-4" />

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="lecTitle" className="mb-1.5 block text-sm font-medium text-slate-800">
            Tiêu đề bài giảng <span className="text-rose-600">*</span>
          </label>
          <input
            id="lecTitle"
            type="text"
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ví dụ: Bài 4: Tối ưu truy vấn SQL"
            className="w-full rounded-md border border-slate-300 px-3.5 py-2.5 text-sm text-slate-950 placeholder:text-slate-400 outline-none transition-colors focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="lecType" className="mb-1.5 block text-sm font-medium text-slate-800">
              Loại bài giảng
            </label>
            <select
              id="lecType"
              value={contentType}
              onChange={(e) => setContentType(e.target.value)}
              className="w-full rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-950 outline-none transition-colors focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
            >
              <option value="article">Bài viết (Article)</option>
              <option value="video">Video (YouTube / MP4)</option>
            </select>
          </div>

          <div>
            <label htmlFor="lecOrder" className="mb-1.5 block text-sm font-medium text-slate-800">
              Thứ tự hiển thị
            </label>
            <input
              id="lecOrder"
              type="number"
              min={1}
              value={orderIndex}
              onChange={(e) => setOrderIndex(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3.5 py-2.5 text-sm text-slate-950 outline-none transition-colors focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
            />
          </div>
        </div>

        {contentType === 'video' ? (
          <div>
            <label htmlFor="lecUrl" className="mb-1.5 block text-sm font-medium text-slate-800">
              URL Video (hỗ trợ link YouTube hoặc MP4) <span className="text-rose-600">*</span>
            </label>
            <input
              id="lecUrl"
              type="url"
              value={contentUrl}
              onChange={(e) => setContentUrl(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=..."
              className="w-full rounded-md border border-slate-300 px-3.5 py-2.5 text-sm text-slate-950 placeholder:text-slate-400 outline-none transition-colors focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
            />
          </div>
        ) : null}

        <div>
          <label htmlFor="lecBody" className="mb-1.5 block text-sm font-medium text-slate-800">
            Nội dung chi tiết / Ghi chú bài học
          </label>
          <textarea
            id="lecBody"
            rows={6}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Nhập nội dung bài giảng hoặc tóm tắt kiến thức trọng tâm..."
            className="w-full rounded-md border border-slate-300 px-3.5 py-2.5 text-sm text-slate-950 placeholder:text-slate-400 outline-none transition-colors focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
          />
        </div>

        <div className="flex justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-md bg-blue-700 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-60"
          >
            {submitting ? 'Đang lưu...' : isEditing ? 'Lưu thay đổi' : 'Đăng bài giảng'}
          </button>
        </div>
      </form>
    </>
  );
}

export function LectureFormModal({
  isOpen,
  onClose,
  onSubmit,
  initialLecture = null,
  defaultOrderIndex = 1,
}) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={initialLecture ? 'Chỉnh sửa bài giảng' : 'Thêm bài giảng mới'}
    >
      {isOpen ? (
        <LectureFormBody
          key={initialLecture?.id ?? 'new'}
          onClose={onClose}
          onSubmit={onSubmit}
          initialLecture={initialLecture}
          defaultOrderIndex={defaultOrderIndex}
        />
      ) : null}
    </Modal>
  );
}
