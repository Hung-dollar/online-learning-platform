import {
  Check,
  ChevronDown,
  Download,
  ExternalLink,
  FileText,
  FolderOpen,
  Link2,
  Loader2,
  Lock,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

import { API_BASE_URL } from '../../../shared/config/env';
import { Badge } from '../../../shared/ui/Badge';
import { EmptyState } from '../../../shared/ui/EmptyState';
import { ErrorAlert } from '../../../shared/ui/ErrorAlert';
import { Modal } from '../../../shared/ui/Modal';
import { useToast } from '../../../shared/ui/toastContext';
import { formatDateTime } from '../../../shared/utils/formatters';
import { lectureService } from '../services/lectureService';

const API_ORIGIN = API_BASE_URL.replace(/\/api\/?$/, '');
const DEFAULT_CHAPTER_NAME = 'Tài liệu chung';
const MAX_PDF_BYTES = 20 * 1024 * 1024;

function resolveMaterialUrl(fileUrl, download = false) {
  if (!fileUrl) return '';
  if (fileUrl.startsWith('/api/uploads/')) {
    const suffix = download ? '?download=1' : '';
    return `${API_ORIGIN}${fileUrl}${suffix}`;
  }
  return fileUrl;
}

function formatFileSize(bytes) {
  const num = Number(bytes) || 0;
  if (num <= 0) return '';
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}

function MaterialChapterPicker({ value, existingChapters, onChange }) {
  const [open, setOpen] = useState(false);
  const [creatingNew, setCreatingNew] = useState(false);
  const containerRef = useRef(null);
  const inputRef = useRef(null);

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
          ref={inputRef}
          id="matChapter"
          type="text"
          maxLength={255}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Nhập tên chương mới..."
          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-950 placeholder:text-slate-400 outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
        />
        <button
          type="button"
          onClick={() => setCreatingNew(false)}
          className="shrink-0 rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          Chọn có sẵn
        </button>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        id="matChapter"
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 rounded-md border border-slate-300 bg-white px-3 py-2 text-left text-sm text-slate-950 hover:border-slate-400 focus:border-blue-700 focus:ring-2 focus:ring-blue-100 focus:outline-none"
      >
        <span className="flex min-w-0 items-center gap-2">
          <FolderOpen className="h-4 w-4 shrink-0 text-slate-500" />
          <span className="truncate">{value.trim() || DEFAULT_CHAPTER_NAME}</span>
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
            <button
              type="button"
              role="option"
              aria-selected={!value.trim()}
              onClick={() => {
                onChange('');
                setOpen(false);
              }}
              className={`flex w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-sm ${
                !value.trim()
                  ? 'bg-blue-50 font-medium text-blue-800'
                  : 'text-slate-800 hover:bg-slate-50'
              }`}
            >
              <span>{DEFAULT_CHAPTER_NAME}</span>
              {!value.trim() ? <Check className="h-4 w-4 text-blue-700" /> : null}
            </button>
            {existingChapters.map((name) => {
              const selected = value.trim() === name;
              return (
                <button
                  key={name}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => {
                    onChange(name);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-sm ${
                    selected
                      ? 'bg-blue-50 font-medium text-blue-800'
                      : 'text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <span className="truncate">{name}</span>
                  {selected ? <Check className="h-4 w-4 shrink-0 text-blue-700" /> : null}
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
                requestAnimationFrame(() => inputRef.current?.focus());
              }}
              className="flex w-full items-center gap-1.5 rounded-md px-3 py-2 text-left text-xs font-semibold text-blue-700 hover:bg-blue-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Nhập tên chương mới
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function AddMaterialForm({ courseId, existingChapters, onClose, onCreated }) {
  const [title, setTitle] = useState('');
  const [chapter, setChapter] = useState('');
  const [sourceMode, setSourceMode] = useState('upload');
  const [selectedFile, setSelectedFile] = useState(null);
  const [externalUrl, setExternalUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const fileInputRef = useRef(null);

  const handleFileChange = (e) => {
    setError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setError('Chỉ chấp nhận tệp định dạng PDF (.pdf)');
      e.target.value = '';
      return;
    }
    if (file.size > MAX_PDF_BYTES) {
      setError('Dung lượng tệp PDF không được vượt quá 20MB');
      e.target.value = '';
      return;
    }
    setSelectedFile(file);
    if (!title.trim()) {
      setTitle(file.name.replace(/\.pdf$/i, ''));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (!title.trim()) {
      setError('Vui lòng nhập tiêu đề tài liệu / slide');
      return;
    }

    setSubmitting(true);
    try {
      let fileUrl = '';
      let fileName = '';
      let fileSize = 0;

      if (sourceMode === 'upload') {
        if (!selectedFile) {
          setError('Vui lòng chọn tệp PDF để tải lên');
          setSubmitting(false);
          return;
        }
        const uploaded = await lectureService.uploadMaterialPdf(selectedFile);
        fileUrl = uploaded.url;
        fileName = uploaded.original_name || selectedFile.name;
        fileSize = uploaded.file_size || selectedFile.size;
      } else {
        const trimmedUrl = externalUrl.trim();
        if (!/^https?:\/\/\S+$/i.test(trimmedUrl)) {
          setError('Liên kết tài liệu phải bắt đầu bằng http:// hoặc https://');
          setSubmitting(false);
          return;
        }
        fileUrl = trimmedUrl;
        fileName = '';
        fileSize = 0;
      }

      await lectureService.createMaterial(courseId, {
        title: title.trim(),
        chapter: chapter.trim(),
        file_url: fileUrl,
        file_name: fileName,
        file_size: fileSize,
      });
      await onCreated?.();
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
          <label htmlFor="matTitle" className="mb-1.5 block text-sm font-medium text-slate-800">
            Tiêu đề Slide / Tài liệu <span className="text-rose-600">*</span>
          </label>
          <input
            id="matTitle"
            type="text"
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ví dụ: Slide Chương 1 — Tổng quan REST API"
            className="w-full rounded-md border border-slate-300 px-3.5 py-2 text-sm text-slate-950 placeholder:text-slate-400 outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
          />
        </div>

        <div>
          <label htmlFor="matChapter" className="mb-1.5 block text-sm font-medium text-slate-800">
            Chương / Phần học
          </label>
          <MaterialChapterPicker
            value={chapter}
            existingChapters={existingChapters}
            onChange={setChapter}
          />
        </div>

        <div>
          <div className="mb-2 inline-flex rounded-md border border-slate-300 bg-slate-50 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setSourceMode('upload')}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 font-medium ${
                sourceMode === 'upload'
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Upload className="h-3.5 w-3.5" /> Tải PDF từ máy
            </button>
            <button
              type="button"
              onClick={() => setSourceMode('url')}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 font-medium ${
                sourceMode === 'url'
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Link2 className="h-3.5 w-3.5" /> Liên kết URL
            </button>
          </div>

          {sourceMode === 'upload' ? (
            <div className="rounded-md border border-dashed border-slate-300 bg-slate-50 p-5 text-center">
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,.pdf"
                className="hidden"
                onChange={handleFileChange}
              />
              {selectedFile ? (
                <div className="flex flex-wrap items-center justify-center gap-3 text-sm">
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-900">
                    <FileText className="h-4 w-4 text-rose-600" />
                    {selectedFile.name}
                  </span>
                  <span className="text-xs text-slate-500">
                    ({formatFileSize(selectedFile.size)})
                  </span>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="text-xs font-medium text-blue-700 hover:underline"
                  >
                    Đổi tệp khác
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-md border border-blue-300 bg-white px-4 py-2 text-sm font-medium text-blue-700 hover:bg-blue-50"
                >
                  <Upload className="h-4 w-4" /> Chọn tệp PDF (tối đa 20MB)
                </button>
              )}
              <p className="mt-2 text-xs text-slate-500">
                Hệ thống kiểm tra chữ ký PDF thực (%PDF-) để đảm bảo an toàn.
              </p>
            </div>
          ) : (
            <input
              type="url"
              value={externalUrl}
              onChange={(e) => setExternalUrl(e.target.value)}
              placeholder="https://drive.google.com/... hoặc đường dẫn PDF trực tiếp"
              className="w-full rounded-md border border-slate-300 px-3.5 py-2 text-sm text-slate-950 placeholder:text-slate-400 outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
            />
          )}
        </div>

        <div className="flex justify-end gap-2 pt-2">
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
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Đang lưu...
              </>
            ) : (
              'Thêm tài liệu'
            )}
          </button>
        </div>
      </form>
    </>
  );
}

export function MaterialsTab({
  courseId,
  materials = [],
  lectures = [],
  quizzes = [],
  isCourseTeacher,
  isEnrolled,
  userRole,
  onMaterialsChanged,
  onEnrollRequest,
}) {
  const toast = useToast();
  const [addOpen, setAddOpen] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const [busyDelete, setBusyDelete] = useState(false);

  const canManage = isCourseTeacher || userRole === 'admin';
  const canAccess = canManage || isEnrolled;

  const existingChapters = useMemo(() => {
    const names = new Set();
    for (const lec of lectures) {
      const ch = (lec.chapter || '').trim();
      if (ch) names.add(ch);
    }
    for (const q of quizzes) {
      const ch = (q.chapter || '').trim();
      if (ch) names.add(ch);
    }
    for (const m of materials) {
      const ch = (m.chapter || '').trim();
      if (ch) names.add(ch);
    }
    return Array.from(names);
  }, [lectures, quizzes, materials]);

  const groupedMaterials = useMemo(() => {
    const map = new Map();
    for (const item of materials) {
      const key = item.chapter?.trim() || DEFAULT_CHAPTER_NAME;
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(item);
    }
    return Array.from(map.entries()).map(([name, items]) => ({ name, items }));
  }, [materials]);

  const handleConfirmDelete = async () => {
    if (!deleting) return;
    setBusyDelete(true);
    try {
      await lectureService.deleteMaterial(deleting.id);
      toast.success(`Đã xóa tài liệu "${deleting.title}"`);
      setDeleting(null);
      await onMaterialsChanged?.();
    } catch (err) {
      toast.error(err.message || 'Không thể xóa tài liệu');
    } finally {
      setBusyDelete(false);
    }
  };

  if (!canAccess) {
    return (
      <div className="flex flex-col items-center justify-center rounded-lg border border-slate-300 bg-white px-6 py-12 text-center">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-md border border-amber-300 bg-amber-50 text-amber-700">
          <Lock className="h-6 w-6" />
        </div>
        <h3 className="text-base font-semibold text-slate-950">
          Đăng ký khóa học để xem Slide & Tài liệu
        </h3>
        <p className="mt-1 max-w-md text-sm text-slate-700">
          Hãy ghi danh khóa học để tải slide PDF và tài liệu học tập do giảng viên cung cấp.
        </p>
        {onEnrollRequest ? (
          <button
            type="button"
            onClick={onEnrollRequest}
            className="mt-5 rounded-md bg-blue-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-800"
          >
            Đăng ký khóa học ngay
          </button>
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-950">
            Slide bài giảng & Tài liệu ({materials.length})
          </h3>
          <p className="text-xs text-slate-600">
            Tải xuống slide PDF và tài liệu tham khảo được phân nhóm theo từng chương
          </p>
        </div>

        {canManage ? (
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800"
          >
            <Plus className="h-4 w-4" />
            Thêm Slide / Tài liệu
          </button>
        ) : null}
      </div>

      {groupedMaterials.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="Chưa có slide hoặc tài liệu nào"
          description={
            canManage
              ? 'Hãy tải lên slide PDF hoặc gắn liên kết tài liệu để học viên tiện theo dõi.'
              : 'Giảng viên chưa đăng tải tài liệu đính kèm cho khóa học này.'
          }
          action={
            canManage ? (
              <button
                type="button"
                onClick={() => setAddOpen(true)}
                className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800"
              >
                <Plus className="h-4 w-4" />
                Thêm tài liệu đầu tiên
              </button>
            ) : null
          }
        />
      ) : (
        <div className="space-y-4">
          {groupedMaterials.map((group) => (
            <section
              key={group.name}
              className="overflow-hidden rounded-lg border border-slate-300 bg-white"
            >
              <div className="flex items-center justify-between bg-slate-50 px-4 py-2.5">
                <h4 className="text-sm font-semibold text-slate-950">{group.name}</h4>
                <Badge variant="slate">{group.items.length} tài liệu</Badge>
              </div>
              <ul className="divide-y divide-slate-200 border-t border-slate-200">
                {group.items.map((item) => {
                  const isLocalPdf = item.file_url?.startsWith('/api/uploads/materials/');
                  const viewUrl = resolveMaterialUrl(item.file_url, false);
                  const downloadUrl = resolveMaterialUrl(item.file_url, isLocalPdf);
                  const sizeLabel = formatFileSize(item.file_size);

                  return (
                    <li
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-rose-200 bg-rose-50 text-rose-700">
                          <FileText className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <a
                            href={viewUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="line-clamp-1 font-medium text-slate-950 hover:text-blue-700"
                          >
                            {item.title}
                          </a>
                          <p className="text-xs text-slate-500">
                            {isLocalPdf ? 'PDF' : 'Liên kết ngoài'}
                            {item.file_name ? ` · ${item.file_name}` : ''}
                            {sizeLabel ? ` · ${sizeLabel}` : ''}
                            {item.created_at ? ` · ${formatDateTime(item.created_at)}` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <a
                          href={viewUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
                        >
                          <ExternalLink className="h-3.5 w-3.5" /> Xem
                        </a>
                        {isLocalPdf ? (
                          <a
                            href={downloadUrl}
                            className="inline-flex items-center gap-1 rounded-md border border-blue-300 bg-blue-50 px-2.5 py-1.5 text-xs font-medium text-blue-800 hover:bg-blue-100"
                          >
                            <Download className="h-3.5 w-3.5" /> Tải xuống
                          </a>
                        ) : null}
                        {canManage ? (
                          <button
                            type="button"
                            onClick={() => setDeleting(item)}
                            className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" /> Xóa
                          </button>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}

      <Modal
        isOpen={addOpen}
        onClose={() => setAddOpen(false)}
        title="Thêm Slide / Tài liệu khóa học"
        maxWidth="max-w-lg"
      >
        {addOpen ? (
          <AddMaterialForm
            courseId={courseId}
            existingChapters={existingChapters}
            onClose={() => setAddOpen(false)}
            onCreated={async () => {
              toast.success('Đã thêm tài liệu mới');
              await onMaterialsChanged?.();
            }}
          />
        ) : null}
      </Modal>

      <Modal
        isOpen={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title="Xác nhận xóa tài liệu"
        maxWidth="max-w-md"
      >
        <p className="text-sm text-slate-700">
          Bạn có chắc muốn xóa tài liệu{' '}
          <span className="font-semibold text-slate-950">{deleting?.title}</span>?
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
            onClick={handleConfirmDelete}
            className="rounded-md bg-rose-700 px-4 py-2 text-sm font-medium text-white hover:bg-rose-800 disabled:opacity-60"
          >
            {busyDelete ? 'Đang xóa...' : 'Xóa tài liệu'}
          </button>
        </div>
      </Modal>
    </div>
  );
}
