import {
  Bold,
  Code,
  Eye,
  Heading2,
  ImagePlus,
  Link2,
  List,
  Loader2,
  PenLine,
} from 'lucide-react';
import { useRef, useState } from 'react';

import { ErrorAlert } from '../../../shared/ui/ErrorAlert';
import { MarkdownContent } from '../../../shared/ui/MarkdownContent';
import { Modal } from '../../../shared/ui/Modal';
import { lectureService } from '../services/lectureService';

const ALLOWED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];

function LectureFormBody({
  onClose,
  onSubmit,
  initialLecture,
  defaultOrderIndex,
  existingChapters,
  defaultChapter,
}) {
  const isEditing = Boolean(initialLecture);
  const [title, setTitle] = useState(initialLecture?.title || '');
  const [chapter, setChapter] = useState(initialLecture?.chapter || defaultChapter || '');
  const [contentType, setContentType] = useState(initialLecture?.content_type || 'article');
  const [contentUrl, setContentUrl] = useState(initialLecture?.content_url || '');
  const [body, setBody] = useState(initialLecture?.body || '');
  const [orderIndex, setOrderIndex] = useState(initialLecture?.order_index || defaultOrderIndex);
  const [editorTab, setEditorTab] = useState('write');
  const [showImageUrlBar, setShowImageUrlBar] = useState(false);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [imageAltInput, setImageAltInput] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const textareaRef = useRef(null);
  const fileInputRef = useRef(null);

  const insertBlock = (markdownBlock) => {
    const el = textareaRef.current;
    if (!el) {
      setBody((prev) => {
        const trimmedEnd = prev.replace(/\s+$/, '');
        return trimmedEnd ? `${trimmedEnd}\n\n${markdownBlock}\n` : `${markdownBlock}\n`;
      });
      return;
    }
    const end = el.selectionEnd ?? body.length;
    const isAtLineEnd = end >= body.length || body[end] === '\n';
    const nextNewline = isAtLineEnd ? end : body.indexOf('\n', end);
    const insertPos = nextNewline === -1 ? body.length : nextNewline;
    const before = body.slice(0, insertPos);
    const after = body.slice(insertPos);
    const leading =
      before.length === 0
        ? ''
        : before.endsWith('\n\n')
          ? ''
          : before.endsWith('\n')
            ? '\n'
            : '\n\n';
    const trailing =
      after.length === 0
        ? '\n'
        : after.startsWith('\n\n')
          ? ''
          : after.startsWith('\n')
            ? '\n'
            : '\n\n';
    const next = `${before}${leading}${markdownBlock}${trailing}${after}`;
    const cursorPos = before.length + leading.length + markdownBlock.length + trailing.length;
    setBody(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(cursorPos, cursorPos);
    });
  };

  const wrapSelection = (prefix, suffix, placeholder) => {
    const el = textareaRef.current;
    if (!el) {
      setBody((prev) => `${prev}${prev ? ' ' : ''}${prefix}${placeholder}${suffix}`);
      return;
    }
    const start = el.selectionStart ?? body.length;
    const end = el.selectionEnd ?? body.length;
    const selected = body.slice(start, end) || placeholder;
    const snippet = `${prefix}${selected}${suffix}`;
    const next = `${body.slice(0, start)}${snippet}${body.slice(end)}`;
    setBody(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + prefix.length, start + prefix.length + selected.length);
    });
  };

  const uploadAndInsertImage = async (file) => {
    if (!file) return;
    setError(null);
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setError('Chỉ hỗ trợ tệp ảnh PNG, JPG, GIF hoặc WebP');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Dung lượng ảnh không được vượt quá 5MB');
      return;
    }
    setUploadingImage(true);
    try {
      const res = await lectureService.uploadImage(file);
      const label = (file.name || 'Hình minh họa').replace(/\.[^.]+$/, '');
      insertBlock(`![${label}](${res.url})`);
      setEditorTab('write');
    } catch (err) {
      setError(err);
    } finally {
      setUploadingImage(false);
    }
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) {
      await uploadAndInsertImage(file);
    }
  };

  const handlePaste = async (e) => {
    const items = Array.from(e.clipboardData?.items || []);
    const imageItem = items.find((item) => item.type.startsWith('image/'));
    if (!imageItem) return;
    const file = imageItem.getAsFile();
    if (!file) return;
    e.preventDefault();
    await uploadAndInsertImage(file);
  };

  const handleConfirmImageUrl = () => {
    setError(null);
    const url = imageUrlInput.trim();
    if (!/^https?:\/\/\S+$/i.test(url)) {
      setError('Liên kết ảnh phải bắt đầu bằng http:// hoặc https:// và không chứa khoảng trắng');
      return;
    }
    const alt = imageAltInput.trim() || 'Hình minh họa';
    insertBlock(`![${alt}](${url})`);
    setImageUrlInput('');
    setImageAltInput('');
    setShowImageUrlBar(false);
    setEditorTab('write');
  };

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
        chapter: chapter.trim(),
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

        <div>
          <label htmlFor="lecChapter" className="mb-1.5 block text-sm font-medium text-slate-800">
            Chương / Phần học
          </label>
          <input
            id="lecChapter"
            type="text"
            list="chapterSuggestions"
            maxLength={255}
            value={chapter}
            onChange={(e) => setChapter(e.target.value)}
            placeholder="Ví dụ: Chương 1: Tổng quan kiến trúc Web"
            className="w-full rounded-md border border-slate-300 px-3.5 py-2.5 text-sm text-slate-950 placeholder:text-slate-400 outline-none transition-colors focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
          />
          {existingChapters.length > 0 ? (
            <datalist id="chapterSuggestions">
              {existingChapters.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          ) : null}
          <p className="mt-1 text-xs text-slate-500">
            Chọn chương đã có hoặc nhập tên chương mới để tự động nhóm bài giảng.
          </p>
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
            <p className="mt-1 text-xs text-slate-500">
              Thay đổi thứ tự sẽ tự động đẩy các bài giảng khác lên/xuống.
            </p>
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
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="lecBody" className="text-sm font-medium text-slate-800">
              Nội dung bài học (hỗ trợ Markdown & chèn ảnh)
            </label>
            <div className="inline-flex rounded-md border border-slate-300 bg-slate-50 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setEditorTab('write')}
                className={`inline-flex items-center gap-1 rounded px-2.5 py-1 font-medium transition-colors ${
                  editorTab === 'write'
                    ? 'bg-white text-blue-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <PenLine className="h-3.5 w-3.5" /> Soạn thảo
              </button>
              <button
                type="button"
                onClick={() => setEditorTab('preview')}
                className={`inline-flex items-center gap-1 rounded px-2.5 py-1 font-medium transition-colors ${
                  editorTab === 'preview'
                    ? 'bg-white text-blue-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Eye className="h-3.5 w-3.5" /> Xem trước
              </button>
            </div>
          </div>

          <div className="overflow-hidden rounded-md border border-slate-300 focus-within:border-blue-700 focus-within:ring-2 focus-within:ring-blue-100">
            <div className="flex flex-wrap items-center gap-1 border-b border-slate-200 bg-slate-50 px-2 py-1.5">
              <button
                type="button"
                onClick={() => insertBlock('## Tiêu đề mục')}
                title="Chèn tiêu đề"
                className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200"
              >
                <Heading2 className="h-3.5 w-3.5" /> Tiêu đề
              </button>
              <button
                type="button"
                onClick={() => wrapSelection('**', '**', 'chữ đậm')}
                title="In đậm"
                className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200"
              >
                <Bold className="h-3.5 w-3.5" /> Đậm
              </button>
              <button
                type="button"
                onClick={() => insertBlock('- Ý thứ nhất\n- Ý thứ hai')}
                title="Chèn danh sách"
                className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200"
              >
                <List className="h-3.5 w-3.5" /> Danh sách
              </button>
              <button
                type="button"
                onClick={() => wrapSelection('`', '`', 'code')}
                title="Chèn đoạn mã"
                className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200"
              >
                <Code className="h-3.5 w-3.5" /> Code
              </button>
              <button
                type="button"
                onClick={() => setShowImageUrlBar((prev) => !prev)}
                title="Chèn ảnh bằng liên kết URL"
                className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium transition-colors ${
                  showImageUrlBar
                    ? 'bg-blue-100 text-blue-800'
                    : 'text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Link2 className="h-3.5 w-3.5" /> Ảnh URL
              </button>
              <button
                type="button"
                disabled={uploadingImage}
                onClick={() => fileInputRef.current?.click()}
                title="Tải ảnh trực tiếp từ máy tính (PNG, JPG, GIF, WebP ≤ 5MB)"
                className="ml-auto inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-800 hover:bg-blue-100 disabled:opacity-60"
              >
                {uploadingImage ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Đang tải ảnh...
                  </>
                ) : (
                  <>
                    <ImagePlus className="h-3.5 w-3.5" /> Tải ảnh từ máy
                  </>
                )}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/gif,image/webp"
                className="hidden"
                onChange={handleFileChange}
              />
            </div>

            {showImageUrlBar ? (
              <div
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleConfirmImageUrl();
                  }
                }}
                className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-blue-50/60 px-2.5 py-2"
              >
                <input
                  type="url"
                  value={imageUrlInput}
                  onChange={(e) => setImageUrlInput(e.target.value)}
                  placeholder="Dán liên kết ảnh (https://...)"
                  className="min-w-[200px] flex-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900 outline-none focus:border-blue-600"
                />
                <input
                  type="text"
                  value={imageAltInput}
                  onChange={(e) => setImageAltInput(e.target.value)}
                  placeholder="Mô tả ảnh (tùy chọn)"
                  className="w-40 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900 outline-none focus:border-blue-600"
                />
                <button
                  type="button"
                  onClick={handleConfirmImageUrl}
                  className="rounded bg-blue-700 px-3 py-1 text-xs font-medium text-white hover:bg-blue-800"
                >
                  Chèn ảnh
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowImageUrlBar(false);
                    setImageUrlInput('');
                    setImageAltInput('');
                  }}
                  className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  Hủy
                </button>
              </div>
            ) : null}

            {editorTab === 'write' ? (
              <textarea
                ref={textareaRef}
                id="lecBody"
                rows={10}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                onPaste={handlePaste}
                placeholder="Nhập nội dung bài giảng bằng Markdown (có thể dán trực tiếp ảnh từ clipboard hoặc bấm 'Tải ảnh từ máy')..."
                className="block w-full border-0 bg-white px-3.5 py-2.5 text-sm text-slate-950 placeholder:text-slate-400 outline-none"
              />
            ) : (
              <div className="min-h-[220px] bg-white p-4">
                {body.trim() ? (
                  <MarkdownContent content={body} />
                ) : (
                  <p className="text-sm italic text-slate-500">Chưa có nội dung để xem trước.</p>
                )}
              </div>
            )}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Mẹo: Hỗ trợ dán ảnh trực tiếp (Ctrl+V) vào khung soạn thảo. Định dạng PNG, JPG, GIF, WebP (tối đa 5MB).
          </p>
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
            disabled={submitting || uploadingImage}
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
  existingChapters = [],
  defaultChapter = '',
}) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={initialLecture ? 'Chỉnh sửa bài giảng' : 'Thêm bài giảng mới'}
      maxWidth="max-w-3xl"
    >
      {isOpen ? (
        <LectureFormBody
          key={`${initialLecture?.id ?? 'new'}_${defaultChapter}`}
          onClose={onClose}
          onSubmit={onSubmit}
          initialLecture={initialLecture}
          defaultOrderIndex={defaultOrderIndex}
          existingChapters={existingChapters}
          defaultChapter={defaultChapter}
        />
      ) : null}
    </Modal>
  );
}
