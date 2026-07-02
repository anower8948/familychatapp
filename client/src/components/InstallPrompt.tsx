import { useEffect, useState } from 'react';
import { CloseIcon, ChatBubbleIcon } from './Icons';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/**
 * "Install the app" banner. Chrome/Edge/Android fire beforeinstallprompt;
 * iOS Safari never does, so we show Add-to-Home-Screen instructions there.
 */
export default function InstallPrompt() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIOSHint, setShowIOSHint] = useState(false);
  const [dismissed, setDismissed] = useState(() => localStorage.getItem('familychat_install_dismissed') === '1');

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (isStandalone || dismissed) return;

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);

    // iOS Safari: no install event, show a gentle hint instead
    const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
    if (isIOS) setShowIOSHint(true);

    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, [dismissed]);

  const dismiss = () => {
    localStorage.setItem('familychat_install_dismissed', '1');
    setDismissed(true);
    setDeferred(null);
    setShowIOSHint(false);
  };

  const install = async () => {
    if (!deferred) return;
    await deferred.prompt();
    const { outcome } = await deferred.userChoice;
    if (outcome === 'accepted') setDeferred(null);
    dismiss();
  };

  if (dismissed || (!deferred && !showIOSHint)) return null;

  return (
    <div className="fixed inset-x-3 bottom-3 z-40 animate-slide-up safe-bottom sm:left-auto sm:right-4 sm:w-96">
      <div className="flex items-center gap-3 rounded-2xl border border-hairline bg-surface p-3 shadow-xl dark:border-hairline-dark dark:bg-panel-dark">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent text-white">
          <ChatBubbleIcon className="h-6 w-6" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-gray-900 dark:text-white">Install Family Chat</p>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            {deferred
              ? 'Add it to your device for the full app experience.'
              : 'Tap Share, then "Add to Home Screen".'}
          </p>
        </div>
        {deferred && (
          <button
            onClick={install}
            className="shrink-0 rounded-full bg-accent px-4 py-1.5 text-sm font-semibold text-white transition active:scale-95"
          >
            Install
          </button>
        )}
        <button onClick={dismiss} className="shrink-0 p-1 text-gray-400" aria-label="Dismiss">
          <CloseIcon className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
