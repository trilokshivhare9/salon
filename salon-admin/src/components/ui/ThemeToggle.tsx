import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';

const STORAGE_KEY = 'styleslot_admin_theme';

// Future release: flip to true (and restore boot check in index.html) to unlock Dark Mode
export const ENABLE_DARK_MODE: boolean = false;

export function ThemeToggle() {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    if (!ENABLE_DARK_MODE) {
      document.documentElement.classList.remove('dark');
      setDark(false);
      return;
    }
    setDark(document.documentElement.classList.contains('dark'));
  }, []);

  if (!ENABLE_DARK_MODE) {
    return null;
  }

  const toggle = () => {
    const next = !dark;
    document.documentElement.classList.toggle('dark', next);
    setDark(next);
    try {
      localStorage.setItem(STORAGE_KEY, next ? 'dark' : 'light');
    } catch {
      // Ignore storage failures
    }
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={dark ? 'Switch to light theme' : 'Switch to WhatsApp dark theme'}
      className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-hairline bg-surface text-ink-secondary transition hover:border-brand hover:text-brand"
    >
      {dark ? <Sun size={17} /> : <Moon size={17} />}
    </button>
  );
}
