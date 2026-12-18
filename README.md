# Website Học Tập Trực Tuyến (E-Learning Platform)

> Bài tập lớn học phần **Công nghệ Web và Dịch vụ Trực tuyến (IT4409)** — Đại học Bách khoa Hà Nội.

Nền tảng học tập trực tuyến tích hợp 4 trụ cột học tập cốt lõi: **Bài giảng (Lectures)**, **Bài kiểm tra trắc nghiệm (Quizzes)**, **Thảo luận học thuật (Discussions)** và **Lớp học Video thời gian thực (Video Calls)** với cơ chế phân quyền chặt chẽ theo từng khóa học tại Backend.

---

## Mục lục
- [Tổng quan & Tính năng chính](#tổng-quan--tính-năng-chính)
- [Kiến trúc & Công nghệ sử dụng](#kiến-trúc--công-nghệ-sử-dụng)
- [Cấu trúc thư mục (Monorepo)](#cấu-trúc-thư-mục-monorepo)
- [Cài đặt & Khởi chạy với Docker Compose](#cài-đặt--khởi-chạy-với-docker-compose)
- [Cấu hình biến môi trường (.env)](#cấu-hình-biến-môi-trường-env)
- [Quản lý Database & Migration](#quản-lý-database--migration)
- [Đặc tả API & Quy chuẩn bảo mật](#đặc-tả-api--quy-chuẩn-bảo-mật)
- [Thành viên nhóm & Phân công](#thành-viên-nhóm--phân-công)

---

## Tổng quan & Tính năng chính

Hệ thống hỗ trợ 3 nhóm vai trò người dùng với các luồng nghiệp vụ khép kín (end-to-end):

### 1. Learner (Người học - Vai trò mặc định)
- **Khám phá & Đăng ký khóa học:** Xem danh sách khóa học, chi tiết khóa học và đăng ký tham gia (`enroll`).
- **Học bài giảng:** Xem bài giảng dạng Video hoặc Bài viết theo lộ trình sắp xếp.
- **Làm bài kiểm tra trắc nghiệm:** Làm bài trực tuyến, nộp bài và nhận kết quả chấm điểm tự động (đáp án đúng được ẩn hoàn toàn ở server khi lấy đề).
- **Thảo luận:** Đặt câu hỏi, tạo chủ đề mới và phản hồi bình luận trong phạm vi khóa học.
- **Lớp học Video trực tuyến:** Tham gia phòng học WebRTC trực tiếp thông qua token bảo mật được cấp từ Backend.

### 2. Teacher (Giảng viên)
- **Quản lý bài giảng:** Thêm, sửa, xóa bài giảng (Video/Article) và sắp xếp thứ tự trong các khóa học được phân công.
- **Quản lý bài kiểm tra:** Tạo và quản lý đề thi trắc nghiệm, cấu hình thời lượng và đáp án.
- **Tổ chức lớp học & Thảo luận:** Khởi tạo phiên học video trực tuyến LiveKit, điều hành phòng học và giải đáp thắc mắc của học viên.
- **Theo dõi học viên:** Xem danh sách học viên đã đăng ký trong phạm vi khóa học phụ trách.

### 3. Admin (Quản trị viên)
- **Quản lý khóa học:** Khởi tạo khóa học mới và phân công danh sách giảng viên phụ trách.
- **Quản lý phân quyền:** Nâng quyền tài khoản từ `Learner` lên `Teacher`.
- **Giám sát hệ thống:** Tra cứu nhật ký hoạt động quản trị (`audit_logs`).

---

## Kiến trúc & Công nghệ sử dụng

Hệ thống áp dụng kiến trúc **3 tầng (Three-tier Architecture)** kết hợp mô hình **Monorepo** (Quyết định kiến trúc `D1–D10`):

| Tầng / Thành phần | Công nghệ | Vai trò |
| :--- | :--- | :--- |
| **Frontend** | React + Vite | Giao diện người dùng SPA, quản lý state phiên, đính kèm CSRF token và kết nối LiveKit Client SDK. |
| **Backend** | Python Flask + SQLAlchemy | RESTful API chia theo domain module, xác thực Session/Cookie, kiểm tra RBAC & Course Scope, ký phát LiveKit token. |
| **Database** | PostgreSQL + Alembic | Cơ sở dữ liệu quan hệ 11 bảng, quản lý schema migration theo phiên bản qua Flask-Migrate. |
| **Video Call** | LiveKit (WebRTC) | Hạ tầng truyền thông âm thanh/hình ảnh thời gian thực độ trễ thấp. |
| **Hạ tầng chạy** | Docker & Docker Compose | Đóng gói và khởi chạy đồng bộ toàn bộ dịch vụ trong môi trường nhất quán. |

---

## Cấu trúc thư mục (Monorepo)

```text
.
├── backend/                    # Mã nguồn API Server (Python Flask)
│   ├── app/
│   │   ├── auth/               # Đăng ký, đăng nhập, session, CSRF, decorators RBAC
│   │   ├── admin/              # API quản trị khóa học, cấp quyền Teacher, audit logs
│   │   ├── courses/            # Quản lý khóa học & đăng ký học (enroll)
│   │   ├── lectures/           # CRUD bài giảng (video/article)
│   │   ├── quizzes/            # Quản lý đề thi, làm bài & chấm điểm tự động
│   │   ├── discussions/        # Chủ đề thảo luận & bình luận theo khóa học
│   │   ├── video_calls/        # Quản lý phiên gọi & cấp phát LiveKit access token
│   │   ├── models/             # Định nghĩa SQLAlchemy models (11 bảng)
│   │   └── errors.py           # Xử lý lỗi & chuẩn hóa phản hồi JSON toàn cục
│   ├── migrations/             # Các phiên bản migration của Flask-Migrate (Alembic)
│   ├── tests/                  # Kiểm thử tự động backend (TV1, TV2)
│   ├── seed.py                 # Script tạo dữ liệu & tài khoản demo (idempotent)
│   ├── Dockerfile
│   └── requirements.txt
├── frontend/                   # Mã nguồn giao diện (React)
│   ├── src/
│   │   ├── api/                # HTTP client cấu hình sẵn Cookie & X-CSRF-Token
│   │   ├── components/         # Các UI components tái sử dụng
│   │   ├── pages/              # Giao diện theo luồng Learner, Teacher, Admin
│   │   └── routes/             # Bảo vệ route phía client theo vai trò
│   ├── Dockerfile
│   └── package.json
├── docker-compose.yml          # Cấu hình khởi chạy đồng thời Frontend, Backend, PostgreSQL
├── .env.example                # Mẫu biến môi trường cho toàn dự án
└── README.md                   # Tài liệu hướng dẫn dự án
```

---

## Cài đặt & Khởi chạy với Docker Compose

### Yêu cầu hệ thống
- [Docker](https://docs.docker.com/get-docker/) và [Docker Compose](https://docs.docker.com/compose/install/)
- Tài khoản hoặc máy chủ [LiveKit](https://livekit.io/) (Cloud hoặc Self-host) để lấy API Key & Secret.

### Các bước khởi chạy

1. **Clone repository về máy:**
   ```bash
   git clone <LINK_GITHUB_REPOSITORY>
   cd <TEN_THU_MUC_DU_AN>
   ```

2. **Tạo file cấu hình môi trường từ file mẫu:**
   ```bash
   cp .env.example .env
   ```
   *Mở file `.env` và điền đầy đủ thông tin kết nối PostgreSQL, `SECRET_KEY` và thông tin `LIVEKIT_*`.*

3. **Build và khởi chạy toàn bộ hệ thống:**
   ```bash
   docker compose up --build -d
   ```

4. **Chạy database migration để khởi tạo các bảng:**
   ```bash
   docker compose exec backend flask db upgrade
   ```

5. **Nạp dữ liệu & tài khoản demo (tùy chọn, khuyến nghị để test ngay):**
   ```bash
   docker compose exec backend python seed.py
   ```
   *Script `seed.py` chạy idempotent (có thể chạy lại nhiều lần không trùng dữ liệu), tạo sẵn 5 tài khoản demo, 3 khóa học mẫu, bài giảng, bài kiểm tra và nhật ký quản trị.*

6. **Truy cập ứng dụng:**
   - **Frontend (Client):** `http://localhost:5173`
   - **Backend API:** `http://localhost:5000/api`

### Tài khoản demo & Kiểm thử nhanh

Sau khi chạy `python seed.py`, toàn đội có thể đăng nhập trực tiếp tại `http://localhost:5173/login` với mật khẩu chung **`123456`**:

| Email | Tên hiển thị | Vai trò | Phạm vi dữ liệu mẫu |
| :--- | :--- | :---: | :--- |
| `admin@hust.edu.vn` | `Admin User` | `admin` | Quản trị khóa học, phân quyền, xem audit logs (`/admin`) |
| `teacher1@hust.edu.vn` | `Teacher 01` | `teacher` | Phụ trách Khóa #1 (`IT4409`) & Khóa #3 (`IT4501`) |
| `teacher2@hust.edu.vn` | `Teacher 02` | `teacher` | Phụ trách Khóa #2 (`IT3090`) & Khóa #3 (`IT4501`) |
| `learner1@hust.edu.vn` | `Learner 01` | `learner` | Đã ghi danh Khóa #1 & #3 *(chưa ghi danh Khóa #2 để test Enroll)* |
| `learner2@hust.edu.vn` | `Learner 02` | `learner` | Đã ghi danh Khóa #1 *(chưa ghi danh Khóa #2 & #3)* |

Chạy bộ kiểm thử tự động Backend ngay trong container Docker:
```bash
docker compose exec backend python tests/test_tv1_smoke.py
docker compose exec backend python tests/test_tv2_learning.py
```

---

## Cấu hình biến môi trường (.env)

Tuyệt đối **không commit** file `.env` chứa thông tin bí mật lên Git repository. Tham khảo cấu trúc trong `.env.example`:

```env
# Database (PostgreSQL)
POSTGRES_USER=elearning_user
POSTGRES_PASSWORD=elearning_pass
POSTGRES_DB=elearning_db
DATABASE_URL=postgresql://elearning_user:elearning_pass@db:5432/elearning_db

# Backend Security (Flask)
SECRET_KEY=your_super_secret_flask_key_here
SESSION_COOKIE_SECURE=False
SESSION_COOKIE_SAMESITE=Lax
FRONTEND_ORIGIN=http://localhost:5173

# LiveKit Video Call
LIVEKIT_URL=wss://your-project.livekit.cloud
LIVEKIT_API_KEY=your_livekit_api_key
LIVEKIT_API_SECRET=your_livekit_api_secret

# Frontend
VITE_API_BASE_URL=http://localhost:5000/api
```

---

## Quản lý Database & Migration

Dự án sử dụng **SQLAlchemy** kết hợp **Flask-Migrate (Alembic)** để quản lý lược đồ cơ sở dữ liệu theo phiên bản:

- **Tạo migration mới sau khi thay đổi model:**
  ```bash
  docker compose exec backend flask db migrate -m "mo_ta_thay_doi"
  ```
- **Áp dụng migration lên database:**
  ```bash
  docker compose exec backend flask db upgrade
  ```
- **Lưu ý quy trình nhóm:** Không chỉnh sửa trực tiếp các file migration đã được merge và chia sẻ cho cả nhóm; luôn kiểm tra sao lưu trước khi chạy các migration có nguy cơ mất dữ liệu.

---

## Đặc tả API & Quy chuẩn bảo mật

### 1. Xác thực, Session & Chống CSRF
- Mật khẩu người dùng được băm một chiều trước khi lưu vào bảng `users`.
- Xác thực sử dụng **Server-side Session + Cookie** (`HttpOnly`, `SameSite=Lax`, `Secure` trên HTTPS).
- Backend tự động tái tạo Session ID ngay sau khi đăng nhập (chống *Session Fixation*) và hủy session khi đăng xuất.
- Tất cả các request làm thay đổi dữ liệu (`POST`, `PUT`, `PATCH`, `DELETE`) bắt buộc đính kèm header `X-CSRF-Token`.

### 2. Phân quyền & Kiểm soát phạm vi khóa học
- Mọi endpoint quan trọng được bảo vệ tại Backend thông qua chuỗi decorators:
  `@login_required` $\rightarrow$ `@require_role(*roles)` $\rightarrow$ `@require_course_scope(param='course_id')`
- `Teacher` chỉ được phép thao tác dữ liệu trên những khóa học được gán trong bảng `course_teachers`.

### 3. Chuẩn phản hồi lỗi JSON toàn cục
Mọi lỗi từ API đều trả về theo định dạng thống nhất kèm HTTP Status Code phù hợp (`400`, `401`, `403`, `404`, `422`, `500`):

```json
{
  "error": {
    "code": "FORBIDDEN",
    "message": "Bạn không có quyền thao tác trên khóa học này.",
    "details": {}
  }
}
```

### 4. Nhóm Endpoints chính
| Nhóm nghiệp vụ | Prefix Endpoint | Mô tả |
| :--- | :--- | :--- |
| **Auth** | `/api/auth/*` | Đăng ký, đăng nhập, đăng xuất, lấy thông tin phiên (`/me`) |
| **Admin** | `/api/admin/*` | Tạo khóa học, gán Teacher, nâng quyền Teacher, xem `audit_logs` |
| **Courses** | `/api/courses/*` | Danh sách khóa học, chi tiết khóa học, đăng ký học (`enroll`) |
| **Lectures** | `/api/courses/<id>/lectures` | Quản lý và xem danh sách/chi tiết bài giảng |
| **Quizzes** | `/api/quizzes/*` | Tạo bài kiểm tra, lấy đề thi, nộp bài & chấm điểm tự động |
| **Discussions** | `/api/courses/<id>/discussions` | Tạo chủ đề thảo luận & bình luận hỏi đáp |
| **Video Calls** | `/api/courses/<id>/video-calls` | Tạo phòng học & cấp phát LiveKit access token |

---

## Thành viên nhóm & Phân công

| Thành viên | Họ và tên | MSSV | Vai trò & Phụ trách chính |
| :--- | :--- | :--- | :--- |
| **TV1** | `[Họ và tên]` | `[MSSV]` | **Nhóm trưởng** — Hạ tầng Monorepo/Docker, DB Core, Auth/Session/CSRF, RBAC & Admin API |
| **TV2** | `[Họ và tên]` | `[MSSV]` | Backend Courses, Enrollments, Lectures & Quizzes (chấm điểm & ẩn đáp án) |
| **TV3** | `[Họ và tên]` | `[MSSV]` | Backend Discussions & Tích hợp LiveKit Server SDK cấp token phòng học |
| **TV4** | `[Họ và tên]` | `[MSSV]` | Frontend Auth, Quản lý Session/CSRF, Route Guard & Admin Dashboard |
| **TV5** | `[Họ và tên]` | `[MSSV]` | Frontend Courses, Lectures, Quizzes, Discussions & LiveKit Video Call UI |