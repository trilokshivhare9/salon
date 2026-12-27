import { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISS_KEY = 'styleslot_pwa_banner_dismissed';

export function InstallPwaBanner() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (isStandalone) return;

    try {
      setDismissed(sessionStorage.getItem(DISMISS_KEY) === '1');
    } catch {
      setDismissed(false);
    }

    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
      setDismissed(false);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', onBeforeInstall);
  }, []);

  if (!deferredPrompt || dismissed) return null;

  const handleInstall = async () => {
    await deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    setDeferredPrompt(null);
  };

  const handleDismiss = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // Ignore storage error
    }
  };

  return (
    <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-mintborder bg-tint px-4 py-3 text-xs">
      <div className="flex items-center gap-2.5 text-brand-text">
        <Download size={16} className="shrink-0" />
        <span>
          <strong>Install StyleSlot App</strong> on your phone home screen for instant desk alerts.
        </span>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={handleInstall}
          className="rounded-lg bg-brand px-3 py-1.5 font-bold text-white transition hover:bg-brand-hover"
        >
          Install
        </button>
        <button
          type="button"
          aria-label="Dismiss install banner"
          onClick={handleDismiss}
          className="rounded-lg p-1 text-brand-text hover:bg-surface/60"
        >
          <X size={14} />
        </button>
      </div>
    </div>
  );
}
