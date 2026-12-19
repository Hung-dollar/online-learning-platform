// Mock Contract 4 (Discussions & LiveKit token) cho TV5 phát triển song song với TV3.
import { ApiError } from '../shared/api/httpClient';

const STORAGE_KEY = 'eduplatform_mock_interactive_v1';

const INITIAL_STATE = {
  nextIds: { discussion: 3, reply: 4 },
  discussions: [
    {
      id: 1,
      course_id: 1,
      title: 'Khác nhau giữa useEffect và useLayoutEffect?',
      content: 'Em chưa rõ khi nào nên dùng useLayoutEffect thay cho useEffect ạ.',
      author: { id: 4, full_name: 'Trần Văn An', role: 'learner' },
      created_at: '2026-12-10T08:30:00Z',
    },
    {
      id: 2,
      course_id: 1,
      title: 'Lịch học video tuần này',
      content: 'Lớp học trực tuyến sẽ diễn ra tối thứ 5 lúc 20h. Các bạn chuẩn bị câu hỏi nhé.',
      author: { id: 2, full_name: 'TS. Nguyễn Minh Tuấn', role: 'teacher' },
      created_at: '2026-12-12T13:00:00Z',
    },
  ],
  replies: [
    {
      id: 1,
      discussion_id: 1,
      content: 'useLayoutEffect chạy đồng bộ sau khi DOM cập nhật, trước khi trình duyệt vẽ.',
      author: { id: 2, full_name: 'TS. Nguyễn Minh Tuấn', role: 'teacher' },
      created_at: '2026-12-10T09:00:00Z',
    },
    {
      id: 2,
      discussion_id: 1,
      content: 'Em cảm ơn thầy, vậy dùng khi cần đo kích thước phần tử đúng không ạ?',
      author: { id: 4, full_name: 'Trần Văn An', role: 'learner' },
      created_at: '2026-12-10T09:15:00Z',
    },
    {
      id: 3,
      discussion_id: 2,
      content: 'Em đã nhận thông tin ạ.',
      author: { id: 5, full_name: 'Lê Thị Bình', role: 'learner' },
      created_at: '2026-12-12T14:00:00Z',
    },
  ],
};

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    /* ignore */
  }
  return structuredClone(INITIAL_STATE);
}

function save(state) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

const wait = (ms = 150) => new Promise((r) => setTimeout(r, ms));

function requireUser(user) {
  if (!user) {
    throw new ApiError({ status: 401, code: 'UNAUTHORIZED', message: 'Chưa đăng nhập' });
  }
}

function requireText(value, field) {
  if (!value || !String(value).trim()) {
    throw new ApiError({
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Dữ liệu không hợp lệ',
      details: { [field]: 'Không được để trống' },
    });
  }
  return String(value).trim();
}

function toAuthor(user) {
  return { id: user.id, full_name: user.full_name, role: user.role };
}

function serializeTopic(state, d) {
  return { ...d, reply_count: state.replies.filter((r) => r.discussion_id === d.id).length };
}

export const interactiveMock = {
  async listDiscussions(courseId, user) {
    await wait();
    requireUser(user);
    const state = load();
    const discussions = state.discussions
      .filter((d) => d.course_id === Number(courseId))
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((d) => serializeTopic(state, d));
    return { discussions };
  },

  async createDiscussion(courseId, { title, content }, user) {
    await wait();
    requireUser(user);
    const state = load();
    const topic = {
      id: state.nextIds.discussion++,
      course_id: Number(courseId),
      title: requireText(title, 'title'),
      content: requireText(content, 'content'),
      author: toAuthor(user),
      created_at: new Date().toISOString(),
    };
    state.discussions.push(topic);
    save(state);
    return serializeTopic(state, topic);
  },

  async getDiscussion(discussionId, user) {
    await wait();
    requireUser(user);
    const state = load();
    const topic = state.discussions.find((d) => d.id === Number(discussionId));
    if (!topic) {
      throw new ApiError({ status: 404, code: 'NOT_FOUND', message: 'Không tìm thấy chủ đề' });
    }
    const replies = state.replies
      .filter((r) => r.discussion_id === topic.id)
      .sort((a, b) => a.created_at.localeCompare(b.created_at));
    return { discussion: serializeTopic(state, topic), replies };
  },

  async createReply(discussionId, { content }, user) {
    await wait();
    requireUser(user);
    const state = load();
    const reply = {
      id: state.nextIds.reply++,
      discussion_id: Number(discussionId),
      content: requireText(content, 'content'),
      author: toAuthor(user),
      created_at: new Date().toISOString(),
    };
    state.replies.push(reply);
    save(state);
    return reply;
  },
};
