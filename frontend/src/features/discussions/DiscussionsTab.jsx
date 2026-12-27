import { ArrowLeft, Edit3, MessageSquare, Pin, Plus, Search, Send, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';

import { Badge } from '../../shared/ui/Badge';
import { EmptyState } from '../../shared/ui/EmptyState';
import { ErrorAlert } from '../../shared/ui/ErrorAlert';
import { Spinner } from '../../shared/ui/Spinner';
import { useToast } from '../../shared/ui/toastContext';
import { formatDateTime } from '../../shared/utils/formatters';
import { useAuth } from '../auth/context/authContext';
import { discussionService } from './services/discussionService';

const ROLE_LABELS = {
  teacher: { label: 'Giáo viên', variant: 'blue' },
  learner: { label: 'Học viên', variant: 'emerald' },
  admin: { label: 'Quản trị', variant: 'amber' },
};

export function RoleBadge({ role }) {
  const info = ROLE_LABELS[role] || { label: role || 'Ẩn danh', variant: 'slate' };
  return <Badge variant={info.variant}>{info.label}</Badge>;
}

function AuthorLine({ author, createdAt }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
      <span className="font-medium text-slate-900">{author?.full_name || 'Người dùng'}</span>
      <RoleBadge role={author?.role} />
      <span>· {formatDateTime(createdAt)}</span>
    </div>
  );
}

function NewTopicForm({ onSubmit, onCancel }) {
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    setSubmitting(true);
    try {
      await onSubmit({ title: title.trim(), content: content.trim() });
      setTitle('');
      setContent('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-3 rounded-lg border border-blue-200 bg-blue-50/40 p-4"
    >
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Tiêu đề câu hỏi"
        maxLength={255}
        required
        className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
      />
      <textarea
        value={content}
        onChange={(e) => setContent(e.target.value)}
        placeholder="Mô tả chi tiết câu hỏi của bạn..."
        rows={4}
        required
        className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
      />
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Hủy
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60"
        >
          {submitting ? 'Đang đăng...' : 'Đăng câu hỏi'}
        </button>
      </div>
    </form>
  );
}

function DiscussionThread({ discussionId, canModerate, onBack }) {
  const { user } = useAuth();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [reply, setReply] = useState('');
  const [sending, setSending] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await discussionService.getDiscussion(discussionId, user));
    } catch (err) {
      setError(err);
    }
  }, [discussionId, user]);

  useEffect(() => {
    let active = true;
    discussionService
      .getDiscussion(discussionId, user)
      .then((res) => active && setData(res))
      .catch((err) => active && setError(err));
    return () => {
      active = false;
    };
  }, [discussionId, user]);

  const handleReply = async (e) => {
    e.preventDefault();
    if (!reply.trim()) return;
    setSending(true);
    try {
      const created = await discussionService.createReply(
        discussionId,
        { content: reply.trim() },
        user,
      );
      setData((prev) => ({ ...prev, replies: [...prev.replies, created] }));
      setReply('');
    } catch (err) {
      toast.error(err.message || 'Không thể gửi trả lời');
    } finally {
      setSending(false);
    }
  };

  const handleStartEdit = () => {
    if (!data?.discussion) return;
    setEditTitle(data.discussion.title);
    setEditContent(data.discussion.content);
    setEditing(true);
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editTitle.trim() || !editContent.trim()) return;
    setSavingEdit(true);
    try {
      const updated = await discussionService.updateDiscussion(discussionId, {
        title: editTitle.trim(),
        content: editContent.trim(),
      });
      setData((prev) => ({ ...prev, discussion: updated }));
      setEditing(false);
      toast.success('Đã cập nhật chủ đề thảo luận');
    } catch (err) {
      toast.error(err.message || 'Không thể sửa chủ đề');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleTogglePin = async () => {
    try {
      const updated = await discussionService.pinDiscussion(
        discussionId,
        !data.discussion.is_pinned,
      );
      setData((prev) => ({ ...prev, discussion: updated }));
      toast.success(updated.is_pinned ? 'Đã ghim chủ đề' : 'Đã bỏ ghim chủ đề');
    } catch (err) {
      toast.error(err.message || 'Không thể ghim chủ đề');
    }
  };

  const handleDeleteTopic = async () => {
    try {
      await discussionService.deleteDiscussion(discussionId);
      toast.success('Đã xóa chủ đề thảo luận');
      onBack();
    } catch (err) {
      toast.error(err.message || 'Không thể xóa chủ đề');
    }
  };

  const handleDeleteReply = async (replyId) => {
    try {
      await discussionService.deleteReply(discussionId, replyId);
      setData((prev) => ({
        ...prev,
        replies: prev.replies.filter((item) => item.id !== replyId),
      }));
      toast.success('Đã xóa bình luận');
    } catch (err) {
      toast.error(err.message || 'Không thể xóa bình luận');
    }
  };

  const isTopicAuthor = data?.discussion?.author?.id === user?.id;

  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-700 hover:text-blue-700"
      >
        <ArrowLeft className="h-4 w-4" /> Danh sách chủ đề
      </button>

      {error ? <ErrorAlert error={error} onRetry={load} /> : null}
      {!data && !error ? <Spinner label="Đang tải chủ đề..." /> : null}

      {data ? (
        <>
          <article className="space-y-2 rounded-lg border border-slate-300 bg-white p-5">
            {editing ? (
              <form onSubmit={handleSaveEdit} className="space-y-3">
                <input
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  maxLength={255}
                  required
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
                <textarea
                  value={editContent}
                  onChange={(e) => setEditContent(e.target.value)}
                  rows={4}
                  required
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={savingEdit}
                    className="rounded-md bg-blue-700 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-60"
                  >
                    {savingEdit ? 'Đang lưu...' : 'Lưu'}
                  </button>
                </div>
              </form>
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {data.discussion.is_pinned ? (
                      <Badge variant="amber">
                        <Pin className="h-3 w-3" /> Đã ghim
                      </Badge>
                    ) : null}
                    <h3 className="text-lg font-semibold text-slate-950">{data.discussion.title}</h3>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {canModerate ? (
                      <button
                        type="button"
                        onClick={handleTogglePin}
                        className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-amber-50 hover:text-amber-800"
                      >
                        <Pin className="h-3.5 w-3.5" />
                        {data.discussion.is_pinned ? 'Bỏ ghim' : 'Ghim'}
                      </button>
                    ) : null}
                    {isTopicAuthor ? (
                      <button
                        type="button"
                        onClick={handleStartEdit}
                        className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-blue-50 hover:text-blue-700"
                      >
                        <Edit3 className="h-3.5 w-3.5" /> Sửa
                      </button>
                    ) : null}
                    {isTopicAuthor || canModerate ? (
                      <button
                        type="button"
                        onClick={handleDeleteTopic}
                        className="inline-flex items-center gap-1 rounded border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Xóa
                      </button>
                    ) : null}
                  </div>
                </div>
                <AuthorLine author={data.discussion.author} createdAt={data.discussion.created_at} />
                <p className="pt-2 text-sm leading-relaxed whitespace-pre-wrap text-slate-800">
                  {data.discussion.content}
                </p>
              </>
            )}
          </article>

          <div className="space-y-3">
            <h4 className="text-sm font-semibold text-slate-900">
              {data.replies.length} câu trả lời
            </h4>
            {data.replies.map((r) => {
              const canDeleteReply = r.author?.id === user?.id || canModerate;
              return (
                <div
                  key={r.id}
                  className={`rounded-lg border p-4 ${
                    r.author?.role === 'teacher'
                      ? 'border-blue-200 bg-blue-50/50'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <AuthorLine author={r.author} createdAt={r.created_at} />
                    {canDeleteReply ? (
                      <button
                        type="button"
                        onClick={() => handleDeleteReply(r.id)}
                        className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-700"
                        title="Xóa bình luận"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </div>
                  <p className="mt-2 text-sm whitespace-pre-wrap text-slate-800">{r.content}</p>
                </div>
              );
            })}
          </div>

          <form onSubmit={handleReply} className="flex gap-2">
            <textarea
              value={reply}
              onChange={(e) => setReply(e.target.value)}
              placeholder="Viết câu trả lời..."
              rows={2}
              className="flex-1 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !reply.trim()}
              className="inline-flex items-center gap-1.5 self-end rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60"
            >
              <Send className="h-4 w-4" /> Gửi
            </button>
          </form>
        </>
      ) : null}
    </div>
  );
}

export function DiscussionsTab({ courseId, isCourseTeacher, isEnrolled }) {
  const { user } = useAuth();
  const toast = useToast();
  const [discussions, setDiscussions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');

  // Khớp với backend TV3 (course_member): Teacher phụ trách, Admin hoặc Learner đã ghi danh.
  const canModerate = isCourseTeacher || user?.role === 'admin';
  const canParticipate = canModerate || isEnrolled;

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await discussionService.listDiscussions(courseId, user, searchTerm);
      setDiscussions(res.discussions);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [courseId, user, searchTerm]);

  useEffect(() => {
    if (!canParticipate) return undefined;
    let active = true;
    discussionService
      .listDiscussions(courseId, user, searchTerm)
      .then((res) => active && setDiscussions(res.discussions))
      .catch((err) => active && setError(err))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [canParticipate, courseId, user, searchTerm]);

  const handleCreate = async (payload) => {
    try {
      const created = await discussionService.createDiscussion(courseId, payload, user);
      setDiscussions((prev) => {
        const pinned = prev.filter((item) => item.is_pinned);
        const rest = prev.filter((item) => !item.is_pinned);
        return [...pinned, created, ...rest];
      });
      setShowForm(false);
      toast.success('Đã đăng câu hỏi mới');
    } catch (err) {
      toast.error(err.message || 'Không thể tạo chủ đề');
    }
  };

  if (!canParticipate) {
    return (
      <EmptyState
        icon={MessageSquare}
        title="Đăng ký khóa học để tham gia thảo luận"
        description="Chỉ học viên đã ghi danh và giáo viên phụ trách mới xem được diễn đàn của khóa học."
      />
    );
  }

  if (selectedId) {
    return (
      <DiscussionThread
        discussionId={selectedId}
        canModerate={canModerate}
        onBack={() => {
          setSelectedId(null);
          load();
        }}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-950">Thảo luận khóa học</h3>
          <p className="text-xs text-slate-600">Đặt câu hỏi và trao đổi với giáo viên, bạn học.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Tìm chủ đề..."
              className="rounded-md border border-slate-300 bg-white py-2 pr-3 pl-8 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>
          {!showForm ? (
            <button
              type="button"
              onClick={() => setShowForm(true)}
              className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800"
            >
              <Plus className="h-4 w-4" /> Câu hỏi mới
            </button>
          ) : null}
        </div>
      </div>

      {showForm ? (
        <NewTopicForm onSubmit={handleCreate} onCancel={() => setShowForm(false)} />
      ) : null}

      {loading ? <Spinner label="Đang tải thảo luận..." /> : null}
      {error ? <ErrorAlert error={error} onRetry={load} /> : null}

      {!loading && !error && discussions.length === 0 ? (
        <EmptyState
          icon={MessageSquare}
          title="Chưa có chủ đề nào"
          description="Hãy là người đầu tiên đặt câu hỏi cho khóa học này."
        />
      ) : null}

      <ul className="space-y-3">
        {discussions.map((d) => (
          <li key={d.id}>
            <button
              type="button"
              onClick={() => setSelectedId(d.id)}
              className="w-full rounded-lg border border-slate-300 bg-white p-4 text-left transition-colors hover:border-blue-400"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {d.is_pinned ? (
                    <Badge variant="amber">
                      <Pin className="h-3 w-3" /> Ghim
                    </Badge>
                  ) : null}
                  <h4 className="font-semibold text-slate-950">{d.title}</h4>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 text-xs text-slate-600">
                  <MessageSquare className="h-3.5 w-3.5" /> {d.reply_count ?? 0}
                </span>
              </div>
              <p className="mt-1 line-clamp-2 text-sm text-slate-700">{d.content}</p>
              <div className="mt-2">
                <AuthorLine author={d.author} createdAt={d.created_at} />
              </div>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
