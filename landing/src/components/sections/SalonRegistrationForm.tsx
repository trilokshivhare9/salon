'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LogIn,
  MailCheck,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';
import { SITE_CONFIG } from '@/config/site';
import {
  checkSalonCodeAvailability,
  confirmRegistrationEmailOtp,
  registerSalonAccount,
  sendRegistrationEmailOtp,
} from '@/lib/salon-registration';
import type {
  CheckSalonCodeResult,
  RegisterSalonBreak,
  RegisterSalonDaySchedule,
  RegisterSalonResult,
} from '@/types/site';
import {
  LocationPickerCard,
  type LocationPickerValue,
} from '@/components/sections/LocationPickerCard';
import {
  createDefaultSchedule,
  ScheduleAndBreaksCard,
} from '@/components/sections/ScheduleAndBreaksCard';

function previewSlug(rawName: string): string {
  const s = rawName
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return s || 'your-salon';
}

function previewCode(rawName: string): string {
  const clean = rawName
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  const prefix = (clean.slice(0, 5) || 'SALON').padEnd(3, 'X');
  return `${prefix}01`;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/;

function validatePhoneInput(raw: string): { clean: string; valid: boolean; message: string } {
  const clean = raw.replace(/[\s\-()]/g, '');
  if (!clean) {
    return { clean, valid: false, message: '' };
  }
  if (clean.startsWith('+')) {
    if (clean.startsWith('+91')) {
      if (!/^\+91[6-9]\d{9}$/.test(clean)) {
        return {
          clean,
          valid: false,
          message: 'With +91, enter a 10-digit mobile starting with 6–9.',
        };
      }
      return { clean, valid: true, message: '' };
    }
    if (!/^\+[1-9]\d{8,14}$/.test(clean)) {
      return {
        clean,
        valid: false,
        message: 'Enter a valid country code + 9–15 digit phone number.',
      };
    }
    return { clean, valid: true, message: '' };
  }
  if (/^[0-5]/.test(clean)) {
    return {
      clean,
      valid: false,
      message: 'Indian mobile numbers start with 6, 7, 8, or 9 (10 digits).',
    };
  }
  if (!/^[6-9]\d{9}$/.test(clean)) {
    return {
      clean,
      valid: false,
      message: `Enter a valid 10-digit WhatsApp number (${clean.length}/10 digits).`,
    };
  }
  return { clean, valid: true, message: '' };
}

function validateEmailInput(raw: string): { clean: string; valid: boolean; message: string } {
  const clean = raw.trim().toLowerCase();
  if (!clean) {
    return { clean, valid: false, message: '' };
  }
  if (/\s/.test(clean)) {
    return { clean, valid: false, message: 'Email cannot contain spaces.' };
  }
  if (!EMAIL_REGEX.test(clean)) {
    return { clean, valid: false, message: 'Enter a valid email like owner@yoursalon.com.' };
  }
  if (clean.endsWith('.con')) {
    return { clean, valid: false, message: 'Did you mean .com instead of .con?' };
  }
  return { clean, valid: true, message: '' };
}

function validatePasswordInput(raw: string): {
  minLen: boolean;
  maxLen: boolean;
  hasLetterAndNumber: boolean;
  noEdgeSpaces: boolean;
  valid: boolean;
  strengthLabel: 'Weak' | 'Fair' | 'Strong';
  score: number;
  message: string;
} {
  const minLen = raw.length >= 8;
  const maxLen = raw.length <= 72;
  const hasLetterAndNumber = /[A-Za-z]/.test(raw) && /\d/.test(raw);
  const noEdgeSpaces = raw.length === 0 || raw.trim() === raw;
  const valid = minLen && maxLen && hasLetterAndNumber && noEdgeSpaces;

  let score = 0;
  if (minLen) score += 1;
  if (hasLetterAndNumber) score += 1;
  if (raw.length >= 10 && (/[A-Z]/.test(raw) || /[^A-Za-z0-9]/.test(raw))) score += 1;

  const strengthLabel: 'Weak' | 'Fair' | 'Strong' =
    score >= 3 ? 'Strong' : score === 2 ? 'Fair' : 'Weak';

  let message = '';
  if (!noEdgeSpaces) {
    message = 'Password cannot start or end with spaces.';
  } else if (!minLen) {
    message = `Password must be at least 8 characters (${raw.length}/8).`;
  } else if (!maxLen) {
    message = 'Password must not exceed 72 characters.';
  } else if (!hasLetterAndNumber) {
    message = 'Include at least 1 letter and 1 number for account security.';
  }

  return {
    minLen,
    maxLen,
    hasLetterAndNumber,
    noEdgeSpaces,
    valid,
    strengthLabel,
    score,
    message,
  };
}

function sanitizePhoneTyping(raw: string): string {
  const hasPlus = raw.trimStart().startsWith('+');
  const digitsOnly = raw.replace(/[^\d]/g, '');
  if (hasPlus) {
    const capped = digitsOnly.slice(0, digitsOnly.startsWith('91') ? 12 : 15);
    return `+${capped}`;
  }
  return digitsOnly.slice(0, 10);
}

function OtpSixDigitInput({
  value,
  onChange,
  onSubmit,
  disabled,
  autoFocusKey,
}: {
  value: string;
  onChange: (nextValue: string) => void;
  onSubmit: () => void;
  disabled?: boolean;
  autoFocusKey: string;
}) {
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] ?? '');

  useEffect(() => {
    if (!autoFocusKey) return;
    const timer = window.setTimeout(() => {
      inputRefs.current[0]?.focus();
    }, 40);
    return () => window.clearTimeout(timer);
  }, [autoFocusKey]);

  const setDigitAt = (index: number, nextDigit: string) => {
    const next = digits.slice();
    next[index] = nextDigit;
    onChange(next.join('').slice(0, 6));
  };

  const handleChange = (index: number, raw: string) => {
    const onlyDigits = raw.replace(/\D/g, '');
    if (!onlyDigits) {
      setDigitAt(index, '');
      return;
    }
    if (onlyDigits.length > 1) {
      const merged = onlyDigits.slice(0, 6);
      onChange(merged);
      const focusIdx = Math.min(merged.length, 5);
      inputRefs.current[focusIdx]?.focus();
      return;
    }
    setDigitAt(index, onlyDigits);
    if (index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (digits[index]) {
        e.preventDefault();
        setDigitAt(index, '');
      } else if (index > 0) {
        e.preventDefault();
        setDigitAt(index - 1, '');
        inputRefs.current[index - 1]?.focus();
      }
      return;
    }
    if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      inputRefs.current[index - 1]?.focus();
      return;
    }
    if (e.key === 'ArrowRight' && index < 5) {
      e.preventDefault();
      inputRefs.current[index + 1]?.focus();
      return;
    }
    if (e.key === 'Enter' && value.length === 6) {
      e.preventDefault();
      onSubmit();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    e.preventDefault();
    onChange(pasted);
    const focusIdx = Math.min(pasted.length - 1, 5);
    if (focusIdx >= 0) inputRefs.current[focusIdx]?.focus();
  };

  return (
    <div className="grid grid-cols-6 gap-1.5 sm:gap-2" role="group" aria-label="6-digit verification code">
      {digits.map((digit, index) => (
        <input
          key={index}
          ref={(el) => {
            inputRefs.current[index] = el;
          }}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete={index === 0 ? 'one-time-code' : 'off'}
          maxLength={6}
          disabled={disabled}
          aria-label={`Verification code digit ${index + 1}`}
          value={digit}
          onChange={(e) => handleChange(index, e.target.value)}
          onKeyDown={(e) => handleKeyDown(index, e)}
          onPaste={handlePaste}
          onFocus={(e) => e.currentTarget.select()}
          className={`h-11 w-full rounded-xl border text-center font-mono text-base font-extrabold text-ink outline-none transition sm:h-12 sm:text-lg ${
            digit
              ? 'border-brand bg-surface shadow-sm'
              : 'border-hairline bg-surface'
          } focus:border-brand focus:ring-2 focus:ring-emerald-500/25 disabled:opacity-60`}
        />
      ))}
    </div>
  );
}

export function SalonRegistrationForm() {
  if (!SITE_CONFIG.selfRegistrationEnabled) {
    return (
      <div className="mx-auto max-w-xl rounded-3xl border border-hairline bg-surface p-6 text-center shadow-sm sm:p-10">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-mintborder bg-tint text-brand">
          <MessageCircle size={28} />
        </div>

        <h2 className="mt-5 text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
          Onboard Your Salon on WhatsApp
        </h2>
        <p className="mt-2.5 text-sm leading-relaxed text-ink-secondary sm:text-base">
          Message our onboarding team directly on WhatsApp and we&apos;ll set up your salon account, services, and centralized booking link for free.
        </p>

        <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <a
            href={SITE_CONFIG.getOnboardingWhatsAppLink()}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-brand px-5 text-sm font-bold text-white transition hover:bg-brand-hover"
          >
            <MessageCircle size={16} />
            Register via WhatsApp
            <ArrowRight size={15} />
          </a>
          <a
            href={SITE_CONFIG.loginUrl}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-hairline bg-canvas px-5 text-sm font-semibold text-ink transition hover:border-brand hover:text-brand"
          >
            <LogIn size={15} />
            Salon Login
          </a>
        </div>
      </div>
    );
  }

  return <SelfRegistrationFormFields />;
}

function SelfRegistrationFormFields() {
  const [name, setName] = useState('');
  const [location, setLocation] = useState<LocationPickerValue>({
    displayText: '',
    city: '',
    address: '',
    locationType: 'MANUAL',
  });
  const [openTime, setOpenTime] = useState('09:00');
  const [closeTime, setCloseTime] = useState('21:00');
  const [schedule, setSchedule] = useState<RegisterSalonDaySchedule[]>(() =>
    createDefaultSchedule('09:00', '21:00'),
  );
  const [breaks, setBreaks] = useState<RegisterSalonBreak[]>([]);
  const [customSalonCode, setCustomSalonCode] = useState('');
  const [salonCodeEdited, setSalonCodeEdited] = useState(false);
  const [codeCheckState, setCodeCheckState] = useState<{
    status: 'idle' | 'checking' | 'available' | 'unavailable';
    checkedCode: string;
    message: string;
    suggestions: string[];
  }>({
    status: 'idle',
    checkedCode: '',
    message: '',
    suggestions: [],
  });

  const [ownerName, setOwnerName] = useState('');
  const [phone, setPhone] = useState('');
  const [phoneTouched, setPhoneTouched] = useState(false);
  const [email, setEmail] = useState('');
  const [emailTouched, setEmailTouched] = useState(false);
  const [otpInput, setOtpInput] = useState('');
  const [otpSentEmail, setOtpSentEmail] = useState('');
  const [otpMaskedEmail, setOtpMaskedEmail] = useState('');
  const [otpSending, setOtpSending] = useState(false);
  const [otpConfirming, setOtpConfirming] = useState(false);
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [verifiedEmailToken, setVerifiedEmailToken] = useState('');
  const [verifiedEmailAddress, setVerifiedEmailAddress] = useState('');
  const [otpError, setOtpError] = useState('');
  const [password, setPassword] = useState('');
  const [passwordTouched, setPasswordTouched] = useState(false);
  const [confirmPassword, setConfirmPassword] = useState('');
  const [confirmTouched, setConfirmTouched] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Hidden honeypot input (always blank for real users)
  const [website, setWebsite] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [createdSalon, setCreatedSalon] = useState<RegisterSalonResult | null>(null);

  const phoneCheck = useMemo(() => validatePhoneInput(phone), [phone]);
  const emailCheck = useMemo(() => validateEmailInput(email), [email]);
  const passwordCheck = useMemo(() => validatePasswordInput(password), [password]);
  const passwordsMatch = Boolean(confirmPassword) && password === confirmPassword;
  const isEmailVerified =
    Boolean(verifiedEmailToken) &&
    verifiedEmailAddress === emailCheck.clean &&
    emailCheck.valid;

  useEffect(() => {
    if (otpCooldown <= 0) return;
    const id = window.setInterval(() => {
      setOtpCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [otpCooldown]);

  // Debounced live Salon Code uniqueness check with stale-request cancellation
  useEffect(() => {
    const clean = customSalonCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (clean.length < 3) {
      setCodeCheckState({
        status: 'idle',
        checkedCode: '',
        message: '',
        suggestions: [],
      });
      return;
    }

    const controller = new AbortController();
    setCodeCheckState((prev) => ({
      ...prev,
      status: 'checking',
      checkedCode: clean,
    }));

    const timer = window.setTimeout(async () => {
      try {
        const res: CheckSalonCodeResult = await checkSalonCodeAvailability(
          clean,
          controller.signal,
        );
        if (controller.signal.aborted) return;
        setCodeCheckState({
          status: res.available ? 'available' : 'unavailable',
          checkedCode: res.code || clean,
          message: res.message,
          suggestions: Array.isArray(res.suggestions) ? res.suggestions : [],
        });
      } catch (err) {
        if (controller.signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
          return;
        }
        // Fail silently if offline — backend /register enforces uniqueness on submit
        setCodeCheckState({
          status: 'idle',
          checkedCode: clean,
          message: '',
          suggestions: [],
        });
      }
    }, 350);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [customSalonCode]);

  const handleSendEmailOtp = async () => {
    setEmailTouched(true);
    setOtpError('');
    setErrorMessage('');
    if (!emailCheck.valid) {
      setOtpError(emailCheck.message || 'Enter a valid email address first.');
      return;
    }
    setOtpSending(true);
    try {
      const res = await sendRegistrationEmailOtp({
        email: emailCheck.clean,
        ownerName: ownerName.trim() || undefined,
        website: website || undefined,
      });
      setOtpSentEmail(emailCheck.clean);
      setOtpMaskedEmail(res.maskedEmail || emailCheck.clean);
      setOtpCooldown(res.cooldownSeconds || 60);
      setOtpInput('');
    } catch (err: unknown) {
      setOtpError(err instanceof Error ? err.message : 'Unable to send OTP.');
    } finally {
      setOtpSending(false);
    }
  };

  const handleVerifyEmailOtp = async () => {
    setOtpError('');
    setErrorMessage('');
    const cleanOtp = otpInput.replace(/\D/g, '').slice(0, 6);
    if (cleanOtp.length !== 6) {
      setOtpError('Enter the 6-digit verification code sent to your email.');
      return;
    }
    setOtpConfirming(true);
    try {
      const res = await confirmRegistrationEmailOtp({
        email: emailCheck.clean,
        otp: cleanOtp,
      });
      if (res.verified && res.emailVerificationToken) {
        setVerifiedEmailToken(res.emailVerificationToken);
        setVerifiedEmailAddress(emailCheck.clean);
        setOtpInput('');
      }
    } catch (err: unknown) {
      setOtpError(err instanceof Error ? err.message : 'Invalid verification code.');
    } finally {
      setOtpConfirming(false);
    }
  };

  const handleChangeEmail = () => {
    setVerifiedEmailToken('');
    setVerifiedEmailAddress('');
    setOtpSentEmail('');
    setOtpInput('');
    setOtpError('');
  };

  const liveSlug = useMemo(() => previewSlug(name), [name]);
  const liveCode = useMemo(
    () => (customSalonCode.trim() ? customSalonCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '') : previewCode(name)),
    [name, customSalonCode],
  );

  const handleSalonNameChange = (nextName: string) => {
    setName(nextName);
    if (!salonCodeEdited) {
      setCustomSalonCode(nextName.trim() ? previewCode(nextName) : '');
    }
  };

  const handleSalonCodeChange = (raw: string) => {
    const cleaned = raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20);
    setCustomSalonCode(cleaned);
    setSalonCodeEdited(true);
  };

  const handleDefaultTimesChange = (nextOpen: string, nextClose: string) => {
    const prevOpen = openTime;
    const prevClose = closeTime;
    setOpenTime(nextOpen);
    setCloseTime(nextClose);
    setSchedule((prev) =>
      prev.map((day) => ({
        ...day,
        startTime: !day.startTime || day.startTime === prevOpen ? nextOpen : day.startTime,
        endTime: !day.endTime || day.endTime === prevClose ? nextClose : day.endTime,
      })),
    );
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitting) return;

    setErrorMessage('');

    if (name.trim().length < 3) {
      setErrorMessage('Please enter your salon business name (at least 3 characters).');
      return;
    }
    const cleanSalonCode = customSalonCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!/^[A-Z0-9]{3,20}$/.test(cleanSalonCode)) {
      setErrorMessage('Please enter a valid Salon Code (3–20 uppercase letters or numbers).');
      return;
    }
    if (
      codeCheckState.status === 'unavailable' &&
      codeCheckState.checkedCode === cleanSalonCode
    ) {
      setErrorMessage(
        codeCheckState.message ||
          `Salon Code #${cleanSalonCode} is not available. Please choose another.`,
      );
      return;
    }
    if (location.displayText.trim().length < 2 || location.city.trim().length < 2) {
      setErrorMessage('Please search your salon location or tap Current Location.');
      return;
    }

    const openDays = schedule.filter((day) => !day.isClosed);
    if (openDays.length === 0) {
      setErrorMessage('Please keep at least 1 working day open.');
      return;
    }

    for (const day of openDays) {
      const start = day.startTime || openTime;
      const end = day.endTime || closeTime;
      if (start >= end) {
        setErrorMessage(`Closing time must be later than opening time for ${day.dayOfWeek.toLowerCase()}.`);
        return;
      }
    }

    const normalizedBreaks: RegisterSalonBreak[] = [];
    for (const brk of breaks) {
      const title = brk.title.trim();
      if (!title) {
        setErrorMessage('Please enter a label for every break (e.g. Lunch Break).');
        return;
      }
      if (!brk.startTime || !brk.endTime || brk.startTime >= brk.endTime) {
        setErrorMessage(`Break "${title}" end time must be later than start time.`);
        return;
      }
      normalizedBreaks.push({
        title,
        startTime: brk.startTime,
        endTime: brk.endTime,
        days: openDays.map((d) => d.dayOfWeek),
      });
    }

    if (ownerName.trim().length < 2) {
      setErrorMessage('Please enter the salon owner name.');
      return;
    }
    setPhoneTouched(true);
    if (!phoneCheck.valid) {
      setErrorMessage(phoneCheck.message || 'Enter a valid 10-digit WhatsApp / mobile number.');
      return;
    }
    setEmailTouched(true);
    if (!emailCheck.valid) {
      setErrorMessage(emailCheck.message || 'Please enter a valid owner email address.');
      return;
    }
    if (!isEmailVerified) {
      setErrorMessage('Please verify your owner email address with the 6-digit OTP first.');
      return;
    }
    setPasswordTouched(true);
    setConfirmTouched(true);
    if (!passwordCheck.valid) {
      setErrorMessage(
        passwordCheck.message || 'Please create a stronger password (at least 8 characters with letters and numbers).',
      );
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage('Passwords do not match. Please check both password fields.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await registerSalonAccount({
        name: name.trim(),
        city: location.city.trim(),
        address: location.address.trim() || undefined,
        latitude: location.latitude,
        longitude: location.longitude,
        googleMapsUrl: location.googleMapsUrl?.trim() || undefined,
        locationType: location.locationType,
        openTime,
        closeTime,
        schedule,
        breaks: normalizedBreaks.length > 0 ? normalizedBreaks : undefined,
        salonCode: cleanSalonCode,
        ownerName: ownerName.trim(),
        phone: phoneCheck.clean,
        email: emailCheck.clean,
        emailVerificationToken: verifiedEmailToken,
        password,
        website: website || undefined,
      });
      setCreatedSalon(result);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to complete registration.';
      setErrorMessage(msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (createdSalon) {
    return (
      <div className="mx-auto max-w-2xl rounded-3xl border border-hairline bg-surface p-6 shadow-sm sm:p-10">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-mintborder bg-tint text-brand">
          <CheckCircle2 size={30} />
        </div>

        <h1 className="mt-5 text-center text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
          Salon Registered Successfully
        </h1>
        <p className="mt-2 text-center text-sm text-ink-secondary sm:text-base">
          Your workspace for <strong className="text-ink">{createdSalon.name}</strong> is ready. We sent a welcome email to <strong className="text-ink">{createdSalon.email}</strong> with your Salon Code and login link.
        </p>

        <div className="mt-7 divide-y divide-hairline rounded-2xl border border-hairline bg-canvas px-5">
          <div className="flex items-center justify-between gap-4 py-3.5 text-sm">
            <span className="text-ink-muted">Salon Name</span>
            <span className="font-bold text-ink">{createdSalon.name}</span>
          </div>
          <div className="flex items-center justify-between gap-4 py-3.5 text-sm">
            <span className="text-ink-muted">WhatsApp Salon Code</span>
            <span className="rounded-lg border border-mintborder bg-tint px-2.5 py-0.5 font-mono text-xs font-extrabold text-brand-text">
              {createdSalon.salonCode}
            </span>
          </div>
          <div className="flex items-center justify-between gap-4 py-3.5 text-sm">
            <span className="text-ink-muted">Booking Link Prefix</span>
            <span className="font-mono text-xs font-semibold text-ink">
              book.styleslot.in/#book/{createdSalon.slug}
            </span>
          </div>
          <div className="flex items-center justify-between gap-4 py-3.5 text-sm">
            <span className="text-ink-muted">Owner Login Email</span>
            <span className="font-semibold text-ink">{createdSalon.email}</span>
          </div>
          <div className="flex items-center justify-between gap-4 py-3.5 text-sm">
            <span className="text-ink-muted">Registered Mobile</span>
            <span className="font-semibold text-ink">{createdSalon.phone}</span>
          </div>
        </div>

        <div className="mt-6 rounded-2xl border border-mintborder bg-tint p-4 text-xs leading-relaxed text-brand-text sm:text-sm">
          <strong>Next 2 quick steps inside Salon Admin:</strong>
          <br />
          1. Add your services (or upload a photo of your rate card with AI Menu Scanner).
          <br />
          2. Add at least 1 active stylist — your salon automatically turns <strong>LIVE</strong> on WhatsApp right away.
        </div>

        <div className="mt-7 flex flex-col gap-3 sm:flex-row">
          <a
            href={SITE_CONFIG.loginUrl}
            className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-brand px-6 text-sm font-bold text-white transition hover:bg-brand-hover"
          >
            <LogIn size={16} />
            Go to Salon Admin Login
          </a>
          <a
            href={SITE_CONFIG.getDemoWhatsAppLink(`Hi StyleSlot team, I just registered my salon "${createdSalon.name}" (Code: ${createdSalon.salonCode}) and need setup help.`)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-hairline bg-canvas px-5 text-sm font-semibold text-ink transition hover:border-brand"
          >
            <MessageCircle size={16} />
            WhatsApp Support
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="grid min-w-0 items-start gap-5 lg:grid-cols-12 lg:gap-10">
      <div className="min-w-0 lg:col-span-5">
        <div className="inline-flex items-center gap-1.5 rounded-full border border-mintborder bg-tint px-3 py-1 text-[11px] font-bold text-brand-text sm:px-3.5 sm:py-1.5 sm:text-xs">
          <Sparkles size={13} /> Free Early Access Onboarding
        </div>

        <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-ink sm:mt-4 sm:text-4xl">
          Register Your Salon on <span className="text-brand">StyleSlot</span>
        </h1>
        <p className="mt-2 text-xs leading-relaxed text-ink-secondary sm:mt-3 sm:text-base">
          30-second setup — free to register with 0% commission on WhatsApp &amp; walk-in bookings.
        </p>

        {/* Compact single-strip preview on mobile; expanded card on desktop */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-hairline bg-surface px-3.5 py-2.5 text-xs lg:mt-6 lg:block lg:space-y-3 lg:rounded-2xl lg:p-5">
          <div className="hidden text-xs font-bold uppercase tracking-wider text-ink-muted lg:block">
            Live Workspace Preview
          </div>
          <div className="flex min-w-0 items-center gap-1.5 lg:justify-between lg:text-sm">
            <span className="shrink-0 text-ink-muted">Link:</span>
            <span className="truncate font-mono font-semibold text-brand">
              book.styleslot.in/#book/{liveSlug}
            </span>
          </div>
          <div className="flex items-center gap-1.5 lg:justify-between lg:text-sm">
            <span className="text-ink-muted">Code:</span>
            <span className="rounded-md border border-mintborder bg-tint px-2 py-0.5 font-mono text-[11px] font-bold text-brand-text lg:text-xs">
              #{liveCode}
            </span>
          </div>
        </div>

        <div className="mt-6 hidden space-y-3 text-sm text-ink-secondary lg:block">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 size={17} className="shrink-0 text-brand" />
            <span>Free to use during Early Access — no credit card required</span>
          </div>
          <div className="flex items-center gap-2.5">
            <CheckCircle2 size={17} className="shrink-0 text-brand" />
            <span>Central WhatsApp routing active automatically (no WABA setup wait)</span>
          </div>
          <div className="flex items-center gap-2.5">
            <CheckCircle2 size={17} className="shrink-0 text-brand" />
            <span>0% booking commission — customers pay directly at salon</span>
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between text-xs text-ink-muted lg:mt-7 lg:border-t lg:border-hairline lg:pt-5">
          <span>
            Already registered?{' '}
            <a href={SITE_CONFIG.loginUrl} className="font-bold text-brand hover:underline">
              Sign in →
            </a>
          </span>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        noValidate
        autoComplete="off"
        className="min-w-0 rounded-2xl border border-hairline bg-surface p-4 shadow-sm sm:rounded-3xl sm:p-8 lg:col-span-7"
      >
        {/* Anti-bot honeypot field */}
        <div className="hidden" aria-hidden="true">
          <label htmlFor="reg-website">Website</label>
          <input
            id="reg-website"
            name="website"
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
          />
        </div>

        {errorMessage ? (
          <div
            role="alert"
            className="mb-6 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs font-semibold text-red-600 dark:text-red-400 sm:text-sm"
          >
            {errorMessage}
          </div>
        ) : null}

        <div>
          <div className="mb-4 flex items-center gap-2 text-sm font-bold text-ink">
            <Building2 size={16} className="text-brand" />
            <span>1. Salon Business Details</span>
          </div>

          <div className="grid min-w-0 gap-3.5 sm:grid-cols-2 sm:gap-4">
            <div className="min-w-0">
              <label htmlFor="salon-name" className="mb-1.5 block text-xs font-semibold text-ink-secondary">
                Salon Business Name *
              </label>
              <input
                id="salon-name"
                name="salon-business-title"
                type="text"
                required
                autoComplete="off"
                placeholder="e.g. Luxe Cuts & Studio"
                value={name}
                onChange={(e) => handleSalonNameChange(e.target.value)}
                className="h-11 w-full rounded-xl border border-hairline bg-canvas px-3.5 text-sm text-ink outline-none transition focus:border-brand focus:bg-surface"
              />
            </div>

            <div className="min-w-0">
              <label htmlFor="salon-code" className="mb-1.5 flex items-center justify-between gap-2 text-xs font-semibold text-ink-secondary">
                <span>Salon Code *</span>
                {customSalonCode.length >= 3 ? (
                  codeCheckState.status === 'checking' && codeCheckState.checkedCode === customSalonCode ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-ink-muted">
                      <Loader2 size={11} className="animate-spin" /> Checking...
                    </span>
                  ) : codeCheckState.status === 'available' && codeCheckState.checkedCode === customSalonCode ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-brand-text">
                      <CheckCircle2 size={12} /> #{customSalonCode} Available
                    </span>
                  ) : codeCheckState.status === 'unavailable' && codeCheckState.checkedCode === customSalonCode ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-red-600 dark:text-red-400">
                      <AlertCircle size={12} /> Unavailable
                    </span>
                  ) : (
                    <span className="font-mono text-[11px] font-bold text-brand-text">
                      #{customSalonCode}
                    </span>
                  )
                ) : (
                  <span className="text-[11px] font-medium text-ink-muted">
                    3–20 letters/digits
                  </span>
                )}
              </label>
              <input
                id="salon-code"
                name="salon-code-field"
                type="text"
                required
                maxLength={20}
                autoComplete="off"
                placeholder="e.g. LUXEC01"
                value={customSalonCode}
                onChange={(e) => handleSalonCodeChange(e.target.value)}
                className={`h-11 w-full rounded-xl border bg-canvas px-3.5 font-mono text-sm font-semibold uppercase text-ink outline-none transition focus:bg-surface ${
                  codeCheckState.status === 'unavailable' && codeCheckState.checkedCode === customSalonCode
                    ? 'border-red-500 focus:border-red-500'
                    : codeCheckState.status === 'available' && codeCheckState.checkedCode === customSalonCode
                      ? 'border-mintborder focus:border-brand'
                      : 'border-hairline focus:border-brand'
                }`}
              />
              {codeCheckState.status === 'unavailable' && codeCheckState.checkedCode === customSalonCode ? (
                <div className="mt-1.5 space-y-1.5">
                  <p className="text-[11px] font-semibold text-red-600 dark:text-red-400">
                    {codeCheckState.message}
                  </p>
                  {codeCheckState.suggestions.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10.5px] font-semibold text-ink-muted">Try available:</span>
                      {codeCheckState.suggestions.map((suggestion) => (
                        <button
                          key={suggestion}
                          type="button"
                          onClick={() => handleSalonCodeChange(suggestion)}
                          className="rounded-md border border-mintborder bg-tint px-2 py-0.5 font-mono text-[11px] font-bold text-brand-text transition hover:bg-brand hover:text-white"
                        >
                          #{suggestion}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : (
                <p className="mt-1 text-[11px] text-ink-muted">
                  Clients message this code on WhatsApp (auto-filled from name, editable)
                </p>
              )}
            </div>

            <LocationPickerCard value={location} onChange={setLocation} />

            <ScheduleAndBreaksCard
              defaultOpenTime={openTime}
              defaultCloseTime={closeTime}
              schedule={schedule}
              breaks={breaks}
              onDefaultTimesChange={handleDefaultTimesChange}
              onScheduleChange={setSchedule}
              onBreaksChange={setBreaks}
            />
          </div>
        </div>

        <div className="mt-7 border-t border-hairline pt-6">
          <div className="mb-4 flex items-center gap-2 text-sm font-bold text-ink">
            <User size={16} className="text-brand" />
            <span>2. Owner Login Credentials</span>
          </div>

          <div className="grid min-w-0 gap-3.5 sm:grid-cols-2 sm:gap-4">
            <div className="min-w-0">
              <label htmlFor="owner-name" className="mb-1.5 block text-xs font-semibold text-ink-secondary">
                Owner Full Name *
              </label>
              <input
                id="owner-name"
                type="text"
                required
                placeholder="e.g. Rohan Sharma"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                className="h-11 w-full rounded-xl border border-hairline bg-canvas px-3.5 text-sm text-ink outline-none transition focus:border-brand focus:bg-surface"
              />
            </div>

            <div className="min-w-0">
              <label htmlFor="owner-phone" className="mb-1.5 flex items-center justify-between gap-2 text-xs font-semibold text-ink-secondary">
                <span>WhatsApp / Mobile Number *</span>
                {phone && phoneCheck.valid ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-text">
                    <CheckCircle2 size={12} /> Valid
                  </span>
                ) : null}
              </label>
              <input
                id="owner-phone"
                name="owner-mobile-number"
                type="tel"
                inputMode="tel"
                required
                autoComplete="off"
                maxLength={15}
                placeholder="e.g. 98*** *****"
                value={phone}
                onChange={(e) => {
                  setPhone(sanitizePhoneTyping(e.target.value));
                  if (!phoneTouched && e.target.value.length >= 2) setPhoneTouched(true);
                }}
                onBlur={() => setPhoneTouched(true)}
                className={`h-11 w-full rounded-xl border bg-canvas px-3.5 text-sm text-ink outline-none transition focus:bg-surface ${
                  phoneTouched && phone && !phoneCheck.valid
                    ? 'border-red-500/70 focus:border-red-500'
                    : 'border-hairline focus:border-brand'
                }`}
              />
              {phoneTouched && phone && !phoneCheck.valid ? (
                <p className="mt-1 text-[11px] font-medium text-red-600 dark:text-red-400">
                  {phoneCheck.message}
                </p>
              ) : (
                <p className="mt-1 text-[11px] text-ink-muted">
                  10-digit WhatsApp mobile (no spaces needed)
                </p>
              )}
            </div>

            <div className="min-w-0 sm:col-span-2">
              <label htmlFor="owner-email" className="mb-1.5 flex items-center justify-between gap-2 text-xs font-semibold text-ink-secondary">
                <span>Owner Email (Login ID) *</span>
                {isEmailVerified ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-tint px-2 py-0.5 text-[11px] font-bold text-brand-text">
                    <CheckCircle2 size={12} /> Verified
                  </span>
                ) : email && emailCheck.valid ? (
                  <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-300">
                    OTP verification required
                  </span>
                ) : null}
              </label>

              {isEmailVerified ? (
                <div className="flex items-center gap-2">
                  <input type="hidden" id="owner-email" name="owner-email-address" value={emailCheck.clean} />
                  <div
                    aria-label="Verified owner email"
                    className="flex h-11 min-w-0 flex-1 cursor-not-allowed items-center gap-2 rounded-xl border border-mintborder bg-tint px-3 select-none sm:gap-2.5 sm:px-3.5"
                  >
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand text-white sm:h-6 sm:w-6">
                      <CheckCircle2 size={13} strokeWidth={2.5} />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-xs font-semibold text-ink sm:text-sm">
                      {emailCheck.clean}
                    </span>
                    <span className="hidden shrink-0 items-center gap-1 rounded-full border border-mintborder bg-surface px-2.5 py-0.5 text-[11px] font-bold text-brand-text sm:inline-flex">
                      <Lock size={11} /> Verified
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleChangeEmail}
                    className="inline-flex h-11 shrink-0 items-center justify-center rounded-xl border border-hairline bg-canvas px-3 text-xs font-bold text-ink-secondary transition hover:border-brand hover:text-ink sm:px-4"
                  >
                    Change
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <input
                    id="owner-email"
                    name="owner-email-address"
                    type="email"
                    required
                    autoComplete="email"
                    placeholder="owner@yoursalon.com"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (otpSentEmail && e.target.value.trim().toLowerCase() !== otpSentEmail) {
                        setOtpSentEmail('');
                        setOtpInput('');
                      }
                      setOtpError('');
                    }}
                    onBlur={() => setEmailTouched(true)}
                    className={`h-11 min-w-0 flex-1 rounded-xl border px-3 text-xs outline-none transition sm:px-3.5 sm:text-sm ${
                      emailTouched && email && !emailCheck.valid
                        ? 'border-red-500 bg-canvas text-ink focus:border-red-500 focus:bg-surface'
                        : 'border-hairline bg-canvas text-ink focus:border-brand focus:bg-surface'
                    }`}
                  />

                  <button
                    type="button"
                    disabled={otpSending || !emailCheck.valid || otpCooldown > 0}
                    onClick={handleSendEmailOtp}
                    className={`inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-55 sm:px-4 ${
                      otpSentEmail === emailCheck.clean
                        ? 'border border-hairline bg-canvas text-ink-secondary hover:border-brand hover:text-ink'
                        : 'bg-brand text-white hover:bg-brand-hover'
                    }`}
                  >
                    <MailCheck size={14} className="hidden sm:inline" />
                    {otpSending
                      ? 'Sending...'
                      : otpCooldown > 0
                        ? `Resend (${otpCooldown}s)`
                        : otpSentEmail === emailCheck.clean
                          ? 'Resend OTP'
                          : 'Send OTP'}
                  </button>
                </div>
              )}

              {emailTouched && email && !emailCheck.valid ? (
                <p className="mt-1 text-[11px] font-medium text-red-600 dark:text-red-400">
                  {emailCheck.message}
                </p>
              ) : null}

              {!isEmailVerified && otpSentEmail === emailCheck.clean && emailCheck.valid ? (
                <div className="mt-3 rounded-2xl border border-mintborder bg-tint p-3.5 shadow-sm sm:p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5">
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-mintborder bg-surface text-brand">
                        <ShieldCheck size={16} />
                      </span>
                      <div>
                        <p className="text-xs font-bold text-ink">
                          Enter the 6-digit verification code
                        </p>
                        <p className="mt-0.5 text-[11.5px] text-ink-secondary">
                          Sent to <strong className="text-ink">{otpMaskedEmail}</strong> &bull; Valid for 10 min
                        </p>
                      </div>
                    </div>
                    <span className="rounded-full border border-hairline bg-surface px-2.5 py-0.5 text-[10.5px] font-semibold text-ink-muted">
                      Paste supported
                    </span>
                  </div>

                  <div className="mt-3.5 flex flex-col gap-2.5 sm:flex-row sm:items-center">
                    <div className="flex-1">
                      <OtpSixDigitInput
                        value={otpInput}
                        onChange={(next) => {
                          setOtpInput(next);
                          if (otpError) setOtpError('');
                        }}
                        onSubmit={handleVerifyEmailOtp}
                        disabled={otpConfirming}
                        autoFocusKey={otpSentEmail}
                      />
                    </div>
                    <button
                      type="button"
                      disabled={otpConfirming || otpInput.length !== 6}
                      onClick={handleVerifyEmailOtp}
                      className={`inline-flex h-11 w-full shrink-0 items-center justify-center gap-1.5 rounded-xl px-5 text-xs font-bold transition sm:h-12 sm:w-auto ${
                        otpInput.length === 6
                          ? 'bg-brand text-white shadow-sm hover:bg-brand-hover'
                          : 'cursor-not-allowed border border-hairline bg-surface text-ink-muted'
                      }`}
                    >
                      {otpConfirming ? 'Verifying...' : (
                        <>
                          Verify Email <CheckCircle2 size={14} />
                        </>
                      )}
                    </button>
                  </div>

                  {otpError ? (
                    <div className="mt-2.5 flex items-center gap-1.5 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1.5 text-[11.5px] font-semibold text-red-600 dark:text-red-400">
                      <AlertCircle size={13} className="shrink-0" />
                      <span>{otpError}</span>
                    </div>
                  ) : (
                    <p className="mt-2 text-[11px] text-ink-secondary">
                      Didn&apos;t receive the email? Check Spam/Promotions or click Resend OTP above.
                    </p>
                  )}
                </div>
              ) : otpError ? (
                <p className="mt-1.5 flex items-center gap-1 text-[11px] font-semibold text-red-600 dark:text-red-400">
                  <AlertCircle size={12} className="shrink-0" />
                  <span>{otpError}</span>
                </p>
              ) : null}

              {isEmailVerified ? (
                <p className="mt-1.5 text-[11px] font-medium text-brand-text">
                  Email verified — locked as your Salon Admin login &amp; password recovery ID.
                </p>
              ) : !otpSentEmail ? (
                <p className="mt-1 text-[11px] text-ink-muted">
                  Verified once during signup — used for login &amp; password recovery.
                </p>
              ) : null}
            </div>

            <div>
              <label htmlFor="owner-password" className="mb-1.5 flex items-center justify-between gap-2 text-xs font-semibold text-ink-secondary">
                <span className="inline-flex items-center gap-1.5">
                  <Lock size={12} /> Create Password *
                </span>
                {password ? (
                  <span
                    className={`text-[11px] font-bold ${
                      passwordCheck.score >= 3
                        ? 'text-brand-text'
                        : passwordCheck.score === 2
                          ? 'text-amber-600 dark:text-amber-300'
                          : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {passwordCheck.strengthLabel}
                  </span>
                ) : null}
              </label>
              <div className="relative">
                <input
                  id="owner-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  maxLength={72}
                  autoComplete="new-password"
                  placeholder="Min 8 chars (letters + numbers)"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onBlur={() => setPasswordTouched(true)}
                  className={`h-11 w-full rounded-xl border bg-canvas pl-3.5 pr-10 text-sm text-ink outline-none transition focus:bg-surface ${
                    passwordTouched && password && !passwordCheck.valid
                      ? 'border-red-500 focus:border-red-500'
                      : password && passwordCheck.valid
                        ? 'border-mintborder focus:border-brand'
                        : 'border-hairline focus:border-brand'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-3 text-ink-muted hover:text-ink"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              {password || passwordTouched ? (
                <div className="mt-1.5 space-y-1">
                  <div className="grid grid-cols-3 gap-1">
                    {[1, 2, 3].map((step) => (
                      <span
                        key={step}
                        className={`h-1 rounded-full transition ${
                          passwordCheck.score >= step
                            ? passwordCheck.score >= 3
                              ? 'bg-brand'
                              : passwordCheck.score === 2
                                ? 'bg-amber-500'
                                : 'bg-red-500'
                            : 'bg-hairline'
                        }`}
                      />
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px]">
                    <span className={passwordCheck.minLen ? 'font-semibold text-brand-text' : 'text-ink-muted'}>
                      {passwordCheck.minLen ? '✓' : '•'} 8+ chars
                    </span>
                    <span className={passwordCheck.hasLetterAndNumber ? 'font-semibold text-brand-text' : 'text-ink-muted'}>
                      {passwordCheck.hasLetterAndNumber ? '✓' : '•'} Letters &amp; numbers
                    </span>
                  </div>
                  {passwordTouched && password && !passwordCheck.valid ? (
                    <p className="text-[11px] font-medium text-red-600 dark:text-red-400">
                      {passwordCheck.message}
                    </p>
                  ) : null}
                </div>
              ) : (
                <p className="mt-1 text-[11px] text-ink-muted">
                  Use at least 8 characters with letters &amp; numbers.
                </p>
              )}
            </div>

            <div>
              <label htmlFor="owner-password-confirm" className="mb-1.5 flex items-center justify-between gap-2 text-xs font-semibold text-ink-secondary">
                <span className="inline-flex items-center gap-1.5">
                  <Lock size={12} /> Confirm Password *
                </span>
                {confirmPassword && passwordCheck.valid && passwordsMatch ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-text">
                    <CheckCircle2 size={12} /> Match
                  </span>
                ) : null}
              </label>
              <div className="relative">
                <input
                  id="owner-password-confirm"
                  type={showConfirmPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  maxLength={72}
                  autoComplete="new-password"
                  placeholder="Re-enter password"
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    if (!confirmTouched && e.target.value.length > 0) setConfirmTouched(true);
                  }}
                  onBlur={() => setConfirmTouched(true)}
                  className={`h-11 w-full rounded-xl border bg-canvas pl-3.5 pr-10 text-sm text-ink outline-none transition focus:bg-surface ${
                    confirmPassword && confirmPassword !== password
                      ? 'border-red-500 focus:border-red-500'
                      : passwordsMatch && passwordCheck.valid
                        ? 'border-mintborder focus:border-brand'
                        : 'border-hairline focus:border-brand'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((v) => !v)}
                  aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                  className="absolute right-3 top-3 text-ink-muted hover:text-ink"
                >
                  {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              {confirmPassword && confirmPassword !== password ? (
                <p className="mt-1 text-[11px] font-medium text-red-600 dark:text-red-400">
                  Passwords do not match.
                </p>
              ) : confirmTouched && !confirmPassword ? (
                <p className="mt-1 text-[11px] font-medium text-red-600 dark:text-red-400">
                  Please confirm your password.
                </p>
              ) : (
                <p className="mt-1 text-[11px] text-ink-muted">
                  Must exactly match the password above.
                </p>
              )}
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="mt-7 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand px-6 text-sm font-bold text-white transition hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? 'Creating Salon Workspace...' : (
            <>
              Register My Salon <ArrowRight size={17} />
            </>
          )}
        </button>

        <p className="mt-3 text-center text-xs text-ink-muted">
          By registering, you agree to our{' '}
          <a href="/terms" className="underline hover:text-brand">Terms</a> and{' '}
          <a href="/privacy" className="underline hover:text-brand">Privacy Policy</a>.
        </p>
      </form>
    </div>
  );
}
