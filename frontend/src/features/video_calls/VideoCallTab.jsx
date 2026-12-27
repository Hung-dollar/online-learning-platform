import '@livekit/components-styles';

import {
  GridLayout,
  LiveKitRoom,
  ParticipantTile,
  RoomAudioRenderer,
  useParticipants,
  useTracks,
} from '@livekit/components-react';
import { Track } from 'livekit-client';
import { History, Users, Video } from 'lucide-react';
import { useEffect, useState } from 'react';

import { Badge } from '../../shared/ui/Badge';
import { ErrorAlert } from '../../shared/ui/ErrorAlert';
import { formatDateTime } from '../../shared/utils/formatters';
import { ClassroomControls, ConnectionBanner } from './components/ClassroomControls';
import { useAuth } from '../auth/context/authContext';
import { videoCallService } from './services/videoCallService';

// Token LiveKit của TV3 dùng identity = "user_<id>" nên so khớp với danh sách giáo viên khóa học.
function isTeacherIdentity(identity, teacherIds) {
  const id = Number(String(identity).replace(/^user_/, ''));
  return teacherIds.includes(id);
}

function ParticipantList({ teacherIds = [], currentUserRole = '' }) {
  const participants = useParticipants();
  return (
    <aside className="w-full rounded-lg border border-slate-300 bg-white p-4 lg:w-64">
      <h4 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900">
        <Users className="h-4 w-4" /> Người tham gia ({participants.length})
      </h4>
      <ul className="space-y-2 text-sm">
        {participants.map((p) => {
          const isTeacher = isTeacherIdentity(p.identity, teacherIds);
          const isLocalAdmin = p.isLocal && currentUserRole === 'admin';
          return (
            <li key={p.identity} className="flex items-center justify-between gap-2">
              <span className="truncate text-slate-800">
                {p.name || p.identity}
                {p.isLocal ? ' (Bạn)' : ''}
              </span>
              {isLocalAdmin ? (
                <span className="rounded bg-rose-50 px-1.5 py-0.5 text-xs text-rose-800">QTV</span>
              ) : isTeacher ? (
                <span className="rounded bg-blue-50 px-1.5 py-0.5 text-xs text-blue-800">GV</span>
              ) : null}
            </li>
          );
        })}
      </ul>
    </aside>
  );
}

function VideoGrid() {
  const tracks = useTracks(
    [
      { source: Track.Source.Camera, withPlaceholder: true },
      { source: Track.Source.ScreenShare, withPlaceholder: false },
    ],
    { onlySubscribed: false },
  );
  return (
    <div className="h-[480px] flex-1 overflow-hidden rounded-lg bg-slate-900">
      <GridLayout tracks={tracks} style={{ height: '100%' }}>
        <ParticipantTile />
      </GridLayout>
    </div>
  );
}

export function ClassroomStage({ children, teacherIds, currentUserRole }) {
  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-3 lg:flex-row">
        <VideoGrid />
        <ParticipantList teacherIds={teacherIds} currentUserRole={currentUserRole} />
      </div>
      {children}
      <RoomAudioRenderer />
    </div>
  );
}

export function VideoCallTab({ courseId, course, isCourseTeacher, isEnrolled }) {
  const { user } = useAuth();
  const [session, setSession] = useState(null);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState(null);
  const [leftRoom, setLeftRoom] = useState(false);
  const [history, setHistory] = useState([]);

  const canModerate = isCourseTeacher || user?.role === 'admin';
  const canJoin = canModerate || isEnrolled;
  const teacherIds = (course?.teachers || []).map((t) => t.id);

  useEffect(() => {
    if (!canJoin) return undefined;
    let active = true;
    videoCallService
      .getHistory(courseId)
      .then((res) => {
        if (active) setHistory(res.sessions || []);
      })
      .catch(() => {
        // Không chặn UI phòng học nếu lịch sử chưa tải được
      });
    return () => {
      active = false;
    };
  }, [canJoin, courseId, leftRoom]);

  const handleJoin = async () => {
    setJoining(true);
    setError(null);
    setLeftRoom(false);
    try {
      setSession(await videoCallService.requestToken(courseId, user));
    } catch (err) {
      if (err.status === 403) {
        // Backend trả 403 khi chưa ghi danh hoặc giáo viên chưa mở phòng.
        const generic = !err.message || /^Lỗi máy chủ|forbidden/i.test(err.message);
        setError({
          code: 'FORBIDDEN',
          message: generic ? 'Bạn không có quyền vào phòng học của khóa học này.' : err.message,
        });
      } else if (err.status === 503) {
        setError({
          code: 'LIVEKIT_UNAVAILABLE',
          message: err.message || 'Máy chủ LiveKit chưa sẵn sàng. Vui lòng thử lại sau.',
        });
      } else if (err.status === 409 || err.code === 'ROOM_NOT_STARTED') {
        setError({ code: err.code, message: err.message || 'Giáo viên chưa mở lớp học.' });
      } else {
        setError(err);
      }
    } finally {
      setJoining(false);
    }
  };

  if (session) {
    return (
      <LiveKitRoom
        token={session.token}
        serverUrl={session.server_url}
        connect
        video
        audio
        onDisconnected={() => {
          setSession(null);
          setLeftRoom(true);
        }}
        onError={(err) => {
          setSession(null);
          setError({
            code: 'LIVEKIT_ERROR',
            message: `Không thể kết nối phòng học: ${err?.message || 'lỗi không xác định'}`,
          });
        }}
        onMediaDeviceFailure={() =>
          setError({
            code: 'MEDIA_DEVICE',
            message: 'Không truy cập được micro/camera. Kiểm tra quyền thiết bị của trình duyệt.',
          })
        }
        data-lk-theme="default"
        className="rounded-lg"
      >
        <div className="mb-3 flex items-center justify-between gap-3 text-sm text-slate-700">
          <span>
            Phòng: <code>{session.room_name}</code>
          </span>
          <ConnectionBanner />
        </div>
        {error ? <ErrorAlert error={error} className="mb-3" /> : null}
        <ClassroomStage teacherIds={teacherIds} currentUserRole={user?.role}>
          <ClassroomControls canShareScreen={canModerate} />
        </ClassroomStage>
      </LiveKitRoom>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-slate-300 bg-white p-10 text-center">
        <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-md border border-blue-200 bg-blue-50 text-blue-700">
          <Video className="h-5 w-5" />
        </div>
        <h3 className="text-base font-semibold text-slate-950">Phòng học video trực tuyến</h3>
        <p className="mx-auto mt-1.5 max-w-lg text-sm text-slate-600">
          {canModerate
            ? 'Mở lớp học để học viên đã ghi danh có thể tham gia.'
            : 'Tham gia lớp học trực tuyến cùng giáo viên và bạn học.'}
        </p>
        {leftRoom && !error ? (
          <p className="mt-3 text-sm text-slate-600">Bạn đã rời phòng học.</p>
        ) : null}
        {error ? <ErrorAlert error={error} className="mx-auto mt-4 max-w-lg text-left" /> : null}
        <button
          type="button"
          disabled={!canJoin || joining}
          onClick={handleJoin}
          className="mt-5 rounded-md bg-blue-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60"
        >
          {joining
            ? 'Đang kết nối...'
            : leftRoom
              ? 'Vào lại lớp học'
              : canModerate
                ? 'Mở lớp học'
                : 'Vào lớp học'}
        </button>
        {!canJoin ? (
          <p className="mt-2 text-xs text-slate-500">Bạn cần ghi danh khóa học để vào phòng.</p>
        ) : null}
      </div>

      {canJoin ? (
        <section className="rounded-lg border border-slate-300 bg-white p-5">
          <h4 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-950">
            <History className="h-4 w-4 text-blue-700" />
            Lịch sử buổi học trực tuyến ({history.length})
          </h4>
          {history.length === 0 ? (
            <p className="text-sm text-slate-600">Chưa có buổi học video nào được ghi nhận.</p>
          ) : (
            <div className="overflow-x-auto rounded-md border border-slate-200">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold text-slate-700 uppercase">
                  <tr>
                    <th className="px-4 py-2.5">Phòng</th>
                    <th className="px-4 py-2.5">Người mở lớp</th>
                    <th className="px-4 py-2.5">Bắt đầu</th>
                    <th className="px-4 py-2.5">Thời lượng</th>
                    <th className="px-4 py-2.5">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {history.map((item) => (
                    <tr key={item.id}>
                      <td className="px-4 py-2.5 font-mono text-xs text-slate-700">
                        {item.room_name}
                      </td>
                      <td className="px-4 py-2.5 text-slate-900">
                        {item.started_by?.full_name || '—'}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-600">
                        {formatDateTime(item.started_at)}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-700">
                        {item.duration_minutes ? `${item.duration_minutes} phút` : '—'}
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge variant={item.is_active ? 'emerald' : 'slate'}>
                          {item.is_active ? 'Đang diễn ra' : 'Đã kết thúc'}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}
