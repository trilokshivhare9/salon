'use client';

import { useState } from 'react';
import Link from 'next/link';
import { LogIn, Menu, X } from 'lucide-react';
import { SITE_CONFIG } from '@/config/site';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { RegisterCtaLink } from '@/components/ui/RegisterCtaLink';
import { ThemeToggle } from '@/components/ui/ThemeToggle';

const NAV_ITEMS = [
  { href: '/#live-flow', label: 'Customer Flow' },
  { href: '/#salon-command', label: 'Salon Dashboard' },
  { href: '/#features', label: 'Features' },
  { href: '/#pricing', label: 'Pricing' },
  { href: '/#faq', label: 'FAQ' },
];

export function Navbar() {
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 border-b border-hairline bg-surface/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1380px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-10">
        <Link href="/" className="shrink-0" onClick={() => setDrawerOpen(false)}>
          <BrandLogo />
        </Link>

        <nav className="hidden items-center gap-7 md:flex" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="text-sm font-semibold text-ink-secondary transition hover:text-brand"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-2.5 md:flex">
          <ThemeToggle />
          <a
            href={SITE_CONFIG.loginUrl}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-hairline bg-surface px-4 text-sm font-semibold text-ink transition hover:border-brand hover:text-brand"
          >
            <LogIn size={15} />
            Salon Login
          </a>
          <RegisterCtaLink
            className="inline-flex h-10 items-center rounded-xl bg-brand px-4 text-sm font-bold text-white transition hover:bg-brand-hover"
          >
            Register Salon
          </RegisterCtaLink>
        </div>

        <div className="flex items-center gap-2 md:hidden">
          <ThemeToggle />
          <button
            type="button"
            aria-label={drawerOpen ? 'Close navigation menu' : 'Open navigation menu'}
            onClick={() => setDrawerOpen((v) => !v)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-hairline bg-surface text-ink"
          >
            {drawerOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </div>

      {drawerOpen ? (
        <div className="border-t border-hairline bg-surface px-4 pb-5 pt-3 md:hidden">
          <div className="flex flex-col gap-3">
            {NAV_ITEMS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setDrawerOpen(false)}
                className="rounded-lg px-2 py-1.5 text-sm font-semibold text-ink-secondary hover:bg-canvas hover:text-ink"
              >
                {item.label}
              </Link>
            ))}
            <div className="mt-1 grid grid-cols-2 gap-2.5">
              <a
                href={SITE_CONFIG.loginUrl}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-hairline bg-surface px-3 text-sm font-semibold text-ink"
              >
                <LogIn size={15} />
                Salon Login
              </a>
              <RegisterCtaLink
                onClick={() => setDrawerOpen(false)}
                className="inline-flex h-11 items-center justify-center rounded-xl bg-brand px-3 text-sm font-bold text-white"
              >
                Register Salon
              </RegisterCtaLink>
            </div>
          </div>
        </div>
      ) : null}
    </header>
  );
}
