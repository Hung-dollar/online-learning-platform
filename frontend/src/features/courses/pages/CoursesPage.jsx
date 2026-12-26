import { ArrowRight, BookOpen, CheckCircle2, Search, UserCheck } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import { Badge } from '../../../shared/ui/Badge';
import { EmptyState } from '../../../shared/ui/EmptyState';
import { ErrorAlert } from '../../../shared/ui/ErrorAlert';
import { Spinner } from '../../../shared/ui/Spinner';
import { useToast } from '../../../shared/ui/toastContext';
import { useAuth } from '../../auth/context/authContext';
import { courseService } from '../services/courseService';

const COURSES_PAGE_LIMIT = 12;

export function CoursesPage() {
  const { user } = useAuth();
  const toast = useToast();

  const [courses, setCourses] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [filterMode, setFilterMode] = useState('all');
  const [enrollingId, setEnrollingId] = useState(null);

  useEffect(() => {
    const id = setTimeout(() => {
      setDebouncedQuery(searchTerm.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(id);
  }, [searchTerm]);

  const loadCourses = useCallback(async () => {
    setError(null);
    try {
      const res = await courseService.getCourses({
        q: debouncedQuery,
        page,
        limit: COURSES_PAGE_LIMIT,
      });
      setCourses(res.courses || []);
      setPagination(res.pagination || null);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [debouncedQuery, page]);

  useEffect(() => {
    let active = true;
    courseService
      .getCourses({ q: debouncedQuery, page, limit: COURSES_PAGE_LIMIT })
      .then((res) => {
        if (!active) return;
        setCourses(res.courses || []);
        setPagination(res.pagination || null);
        setError(null);
      })
      .catch((err) => {
        if (active) setError(err);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [debouncedQuery, page]);

  const handleEnroll = async (course) => {
    setEnrollingId(course.id);
    try {
      const result = await courseService.enrollCourse(course.id);
      toast.success(result.message);
      setCourses((prev) =>
        prev.map((c) => (c.id === course.id ? { ...c, is_enrolled: result.is_enrolled, is_pending: result.is_pending } : c)),
      );
    } catch (err) {
      toast.error(err.message || 'Không thể đăng ký khóa học');
    } finally {
      setEnrollingId(null);
    }
  };

  const filteredCourses = courses.filter((course) => {
    if (filterMode === 'enrolled' && !course.is_enrolled) {
      return false;
    }
    const q = searchTerm.trim().toLowerCase();
    if (!q) return true;
    const teacherNames = (course.teachers || []).map((t) => t.full_name).join(' ').toLowerCase();
    return (
      course.title.toLowerCase().includes(q) ||
      (course.description || '').toLowerCase().includes(q) ||
      teacherNames.includes(q)
    );
  });

  if (loading) {
    return <Spinner size="lg" label="Đang tải danh sách khóa học..." />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-300 pb-5 md:flex-row md:items-end">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-950">
            {user?.role === 'teacher' ? 'Khóa học được phân công giảng dạy' : 'Danh sách khóa học'}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {user?.role === 'teacher'
              ? 'Quản lý bài giảng, bài kiểm tra trắc nghiệm và học viên trong phạm vi phân công.'
              : 'Khám phá, đăng ký khóa học và bắt đầu lộ trình học tập ngay hôm nay.'}
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          {user?.role === 'learner' ? (
            <div className="inline-flex rounded-md border border-slate-300 bg-slate-50 p-1">
              <button
                type="button"
                onClick={() => setFilterMode('all')}
                className={`rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                  filterMode === 'all'
                    ? 'bg-white text-blue-700 ring-1 ring-slate-300'
                    : 'text-slate-700 hover:text-slate-950'
                }`}
              >
                Tất cả ({courses.length})
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('enrolled')}
                className={`rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                  filterMode === 'enrolled'
                    ? 'bg-white text-blue-700 ring-1 ring-slate-300'
                    : 'text-slate-700 hover:text-slate-950'
                }`}
              >
                Đã đăng ký ({courses.filter((c) => c.is_enrolled).length})
              </button>
            </div>
          ) : null}

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Tìm tên khóa học, giảng viên..."
              className="w-full rounded-md border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm text-slate-950 placeholder:text-slate-400 outline-none transition-colors focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
            />
          </div>
        </div>
      </div>

      <ErrorAlert error={error} onRetry={loadCourses} />

      {filteredCourses.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="Chưa có khóa học phù hợp"
          description={
            searchTerm || filterMode === 'enrolled'
              ? 'Thử xóa bộ lọc hoặc tìm bằng từ khóa khác.'
              : user?.role === 'teacher'
                ? 'Bạn chưa được Admin phân công vào khóa học nào.'
                : 'Hiện chưa có khóa học nào được mở.'
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {filteredCourses.map((course) => {
            const isTeaching =
              user?.role === 'teacher' &&
              (course.teachers || []).some((t) => t.id === user.id);

            return (
              <div
                key={course.id}
                className="flex flex-col justify-between rounded-lg border border-slate-300 bg-white p-5 transition-colors hover:border-blue-500"
              >
                <div>
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs font-medium text-slate-600">
                      COURSE #{course.id}
                    </span>
                    {course.is_enrolled ? (
                      <Badge variant="emerald">
                        <CheckCircle2 className="h-3 w-3" /> Đã đăng ký
                      </Badge>
                    ) : course.is_pending ? (
                      <Badge variant="amber">Chờ duyệt</Badge>
                    ) : isTeaching ? (
                      <Badge variant="blue">
                        <UserCheck className="h-3 w-3" /> Phụ trách
                      </Badge>
                    ) : null}
                  </div>

                  <h2 className="line-clamp-2 text-lg font-semibold text-slate-950">
                    {course.title}
                  </h2>

                  <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-slate-700">
                    {course.description || 'Chưa có mô tả chi tiết cho khóa học này.'}
                  </p>

                  {course.is_enrolled && course.progress ? (
                    <div className="mt-4 space-y-1">
                      <div className="flex items-center justify-between text-xs text-slate-600">
                        <span>Tiến độ học tập</span>
                        <span className="font-semibold text-slate-900">
                          {course.progress.progress_percent}%
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded bg-slate-200">
                        <div
                          className={`h-full transition-all ${course.progress.progress_percent === 100 ? 'bg-emerald-600' : 'bg-blue-700'}`}
                          style={{ width: `${course.progress.progress_percent}%` }}
                        />
                      </div>
                    </div>
                  ) : null}
                </div>

                <div className="mt-5 space-y-4 border-t border-slate-200 pt-4">
                  <div className="text-xs text-slate-700">
                    <span className="font-semibold text-slate-900">Giảng viên: </span>
                    {(course.teachers || []).length > 0
                      ? course.teachers.map((t) => t.full_name).join(', ')
                      : 'Chưa phân công'}
                  </div>

                  <div className="flex items-center gap-2">
                    {user?.role === 'learner' && !course.is_enrolled ? (
                      <button
                        type="button"
                        disabled={course.is_pending || enrollingId === course.id}
                        onClick={() => handleEnroll(course)}
                        className="flex-1 rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-60"
                      >
                        {course.is_pending ? 'Chờ giáo viên duyệt' : enrollingId === course.id ? 'Đang gửi...' : 'Xin vào lớp'}
                      </button>
                    ) : null}

                    <Link
                      to={`/courses/${course.id}`}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-md px-4 py-2 text-sm font-medium transition-colors ${
                        user?.role === 'learner' && !course.is_enrolled
                          ? 'border border-slate-300 bg-white text-slate-800 hover:border-blue-400 hover:bg-blue-50 hover:text-blue-800'
                          : 'w-full bg-blue-700 text-white hover:bg-blue-800'
                      }`}
                    >
                      {isTeaching ? 'Quản lý khóa học' : user?.role === 'learner' && !course.is_enrolled ? 'Xem chi tiết' : 'Vào khóa học'}
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
          </div>
          {pagination && pagination.total_pages > 1 ? (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 text-sm text-slate-700">
              <span>
                Trang <strong>{pagination.page}</strong> / {pagination.total_pages} (tổng{' '}
                {pagination.total} khóa học)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={pagination.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                >
                  ← Trang trước
                </button>
                <button
                  type="button"
                  disabled={pagination.page >= pagination.total_pages}
                  onClick={() => setPage((p) => Math.min(pagination.total_pages, p + 1))}
                  className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                >
                  Trang sau →
                </button>
              </div>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
