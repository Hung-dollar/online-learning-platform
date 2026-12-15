import { ApiError } from '../shared/api/httpClient';

const STORAGE_KEY = 'eduplatform_mock_v1';

const INITIAL_STATE = {
  nextIds: {
    user: 6,
    course: 4,
    lecture: 6,
    quiz: 3,
    question: 7,
    attempt: 2,
    log: 4,
  },
  session: {
    userId: null,
    csrfToken: '',
  },
  users: [
    {
      id: 1,
      email: 'admin@hust.edu.vn',
      password: '123456',
      full_name: 'Phạm Mạnh Hùng (Admin)',
      role: 'admin',
    },
    {
      id: 2,
      email: 'teacher1@hust.edu.vn',
      password: '123456',
      full_name: 'TS. Nguyễn Minh Tuấn',
      role: 'teacher',
    },
    {
      id: 3,
      email: 'teacher2@hust.edu.vn',
      password: '123456',
      full_name: 'ThS. Trần Thị Lan Anh',
      role: 'teacher',
    },
    {
      id: 4,
      email: 'learner1@hust.edu.vn',
      password: '123456',
      full_name: 'Đỗ Đức Cường',
      role: 'learner',
    },
    {
      id: 5,
      email: 'learner2@hust.edu.vn',
      password: '123456',
      full_name: 'Vũ Tiến Thành',
      role: 'learner',
    },
  ],
  courses: [
    {
      id: 1,
      title: 'IT4409 — Công nghệ Web và Dịch vụ Trực tuyến',
      description:
        'Kiến trúc Web hiện đại với React SPA, Flask REST API, Session/CSRF, PostgreSQL và tích hợp WebRTC thời gian thực.',
      created_by: 1,
      created_at: '2026-11-01T08:00:00.000Z',
      teacher_ids: [2],
    },
    {
      id: 2,
      title: 'IT3090 — Cơ sở dữ liệu quan hệ & SQL nâng cao',
      description:
        'Thiết kế lược đồ chuẩn 3NF, tối ưu truy vấn, đánh chỉ mục PostgreSQL và quản lý migration với Alembic.',
      created_by: 1,
      created_at: '2026-11-05T09:30:00.000Z',
      teacher_ids: [3],
    },
    {
      id: 3,
      title: 'IT4501 — Bảo mật ứng dụng Web (OWASP Top 10)',
      description:
        'Phân tích lỗ hổng XSS, CSRF, Session Fixation, Broken Access Control và cách phòng chống ở tầng Backend/Frontend.',
      created_by: 1,
      created_at: '2026-11-10T14:15:00.000Z',
      teacher_ids: [2, 3],
    },
  ],
  enrollments: [
    { course_id: 1, user_id: 4, enrolled_at: '2026-11-12T10:00:00.000Z' },
    { course_id: 1, user_id: 5, enrolled_at: '2026-11-12T10:15:00.000Z' },
    { course_id: 3, user_id: 4, enrolled_at: '2026-11-14T11:00:00.000Z' },
  ],
  lectures: [
    {
      id: 1,
      course_id: 1,
      title: 'Bài 1: Tổng quan kiến trúc Client-Server & RESTful API',
      content_type: 'video',
      content_url: 'https://www.youtube.com/watch?v=lsMQRaeKNDk',
      body: 'Video giới thiệu nguyên lý thiết kế REST API chuẩn mực: Resource naming, HTTP Methods, Status Codes và định dạng JSON phản hồi lỗi thống nhất.',
      order_index: 1,
    },
    {
      id: 2,
      course_id: 1,
      title: 'Bài 2: Cơ chế Cookie Session và phòng chống tấn công CSRF',
      content_type: 'article',
      content_url: '',
      body: '1. Tại sao dùng Cookie HttpOnly + SameSite=Lax?\nToken lưu trong localStorage dễ bị đánh cắp qua lỗ hổng XSS. Cookie HttpOnly không cho phép JavaScript đọc trực tiếp, giảm thiểu rủi ro rò rỉ phiên đăng nhập.\n\n2. Vai trò của Header X-CSRF-Token:\nVới mọi request làm thay đổi dữ liệu (POST, PUT, PATCH, DELETE), trình duyệt tự gửi Cookie nên cần thêm CSRF token trong header để Backend đối chiếu với session.\n\n3. Tái tạo Session ID khi đăng nhập:\nGiúp ngăn chặn tấn công Session Fixation ngay khi người dùng vừa xác thực thành công.',
      order_index: 2,
    },
    {
      id: 3,
      course_id: 1,
      title: 'Bài 3: Xây dựng giao diện React theo kiến trúc Feature-based',
      content_type: 'article',
      content_url: '',
      body: 'Tổ chức mã nguồn React theo từng domain nghiệp vụ (auth, admin, courses, lectures, quizzes) giúp nhiều thành viên phát triển song song mà không xảy ra xung đột.\n\nMỗi feature tự quản lý components, pages và services riêng, giao tiếp thông qua Data Contracts đã thống nhất.',
      order_index: 3,
    },
    {
      id: 4,
      course_id: 2,
      title: 'Bài 1: Chuẩn hóa dữ liệu 1NF, 2NF, 3NF trong PostgreSQL',
      content_type: 'article',
      content_url: '',
      body: 'Hướng dẫn tách bảng quan hệ, đặt khóa ngoại ON DELETE CASCADE và tạo index cho các cột thường xuyên lọc như course_id và user_id.',
      order_index: 1,
    },
    {
      id: 5,
      course_id: 3,
      title: 'Bài 1: Kiểm soát truy cập theo phạm vi khóa học (RBAC + Scope)',
      content_type: 'article',
      content_url: '',
      body: 'Không chỉ kiểm tra vai trò Teacher ở endpoint, Backend bắt buộc kiểm tra giảng viên có nằm trong bảng course_teachers của khóa học mục tiêu hay không (@require_course_scope).',
      order_index: 1,
    },
  ],
  quizzes: [
    {
      id: 1,
      course_id: 1,
      title: 'Kiểm tra giữa kỳ — Bảo mật Session & REST API',
      duration_minutes: 10,
      questions: [
        {
          id: 1,
          question_text: 'Thuộc tính Cookie nào ngăn không cho JavaScript phía client đọc cookie phiên đăng nhập?',
          options: ['SameSite=Lax', 'HttpOnly', 'Path=/', 'Max-Age'],
          correct_index: 1,
        },
        {
          id: 2,
          question_text: 'Header nào bắt buộc phải đính kèm khi Frontend gọi các API POST/PUT/PATCH/DELETE (ngoài login/register)?',
          options: ['X-Requested-With', 'Authorization', 'X-CSRF-Token', 'X-Session-ID'],
          correct_index: 2,
        },
        {
          id: 3,
          question_text: 'Khi Learner gọi GET /api/quizzes/<id> để làm bài, Backend cần xử lý trường nào trước khi trả JSON?',
          options: [
            'Ẩn toàn bộ danh sách options',
            'Loại bỏ hoàn toàn trường correct_index',
            'Trả về cả đáp án đúng để FE tự chấm điểm',
            'Đổi duration_minutes về 0',
          ],
          correct_index: 1,
        },
      ],
    },
    {
      id: 2,
      course_id: 3,
      title: 'Quiz nhanh: Kiểm soát truy cập OWASP A01',
      duration_minutes: 5,
      questions: [
        {
          id: 4,
          question_text: 'Khi Teacher A cố gọi API sửa bài giảng thuộc khóa học do Teacher B phụ trách, HTTP Status Code đúng phải là?',
          options: ['200 OK', '401 Unauthorized', '403 Forbidden', '404 Not Found'],
          correct_index: 2,
        },
        {
          id: 5,
          question_text: 'Vai trò mặc định khi người dùng tự đăng ký qua POST /api/auth/register là gì?',
          options: ['learner', 'teacher', 'admin', 'guest'],
          correct_index: 0,
        },
      ],
    },
  ],
  quizAttempts: [
    {
      id: 1,
      quiz_id: 1,
      user_id: 4,
      score: 2,
      max_score: 3,
      submitted_at: '2026-11-15T15:20:00.000Z',
    },
  ],
  auditLogs: [
    {
      id: 1,
      actor_email: 'admin@hust.edu.vn',
      action: 'CHANGE_ROLE:learner->teacher',
      target: 'user:2',
      created_at: '2026-11-01T07:45:00.000Z',
    },
    {
      id: 2,
      actor_email: 'admin@hust.edu.vn',
      action: 'CREATE_COURSE',
      target: 'course:1',
      created_at: '2026-11-01T08:00:00.000Z',
    },
    {
      id: 3,
      actor_email: 'admin@hust.edu.vn',
      action: 'CREATE_COURSE',
      target: 'course:3',
      created_at: '2026-11-10T14:15:00.000Z',
    },
  ],
};

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const fresh = clone(INITIAL_STATE);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
      return fresh;
    }
    return JSON.parse(raw);
  } catch {
    return clone(INITIAL_STATE);
  }
}

function saveState(state) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function resetMockStore() {
  const fresh = clone(INITIAL_STATE);
  saveState(fresh);
  return fresh;
}

function wait(ms = 120) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function toPublicUser(user) {
  return {
    id: user.id,
    email: user.email,
    full_name: user.full_name,
    role: user.role,
  };
}

function generateMockCsrf() {
  return `mock_csrf_${Math.random().toString(36).slice(2)}_${Date.now().toString(36)}`;
}

function requireAuth(state) {
  const user = state.users.find((u) => u.id === state.session.userId);
  if (!user) {
    throw new ApiError({
      status: 401,
      code: 'UNAUTHORIZED',
      message: 'Chưa đăng nhập',
    });
  }
  return user;
}

function requireRole(user, allowedRoles) {
  if (!allowedRoles.includes(user.role)) {
    throw new ApiError({
      status: 403,
      code: 'FORBIDDEN',
      message: 'Bạn không có quyền thực hiện thao tác này',
    });
  }
}

function requireCourseTeacherScope(course, user) {
  if (user.role !== 'teacher' || !course.teacher_ids.includes(user.id)) {
    throw new ApiError({
      status: 403,
      code: 'FORBIDDEN',
      message: 'Không có quyền truy cập khóa học này',
    });
  }
}

function serializeCourseSummary(state, course, currentUser) {
  const teachers = course.teacher_ids
    .map((tid) => state.users.find((u) => u.id === tid))
    .filter(Boolean)
    .map((u) => ({ id: u.id, full_name: u.full_name }));

  const isEnrolled = state.enrollments.some(
    (e) => e.course_id === course.id && e.user_id === currentUser.id,
  );
  const lectureCount = state.lectures.filter((l) => l.course_id === course.id).length;
  const quizCount = state.quizzes.filter((q) => q.course_id === course.id).length;

  return {
    id: course.id,
    title: course.title,
    description: course.description,
    created_by: course.created_by,
    created_at: course.created_at,
    teachers,
    is_enrolled: isEnrolled,
    lecture_count: lectureCount,
    quiz_count: quizCount,
  };
}

export const mockApi = {
  // ---------------- AUTH ----------------
  async register({ email, password, full_name }) {
    await wait();
    const state = loadState();
    const normalizedEmail = (email || '').trim().toLowerCase();
    if (!normalizedEmail || !password || !full_name?.trim()) {
      throw new ApiError({
        status: 400,
        code: 'BAD_REQUEST',
        message: 'Thiếu trường bắt buộc: email, password, full_name',
      });
    }
    if (state.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
      throw new ApiError({
        status: 409,
        code: 'CONFLICT',
        message: 'Email đã được đăng ký',
      });
    }

    const newUser = {
      id: state.nextIds.user++,
      email: normalizedEmail,
      password,
      full_name: full_name.trim(),
      role: 'learner',
    };
    state.users.push(newUser);
    saveState(state);
    return { user: toPublicUser(newUser) };
  },

  async login({ email, password }) {
    await wait();
    const state = loadState();
    const normalizedEmail = (email || '').trim().toLowerCase();
    const user = state.users.find(
      (u) => u.email.toLowerCase() === normalizedEmail && u.password === password,
    );
    if (!user) {
      throw new ApiError({
        status: 401,
        code: 'UNAUTHORIZED',
        message: 'Email hoặc mật khẩu không chính xác',
      });
    }
    const csrfToken = generateMockCsrf();
    state.session = { userId: user.id, csrfToken };
    saveState(state);
    return { user: toPublicUser(user), csrf_token: csrfToken };
  },

  async logout(csrfHeader) {
    await wait(80);
    const state = loadState();
    requireAuth(state);
    if (!csrfHeader || csrfHeader !== state.session.csrfToken) {
      throw new ApiError({
        status: 403,
        code: 'CSRF_ERROR',
        message: 'CSRF token không hợp lệ hoặc thiếu',
      });
    }
    state.session = { userId: null, csrfToken: '' };
    saveState(state);
    return { message: 'Đăng xuất thành công' };
  },

  async me() {
    await wait(80);
    const state = loadState();
    const user = requireAuth(state);
    if (!state.session.csrfToken) {
      state.session.csrfToken = generateMockCsrf();
      saveState(state);
    }
    return {
      user: toPublicUser(user),
      csrf_token: state.session.csrfToken,
    };
  },

  // ---------------- ADMIN ----------------
  async listUsers() {
    await wait();
    const state = loadState();
    const actor = requireAuth(state);
    requireRole(actor, ['admin']);
    return {
      users: state.users.map(toPublicUser),
      unsupported: false,
    };
  },

  async createCourse({ title, description = '', teacher_ids = [] }) {
    await wait();
    const state = loadState();
    const actor = requireAuth(state);
    requireRole(actor, ['admin']);

    if (!title?.trim()) {
      throw new ApiError({
        status: 400,
        code: 'BAD_REQUEST',
        message: 'Thiếu trường bắt buộc: title',
      });
    }

    const validTeacherIds = Array.from(
      new Set(
        (teacher_ids || [])
          .map((id) => Number(id))
          .filter((id) => state.users.some((u) => u.id === id && u.role === 'teacher')),
      ),
    );

    const newCourse = {
      id: state.nextIds.course++,
      title: title.trim(),
      description: description.trim(),
      created_by: actor.id,
      created_at: new Date().toISOString(),
      teacher_ids: validTeacherIds,
    };
    state.courses.push(newCourse);
    state.auditLogs.unshift({
      id: state.nextIds.log++,
      actor_email: actor.email,
      action: 'CREATE_COURSE',
      target: `course:${newCourse.id}`,
      created_at: new Date().toISOString(),
    });
    saveState(state);

    return {
      course: {
        id: newCourse.id,
        title: newCourse.title,
        description: newCourse.description,
        created_by: newCourse.created_by,
        created_at: newCourse.created_at,
        teachers: validTeacherIds
          .map((id) => state.users.find((u) => u.id === id))
          .filter(Boolean)
          .map((u) => ({ id: u.id, full_name: u.full_name })),
      },
    };
  },

  async updateUserRole(userId, newRole) {
    await wait();
    const state = loadState();
    const actor = requireAuth(state);
    requireRole(actor, ['admin']);

    const target = state.users.find((u) => u.id === Number(userId));
    if (!target) {
      throw new ApiError({
        status: 400,
        code: 'BAD_REQUEST',
        message: 'Không tìm thấy người dùng',
      });
    }
    if (!['teacher', 'learner'].includes(newRole)) {
      throw new ApiError({
        status: 400,
        code: 'BAD_REQUEST',
        message: "Role không hợp lệ. Chỉ chấp nhận 'teacher' hoặc 'learner'",
      });
    }

    const oldRole = target.role;
    target.role = newRole;
    state.auditLogs.unshift({
      id: state.nextIds.log++,
      actor_email: actor.email,
      action: `CHANGE_ROLE:${oldRole}->${newRole}`,
      target: `user:${target.id}`,
      created_at: new Date().toISOString(),
    });
    saveState(state);
    return { user: toPublicUser(target) };
  },

  async getAuditLogs() {
    await wait();
    const state = loadState();
    const actor = requireAuth(state);
    requireRole(actor, ['admin']);
    return { logs: clone(state.auditLogs) };
  },

  // ---------------- COURSES ----------------
  async getCourses() {
    await wait();
    const state = loadState();
    const user = requireAuth(state);

    let visibleCourses = state.courses;
    if (user.role === 'teacher') {
      visibleCourses = state.courses.filter((c) => c.teacher_ids.includes(user.id));
    }

    return {
      courses: visibleCourses.map((c) => serializeCourseSummary(state, c, user)),
    };
  },

  async getCourseById(courseId) {
    await wait();
    const state = loadState();
    const user = requireAuth(state);
    const id = Number(courseId);
    const course = state.courses.find((c) => c.id === id);

    if (!course) {
      throw new ApiError({
        status: 404,
        code: 'NOT_FOUND',
        message: 'Không tìm thấy khóa học',
      });
    }

    const summary = serializeCourseSummary(state, course, user);
    const isTeacher = user.role === 'teacher' && course.teacher_ids.includes(user.id);
    const canSeeStudents = isTeacher || user.role === 'admin';

    const lectures = state.lectures
      .filter((l) => l.course_id === id)
      .sort((a, b) => a.order_index - b.order_index)
      .map(clone);

    const quizzes = state.quizzes
      .filter((q) => q.course_id === id)
      .map((q) => ({
        id: q.id,
        course_id: q.course_id,
        title: q.title,
        duration_minutes: q.duration_minutes,
        question_count: q.questions.length,
      }));

    const students = canSeeStudents
      ? state.enrollments
          .filter((e) => e.course_id === id)
          .map((e) => {
            const student = state.users.find((u) => u.id === e.user_id);
            if (!student) return null;
            return {
              id: student.id,
              full_name: student.full_name,
              email: student.email,
              enrolled_at: e.enrolled_at,
            };
          })
          .filter(Boolean)
      : undefined;

    return {
      course: summary,
      lectures,
      quizzes,
      students,
    };
  },

  async enrollCourse(courseId) {
    await wait();
    const state = loadState();
    const user = requireAuth(state);
    const id = Number(courseId);
    const course = state.courses.find((c) => c.id === id);

    if (!course) {
      throw new ApiError({
        status: 404,
        code: 'NOT_FOUND',
        message: 'Không tìm thấy khóa học',
      });
    }
    if (user.role !== 'learner') {
      throw new ApiError({
        status: 403,
        code: 'FORBIDDEN',
        message: 'Chỉ học viên mới có thể tự đăng ký khóa học',
      });
    }

    const exists = state.enrollments.some(
      (e) => e.course_id === id && e.user_id === user.id,
    );
    if (!exists) {
      state.enrollments.push({
        course_id: id,
        user_id: user.id,
        enrolled_at: new Date().toISOString(),
      });
      saveState(state);
    }

    return {
      message: 'Đăng ký khóa học thành công',
      is_enrolled: true,
    };
  },

  // ---------------- LECTURES ----------------
  async getLectures(courseId) {
    await wait();
    const state = loadState();
    requireAuth(state);
    const id = Number(courseId);
    const lectures = state.lectures
      .filter((l) => l.course_id === id)
      .sort((a, b) => a.order_index - b.order_index);
    return { lectures: clone(lectures) };
  },

  async createLecture(courseId, payload) {
    await wait();
    const state = loadState();
    const user = requireAuth(state);
    const cid = Number(courseId);
    const course = state.courses.find((c) => c.id === cid);
    if (!course) {
      throw new ApiError({ status: 404, code: 'NOT_FOUND', message: 'Không tìm thấy khóa học' });
    }
    requireCourseTeacherScope(course, user);

    if (!payload.title?.trim()) {
      throw new ApiError({ status: 400, code: 'BAD_REQUEST', message: 'Tiêu đề bài giảng là bắt buộc' });
    }

    const sameCourseCount = state.lectures.filter((l) => l.course_id === cid).length;
    const newLecture = {
      id: state.nextIds.lecture++,
      course_id: cid,
      title: payload.title.trim(),
      content_type: payload.content_type === 'video' ? 'video' : 'article',
      content_url: (payload.content_url || '').trim(),
      body: (payload.body || '').trim(),
      order_index: Number(payload.order_index) || sameCourseCount + 1,
    };
    state.lectures.push(newLecture);
    saveState(state);
    return { lecture: clone(newLecture) };
  },

  async updateLecture(lectureId, payload) {
    await wait();
    const state = loadState();
    const user = requireAuth(state);
    const lid = Number(lectureId);
    const lecture = state.lectures.find((l) => l.id === lid);
    if (!lecture) {
      throw new ApiError({ status: 404, code: 'NOT_FOUND', message: 'Không tìm thấy bài giảng' });
    }
    const course = state.courses.find((c) => c.id === lecture.course_id);
    requireCourseTeacherScope(course, user);

    if (payload.title !== undefined) lecture.title = payload.title.trim();
    if (payload.content_type !== undefined) {
      lecture.content_type = payload.content_type === 'video' ? 'video' : 'article';
    }
    if (payload.content_url !== undefined) lecture.content_url = payload.content_url.trim();
    if (payload.body !== undefined) lecture.body = payload.body.trim();
    if (payload.order_index !== undefined) lecture.order_index = Number(payload.order_index) || 1;

    saveState(state);
    return { lecture: clone(lecture) };
  },

  async deleteLecture(lectureId) {
    await wait();
    const state = loadState();
    const user = requireAuth(state);
    const lid = Number(lectureId);
    const idx = state.lectures.findIndex((l) => l.id === lid);
    if (idx === -1) {
      throw new ApiError({ status: 404, code: 'NOT_FOUND', message: 'Không tìm thấy bài giảng' });
    }
    const course = state.courses.find((c) => c.id === state.lectures[idx].course_id);
    requireCourseTeacherScope(course, user);

    state.lectures.splice(idx, 1);
    saveState(state);
    return { message: 'Đã xóa bài giảng' };
  },

  // ---------------- QUIZZES ----------------
  async createQuiz(courseId, payload) {
    await wait();
    const state = loadState();
    const user = requireAuth(state);
    const cid = Number(courseId);
    const course = state.courses.find((c) => c.id === cid);
    if (!course) {
      throw new ApiError({ status: 404, code: 'NOT_FOUND', message: 'Không tìm thấy khóa học' });
    }
    requireCourseTeacherScope(course, user);

    if (!payload.title?.trim() || !Array.isArray(payload.questions) || payload.questions.length === 0) {
      throw new ApiError({
        status: 400,
        code: 'BAD_REQUEST',
        message: 'Cần nhập tiêu đề và ít nhất 1 câu hỏi',
      });
    }

    const newQuiz = {
      id: state.nextIds.quiz++,
      course_id: cid,
      title: payload.title.trim(),
      duration_minutes: Number(payload.duration_minutes) || 15,
      questions: payload.questions.map((q) => ({
        id: state.nextIds.question++,
        question_text: q.question_text.trim(),
        options: q.options.map((opt) => opt.trim()),
        correct_index: Number(q.correct_index) || 0,
      })),
    };
    state.quizzes.push(newQuiz);
    saveState(state);
    return { quiz: clone(newQuiz) };
  },

  async getQuiz(quizId) {
    await wait();
    const state = loadState();
    const user = requireAuth(state);
    const qid = Number(quizId);
    const quiz = state.quizzes.find((q) => q.id === qid);

    if (!quiz) {
      throw new ApiError({ status: 404, code: 'NOT_FOUND', message: 'Không tìm thấy bài kiểm tra' });
    }

    const course = state.courses.find((c) => c.id === quiz.course_id);
    const isAssignedTeacher =
      user.role === 'teacher' && course?.teacher_ids.includes(user.id);
    const isEnrolledLearner = state.enrollments.some(
      (e) => e.course_id === quiz.course_id && e.user_id === user.id,
    );

    if (!isAssignedTeacher && !isEnrolledLearner && user.role !== 'admin') {
      throw new ApiError({
        status: 403,
        code: 'FORBIDDEN',
        message: 'Bạn cần đăng ký khóa học để xem bài kiểm tra này',
      });
    }

    // Contract 3: Tuyệt đối loại bỏ correct_index khi trả về cho Learner
    const sanitizedQuestions = quiz.questions.map((q) => {
      const base = {
        id: q.id,
        question_text: q.question_text,
        options: clone(q.options),
      };
      if (isAssignedTeacher) {
        base.correct_index = q.correct_index;
      }
      return base;
    });

    return {
      quiz: {
        id: quiz.id,
        course_id: quiz.course_id,
        title: quiz.title,
        duration_minutes: quiz.duration_minutes,
        questions: sanitizedQuestions,
      },
    };
  },

  async submitQuizAttempt(quizId, { answers = [] }) {
    await wait();
    const state = loadState();
    const user = requireAuth(state);
    const qid = Number(quizId);
    const quiz = state.quizzes.find((q) => q.id === qid);

    if (!quiz) {
      throw new ApiError({ status: 404, code: 'NOT_FOUND', message: 'Không tìm thấy bài kiểm tra' });
    }

    const isEnrolled = state.enrollments.some(
      (e) => e.course_id === quiz.course_id && e.user_id === user.id,
    );
    if (user.role === 'learner' && !isEnrolled) {
      throw new ApiError({
        status: 403,
        code: 'FORBIDDEN',
        message: 'Bạn chưa đăng ký khóa học này',
      });
    }

    const answerMap = new Map(
      (answers || []).map((a) => [Number(a.question_id), Number(a.selected_index)]),
    );

    let score = 0;
    for (const q of quiz.questions) {
      if (answerMap.get(q.id) === q.correct_index) {
        score += 1;
      }
    }

    const attempt = {
      id: state.nextIds.attempt++,
      quiz_id: qid,
      user_id: user.id,
      score,
      max_score: quiz.questions.length,
      submitted_at: new Date().toISOString(),
    };
    state.quizAttempts.unshift(attempt);
    saveState(state);

    return {
      attempt_id: attempt.id,
      score: attempt.score,
      max_score: attempt.max_score,
      submitted_at: attempt.submitted_at,
    };
  },

  async getQuizResults(quizId) {
    await wait();
    const state = loadState();
    const user = requireAuth(state);
    const qid = Number(quizId);

    const results = state.quizAttempts
      .filter((a) => a.quiz_id === qid && (user.role !== 'learner' || a.user_id === user.id))
      .map((a) => {
        const student = state.users.find((u) => u.id === a.user_id);
        return {
          attempt_id: a.id,
          user_id: a.user_id,
          student_name: student?.full_name || `User #${a.user_id}`,
          score: a.score,
          max_score: a.max_score,
          submitted_at: a.submitted_at,
        };
      });

    return { results };
  },
};
