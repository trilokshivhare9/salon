import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Layers } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';

interface SectionPlaceholderPageProps {
  title: string;
  milestone: string;
  description: string;
}

export function SectionPlaceholderPage({
  title,
  milestone,
  description,
}: SectionPlaceholderPageProps) {
  const { salonSlug } = useParams<{ salonSlug: string }>();

  return (
    <Card className="mx-auto max-w-xl text-center">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-mintborder bg-tint text-brand">
        <Layers size={22} />
      </div>
      <div className="mt-3 text-xs font-bold uppercase tracking-wider text-brand">
        {milestone}
      </div>
      <h1 className="mt-1 text-xl font-extrabold text-ink">{title}</h1>
      <p className="mt-2 text-xs leading-relaxed text-ink-secondary sm:text-sm">
        {description}
      </p>
      <div className="mt-6 flex justify-center">
        <Link to={`/admin/${salonSlug}/desk`}>
          <Button variant="secondary" size="sm">
            <ArrowLeft size={14} /> Back to Desk
          </Button>
        </Link>
      </div>
    </Card>
  );
}
