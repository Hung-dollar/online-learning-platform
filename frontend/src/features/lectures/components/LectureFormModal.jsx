import {
  Bold,
  Check,
  ChevronDown,
  Code,
  Eye,
  FolderOpen,
  Heading2,
  ImagePlus,
  Link2,
  List,
  ListOrdered,
  Loader2,
  PenLine,
  Plus,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

import { ErrorAlert } from '../../../shared/ui/ErrorAlert';
import { MarkdownContent } from '../../../shared/ui/MarkdownContent';
import { Modal } from '../../../shared/ui/Modal';
import { lectureService } from '../services/lectureService';

const ALLOWED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];

function ChapterPicker({ value, options, onChange }) {
  const [open, setOpen] = useState(false);
  const [creatingNew, setCreatingNew] = useState(false);
  const containerRef = useRef(null);
  const newInputRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  if (creatingNew) {
    return (
      <div className="flex items-center gap-2">
        <input
          ref={newInputRef}
          id="lecChapter"
          type="text"
          maxLength={255}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Nhập tên chương mới (vd: Chương 3: Triển khai)"
          className="w-full rounded-md border border-slate-300 px-3 py-2.5 text-sm text-slate-950 placeholder:text-slate-400 outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
        />
        <button
          type="button"
          onClick={() => {
            setCreatingNew(false);
            if (!value.trim()) onChange('');
          }}
          className="shrink-0 rounded-md border border-slate-300 bg-white px-2.5 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          Chọn có sẵn
        </button>
      </div>
    );
  }

  const displayLabel = value.trim() || 'Nội dung chung (chưa phân chương)';

  return (
    <div ref={containerRef} className="relative">
      <button
        id="lecChapter"
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-left text-sm text-slate-950 transition-colors hover:border-slate-400 focus:border-blue-700 focus:ring-2 focus:ring-blue-100 focus:outline-none"
      >
        <span className="flex min-w-0 items-center gap-2">
          <FolderOpen className="h-4 w-4 shrink-0 text-slate-500" />
          <span className="truncate">{displayLabel}</span>
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open ? (
        <div
          role="listbox"
          className="absolute top-full left-0 z-40 mt-1.5 w-full overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg"
        >
          <div className="max-h-56 overflow-y-auto p-1.5">
            {options.map((opt) => {
              const selected = opt.name === value.trim();
              return (
                <button
                  key={opt.name || '__default__'}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => {
                    onChange(opt.name);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-sm transition-colors ${
                    selected
                      ? 'bg-blue-50 font-medium text-blue-800'
                      : 'text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                  <span className="flex shrink-0 items-center gap-1.5 text-xs text-slate-500">
                    {opt.count} bài
                    {selected ? <Check className="h-4 w-4 text-blue-700" /> : null}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="border-t border-slate-200 bg-slate-50 p-1.5">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setCreatingNew(true);
                onChange('');
                requestAnimationFrame(() => newInputRef.current?.focus());
              }}
              className="flex w-full items-center gap-1.5 rounded-md px-3 py-2 text-left text-xs font-semibold text-blue-700 hover:bg-blue-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Tạo chương mới
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function PositionPicker({ value, slots, onChange }) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const current = slots.find((s) => s.pos === value) || slots[slots.length - 1];

  return (
    <div ref={containerRef} className="relative">
      <button
        id="lecOrder"
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-left text-sm text-slate-950 transition-colors hover:border-slate-400 focus:border-blue-700 focus:ring-2 focus:ring-blue-100 focus:outline-none"
      >
        <span className="flex min-w-0 items-center gap-2">
          <ListOrdered className="h-4 w-4 shrink-0 text-slate-500" />
          <span className="truncate">{current?.label || `Vị trí ${value}`}</span>
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open ? (
        <div
          role="listbox"
          className="absolute top-full right-0 z-40 mt-1.5 w-full overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg"
        >
          <div className="max-h-56 overflow-y-auto p-1.5">
            {slots.map((slot) => {
              const selected = slot.pos === current?.pos;
              return (
                <button
                  key={slot.pos}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => {
                    onChange(slot.pos);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-xs transition-colors ${
                    selected
                      ? 'bg-blue-50 font-semibold text-blue-800'
                      : 'text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <span className="truncate">{slot.label}</span>
                  {selected ? <Check className="h-4 w-4 shrink-0 text-blue-700" /> : null}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function getSiblingsInChapter(courseLectures, chapterName, excludeId) {
  const norm = (chapterName || '').trim();
  return courseLectures.filter(
    (lec) => (lec.chapter || '').trim() === norm && lec.id !== excludeId,
  );
}

function getInitialChapterOrder(courseLectures, initialLecture, initialChapter) {
  if (!initialLecture) {
    return getSiblingsInChapter(courseLectures, initialChapter, null).length + 1;
  }
  const norm = (initialChapter || '').trim();
  const inChapter = courseLectures.filter((lec) => (lec.chapter || '').trim() === norm);
  const idx = inChapter.findIndex((lec) => lec.id === initialLecture.id);
  return idx >= 0 ? idx + 1 : inChapter.length + 1;
}

function LectureFormBody({
  onClose,
  onSubmit,
  initialLecture,
  defaultChapter,
  courseLectures,
}) {
  const isEditing = Boolean(initialLecture);
  const initialChapter = (initialLecture?.chapter ?? defaultChapter ?? '').trim();
  const [title, setTitle] = useState(initialLecture?.title || '');
  const [chapter, setChapter] = useState(initialChapter);
  const [chapterOrder, setChapterOrder] = useState(() =>
    getInitialChapterOrder(courseLectures, initialLecture, initialChapter),
  );
  const [contentType, setContentType] = useState(initialLecture?.content_type || 'article');
  const [contentUrl, setContentUrl] = useState(initialLecture?.content_url || '');
  const [body, setBody] = useState(initialLecture?.body || '');
  const [editorTab, setEditorTab] = useState('write');
  const [showImageUrlBar, setShowImageUrlBar] = useState(false);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [imageAltInput, setImageAltInput] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const textareaRef = useRef(null);
  const fileInputRef = useRef(null);

  const chapterOptions = useMemo(() => {
    const counts = new Map();
    for (const lec of courseLectures) {
      const key = (lec.chapter || '').trim();
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    const list = [];
    list.push({
      name: '',
      label: 'Nội dung chung (chưa phân chương)',
      count: counts.get('') || 0,
    });
    for (const [name, count] of counts.entries()) {
      if (name === '') continue;
      list.push({ name, label: name, count });
    }
    return list;
  }, [courseLectures]);

  const positionSlots = useMemo(() => {
    const siblings = getSiblingsInChapter(
      courseLectures,
      chapter,
      initialLecture?.id ?? null,
    );
    const slots = [];
    for (let i = 0; i <= siblings.length; i += 1) {
      const pos = i + 1;
      const label =
        i === 0
          ? 'Vị trí 1 — Đầu chương'
          : `Vị trí ${pos} — Sau: "${siblings[i - 1].title}"`;
      slots.push({ pos, label });
    }
    return slots;
  }, [courseLectures, chapter, initialLecture?.id]);

  const handleChapterChange = (nextChapter) => {
    setChapter(nextChapter);
    const norm = nextChapter.trim();
    if (initialLecture && norm === (initialLecture.chapter || '').trim()) {
      setChapterOrder(
        getInitialChapterOrder(courseLectures, initialLecture, norm),
      );
    } else {
      setChapterOrder(
        getSiblingsInChapter(courseLectures, norm, initialLecture?.id ?? null).length + 1,
      );
    }
  };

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
        chapter_order: Math.max(1, Math.min(Number(chapterOrder) || 1, positionSlots.length)),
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
            <label htmlFor="lecChapter" className="mb-1.5 block text-sm font-medium text-slate-800">
              Chương / Phần học
            </label>
            <ChapterPicker
              value={chapter}
              options={chapterOptions}
              onChange={handleChapterChange}
            />
            <p className="mt-1 text-xs text-slate-500">
              Cuộn chọn chương có sẵn hoặc tạo chương mới.
            </p>
          </div>

          <div>
            <label htmlFor="lecOrder" className="mb-1.5 block text-sm font-medium text-slate-800">
              Vị trí trong chương
            </label>
            <PositionPicker
              value={chapterOrder}
              slots={positionSlots}
              onChange={setChapterOrder}
            />
            <p className="mt-1 text-xs text-slate-500">
              Hệ thống tự động sắp xếp lại số thứ tự 1..N theo từng chương.
            </p>
          </div>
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

          {contentType === 'video' ? (
            <div>
              <label htmlFor="lecUrl" className="mb-1.5 block text-sm font-medium text-slate-800">
                URL Video (YouTube / MP4) <span className="text-rose-600">*</span>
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
        </div>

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
  defaultChapter = '',
  courseLectures = [],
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
          defaultChapter={defaultChapter}
          courseLectures={courseLectures}
        />
      ) : null}
    </Modal>
  );
}
