import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Download,
  FileText,
  FolderOpen,
  ListChecks,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

import { ErrorAlert } from '../../../shared/ui/ErrorAlert';
import { Modal } from '../../../shared/ui/Modal';
import { useToast } from '../../../shared/ui/toastContext';
import {
  generateSampleQuizCsv,
  parseBulkQuizText,
  parseQuizCsv,
  SAMPLE_BULK_TEXT,
} from '../utils/quizImportParser';

const OPTION_LABELS = ['A', 'B', 'C', 'D'];

function createEmptyQuestion() {
  return {
    question_text: '',
    options: ['', '', '', ''],
    correct_index: 0,
  };
}

function isSingleEmptyQuestion(list) {
  return (
    list.length === 1 &&
    !list[0].question_text.trim() &&
    list[0].options.every((opt) => !opt.trim())
  );
}

function toLocalDateTimeInput(isoString) {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function QuizChapterPicker({ value, existingChapters, onChange }) {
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
          id="quizChapter"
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
        id="quizChapter"
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 rounded-md border border-slate-300 bg-white px-3 py-2 text-left text-sm text-slate-950 transition-colors hover:border-slate-400 focus:border-blue-700 focus:ring-2 focus:ring-blue-100 focus:outline-none"
      >
        <span className="flex min-w-0 items-center gap-2">
          <FolderOpen className="h-4 w-4 shrink-0 text-slate-500" />
          <span className="truncate">{value.trim() || 'Không gắn chương'}</span>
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
              className={`flex w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-sm transition-colors ${
                !value.trim()
                  ? 'bg-blue-50 font-medium text-blue-800'
                  : 'text-slate-800 hover:bg-slate-50'
              }`}
            >
              <span>Không gắn chương</span>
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
                  className={`flex w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-sm transition-colors ${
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

function QuizBuilderForm({
  onClose,
  onSubmit,
  initialQuiz = null,
  questionsLocked = false,
  existingChapters = [],
}) {
  const toast = useToast();
  const isEditing = Boolean(initialQuiz);
  const [title, setTitle] = useState(initialQuiz?.title || '');
  const [chapter, setChapter] = useState(initialQuiz?.chapter || '');
  const [dueAt, setDueAt] = useState(() => toLocalDateTimeInput(initialQuiz?.due_at));
  const [durationMinutes, setDurationMinutes] = useState(initialQuiz?.duration_minutes || 15);
  const [questions, setQuestions] = useState(
    initialQuiz?.questions?.length
      ? initialQuiz.questions.map((q) => ({
          question_text: q.question_text || '',
          options: [...(q.options || ['', '', '', ''])],
          correct_index: Number(q.correct_index) || 0,
        }))
      : [createEmptyQuestion()],
  );
  const [inputMode, setInputMode] = useState('manual');
  const [bulkText, setBulkText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const csvInputRef = useRef(null);

  const parsedBulk = useMemo(() => parseBulkQuizText(bulkText), [bulkText]);

  const updateQuestionField = (qIdx, field, value) => {
    setQuestions((prev) =>
      prev.map((q, idx) => (idx === qIdx ? { ...q, [field]: value } : q)),
    );
  };

  const updateOption = (qIdx, optIdx, value) => {
    setQuestions((prev) =>
      prev.map((q, idx) => {
        if (idx !== qIdx) return q;
        const nextOptions = [...q.options];
        nextOptions[optIdx] = value;
        return { ...q, options: nextOptions };
      }),
    );
  };

  const addQuestion = () => {
    setQuestions((prev) => [...prev, createEmptyQuestion()]);
  };

  const duplicateQuestion = (qIdx) => {
    setQuestions((prev) => {
      const target = prev[qIdx];
      const clone = {
        question_text: target.question_text,
        options: [...target.options],
        correct_index: target.correct_index,
      };
      const next = [...prev];
      next.splice(qIdx + 1, 0, clone);
      return next;
    });
  };

  const removeQuestion = (qIdx) => {
    if (questions.length <= 1) return;
    setQuestions((prev) => prev.filter((_, idx) => idx !== qIdx));
  };

  const applyImportedQuestions = (imported, mode, sourceLabel) => {
    if (!imported.length) return;
    if (mode === 'replace' || isSingleEmptyQuestion(questions)) {
      setQuestions(imported);
    } else {
      setQuestions((prev) => [...prev, ...imported]);
    }
    setInputMode('manual');
    setError(null);
    toast.success(`Đã nhập ${imported.length} câu hỏi từ ${sourceLabel}`);
  };

  const handleBulkImport = (mode) => {
    if (!parsedBulk.questions.length) {
      setError('Chưa có câu hỏi hợp lệ nào để nhập. Vui lòng kiểm tra định dạng văn bản.');
      return;
    }
    applyImportedQuestions(parsedBulk.questions, mode, 'văn bản');
    setBulkText('');
  };

  const handleCsvFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);

    try {
      const text = await file.text();
      const result = parseQuizCsv(text);
      if (result.errors.length > 0) {
        setError(`Không thể nhập CSV:\n${result.errors.slice(0, 5).join(' • ')}`);
        return;
      }
      if (result.questions.length === 0) {
        setError('Tệp CSV không chứa câu hỏi hợp lệ nào.');
        return;
      }
      applyImportedQuestions(result.questions, 'append', 'tệp CSV');
    } catch {
      setError('Không thể đọc tệp CSV. Vui lòng kiểm tra lại định dạng tệp.');
    }
  };

  const handleDownloadSampleCsv = () => {
    const csvContent = generateSampleQuizCsv();
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'mau_cau_hoi_quiz.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleFormKeyDown = (e) => {
    if (
      e.ctrlKey &&
      e.key === 'Enter' &&
      !questionsLocked &&
      inputMode === 'manual'
    ) {
      e.preventDefault();
      addQuestion();
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (!title.trim()) {
      setError('Vui lòng nhập tiêu đề bài kiểm tra');
      return;
    }
    const duration = Number(durationMinutes);
    if (!Number.isFinite(duration) || duration <= 0) {
      setError('Thời lượng làm bài phải lớn hơn 0 phút');
      return;
    }

    if (!questionsLocked) {
      for (let i = 0; i < questions.length; i += 1) {
        const q = questions[i];
        if (!q.question_text.trim()) {
          setError(`Câu hỏi ${i + 1} chưa có nội dung`);
          return;
        }
        if (q.options.some((opt) => !opt.trim())) {
          setError(`Câu hỏi ${i + 1} cần điền đầy đủ cả 4 phương án A, B, C, D`);
          return;
        }
      }
    }

    setSubmitting(true);
    try {
      const payload = {
        title: title.trim(),
        chapter: chapter.trim(),
        duration_minutes: duration,
        due_at: dueAt ? new Date(dueAt).toISOString() : null,
      };
      if (!questionsLocked) {
        payload.questions = questions.map((q) => ({
          question_text: q.question_text.trim(),
          options: q.options.map((opt) => opt.trim()),
          correct_index: Number(q.correct_index),
        }));
      }
      await onSubmit(payload);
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

      <form onSubmit={handleSubmit} onKeyDown={handleFormKeyDown} className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label htmlFor="quizTitle" className="mb-1.5 block text-sm font-medium text-slate-800">
              Tiêu đề bài kiểm tra <span className="text-rose-600">*</span>
            </label>
            <input
              id="quizTitle"
              type="text"
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ví dụ: Kiểm tra chương 2 — Session & CSRF"
              className="w-full rounded-md border border-slate-300 px-3.5 py-2.5 text-sm text-slate-950 placeholder:text-slate-400 outline-none transition-colors focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <div>
            <label
              htmlFor="quizDuration"
              className="mb-1.5 block text-sm font-medium text-slate-800"
            >
              Thời lượng (phút) <span className="text-rose-600">*</span>
            </label>
            <input
              id="quizDuration"
              type="number"
              min={1}
              max={180}
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3.5 py-2.5 text-sm text-slate-950 outline-none transition-colors focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="quizChapter" className="mb-1.5 block text-sm font-medium text-slate-800">
              Chương / Phần học
            </label>
            <QuizChapterPicker
              value={chapter}
              existingChapters={existingChapters}
              onChange={setChapter}
            />
            <p className="mt-1 text-xs text-slate-500">
              Quiz gắn chương sẽ hiển thị ngay cuối chương trong tab Bài giảng.
            </p>
          </div>

          <div>
            <label htmlFor="quizDueAt" className="mb-1.5 block text-sm font-medium text-slate-800">
              Hạn nộp bài (tùy chọn)
            </label>
            <div className="flex items-center gap-2">
              <input
                id="quizDueAt"
                type="datetime-local"
                value={dueAt}
                onChange={(e) => setDueAt(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-950 outline-none transition-colors focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
              />
              {dueAt ? (
                <button
                  type="button"
                  onClick={() => setDueAt('')}
                  title="Xóa hạn nộp"
                  aria-label="Xóa hạn nộp"
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-slate-300 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                >
                  <X className="h-4 w-4" />
                </button>
              ) : null}
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Tự động hiển thị trong mục <strong>Sắp đến hạn</strong> và khóa nộp sau hạn.
            </p>
          </div>
        </div>

        {questionsLocked ? (
          <div className="rounded-md border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900">
            Bài kiểm tra này đã có học viên nộp bài nên không thể thay đổi danh sách câu hỏi.
            Bạn vẫn có thể cập nhật <strong>tiêu đề</strong> và <strong>thời lượng</strong>.
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
              <div className="inline-flex rounded-md border border-slate-300 bg-slate-50 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setInputMode('manual')}
                  className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 font-medium transition-colors ${
                    inputMode === 'manual'
                      ? 'bg-white text-blue-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  <ListChecks className="h-3.5 w-3.5" />
                  Nhập từng câu ({questions.length})
                </button>
                <button
                  type="button"
                  onClick={() => setInputMode('bulk')}
                  className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 font-medium transition-colors ${
                    inputMode === 'bulk'
                      ? 'bg-white text-blue-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  <FileText className="h-3.5 w-3.5" />
                  Nhập nhanh từ văn bản
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadSampleCsv}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  Tải file mẫu CSV
                </button>
                <button
                  type="button"
                  onClick={() => csvInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-md border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Nhập file CSV
                </button>
                <input
                  ref={csvInputRef}
                  type="file"
                  accept=".csv,text/csv"
                  className="hidden"
                  onChange={handleCsvFileChange}
                />
              </div>
            </div>

            {inputMode === 'bulk' ? (
              <div className="space-y-3 rounded-lg border border-blue-200 bg-blue-50/40 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-950">
                      Dán nhanh danh sách câu hỏi (từ Word / Google Docs)
                    </h3>
                    <p className="text-xs text-slate-600">
                      Đánh dấu đáp án đúng bằng dấu <code>*</code> trước đáp án (vd: <code>*B. ...</code>)
                      hoặc thêm dòng <code>Đáp án: B</code> ở cuối mỗi câu.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setBulkText(SAMPLE_BULK_TEXT)}
                    className="rounded-md border border-blue-300 bg-white px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50"
                  >
                    Điền ví dụ mẫu
                  </button>
                </div>

                <textarea
                  rows={10}
                  value={bulkText}
                  onChange={(e) => setBulkText(e.target.value)}
                  placeholder={SAMPLE_BULK_TEXT}
                  className="w-full rounded-md border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-xs leading-6 text-slate-950 placeholder:text-slate-400 outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
                />

                {bulkText.trim() ? (
                  <div className="space-y-2 rounded-md border border-slate-200 bg-white p-3 text-xs">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                        <CheckCircle2 className="h-4 w-4" />
                        Nhận diện hợp lệ: {parsedBulk.questions.length} câu
                      </span>
                      {parsedBulk.errors.length > 0 ? (
                        <span className="inline-flex items-center gap-1 font-medium text-rose-700">
                          <AlertCircle className="h-4 w-4" />
                          {parsedBulk.errors.length} lỗi định dạng
                        </span>
                      ) : null}
                    </div>
                    {parsedBulk.errors.length > 0 ? (
                      <ul className="list-disc space-y-0.5 pl-5 text-rose-700">
                        {parsedBulk.errors.slice(0, 5).map((msg, i) => (
                          <li key={i}>{msg}</li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                ) : null}

                <div className="flex flex-wrap justify-end gap-2">
                  <button
                    type="button"
                    disabled={parsedBulk.questions.length === 0}
                    onClick={() => handleBulkImport('replace')}
                    className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                  >
                    Thay thế danh sách
                  </button>
                  <button
                    type="button"
                    disabled={parsedBulk.questions.length === 0}
                    onClick={() => handleBulkImport('append')}
                    className="rounded-md bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50"
                  >
                    Thêm vào danh sách ({parsedBulk.questions.length} câu)
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-slate-950">
                    Danh sách câu hỏi ({questions.length})
                  </h2>
                  <button
                    type="button"
                    onClick={addQuestion}
                    className="inline-flex items-center gap-1.5 rounded-md border border-blue-300 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-800 transition-colors hover:bg-blue-100"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Thêm câu hỏi
                  </button>
                </div>

                {questions.map((q, qIdx) => (
                  <div
                    key={qIdx}
                    className="space-y-3 rounded-lg border border-slate-300 bg-slate-50 p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold tracking-wide text-blue-800 uppercase">
                        Câu hỏi {qIdx + 1}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => duplicateQuestion(qIdx)}
                          className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-blue-50 hover:text-blue-700"
                          title="Nhân bản câu hỏi này"
                        >
                          <Copy className="h-3.5 w-3.5" />
                          Nhân bản
                        </button>
                        <button
                          type="button"
                          disabled={questions.length <= 1}
                          onClick={() => removeQuestion(qIdx)}
                          className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-rose-50 hover:text-rose-700 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Xóa câu
                        </button>
                      </div>
                    </div>

                    <textarea
                      rows={2}
                      value={q.question_text}
                      onChange={(e) => updateQuestionField(qIdx, 'question_text', e.target.value)}
                      placeholder="Nhập nội dung câu hỏi..."
                      className="w-full rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-950 placeholder:text-slate-400 outline-none transition-colors focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
                    />

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {q.options.map((opt, optIdx) => {
                        const isCorrect = q.correct_index === optIdx;
                        return (
                          <div
                            key={optIdx}
                            className={`flex items-center gap-2 rounded-md border bg-white px-3 py-2 transition-colors ${
                              isCorrect ? 'border-blue-600 bg-blue-50/50' : 'border-slate-300'
                            }`}
                          >
                            <input
                              type="radio"
                              name={`correct_${qIdx}`}
                              checked={isCorrect}
                              onChange={() => updateQuestionField(qIdx, 'correct_index', optIdx)}
                              title="Đánh dấu là đáp án đúng"
                              className="h-4 w-4"
                            />
                            <span className="text-xs font-semibold text-slate-700">
                              {OPTION_LABELS[optIdx]}.
                            </span>
                            <input
                              type="text"
                              value={opt}
                              onChange={(e) => updateOption(qIdx, optIdx, e.target.value)}
                              placeholder={`Đáp án ${OPTION_LABELS[optIdx]}`}
                              className="w-full border-0 bg-transparent text-sm text-slate-950 placeholder:text-slate-400 outline-none"
                            />
                          </div>
                        );
                      })}
                    </div>
                    <p className="text-[11px] text-slate-600">
                      Chọn nút tròn bên trái đáp án để đánh dấu đáp án đúng (chỉ lưu ở Server).
                    </p>
                  </div>
                ))}

                <button
                  type="button"
                  onClick={addQuestion}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-blue-400 bg-blue-50/40 px-4 py-3 text-sm font-medium text-blue-700 transition-colors hover:bg-blue-50"
                >
                  <Plus className="h-4 w-4" />
                  Thêm câu hỏi mới (Ctrl+Enter)
                </button>
              </div>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2.5 border-t border-slate-200 pt-4">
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
            {submitting
              ? 'Đang lưu...'
              : isEditing
                ? 'Cập nhật bài kiểm tra'
                : 'Lưu bài kiểm tra'}
          </button>
        </div>
      </form>
    </>
  );
}

export function QuizBuilderModal({
  isOpen,
  onClose,
  onSubmit,
  initialQuiz = null,
  questionsLocked = false,
  existingChapters = [],
}) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={initialQuiz ? 'Chỉnh sửa bài kiểm tra' : 'Tạo bài kiểm tra trắc nghiệm mới'}
      maxWidth="max-w-4xl"
    >
      {isOpen ? (
        <QuizBuilderForm
          key={initialQuiz?.id ?? 'new'}
          onClose={onClose}
          onSubmit={onSubmit}
          initialQuiz={initialQuiz}
          questionsLocked={questionsLocked}
          existingChapters={existingChapters}
        />
      ) : null}
    </Modal>
  );
}
