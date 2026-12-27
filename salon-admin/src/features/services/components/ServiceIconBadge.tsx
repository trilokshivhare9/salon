import { resolveServiceVisual } from '@/features/services/utils/service-visuals';

interface ServiceIconBadgeProps {
  categoryName?: string | null;
  serviceName?: string | null;
  explicitIcon?: string | null;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function ServiceIconBadge({
  categoryName,
  serviceName,
  explicitIcon,
  size = 'md',
  className = '',
}: ServiceIconBadgeProps) {
  const visual = resolveServiceVisual(categoryName, serviceName, explicitIcon);
  const Icon = visual.icon;

  const sizeClass =
    size === 'sm'
      ? 'h-7 w-7 rounded-lg'
      : size === 'lg'
        ? 'h-12 w-12 rounded-2xl'
        : 'h-10 w-10 rounded-xl';

  const iconPx = size === 'sm' ? 14 : size === 'lg' ? 22 : 18;

  return (
    <span
      className={`flex shrink-0 items-center justify-center border shadow-xs ${sizeClass} ${visual.iconBoxClass} ${className}`}
    >
      {visual.customEmoji ? (
        <span className={size === 'lg' ? 'text-xl' : 'text-base'}>
          {visual.customEmoji}
        </span>
      ) : (
        <Icon size={iconPx} strokeWidth={2.1} />
      )}
    </span>
  );
}
