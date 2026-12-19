# EduPlatform Frontend (React 19 + Vite 8 + Tailwind CSS v4)

Phân hệ giao diện người dùng (TV4 — **Đỗ Đức Cường**) và các điểm mở rộng song song cho TV5.

## 1. Cấu trúc thư mục (`src/`)

```text
src/
├── features/
│   ├── admin/           # T4.3: Tạo khóa học, nâng quyền user, xem audit logs
│   ├── auth/            # T4.2: AuthProvider, Route Guards, Login, Register
│   ├── courses/         # T4.4: Danh sách & chi tiết khóa học (tích hợp tab)
│   ├── lectures/        # T4.4: Trình xem Video/Article & CRUD bài giảng cho Teacher
│   ├── quizzes/         # T4.5: Trình soạn đề Teacher & làm bài đếm ngược Learner
│   ├── discussions/     # Slot cho TV5 (T5.1: DiscussionsTab.jsx)
│   ├── video_calls/     # Slot cho TV5 (T5.2–T5.3: VideoCallTab.jsx)
│   └── teacher/         # Slot cho TV5 (T5.4: TeacherStudentsTab.jsx)
├── mocks/
│   └── mockStore.js     # Mock state lưu trong localStorage theo Contract 2 & 3
└── shared/
    ├── api/             # httpClient.js (withCredentials + X-CSRF-Token) & csrfStore.js
    ├── config/          # env.js (cấu hình 3 chế độ Full Mock / Hybrid / Real API)
    ├── layout/          # AppLayout.jsx
    ├── pages/           # ForbiddenPage (403), NotFoundPage (404)
    ├── ui/              # ToastProvider, Modal, Badge, Spinner, EmptyState, ErrorAlert
    └── utils/           # formatters.js (ngày giờ VN, role badge, YouTube embed)
```

## 2. Chạy ứng dụng & 3 chế độ kết nối API

Sao chép `.env.example` thành `.env.local` (file `.env.local` được gitignore qua `*.local`):

```bash
npm install
npm run dev
```

### Chế độ 1: Full Mock (Mặc định dev độc lập — không cần Docker/Backend)
```env
VITE_API_BASE_URL=http://localhost:5000/api
VITE_USE_MOCK=true
```
Tài khoản demo sẵn có (mật khẩu chung `123456`):
- **Admin:** `admin@hust.edu.vn`
- **Teacher 1:** `teacher1@hust.edu.vn` (phụ trách khóa #1 IT4409 & #3 IT4501)
- **Teacher 2:** `teacher2@hust.edu.vn` (phụ trách khóa #2 IT3090 & #3 IT4501)
- **Learner 1:** `learner1@hust.edu.vn`

### Chế độ 2: Hybrid (Test Auth/Admin thật của TV1 + Mock Courses/Lectures/Quizzes của TV2)
```env
VITE_API_BASE_URL=http://localhost:5000/api
VITE_MOCK_AUTH=false
VITE_MOCK_LEARNING=true
```

### Chế độ 3: Full Real API (T4.6 — Chạy cùng Docker Compose)
```env
VITE_API_BASE_URL=http://localhost:5000/api
VITE_USE_MOCK=false
```

## 3. Lưu ý tích hợp cho nhóm (TV1 & TV5)

- **Gửi TV1 (Backend Admin):** Hiện `backend/app/admin/routes.py` mới có `POST /api/admin/courses`, `PATCH /api/admin/users/<id>/role` và `GET /api/admin/logs`, chưa có `GET /api/admin/users`. Khi chạy chế độ Real API gặp 404 tại `GET /api/admin/users`, giao diện Admin sẽ tự chuyển sang chế độ nhập `User ID` / `teacher_ids` thủ công. Nhờ TV1 bổ sung `GET /api/admin/users` (trả về `{"users": [...]}`) để bảng tài khoản & danh sách chọn giảng viên hoạt động tự động.
- **Gửi TV5 (Frontend Discussions & Video Call):** Trong `CourseDetailPage.jsx`, 3 tab của TV5 đã được tách riêng thành 3 file độc lập:
  - `src/features/discussions/DiscussionsTab.jsx`
  - `src/features/video_calls/VideoCallTab.jsx`
  - `src/features/teacher/TeacherStudentsTab.jsx`
  TV5 chỉ cần chỉnh sửa trực tiếp 3 file này (và tạo service theo Contract 4 dùng lại `httpClient` từ `src/shared/api/httpClient.js`) để không bị xung đột Git với TV4.

## 4. Discussions & Phòng học Video (TV5 — Contract 4)

- Service: `src/features/discussions/services/discussionService.js`, `src/features/video_calls/services/videoCallService.js`.
- Cờ `VITE_MOCK_INTERACTIVE` (mặc định theo `VITE_USE_MOCK`): `true` dùng `src/mocks/interactiveMock.js`, `false` gọi API thật của TV3.
- LiveKit API key/secret chỉ nằm ở backend; frontend chỉ nhận JWT từ `POST /api/courses/<id>/video-calls/token`.

### Kiểm thử E2E 2 trình duyệt (T5.5)
1. Backend có `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` hợp lệ; frontend `VITE_USE_MOCK=false`.
2. Trình duyệt A (Chrome) đăng nhập Teacher phụ trách khóa học → tab **Phòng học Video** → **Mở lớp học**.
3. Trình duyệt B (Firefox/ẩn danh) đăng nhập Learner đã ghi danh → **Vào lớp học** (nếu Teacher chưa mở phòng, backend trả 403 "Giáo viên chưa mở phòng học.").
4. Kiểm tra: thấy camera/âm thanh của nhau, danh sách người tham gia có nhãn GV, bật/tắt Mic/Camera, Teacher chia sẻ màn hình, Rời phòng / Vào lại.
5. Tab **Thảo luận**: Learner đặt câu hỏi, Teacher trả lời → nhãn Giáo viên / Học viên hiển thị đúng.

## 5. Kiểm tra chất lượng

```bash
npm run lint
npm run build
```
