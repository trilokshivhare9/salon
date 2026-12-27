import { getStatusMeta } from '@/config/booking-enums';
import { Badge } from '@/components/ui/Badge';

export function StatusBadge({
  status,
  className = '',
}: {
  status: string;
  className?: string;
}) {
  const meta = getStatusMeta(status);
  return (
    <Badge tone={meta.badgeTone} className={className}>
      {meta.label}
    </Badge>
  );
}
