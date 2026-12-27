interface BrandLogoProps {
  compact?: boolean;
}

export function BrandLogo({ compact = false }: BrandLogoProps) {
  return (
    <span className="inline-flex items-center gap-2 font-extrabold tracking-tight select-none">
      <img
        src="/brand-mark.png"
        alt="StyleSlot Logo"
        width={compact ? 26 : 32}
        height={compact ? 26 : 32}
        className={`shrink-0 object-contain dark:rounded-lg dark:bg-white/95 dark:p-0.5 ${
          compact ? 'h-7 w-7' : 'h-8 w-8'
        }`}
      />
      <span className={compact ? 'text-base leading-none' : 'text-lg leading-none'}>
        <span className="text-ink">Style</span>
        <span className="text-brand">Slot</span>
      </span>
    </span>
  );
}
