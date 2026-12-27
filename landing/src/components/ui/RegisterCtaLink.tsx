import type { ReactNode } from 'react';
import Link from 'next/link';
import { SITE_CONFIG } from '@/config/site';

interface RegisterCtaLinkProps {
  children: ReactNode;
  className?: string;
  onClick?: () => void;
}

/**
 * Routes salon registration CTAs either to the live self-registration form
 * or directly to centralized WhatsApp onboarding while Super Admin handles setup.
 */
export function RegisterCtaLink({
  children,
  className,
  onClick,
}: RegisterCtaLinkProps) {
  if (SITE_CONFIG.selfRegistrationEnabled) {
    return (
      <Link href="/register" onClick={onClick} className={className}>
        {children}
      </Link>
    );
  }

  return (
    <a
      href={SITE_CONFIG.getOnboardingWhatsAppLink()}
      target="_blank"
      rel="noopener noreferrer"
      onClick={onClick}
      className={className}
    >
      {children}
    </a>
  );
}
