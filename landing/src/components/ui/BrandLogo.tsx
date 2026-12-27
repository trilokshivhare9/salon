interface BrandLogoProps {
  compact?: boolean;
}

export function BrandLogo({ compact = false }: BrandLogoProps) {
  return (
    <span className="inline-flex items-center gap-2 font-extrabold tracking-tight select-none">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/brand-mark.png"
        alt="StyleSlot Logo"
        width={compact ? 28 : 36}
        height={compact ? 28 : 36}
        className={`shrink-0 object-contain dark:rounded-lg dark:bg-white/95 dark:p-0.5 ${
          compact ? 'h-7 w-7' : 'h-9 w-9'
        }`}
      />
      <span className={compact ? 'text-base leading-none' : 'text-[21px] leading-none'}>
        <span className="text-ink">Style</span>
        <span className="text-brand">Slot</span>
      </span>
    </span>
  );
}
