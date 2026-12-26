import {
  AlertTriangle,
  CheckCircle2,
  Circle,
  Clock,
  ExternalLink,
  FileText,
  PlayCircle,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { Badge } from '../../../shared/ui/Badge';
import { MarkdownContent } from '../../../shared/ui/MarkdownContent';
import { useToast } from '../../../shared/ui/toastContext';
import { getYouTubeEmbedUrl, isDirectVideoUrl } from '../../../shared/utils/formatters';
import { useAuth } from '../../auth/context/authContext';
import { lectureService } from '../services/lectureService';

const MIN_STUDY_SECONDS = 5 * 60;
const HEARTBEAT_INTERVAL_SECONDS = 15;

function formatDuration(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function LectureCompletionControls({ lecture, togglingComplete, onToggleComplete }) {
  const { user } = useAuth();
  const toast = useToast();
  const storageKey = `lecture_study_${user?.id || 'anon'}_${lecture.id}`;
  const unsyncedDeltaRef = useRef(0);

  const [elapsedSeconds, setElapsedSeconds] = useState(() => {
    try {
      const saved = Number(sessionStorage.getItem(storageKey));
      if (Number.isFinite(saved) && saved > 0) {
        return Math.min(MIN_STUDY_SECONDS, Math.floor(saved));
      }
    } catch {
      // ignore storage errors
    }
    return 0;
  });
  const elapsedRef = useRef(elapsedSeconds);
  const [warningVisible, setWarningVisible] = useState(false);

  // Khởi tạo / đồng bộ bộ đếm học tập phía server ngay khi mở bài giảng
  useEffect(() => {
    if (lecture.is_completed) return undefined;
    let active = true;
    lectureService
      .heartbeatLecture(lecture.id, 0)
      .then((res) => {
        if (!active) return;
        const serverElapsed = Math.min(
          MIN_STUDY_SECONDS,
          Math.max(0, Math.floor(Number(res?.elapsed_seconds) || 0)),
        );
        const next = Math.max(elapsedRef.current, serverElapsed);
        elapsedRef.current = next;
        try {
          sessionStorage.setItem(storageKey, String(next));
        } catch {
          // ignore
        }
        setElapsedSeconds(next);
      })
      .catch(() => {
        // Không chặn UI nếu nhịp heartbeat khởi tạo tạm thời lỗi
      });
    return () => {
      active = false;
    };
  }, [lecture.id, lecture.is_completed, storageKey]);

  useEffect(() => {
    if (lecture.is_completed) return undefined;

    const flushHeartbeat = () => {
      const delta = unsyncedDeltaRef.current;
      if (delta <= 0) return;
      unsyncedDeltaRef.current = 0;
      lectureService.heartbeatLecture(lecture.id, delta).catch(() => {
        unsyncedDeltaRef.current += delta;
      });
    };

    // Side-effect nằm ngoài updater của setState để không bị đếm đôi ở StrictMode
    const timer = setInterval(() => {
      if (document.hidden || elapsedRef.current >= MIN_STUDY_SECONDS) return;
      const next = elapsedRef.current + 1;
      elapsedRef.current = next;
      unsyncedDeltaRef.current += 1;
      try {
        sessionStorage.setItem(storageKey, String(next));
      } catch {
        // ignore
      }
      setElapsedSeconds(next);
      if (
        unsyncedDeltaRef.current >= HEARTBEAT_INTERVAL_SECONDS ||
        next >= MIN_STUDY_SECONDS
      ) {
        flushHeartbeat();
      }
    }, 1000);

    return () => {
      clearInterval(timer);
      flushHeartbeat();
    };
  }, [lecture.id, lecture.is_completed, storageKey]);

  const remainingSeconds = Math.max(0, MIN_STUDY_SECONDS - elapsedSeconds);
  const canCompleteNow = lecture.is_completed || remainingSeconds === 0;

  const handleClick = async () => {
    if (lecture.is_completed) {
      onToggleComplete(lecture);
      return;
    }
    if (remainingSeconds > 0) {
      setWarningVisible(true);
      toast.warning(
        `Bạn cần ở lại học bài giảng ít nhất 5 phút trước khi hoàn thành (còn lại ${formatDuration(remainingSeconds)}).`,
      );
      return;
    }
    setWarningVisible(false);
    if (unsyncedDeltaRef.current > 0) {
      const delta = unsyncedDeltaRef.current;
      unsyncedDeltaRef.current = 0;
      try {
        await lectureService.heartbeatLecture(lecture.id, delta);
      } catch {
        // tiếp tục gọi complete để server trả thông báo chuẩn nếu chưa đủ
      }
    }
    onToggleComplete(lecture);
  };

  return (
    <div className="mt-6 space-y-3 border-t border-slate-200 pt-4">
      {warningVisible && !canCompleteNow ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <p>
            Bạn cần ở lại học bài giảng ít nhất <strong>5 phút</strong> trước khi đánh dấu hoàn
            thành (còn lại <strong className="font-mono">{formatDuration(remainingSeconds)}</strong>).
          </p>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        {!lecture.is_completed ? (
          <span
            className={`inline-flex items-center gap-1.5 text-xs font-medium ${
              canCompleteNow ? 'text-emerald-700' : 'text-slate-600'
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            {canCompleteNow
              ? 'Đã đủ thời gian học (05:00) — bạn có thể hoàn thành bài giảng'
              : `Thời gian học: ${formatDuration(elapsedSeconds)} / 05:00`}
          </span>
        ) : (
          <span />
        )}

        <button
          type="button"
          disabled={togglingComplete}
          onClick={handleClick}
          className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition-colors disabled:opacity-60 ${
            lecture.is_completed
              ? 'border border-emerald-400 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
              : canCompleteNow
                ? 'bg-blue-700 text-white hover:bg-blue-800'
                : 'border border-slate-300 bg-slate-100 text-slate-700 hover:border-amber-400 hover:bg-amber-50 hover:text-amber-900'
          }`}
        >
          {lecture.is_completed ? (
            <>
              <CheckCircle2 className="h-4 w-4" />
              {togglingComplete ? 'Đang cập nhật...' : 'Đã hoàn thành (bỏ đánh dấu)'}
            </>
          ) : (
            <>
              <Circle className="h-4 w-4" />
              {togglingComplete ? 'Đang lưu...' : 'Đánh dấu đã hoàn thành'}
            </>
          )}
        </button>
      </div>
    </div>
  );
}

export function LectureViewer({
  lecture,
  canToggleComplete = false,
  togglingComplete = false,
  onToggleComplete,
}) {
  if (!lecture) {
    return (
      <div className="flex min-h-[320px] flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center text-slate-600">
        <FileText className="mb-2 h-8 w-8 text-slate-500" />
        <p className="text-sm font-medium">Chọn một bài giảng từ danh sách bên trái để bắt đầu học</p>
      </div>
    );
  }

  const isVideo = lecture.content_type === 'video';
  const youtubeEmbed = isVideo ? getYouTubeEmbedUrl(lecture.content_url) : null;
  const directVideo = isVideo ? isDirectVideoUrl(lecture.content_url) : false;

  return (
    <article className="rounded-lg border border-slate-300 bg-white p-6">
      <div className="mb-5 border-b border-slate-200 pb-4">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <Badge variant={isVideo ? 'blue' : 'emerald'}>
            {isVideo ? (
              <>
                <PlayCircle className="h-3.5 w-3.5" /> Video bài giảng
              </>
            ) : (
              <>
                <FileText className="h-3.5 w-3.5" /> Bài viết
              </>
            )}
          </Badge>
          {lecture.chapter ? (
            <Badge variant="slate">{lecture.chapter}</Badge>
          ) : null}
          <span className="text-xs font-medium text-slate-600">
            Thứ tự #{lecture.order_index}
          </span>
        </div>
        <h2 className="text-xl font-semibold text-slate-950">{lecture.title}</h2>
      </div>

      {isVideo && lecture.content_url ? (
        <div className="mb-6">
          {youtubeEmbed ? (
            <div className="aspect-video w-full overflow-hidden rounded-md border border-slate-300 bg-slate-950">
              <iframe
                src={youtubeEmbed}
                title={lecture.title}
                referrerPolicy="strict-origin-when-cross-origin"
                sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="h-full w-full border-0"
              />
            </div>
          ) : directVideo ? (
            <video
              controls
              src={lecture.content_url}
              className="aspect-video w-full rounded-md bg-black"
            />
          ) : (
            <a
              href={lecture.content_url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between rounded-md border border-blue-300 bg-blue-50 px-4 py-3 text-sm font-medium text-blue-800 transition-colors hover:bg-blue-100"
            >
              <span className="truncate">Mở liên kết video bài giảng: {lecture.content_url}</span>
              <ExternalLink className="ml-2 h-4 w-4 shrink-0" />
            </a>
          )}
        </div>
      ) : null}

      {lecture.body ? (
        <MarkdownContent content={lecture.body} />
      ) : (
        <p className="text-sm italic text-slate-600">Bài giảng này chưa có nội dung văn bản kèm theo.</p>
      )}

      {canToggleComplete && onToggleComplete ? (
        <LectureCompletionControls
          key={lecture.id}
          lecture={lecture}
          togglingComplete={togglingComplete}
          onToggleComplete={onToggleComplete}
        />
      ) : null}
    </article>
  );
}
