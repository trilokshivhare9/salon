'use client';

import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';

export function ThemeToggle() {
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    setIsDark(document.documentElement.classList.contains('dark'));
  }, []);

  const toggleTheme = () => {
    const nextDark = !isDark;
    document.documentElement.classList.toggle('dark', nextDark);
    try {
      localStorage.setItem('styleslot_landing_theme', nextDark ? 'dark' : 'light');
    } catch {
      // Ignore storage failures in strict private browsers
    }
    setIsDark(nextDark);
  };

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to WhatsApp dark mode'}
      title={isDark ? 'Light Mode' : 'WhatsApp Dark Mode'}
      className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-hairline bg-surface text-ink-secondary transition hover:border-brand hover:text-brand"
    >
      {isDark ? <Sun size={17} /> : <Moon size={17} />}
    </button>
  );
}
