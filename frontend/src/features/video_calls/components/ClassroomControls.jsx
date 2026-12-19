import { DisconnectButton, TrackToggle, useConnectionState } from '@livekit/components-react';
import { ConnectionState, Track } from 'livekit-client';
import { LogOut, Wifi, WifiOff } from 'lucide-react';

const BUTTON =
  'inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 data-[lk-enabled=false]:bg-rose-50 data-[lk-enabled=false]:text-rose-700';

// Backend chỉ cấp quyền screen_share cho Teacher nên ẩn nút với Learner.
export function ClassroomControls({ canShareScreen = false }) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white p-3">
      <TrackToggle source={Track.Source.Microphone} className={BUTTON}>
        Mic
      </TrackToggle>
      <TrackToggle source={Track.Source.Camera} className={BUTTON}>
        Camera
      </TrackToggle>
      {canShareScreen ? (
        <TrackToggle
          source={Track.Source.ScreenShare}
          captureOptions={{ audio: true }}
          className={BUTTON}
        >
          Chia sẻ màn hình
        </TrackToggle>
      ) : null}
      <DisconnectButton className="inline-flex items-center gap-2 rounded-md bg-rose-600 px-3 py-2 text-sm font-medium text-white hover:bg-rose-700">
        <LogOut className="h-4 w-4" /> Rời phòng
      </DisconnectButton>
    </div>
  );
}

export function ConnectionBanner() {
  const state = useConnectionState();
  if (state === ConnectionState.Connected) {
    return (
      <div className="flex items-center gap-2 text-xs text-emerald-700">
        <Wifi className="h-3.5 w-3.5" /> Đã kết nối
      </div>
    );
  }
  const label =
    state === ConnectionState.Reconnecting || state === ConnectionState.SignalReconnecting
      ? 'Mất kết nối, đang thử kết nối lại...'
      : state === ConnectionState.Connecting
        ? 'Đang kết nối tới phòng học...'
        : 'Đã ngắt kết nối';
  return (
    <div
      role="status"
      className="flex items-center gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900"
    >
      <WifiOff className="h-4 w-4" /> {label}
    </div>
  );
}
