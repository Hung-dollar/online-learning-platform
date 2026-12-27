import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  FileDown,
  MessageSquare,
  Users,
  Video,
} from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';

import { Badge } from '../../../shared/ui/Badge';
import { ErrorAlert } from '../../../shared/ui/ErrorAlert';
import { Modal } from '../../../shared/ui/Modal';
import { Spinner } from '../../../shared/ui/Spinner';
import { Tabs } from '../../../shared/ui/Tabs';
import { useToast } from '../../../shared/ui/toastContext';
import { useAuth } from '../../auth/context/authContext';
import { DiscussionsTab } from '../../discussions/DiscussionsTab';
import { LecturesTab } from '../../lectures/components/LecturesTab';
import { MaterialsTab } from '../../lectures/components/MaterialsTab';
import { QuizzesTab } from '../../quizzes/components/QuizzesTab';
import { TeacherStudentsTab } from '../../teacher/TeacherStudentsTab';
import { courseService } from '../services/courseService';

// LiveKit SDK khá nặng: chỉ tải khi người dùng mở tab Phòng học Video.
const VideoCallTab = lazy(() =>
  import('../../video_calls/VideoCallTab').then((m) => ({ default: m.VideoCallTab })),
);

const TAB_IDS = ['lectures', 'materials', 'quizzes', 'discussions', 'video', 'students'];
// Luồng học tập chuẩn trên trang chi tiết: Bài giảng -> Slide bài giảng -> Bài kiểm tra -> Thảo luận -> Phòng học video
const LEARNING_FLOW = ['lectures', 'materials', 'quizzes', 'discussions', 'video'];

export function CourseDetailPage() {
  const { courseId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const toast = useToast();

  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [reviewing, setReviewing] = useState(false);
  const [enrolling, setEnrolling] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState(null);

  // Đồng bộ tab với URL (?tab=...) để nút Back/Forward và link chia sẻ hoạt động đúng.
  const tabParam = searchParams.get('tab');
  const initialLectureId = searchParams.get('lecture');
  const activeTab = TAB_IDS.includes(tabParam) ? tabParam : 'lectures';

  const loadCourseDetail = useCallback(async () => {
    setError(null);
    try {
      const res = await courseService.getCourseById(courseId);
      setDetail(res);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [courseId]);

  useEffect(() => {
    let active = true;
    courseService
      .getCourseById(courseId)
      .then((res) => {
        if (!active) return;
        setDetail(res);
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
  }, [courseId]);

  const handleSelectTab = (tabId) => {
    setSearchParams({ tab: tabId });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectLecture = (lectureId) => {
    setSearchParams({ tab: 'lectures', lecture: String(lectureId) });
  };

  const handleEnroll = async () => {
    setEnrolling(true);
    try {
      const result = await courseService.enrollCourse(courseId);
      toast.success(result.message);
      await loadCourseDetail();
    } catch (err) {
      toast.error(err.message || 'Không thể đăng ký khóa học');
    } finally {
      setEnrolling(false);
    }
  };

  const handleReview = async (studentId, decision) => {
    setReviewing(true);
    try {
      await courseService.reviewEnrollment(courseId, studentId, decision);
      toast.success(decision === 'approve' ? 'Đã duyệt học viên vào lớp' : 'Đã từ chối yêu cầu');
    } catch (err) {
      toast.error(err.message || 'Không thể xử lý yêu cầu');
    } finally {
      await loadCourseDetail();
      setReviewing(false);
    }
  };

  const handleLeaveCourse = async () => {
    setLeaving(true);
    try {
      const res = await courseService.leaveCourse(courseId);
      toast.info(res.message || 'Đã cập nhật trạng thái tham gia');
      setLeaveOpen(false);
      await loadCourseDetail();
    } catch (err) {
      toast.error(err.message || 'Không thể hủy tham gia khóa học');
    } finally {
      setLeaving(false);
    }
  };

  if (loading) {
    return <Spinner size="lg" label="Đang tải chi tiết khóa học..." />;
  }

  if (error && !detail) {
    return (
      <div className="space-y-4">
        <Link
          to="/courses"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-700 hover:text-blue-700"
        >
          <ArrowLeft className="h-4 w-4" /> Quay lại danh sách khóa học
        </Link>
        <ErrorAlert error={error} onRetry={loadCourseDetail} />
      </div>
    );
  }

  const course = detail?.course || {};
  const lectures = detail?.lectures || [];
  const quizzes = detail?.quizzes || [];
  const materials = detail?.materials || [];
  const pending = detail?.pending_students || [];
  const students = detail?.students || [];

  const isCourseTeacher =
    user?.role === 'teacher' &&
    (course.teachers || []).some((t) => t.id === user.id);
  const canManageCourse = isCourseTeacher || user?.role === 'admin';
  const isEnrolled = Boolean(course.is_enrolled);

  const tabs = [
    { id: 'lectures', label: 'Bài giảng', count: lectures.length, icon: BookOpen },
    { id: 'materials', label: 'Slide bài giảng', count: materials.length, icon: FileDown },
    { id: 'quizzes', label: 'Bài kiểm tra', count: quizzes.length, icon: ClipboardCheck },
    { id: 'discussions', label: 'Thảo luận', icon: MessageSquare },
    { id: 'video', label: 'Phòng học Video', icon: Video },
    ...(canManageCourse
      ? [{ id: 'students', label: pending.length ? `Quản lý học viên (${pending.length} chờ duyệt)` : 'Quản lý học viên', count: students.length, icon: Users }]
      : []),
  ];

  return (
    <div className="space-y-6">
      <div>
        <Link
          to="/courses"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-700 transition-colors hover:text-blue-700"
        >
          <ArrowLeft className="h-4 w-4" /> Tất cả khóa học
        </Link>
      </div>

      <div className="rounded-lg border border-slate-300 bg-white p-6">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-start">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-medium text-slate-600">
                COURSE #{course.id}
              </span>
              {isEnrolled ? (
                <Badge variant="emerald">
                  <CheckCircle2 className="h-3 w-3" /> Đã ghi danh
                </Badge>
              ) : null}
              {isCourseTeacher ? (
                <Badge variant="blue">Giảng viên phụ trách</Badge>
              ) : user?.role === 'admin' ? (
                <Badge variant="rose">Quản trị viên</Badge>
              ) : null}
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-950">
              {course.title}
            </h1>
            <p className="max-w-4xl text-sm leading-relaxed text-slate-700">
              {course.description || 'Chưa có mô tả chi tiết cho khóa học này.'}
            </p>
            <p className="text-xs text-slate-700">
              <span className="font-semibold text-slate-900">Giảng viên: </span>
              {(course.teachers || []).length > 0
                ? course.teachers.map((t) => t.full_name).join(', ')
                : 'Chưa phân công'}
            </p>
          </div>

          {user?.role === 'learner' && !isEnrolled ? (
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={course.is_pending || enrolling}
                onClick={handleEnroll}
                className="rounded-md bg-blue-700 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-60"
              >
                {course.is_pending ? 'Chờ giáo viên duyệt' : enrolling ? 'Đang gửi...' : 'Xin vào lớp'}
              </button>
              {course.is_pending ? (
                <button
                  type="button"
                  onClick={() => setLeaveOpen(true)}
                  className="rounded-md border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700"
                >
                  Hủy yêu cầu
                </button>
              ) : null}
            </div>
          ) : user?.role === 'learner' && isEnrolled ? (
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {course.progress?.next_lecture_id ? (
                <button
                  type="button"
                  onClick={() => handleSelectLecture(course.progress.next_lecture_id)}
                  className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-800"
                >
                  Học tiếp <ArrowRight className="h-3.5 w-3.5" />
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setLeaveOpen(true)}
                className="rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700"
              >
                Rời khóa học
              </button>
            </div>
          ) : null}
        </div>

        {user?.role === 'learner' && isEnrolled && course.progress ? (
          <div className="mt-4 border-t border-slate-200 pt-4">
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700">
              <span>
                Tiến độ khóa học: bài giảng{' '}
                <strong>
                  {course.progress.completed_lectures}/{course.progress.total_lectures}
                </strong>{' '}
                · bài kiểm tra{' '}
                <strong>
                  {course.progress.completed_quizzes}/{course.progress.total_quizzes}
                </strong>
              </span>
              <span className="font-semibold text-blue-800">
                {course.progress.progress_percent}%
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded bg-slate-200">
              <div
                className={`h-full transition-all ${course.progress.progress_percent === 100 ? 'bg-emerald-600' : 'bg-blue-700'}`}
                style={{ width: `${course.progress.progress_percent}%` }}
              />
            </div>
          </div>
        ) : null}
      </div>

      {user?.role === 'learner' && !isEnrolled ? (
        <p className="rounded-lg bg-blue-50 p-4 text-sm text-blue-900">
          {course.is_pending
            ? 'Yêu cầu đã được gửi. Hãy tải lại trang sau khi giáo viên duyệt để vào lớp.'
            : 'Bạn cần được giáo viên duyệt trước khi vào lớp.'}
        </p>
      ) : (
        <>
          <Tabs
            tabs={tabs}
            activeTab={activeTab}
            onChange={handleSelectTab}
            ariaLabel="Nội dung khóa học"
          />

          <div role="tabpanel" aria-labelledby={`tab-${activeTab}`} tabIndex={0}>
            {activeTab === 'lectures' ? (
              <LecturesTab
                courseId={courseId}
                lectures={lectures}
                quizzes={quizzes}
                materials={materials}
                isCourseTeacher={isCourseTeacher}
                isEnrolled={isEnrolled}
                userRole={user?.role}
                initialLectureId={initialLectureId}
                onSelectLecture={handleSelectLecture}
                onOpenMaterialsTab={() => handleSelectTab('materials')}
                onLecturesChanged={loadCourseDetail}
                onEnrollRequest={handleEnroll}
              />
            ) : null}

            {activeTab === 'materials' ? (
              <MaterialsTab
                courseId={courseId}
                materials={materials}
                lectures={lectures}
                quizzes={quizzes}
                isCourseTeacher={isCourseTeacher}
                isEnrolled={isEnrolled}
                userRole={user?.role}
                onMaterialsChanged={loadCourseDetail}
                onEnrollRequest={handleEnroll}
              />
            ) : null}

            {activeTab === 'quizzes' ? (
              <QuizzesTab
                courseId={courseId}
                quizzes={quizzes}
                lectures={lectures}
                isCourseTeacher={isCourseTeacher}
                isEnrolled={isEnrolled}
                userRole={user?.role}
                onQuizzesChanged={loadCourseDetail}
                onEnrollRequest={handleEnroll}
              />
            ) : null}

            {activeTab === 'discussions' ? (
              <DiscussionsTab
                courseId={courseId}
                course={course}
                isCourseTeacher={isCourseTeacher}
                isEnrolled={isEnrolled}
              />
            ) : null}

            {activeTab === 'video' ? (
              <Suspense fallback={<Spinner label="Đang tải phòng học video..." />}>
                <VideoCallTab
                  courseId={courseId}
                  course={course}
                  isCourseTeacher={isCourseTeacher}
                  isEnrolled={isEnrolled}
                />
              </Suspense>
            ) : null}

            {activeTab === 'students' && canManageCourse ? (
              <>
                {canManageCourse && pending.length > 0 && (
                  <section className="mb-5 rounded-lg border border-slate-300 bg-white p-5">
                    <h2 className="font-semibold">Yêu cầu vào lớp ({pending.length})</h2>
                    {pending.map((student) => (
                      <div key={student.id} className="flex flex-wrap items-center gap-3 border-b border-slate-200 py-3 last:border-0">
                        <div className="mr-auto">
                          <p className="font-medium">{student.full_name}</p>
                          <p className="text-sm text-slate-600">{student.email}</p>
                        </div>
                        <button disabled={reviewing} onClick={() => handleReview(student.id, 'approve')}
                          className="rounded-md bg-blue-700 px-4 py-2 text-sm text-white disabled:opacity-60">
                          Duyệt
                        </button>
                        <button disabled={reviewing} onClick={() => handleReview(student.id, 'reject')}
                          className="rounded-md border border-red-300 px-4 py-2 text-sm text-red-700 disabled:opacity-60">
                          Từ chối
                        </button>
                      </div>
                    ))}
                  </section>
                )}
                <TeacherStudentsTab
                courseId={courseId}
                course={course}
                students={students}
                lectures={lectures}
                quizzes={quizzes}
                onStudentsChanged={loadCourseDetail}
              />
              </>
            ) : null}
          </div>

          {LEARNING_FLOW.includes(activeTab) ? (
            <nav
              aria-label="Điều hướng luồng học tập"
              className="flex items-center justify-between gap-3 border-t border-slate-200 pt-4 text-sm"
            >
              {(() => {
                const idx = LEARNING_FLOW.indexOf(activeTab);
                const prev = tabs.find((t) => t.id === LEARNING_FLOW[idx - 1]);
                const next = tabs.find((t) => t.id === LEARNING_FLOW[idx + 1]);
                return (
                  <>
                    {prev ? (
                      <button
                        type="button"
                        onClick={() => handleSelectTab(prev.id)}
                        className="font-medium text-slate-700 hover:text-blue-700"
                      >
                        ← {prev.label}
                      </button>
                    ) : (
                      <span />
                    )}
                    {next ? (
                      <button
                        type="button"
                        onClick={() => handleSelectTab(next.id)}
                        className="font-medium text-blue-700 hover:text-blue-800"
                      >
                        {next.label} →
                      </button>
                    ) : null}
                  </>
                );
              })()}
            </nav>
          ) : null}
        </>
      )}

      <Modal
        isOpen={leaveOpen}
        onClose={() => setLeaveOpen(false)}
        title={isEnrolled ? 'Xác nhận rời khóa học' : 'Hủy yêu cầu tham gia lớp'}
        maxWidth="max-w-md"
      >
        <p className="text-sm text-slate-700">
          {isEnrolled
            ? 'Bạn có chắc muốn rời khỏi khóa học này? Bạn sẽ cần xin giáo viên duyệt lại nếu muốn tham gia sau.'
            : 'Bạn có chắc muốn hủy yêu cầu vào lớp đang chờ duyệt?'}
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setLeaveOpen(false)}
            className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
          >
            Đóng
          </button>
          <button
            type="button"
            disabled={leaving}
            onClick={handleLeaveCourse}
            className="rounded-md bg-rose-700 px-4 py-2 text-sm font-medium text-white hover:bg-rose-800 disabled:opacity-60"
          >
            {leaving ? 'Đang xử lý...' : isEnrolled ? 'Rời lớp' : 'Hủy yêu cầu'}
          </button>
        </div>
      </Modal>
    </div>
  );
}
