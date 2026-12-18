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

## 2. Chạy ứng dụng (Full Real API)

Khi chạy toàn bộ dự án bằng Docker Compose ở thư mục gốc (`docker compose up --build -d`), Frontend mặc định kết nối thẳng tới Backend API tại `http://localhost:5000/api` (`VITE_USE_MOCK=false`).

Nếu chạy Frontend độc lập ngoài Docker, sao chép `.env.example` thành `.env.local` (file `.env.local` được gitignore qua `*.local`) với cấu hình Real API:

```env
VITE_API_BASE_URL=http://localhost:5000/api
VITE_USE_MOCK=false
```

```bash
npm install
npm run dev
```

Khởi tạo Database và nạp 5 tài khoản demo (mật khẩu chung `123456`) ở thư mục gốc:
```bash
docker compose exec backend flask db upgrade
docker compose exec backend python seed.py
```

Tài khoản demo đăng nhập trực tiếp với Real API (mật khẩu chung `123456`):
- **Admin:** `admin@hust.edu.vn` (`Admin User`)
- **Teacher 1:** `teacher1@hust.edu.vn` (`Teacher 01` — phụ trách khóa #1 IT4409 & #3 IT4501)
- **Teacher 2:** `teacher2@hust.edu.vn` (`Teacher 02` — phụ trách khóa #2 IT3090 & #3 IT4501)
- **Learner 1:** `learner1@hust.edu.vn` (`Learner 01` — đã ghi danh khóa #1 & #3)
- **Learner 2:** `learner2@hust.edu.vn` (`Learner 02` — đã ghi danh khóa #1)

## 3. Kiểm tra chất lượng

```bash
npm run lint
npm run build
```
