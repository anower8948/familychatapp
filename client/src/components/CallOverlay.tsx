import { useEffect, useRef, useState } from 'react';
import { useCall } from '../context/CallContext';
import { formatDuration } from '../lib/format';
import Avatar from './Avatar';
import { PhoneIcon, PhoneOffIcon, MicIcon, MicOffIcon, CameraIcon, CameraOffIcon } from './Icons';

/** Full-screen call UI: incoming ring, outgoing ring, and active call. */
export default function CallOverlay() {
  const { call, localStream, remoteStream, muted, cameraOff, acceptCall, rejectCall, endCall, toggleMute, toggleCamera } = useCall();
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const remoteAudioRef = useRef<HTMLAudioElement>(null);
  const [elapsed, setElapsed] = useState(0);

  const isVideo = call.phase !== 'idle' && call.callType === 'video';

  useEffect(() => {
    if (localVideoRef.current && localStream) localVideoRef.current.srcObject = localStream;
  }, [localStream, isVideo, call.phase]);

  useEffect(() => {
    if (remoteVideoRef.current && remoteStream) remoteVideoRef.current.srcObject = remoteStream;
    if (remoteAudioRef.current && remoteStream) remoteAudioRef.current.srcObject = remoteStream;
  }, [remoteStream, isVideo, call.phase]);

  // Call timer
  useEffect(() => {
    if (call.phase !== 'active' || !call.startedAt) {
      setElapsed(0);
      return;
    }
    const t = setInterval(() => setElapsed(Math.floor((Date.now() - call.startedAt!) / 1000)), 1000);
    return () => clearInterval(t);
  }, [call]);

  if (call.phase === 'idle') return null;

  const statusText =
    call.phase === 'incoming'
      ? `Incoming ${call.callType} call…`
      : call.phase === 'outgoing'
        ? 'Calling…'
        : call.phase === 'connecting'
          ? 'Connecting…'
          : formatDuration(elapsed);

  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-gray-900 text-white animate-fade-in">
      {/* Remote media */}
      {isVideo ? (
        <video ref={remoteVideoRef} autoPlay playsInline className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <audio ref={remoteAudioRef} autoPlay />
      )}

      {/* Dim gradient so text stays readable over video */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/60 via-transparent to-black/70" />

      {/* Peer info */}
      <div className="safe-top relative z-10 mt-14 flex flex-col items-center gap-3">
        {(!isVideo || call.phase !== 'active') && (
          <Avatar name={call.peerName} src={call.peerAvatar} size={96} />
        )}
        <h2 className="text-2xl font-bold drop-shadow">{call.peerName}</h2>
        <p className="text-sm text-white/80 tabular-nums">{statusText}</p>
      </div>

      {/* Local preview (video calls) */}
      {isVideo && localStream && (
        <video
          ref={localVideoRef}
          autoPlay
          playsInline
          muted
          className="absolute right-4 top-20 z-10 h-40 w-28 rounded-2xl border border-white/20 object-cover shadow-lg"
        />
      )}

      {/* Controls */}
      <div className="safe-bottom relative z-10 mt-auto mb-10 flex items-center justify-center gap-5">
        {call.phase === 'incoming' ? (
          <>
            <CallButton color="bg-red-500" label="Decline" onClick={rejectCall}>
              <PhoneOffIcon className="h-7 w-7" />
            </CallButton>
            <CallButton color="bg-green-500" label="Accept" onClick={() => void acceptCall()}>
              <PhoneIcon className="h-7 w-7" />
            </CallButton>
          </>
        ) : (
          <>
            <CallButton color={muted ? 'bg-white text-gray-900' : 'bg-white/20'} label={muted ? 'Unmute' : 'Mute'} onClick={toggleMute}>
              {muted ? <MicOffIcon className="h-6 w-6" /> : <MicIcon className="h-6 w-6" />}
            </CallButton>
            {isVideo && (
              <CallButton
                color={cameraOff ? 'bg-white text-gray-900' : 'bg-white/20'}
                label={cameraOff ? 'Camera on' : 'Camera off'}
                onClick={toggleCamera}
              >
                {cameraOff ? <CameraOffIcon className="h-6 w-6" /> : <CameraIcon className="h-6 w-6" />}
              </CallButton>
            )}
            <CallButton color="bg-red-500" label="End" onClick={endCall}>
              <PhoneOffIcon className="h-7 w-7" />
            </CallButton>
          </>
        )}
      </div>
    </div>
  );
}

function CallButton({ color, label, onClick, children }: {
  color: string; label: string; onClick: () => void; children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-1.5">
      <button
        onClick={onClick}
        className={`flex h-16 w-16 items-center justify-center rounded-full ${color} shadow-lg backdrop-blur transition active:scale-90`}
        aria-label={label}
      >
        {children}
      </button>
      <span className="text-xs text-white/80">{label}</span>
    </div>
  );
}
