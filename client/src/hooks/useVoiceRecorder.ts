import { useState, useRef, useCallback } from 'react';

interface VoiceRecorderState {
  recording: boolean;
  /** Elapsed seconds while recording */
  elapsed: number;
  start: () => Promise<void>;
  /** Stops and resolves with the audio blob + duration; null if too short */
  stop: () => Promise<{ blob: Blob; duration: number; mime: string } | null>;
  cancel: () => void;
}

/** Records microphone audio with MediaRecorder (webm/opus, or mp4 on Safari). */
export function useVoiceRecorder(): VoiceRecorderState {
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startedAtRef = useRef(0);
  const timerRef = useRef<number>();

  const cleanup = useCallback(() => {
    clearInterval(timerRef.current);
    recorderRef.current?.stream.getTracks().forEach((t) => t.stop());
    recorderRef.current = null;
    setRecording(false);
    setElapsed(0);
  }, []);

  const start = useCallback(async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
      ? 'audio/webm;codecs=opus'
      : MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
        : '';
    const recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    chunksRef.current = [];
    recorder.ondataavailable = (e) => e.data.size > 0 && chunksRef.current.push(e.data);
    recorder.start(250);
    recorderRef.current = recorder;
    startedAtRef.current = Date.now();
    setRecording(true);
    setElapsed(0);
    timerRef.current = window.setInterval(
      () => setElapsed(Math.floor((Date.now() - startedAtRef.current) / 1000)),
      500
    );
  }, []);

  const stop = useCallback(async () => {
    const recorder = recorderRef.current;
    if (!recorder) return null;
    const duration = (Date.now() - startedAtRef.current) / 1000;
    await new Promise<void>((resolve) => {
      recorder.onstop = () => resolve();
      recorder.stop();
    });
    const mime = recorder.mimeType || 'audio/webm';
    const blob = new Blob(chunksRef.current, { type: mime });
    cleanup();
    if (duration < 0.5 || blob.size === 0) return null;
    return { blob, duration: Math.round(duration), mime };
  }, [cleanup]);

  const cancel = useCallback(() => {
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.onstop = null;
      recorder.stop();
    }
    cleanup();
  }, [cleanup]);

  return { recording, elapsed, start, stop, cancel };
}
