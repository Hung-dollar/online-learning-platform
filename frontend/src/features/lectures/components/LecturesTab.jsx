import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Download,
  Edit3,
  FileText,
  Lock,
  PlayCircle,
  Plus,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';

import { API_BASE_URL } from '../../../shared/config/env';
import { Badge } from '../../../shared/ui/Badge';
import { EmptyState } from '../../../shared/ui/EmptyState';
import { Modal } from '../../../shared/ui/Modal';
import { useToast } from '../../../shared/ui/toastContext';
import { formatDateTime } from '../../../shared/utils/formatters';
import { lectureService } from '../services/lectureService';
import { LectureFormModal } from './LectureFormModal';
import { LectureViewer } from './LectureViewer';

const API_ORIGIN = API_BASE_URL.replace(/\/api\/?$/, '');
const DEFAULT_CHAPTER_NAME = 'Nội dung chung';

function resolveHandoutUrl(fileUrl, download = false) {
  if (!fileUrl) return '';
  if (fileUrl.startsWith('/api/uploads/')) {
    return `${API_ORIGIN}${fileUrl}${download ? '?download=1' : ''}`;
  }
  return fileUrl;
}

function getDueBadge(quiz, isLearner, nowMs) {
  if (isLearner && quiz.is_completed) {
    return { label: 'Đã nộp', variant: 'emerald' };
  }
  const diffMs = new Date(quiz.due_at).getTime() - nowMs;
  if (diffMs < 0) {
    return { label: 'Quá hạn', variant: 'rose' };
  }
  const hoursLeft = Math.floor(diffMs / (1000 * 60 * 60));
  if (hoursLeft < 24) {
    return {
      label: hoursLeft <= 1 ? 'Sắp hết hạn' : `Còn ${hoursLeft} giờ`,
      variant: 'amber',
    };
  }
  const daysLeft = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  return { label: `Còn ${daysLeft} ngày`, variant: 'blue' };
}

export function LecturesTab({
  courseId,
  lectures = [],
  quizzes = [],
  materials = [],
  isCourseTeacher,
  isEnrolled,
  userRole,
  initialLectureId = null,
  onSelectLecture = null,
  onOpenMaterialsTab = null,
  onLecturesChanged,
  onEnrollRequest,
}) {
  const toast = useToast();
  const canManage = isCourseTeacher || userRole === 'admin';
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);
  const sortedLectures = useMemo(
    () => [...lectures].sort((a, b) => (a.order_index || 0) - (b.order_index || 0)),
    [lectures],
  );

  const chapterGroups = useMemo(() => {
    const groups = [];
    const indexByName = new Map();
    const ensureGroup = (name) => {
      if (!indexByName.has(name)) {
        indexByName.set(name, groups.length);
        groups.push({ name, lectures: [], quizzes: [] });
      }
      return groups[indexByName.get(name)];
    };

    for (const lec of sortedLectures) {
      const name = lec.chapter?.trim() || DEFAULT_CHAPTER_NAME;
      ensureGroup(name).lectures.push(lec);
    }
    for (const quiz of quizzes) {
      const ch = quiz.chapter?.trim();
      if (!ch) continue;
      ensureGroup(ch).quizzes.push(quiz);
    }
    return groups;
  }, [sortedLectures, quizzes]);

  const upcomingQuizzes = useMemo(
    () =>
      quizzes
        .filter((q) => Boolean(q.due_at))
        .sort((a, b) => new Date(a.due_at).getTime() - new Date(b.due_at).getTime()),
    [quizzes],
  );

  const [localSelectedId, setLocalSelectedId] = useState(
    initialLectureId ? Number(initialLectureId) : null,
  );
  const [collapsedChapters, setCollapsedChapters] = useState(() => new Set());
  const [formOpen, setFormOpen] = useState(false);
  const [editingLecture, setEditingLecture] = useState(null);
  const [defaultChapter, setDefaultChapter] = useState('');
  const [deletingLecture, setDeletingLecture] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [togglingComplete, setTogglingComplete] = useState(false);
  const [reorderingChapters, setReorderingChapters] = useState(false);

  const rawSelectedId = onSelectLecture
    ? initialLectureId
      ? Number(initialLectureId)
      : null
    : localSelectedId;

  const effectiveSelectedId = sortedLectures.some((l) => l.id === rawSelectedId)
    ? rawSelectedId
    : sortedLectures[0]?.id ?? null;

  const selectLecture = (lectureId) => {
    if (onSelectLecture) {
      onSelectLecture(lectureId);
    } else {
      setLocalSelectedId(lectureId);
    }
  };

  const canViewContent = canManage || isEnrolled;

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
  const hasRightRail = upcomingQuizzes.length > 0 || materials.length > 0;
  const lectureChapterCount = chapterGroups.filter((g) => g.lectures.length > 0).length;
  const allCollapsed =
    chapterGroups.length > 0 && chapterGroups.every((g) => collapsedChapters.has(g.name));

  const toggleChapter = (chapterName) => {
    setCollapsedChapters((prev) => {
      const next = new Set(prev);
      if (next.has(chapterName)) {
        next.delete(chapterName);
      } else {
        next.add(chapterName);
      }
      return next;
    });
  };

  const handleToggleAllChapters = () => {
    if (allCollapsed) {
      setCollapsedChapters(new Set());
    } else {
      setCollapsedChapters(new Set(chapterGroups.map((g) => g.name)));
    }
  };

  const handleMoveChapter = async (groupIdx, direction) => {
    const lectureGroups = chapterGroups.filter((g) => g.lectures.length > 0);
    const currentGroup = chapterGroups[groupIdx];
    const currentLecPos = lectureGroups.findIndex((g) => g.name === currentGroup?.name);
    const targetLecPos = currentLecPos + direction;
    if (currentLecPos < 0 || targetLecPos < 0 || targetLecPos >= lectureGroups.length || reorderingChapters) {
      return;
    }
    const names = lectureGroups.map((g) =>
      g.name === DEFAULT_CHAPTER_NAME ? '' : g.name,
    );
    const [moved] = names.splice(currentLecPos, 1);
    names.splice(targetLecPos, 0, moved);
    setReorderingChapters(true);
    try {
      await lectureService.reorderChapters(courseId, names);
      toast.success('Đã cập nhật thứ tự chương');
      await onLecturesChanged?.();
    } catch (err) {
      toast.error(err.message || 'Không thể đổi thứ tự chương');
    } finally {
      setReorderingChapters(false);
    }
  };

  const handleOpenCreate = (chapterName = '') => {
    setEditingLecture(null);
    setDefaultChapter(chapterName === DEFAULT_CHAPTER_NAME ? '' : chapterName);
    setFormOpen(true);
  };

  const handleOpenEdit = (lecture, e) => {
    e.stopPropagation();
    setEditingLecture(lecture);
    setDefaultChapter(lecture.chapter || '');
    setFormOpen(true);
  };

  const handleSaveLecture = async (payload) => {
    if (editingLecture) {
      const res = await lectureService.updateLecture(editingLecture.id, payload);
      toast.success('Đã cập nhật bài giảng');
      selectLecture(res.lecture?.id || editingLecture.id);
    } else {
      const res = await lectureService.createLecture(courseId, payload);
      toast.success('Đã thêm bài giảng mới');
      if (res.lecture?.id) {
        selectLecture(res.lecture.id);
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
            Nội dung bài giảng ({sortedLectures.length} bài · {chapterGroups.length} chương)
          </h3>
          <p className="text-xs text-slate-600">
            Lộ trình học tập chia theo từng chương, kèm bài kiểm tra và hạn nộp tương ứng
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {chapterGroups.length > 0 ? (
            <button
              type="button"
              onClick={handleToggleAllChapters}
              className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-blue-700 transition-colors hover:bg-blue-50"
            >
              {allCollapsed ? 'Mở rộng tất cả' : 'Thu gọn tất cả'}
            </button>
          ) : null}

          {canManage ? (
            <button
              type="button"
              onClick={() => handleOpenCreate('')}
              className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-800"
            >
              <Plus className="h-4 w-4" />
              Thêm bài giảng
            </button>
          ) : null}
        </div>
      </div>

      {chapterGroups.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="Chưa có bài giảng nào"
          description={
            canManage
              ? 'Hãy bấm "Thêm bài giảng" để đăng video hoặc tài liệu đầu tiên cho khóa học.'
              : 'Giảng viên chưa đăng tải bài giảng nào cho khóa học này.'
          }
          action={
            canManage ? (
              <button
                type="button"
                onClick={() => handleOpenCreate('')}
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
          <div
            className={`space-y-3 lg:col-span-4 ${
              hasRightRail ? 'xl:col-span-3' : 'xl:col-span-4'
            }`}
          >
            {chapterGroups.map((group, groupIdx) => {
              const isCollapsed = collapsedChapters.has(group.name);
              const totalItems = group.lectures.length + group.quizzes.length;
              const doneCount =
                group.lectures.filter((l) => l.is_completed).length +
                group.quizzes.filter((q) => q.is_completed).length;
              const allDone =
                userRole === 'learner' &&
                isEnrolled &&
                totalItems > 0 &&
                doneCount === totalItems;

              const lecGroupOrder = chapterGroups
                .filter((g) => g.lectures.length > 0)
                .findIndex((g) => g.name === group.name);
              const canReorderThisChapter =
                canManage && group.lectures.length > 0 && lectureChapterCount > 1;

              return (
                <section
                  key={group.name}
                  className="overflow-hidden rounded-lg border border-slate-300 bg-white"
                >
                  <div className="flex items-center justify-between gap-2 bg-slate-50 px-3.5 py-2.5 transition-colors hover:bg-slate-100">
                    <button
                      type="button"
                      onClick={() => toggleChapter(group.name)}
                      aria-expanded={!isCollapsed}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    >
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-slate-600 transition-transform ${
                          isCollapsed ? '-rotate-90' : ''
                        }`}
                      />
                      <span className="line-clamp-2 text-sm font-semibold text-slate-950">
                        {group.name}
                      </span>
                    </button>

                    <div className="flex shrink-0 items-center gap-1">
                      {userRole === 'learner' && isEnrolled ? (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            allDone
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {doneCount}/{totalItems}
                        </span>
                      ) : (
                        <span className="text-[11px] font-medium text-slate-500">
                          {totalItems} mục
                        </span>
                      )}

                      {canReorderThisChapter ? (
                        <>
                          <button
                            type="button"
                            disabled={lecGroupOrder === 0 || reorderingChapters}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleMoveChapter(groupIdx, -1);
                            }}
                            title="Đẩy chương lên trên"
                            aria-label={`Đẩy ${group.name} lên trên`}
                            className="rounded p-1 text-slate-500 hover:bg-white hover:text-blue-700 disabled:opacity-30"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={
                              lecGroupOrder === lectureChapterCount - 1 || reorderingChapters
                            }
                            onClick={(e) => {
                              e.stopPropagation();
                              handleMoveChapter(groupIdx, 1);
                            }}
                            title="Đẩy chương xuống dưới"
                            aria-label={`Đẩy ${group.name} xuống dưới`}
                            className="rounded p-1 text-slate-500 hover:bg-white hover:text-blue-700 disabled:opacity-30"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                        </>
                      ) : null}

                      {canManage ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenCreate(group.name);
                          }}
                          title={`Thêm bài giảng vào "${group.name}"`}
                          aria-label={`Thêm bài vào ${group.name}`}
                          className="rounded p-1 text-slate-500 hover:bg-white hover:text-blue-700"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {!isCollapsed ? (
                    <ul className="divide-y divide-slate-200 border-t border-slate-200">
                      {group.lectures.map((lecture) => {
                        const active = lecture.id === selectedLecture?.id;
                        const isVideo = lecture.content_type === 'video';
                        return (
                          <li key={`lec-${lecture.id}`}>
                            <div
                              onClick={() => selectLecture(lecture.id)}
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  selectLecture(lecture.id);
                                }
                              }}
                              className={`group flex cursor-pointer items-start justify-between gap-2 px-3.5 py-3 transition-colors ${
                                active
                                  ? 'border-l-4 border-l-blue-700 bg-blue-50'
                                  : 'bg-white hover:bg-slate-50'
                              }`}
                            >
                              <div className="flex min-w-0 items-start gap-2.5">
                                <span
                                  className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded text-[11px] font-semibold ${
                                    active
                                      ? 'bg-blue-700 text-white'
                                      : 'bg-slate-100 text-slate-700'
                                  }`}
                                >
                                  {lecture.order_index}
                                </span>
                                <div className="min-w-0">
                                  <p
                                    className={`line-clamp-2 text-sm font-medium ${
                                      active ? 'text-blue-950' : 'text-slate-900'
                                    }`}
                                  >
                                    {lecture.title}
                                  </p>
                                  <span className="mt-1 inline-flex items-center gap-1.5 text-xs text-slate-600">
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
                                      <span className="inline-flex items-center gap-0.5 font-medium text-emerald-700">
                                        <CheckCircle2 className="h-3.5 w-3.5" /> Xong
                                      </span>
                                    ) : null}
                                  </span>
                                </div>
                              </div>

                              {canManage ? (
                                <div className="flex shrink-0 items-center gap-0.5">
                                  <button
                                    type="button"
                                    onClick={(e) => handleOpenEdit(lecture, e)}
                                    className="rounded p-1.5 text-slate-500 transition-colors hover:bg-white hover:text-blue-700"
                                    title="Sửa bài giảng"
                                    aria-label={`Sửa ${lecture.title}`}
                                  >
                                    <Edit3 className="h-3.5 w-3.5" />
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
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              ) : null}
                            </div>
                          </li>
                        );
                      })}

                      {group.quizzes.map((quiz) => {
                        const isOverdue = Boolean(
                          quiz.due_at && new Date(quiz.due_at).getTime() < nowMs,
                        );
                        return (
                          <li key={`quiz-${quiz.id}`}>
                            <Link
                              to={`/courses/${courseId}/quizzes/${quiz.id}`}
                              className="flex items-start justify-between gap-2 bg-amber-50/30 px-3.5 py-3 transition-colors hover:bg-blue-50/60"
                            >
                              <div className="flex min-w-0 items-start gap-2.5">
                                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded bg-amber-100 text-amber-800">
                                  <ClipboardCheck className="h-3.5 w-3.5" />
                                </span>
                                <div className="min-w-0">
                                  <p className="line-clamp-2 text-sm font-medium text-slate-900">
                                    {quiz.title}
                                  </p>
                                  <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
                                    <span>Quiz · {quiz.duration_minutes} phút</span>
                                    {quiz.due_at ? (
                                      <span className={isOverdue ? 'font-medium text-rose-700' : ''}>
                                        · Hạn {formatDateTime(quiz.due_at)}
                                      </span>
                                    ) : null}
                                  </p>
                                </div>
                              </div>

                              {userRole === 'learner' && isEnrolled && quiz.is_completed ? (
                                <CheckCircle2
                                  className="mt-1 h-4 w-4 shrink-0 text-emerald-600"
                                  aria-label="Đã nộp bài"
                                />
                              ) : isOverdue ? (
                                <Badge variant="rose" className="mt-0.5 shrink-0">
                                  Quá hạn
                                </Badge>
                              ) : null}
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  ) : null}
                </section>
              );
            })}
          </div>

          <div
            className={`lg:col-span-8 ${
              hasRightRail ? 'xl:col-span-6' : 'xl:col-span-8'
            }`}
          >
            <LectureViewer
              lecture={selectedLecture}
              canToggleComplete={userRole === 'learner' && isEnrolled}
              togglingComplete={togglingComplete}
              onToggleComplete={handleToggleComplete}
            />
          </div>

          {hasRightRail ? (
            <aside className="space-y-4 lg:col-span-12 xl:col-span-3">
              {upcomingQuizzes.length > 0 ? (
                <div className="rounded-lg border border-slate-300 bg-white p-5">
                  <h4 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-950">
                    <CalendarClock className="h-4 w-4 text-blue-700" />
                    Sắp đến hạn
                  </h4>
                  <ul className="divide-y divide-slate-200">
                    {upcomingQuizzes.map((quiz) => {
                      const badge = getDueBadge(
                        quiz,
                        userRole === 'learner' && isEnrolled,
                        nowMs,
                      );
                      return (
                        <li key={quiz.id} className="py-3 first:pt-0 last:pb-0">
                          <div className="flex items-start justify-between gap-2">
                            <Link
                              to={`/courses/${courseId}/quizzes/${quiz.id}`}
                              className="line-clamp-2 text-sm font-medium text-slate-900 hover:text-blue-700"
                            >
                              {quiz.title}
                            </Link>
                            <Badge variant={badge.variant} className="shrink-0">
                              {badge.label}
                            </Badge>
                          </div>
                          {quiz.chapter ? (
                            <p className="mt-0.5 truncate text-xs text-slate-500">{quiz.chapter}</p>
                          ) : null}
                          <p className="mt-1 text-xs font-medium text-slate-700">
                            {formatDateTime(quiz.due_at)}
                          </p>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ) : null}

              {materials.length > 0 ? (
                <div className="rounded-lg border border-slate-300 bg-white p-5">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <h4 className="flex items-center gap-2 text-sm font-semibold text-slate-950">
                      <FileText className="h-4 w-4 text-rose-700" />
                      Slide & Tài liệu
                    </h4>
                    {onOpenMaterialsTab ? (
                      <button
                        type="button"
                        onClick={onOpenMaterialsTab}
                        className="text-xs font-medium text-blue-700 hover:underline"
                      >
                        Xem tất cả
                      </button>
                    ) : null}
                  </div>
                  <ul className="divide-y divide-slate-200">
                    {materials.slice(0, 8).map((item) => {
                      const isLocalPdf = item.file_url?.startsWith('/api/uploads/materials/');
                      return (
                        <li key={item.id} className="flex items-start justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                          <div className="min-w-0">
                            <a
                              href={resolveHandoutUrl(item.file_url, false)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="line-clamp-2 text-xs font-medium text-blue-700 hover:underline"
                            >
                              {item.title}
                            </a>
                            {item.chapter ? (
                              <p className="mt-0.5 truncate text-[11px] text-slate-500">
                                {item.chapter}
                              </p>
                            ) : null}
                          </div>
                          {isLocalPdf ? (
                            <a
                              href={resolveHandoutUrl(item.file_url, true)}
                              title="Tải xuống PDF"
                              aria-label={`Tải xuống ${item.title}`}
                              className="mt-0.5 shrink-0 rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-blue-700"
                            >
                              <Download className="h-3.5 w-3.5" />
                            </a>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ) : null}
            </aside>
          ) : null}
        </div>
      )}

      <LectureFormModal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        onSubmit={handleSaveLecture}
        initialLecture={editingLecture}
        defaultChapter={defaultChapter}
        courseLectures={sortedLectures}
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
