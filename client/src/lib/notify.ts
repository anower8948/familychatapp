/** Browser notifications, a soft "pop" sound, and the app badge. */

export async function requestNotificationPermission(): Promise<void> {
  if ('Notification' in window && Notification.permission === 'default') {
    await Notification.requestPermission().catch(() => undefined);
  }
}

export function showNotification(title: string, body: string, tag: string): void {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  if (document.visibilityState === 'visible') return; // user is already looking
  try {
    const n = new Notification(title, { body, tag, icon: '/icons/icon-192.png' });
    n.onclick = () => {
      window.focus();
      n.close();
    };
  } catch {
    /* some platforms only allow notifications from the service worker */
  }
}

let audioCtx: AudioContext | null = null;

/** Two-tone message sound synthesized with WebAudio — no asset file needed. */
export function playMessageSound(): void {
  try {
    audioCtx ??= new AudioContext();
    if (audioCtx.state === 'suspended') void audioCtx.resume();
    const now = audioCtx.currentTime;
    for (const [freq, start] of [
      [880, 0],
      [1174.7, 0.09],
    ] as const) {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, now + start);
      gain.gain.exponentialRampToValueAtTime(0.12, now + start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + start + 0.25);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(now + start);
      osc.stop(now + start + 0.3);
    }
  } catch {
    /* audio may be blocked before first user gesture */
  }
}

/** Repeating ringtone for incoming calls. Returns a stop function. */
export function playRingtone(): () => void {
  let stopped = false;
  let timer: number | undefined;
  const ring = () => {
    if (stopped) return;
    try {
      audioCtx ??= new AudioContext();
      if (audioCtx.state === 'suspended') void audioCtx.resume();
      const now = audioCtx.currentTime;
      for (let i = 0; i < 2; i++) {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'triangle';
        osc.frequency.value = i === 0 ? 740 : 880;
        const t = now + i * 0.35;
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.15, t + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
        osc.connect(gain).connect(audioCtx.destination);
        osc.start(t);
        osc.stop(t + 0.35);
      }
    } catch {
      /* ignore */
    }
    timer = window.setTimeout(ring, 2000);
  };
  ring();
  return () => {
    stopped = true;
    if (timer) clearTimeout(timer);
  };
}

/** Unread badge on the app icon (where supported) and in the tab title. */
export function updateBadge(count: number): void {
  const nav = navigator as Navigator & {
    setAppBadge?: (n: number) => Promise<void>;
    clearAppBadge?: () => Promise<void>;
  };
  if (count > 0) nav.setAppBadge?.(count).catch(() => undefined);
  else nav.clearAppBadge?.().catch(() => undefined);
  document.title = count > 0 ? `(${count}) Family Chat` : 'Family Chat';
}
