import { useState } from 'react';
import { Info, RefreshCw } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/hooks';
import { customersQueryKeys } from '@/features/bookings/hooks/useCustomersData';
import type { CustomerRecord } from '@/features/bookings/types';
import { Button } from '@/components/ui/Button';
import { ClientTagsGuideModal } from '@/features/bookings/components/ClientTagsGuideModal';
import { CustomersDirectoryTab } from '@/features/bookings/components/CustomersDirectoryTab';

export function ClientsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [guideOpen, setGuideOpen] = useState(false);

  if (!user?.salon) return null;
  const salonSlug = user.salon.slug;

  const handleOpenClientProfile = (client: CustomerRecord) => {
    navigate(`/admin/${salonSlug}/clients/${client.id}`, {
      state: { customer: client },
    });
  };

  return (
    <div className="min-w-0 space-y-3.5 sm:space-y-5">
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <div className="min-w-0">
            <h1 className="text-lg font-extrabold tracking-tight text-ink sm:text-2xl">
              Clients &amp; Loyalty
            </h1>
            <p className="mt-0.5 truncate text-[11.5px] text-ink-secondary sm:text-sm">
              Salon visit cadence, loyalty tiers, spend history &amp; strike safety
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setGuideOpen(true)}
            aria-label="Client tags and loyalty guide"
            title="What do VIP, Gold, Due Back & Strike tags mean?"
            className="border-sky-500/35 bg-sky-500/10 text-sky-700 hover:bg-sky-500/20 dark:text-sky-300"
          >
            <Info size={14} />
            <span className="hidden sm:inline">Tag Guide</span>
          </Button>

          <Button
            variant="secondary"
            size="sm"
            onClick={() =>
              queryClient.invalidateQueries({ queryKey: customersQueryKeys.all })
            }
            className="shrink-0"
          >
            <RefreshCw size={14} />
            <span className="hidden sm:inline">Refresh</span>
          </Button>
        </div>
      </div>

      <CustomersDirectoryTab onSelectCustomer={handleOpenClientProfile} />

      <ClientTagsGuideModal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
      />
    </div>
  );
}
