import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useCallback,
  ReactNode,
} from 'react';
import { getSocket } from '../lib/socket';
import { playRingtone } from '../lib/notify';
import { CallState, CallType } from '../lib/types';
import { useAuth } from './AuthContext';

/**
 * One-to-one WebRTC calls. The server only relays signaling (offer/answer/ICE);
 * audio and video flow directly between the two browsers. Public STUN servers
 * handle NAT discovery — no paid services involved.
 */
const ICE_SERVERS: RTCIceServer[] = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
];

interface CallContextValue {
  call: CallState;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  muted: boolean;
  cameraOff: boolean;
  startCall: (peerId: string, peerName: string, peerAvatar: string | null, type: CallType) => Promise<void>;
  acceptCall: () => Promise<void>;
  rejectCall: () => void;
  endCall: () => void;
  toggleMute: () => void;
  toggleCamera: () => void;
}

const CallContext = createContext<CallContextValue>(null!);

export function CallProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [call, setCall] = useState<CallState>({ phase: 'idle' });
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const callRef = useRef<CallState>(call);
  callRef.current = call;
  const pendingOfferRef = useRef<RTCSessionDescriptionInit | null>(null);
  const pendingCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const stopRingtoneRef = useRef<(() => void) | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);

  const cleanup = useCallback(() => {
    stopRingtoneRef.current?.();
    stopRingtoneRef.current = null;
    pcRef.current?.close();
    pcRef.current = null;
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
    pendingOfferRef.current = null;
    pendingCandidatesRef.current = [];
    setLocalStream(null);
    setRemoteStream(null);
    setMuted(false);
    setCameraOff(false);
    setCall({ phase: 'idle' });
  }, []);

  const getMedia = useCallback(async (type: CallType): Promise<MediaStream> => {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true },
      video: type === 'video' ? { width: { ideal: 1280 }, height: { ideal: 720 } } : false,
    });
    localStreamRef.current = stream;
    setLocalStream(stream);
    return stream;
  }, []);

  const createPeer = useCallback(
    (peerId: string, stream: MediaStream): RTCPeerConnection => {
      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
      pcRef.current = pc;
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      const remote = new MediaStream();
      setRemoteStream(remote);
      pc.ontrack = (e) => {
        e.streams[0]?.getTracks().forEach((t) => {
          if (!remote.getTracks().includes(t)) remote.addTrack(t);
        });
        // New object identity so React re-renders video elements
        setRemoteStream(new MediaStream(remote.getTracks()));
      };
      pc.onicecandidate = (e) => {
        if (e.candidate) getSocket()?.emit('call:candidate', { to: peerId, candidate: e.candidate });
      };
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') {
          setCall((prev) =>
            prev.phase === 'idle' ? prev : { ...prev, phase: 'active', startedAt: Date.now() }
          );
        }
        if (['failed', 'disconnected', 'closed'].includes(pc.connectionState)) {
          if (pc.connectionState === 'failed') cleanup();
        }
      };
      return pc;
    },
    [cleanup]
  );

  const startCall = useCallback(
    async (peerId: string, peerName: string, peerAvatar: string | null, type: CallType) => {
      if (callRef.current.phase !== 'idle') return;
      try {
        const stream = await getMedia(type);
        setCall({ phase: 'outgoing', peerId, peerName, peerAvatar, callType: type });
        const pc = createPeer(peerId, stream);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        getSocket()?.emit('call:offer', { to: peerId, sdp: offer, callType: type });
      } catch (err) {
        console.error('Could not start call:', err);
        cleanup();
        alert('Could not access microphone/camera. Check browser permissions.');
      }
    },
    [getMedia, createPeer, cleanup]
  );

  const acceptCall = useCallback(async () => {
    const current = callRef.current;
    if (current.phase !== 'incoming' || !pendingOfferRef.current) return;
    stopRingtoneRef.current?.();
    stopRingtoneRef.current = null;
    try {
      const stream = await getMedia(current.callType);
      setCall({ ...current, phase: 'connecting' });
      const pc = createPeer(current.peerId, stream);
      await pc.setRemoteDescription(new RTCSessionDescription(pendingOfferRef.current));
      for (const c of pendingCandidatesRef.current) {
        await pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => undefined);
      }
      pendingCandidatesRef.current = [];
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      getSocket()?.emit('call:answer', { to: current.peerId, sdp: answer });
    } catch (err) {
      console.error('Could not accept call:', err);
      getSocket()?.emit('call:reject', { to: current.peerId });
      cleanup();
      alert('Could not access microphone/camera. Check browser permissions.');
    }
  }, [getMedia, createPeer, cleanup]);

  const rejectCall = useCallback(() => {
    const current = callRef.current;
    if (current.phase === 'incoming') getSocket()?.emit('call:reject', { to: current.peerId });
    cleanup();
  }, [cleanup]);

  const endCall = useCallback(() => {
    const current = callRef.current;
    if (current.phase !== 'idle') getSocket()?.emit('call:end', { to: current.peerId });
    cleanup();
  }, [cleanup]);

  const toggleMute = useCallback(() => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const enabled = !stream.getAudioTracks()[0]?.enabled;
    stream.getAudioTracks().forEach((t) => (t.enabled = enabled));
    setMuted(!enabled);
  }, []);

  const toggleCamera = useCallback(() => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const enabled = !stream.getVideoTracks()[0]?.enabled;
    stream.getVideoTracks().forEach((t) => (t.enabled = enabled));
    setCameraOff(!enabled);
  }, []);

  // ---- Incoming signaling ------------------------------------------------
  useEffect(() => {
    if (!user) return;
    const socket = getSocket();
    if (!socket) return;

    const onIncoming = ({ from, fromName, fromAvatar, sdp, callType }: any) => {
      if (callRef.current.phase !== 'idle') {
        socket.emit('call:reject', { to: from }); // busy
        return;
      }
      pendingOfferRef.current = sdp;
      setCall({ phase: 'incoming', peerId: from, peerName: fromName, peerAvatar: fromAvatar, callType });
      stopRingtoneRef.current = playRingtone();
    };

    const onAnswer = async ({ sdp }: any) => {
      const pc = pcRef.current;
      if (!pc) return;
      await pc.setRemoteDescription(new RTCSessionDescription(sdp)).catch(console.error);
      setCall((prev) => (prev.phase === 'outgoing' ? { ...prev, phase: 'connecting' } : prev));
    };

    const onCandidate = async ({ candidate }: any) => {
      const pc = pcRef.current;
      if (pc?.remoteDescription) {
        await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => undefined);
      } else {
        pendingCandidatesRef.current.push(candidate);
      }
    };

    const onReject = () => cleanup();
    const onEnd = () => cleanup();
    const onUnavailable = () => {
      alert('They are offline right now.');
      cleanup();
    };

    socket.on('call:incoming', onIncoming);
    socket.on('call:answer', onAnswer);
    socket.on('call:candidate', onCandidate);
    socket.on('call:reject', onReject);
    socket.on('call:end', onEnd);
    socket.on('call:unavailable', onUnavailable);
    return () => {
      socket.off('call:incoming', onIncoming);
      socket.off('call:answer', onAnswer);
      socket.off('call:candidate', onCandidate);
      socket.off('call:reject', onReject);
      socket.off('call:end', onEnd);
      socket.off('call:unavailable', onUnavailable);
    };
  }, [user, cleanup]);

  return (
    <CallContext.Provider
      value={{ call, localStream, remoteStream, muted, cameraOff, startCall, acceptCall, rejectCall, endCall, toggleMute, toggleCamera }}
    >
      {children}
    </CallContext.Provider>
  );
}

export function useCall() {
  return useContext(CallContext);
}
