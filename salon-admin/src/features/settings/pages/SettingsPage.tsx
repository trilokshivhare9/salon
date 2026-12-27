import { useState } from 'react';
import {
  // CalendarClock, // Deferred: Booking Rules section paused for future release
  QrCode,
  RefreshCw,
  ShieldCheck,
  Store,
} from 'lucide-react';
import { useStoreSettings } from '@/features/settings/hooks/useStoreSettings';
import type { StoreSettingsTab } from '@/features/settings/types';
import { QrStandeeTab } from '@/features/settings/components/QrStandeeTab';
import { StoreProfileTab } from '@/features/settings/components/StoreProfileTab';
// import { BookingRulesTab } from '@/features/settings/components/BookingRulesTab';
import { SecurityTab } from '@/features/settings/components/SecurityTab';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { FullScreenLoader } from '@/components/ui/Spinner';

const TABS: Array<{
  key: StoreSettingsTab;
  label: string;
  shortLabel: string;
  icon: typeof QrCode;
}> = [
  { key: 'qr', label: 'QR & Booking Link', shortLabel: 'QR & Link', icon: QrCode },
  { key: 'profile', label: 'Store & Owner', shortLabel: 'Profile', icon: Store },
  // { key: 'policies', label: 'Booking Rules', shortLabel: 'Rules', icon: CalendarClock }, // Future release
  { key: 'security', label: 'Security', shortLabel: 'Security', icon: ShieldCheck },
];

export function SettingsPage() {
  const [activeTab, setActiveTab] = useState<StoreSettingsTab>('qr');
  const {
    data,
    isLoading,
    isError,
    error,
    refetch,
    saveProfileMutation,
    // saveBookingRulesMutation, // Deferred: Booking Rules tab paused for future release
    changePasswordMutation,
  } = useStoreSettings();

  if (isLoading) {
    return <FullScreenLoader />;
  }

  if (isError || !data) {
    return (
      <Card className="p-6 text-center">
        <p className="text-sm font-bold text-rose-600 dark:text-rose-300">
          {error instanceof Error
            ? error.message
            : 'Unable to load store settings right now.'}
        </p>
        <Button
          type="button"
          variant="secondary"
          onClick={() => void refetch()}
          className="mt-4"
        >
          <RefreshCw size={14} />
          Retry
        </Button>
      </Card>
    );
  }

  const { salon } = data;
  const isLive = salon.status === 'ACTIVE' || salon.status === 'LIVE';

  return (
    <div className="mx-auto w-full min-w-0 max-w-5xl space-y-3 sm:space-y-5">
      {/* Compact Header + Modern Segmented Tab Bar */}
      <div className="min-w-0 space-y-2.5 sm:space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-extrabold tracking-tight text-ink sm:text-2xl">
                Store &amp; Settings
              </h1>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-bold sm:px-2.5 sm:text-[11px] ${
                  isLive
                    ? 'bg-tint text-brand-text'
                    : 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    isLive ? 'bg-brand' : 'bg-amber-500'
                  }`}
                />
                {isLive ? 'Live' : salon.status || 'Setup'}
              </span>
            </div>
            <p className="mt-0.5 hidden text-xs text-ink-secondary sm:block sm:text-sm">
              Share your salon booking QR, update store &amp; owner details, and manage account security.
            </p>
          </div>
        </div>

        {/* Mobile Segmented Control / Desktop Clean Underline Tabs */}
        <div
          role="tablist"
          aria-label="Store settings sections"
          className="grid grid-cols-3 gap-1 rounded-2xl border border-hairline bg-surface p-1 shadow-2xs sm:flex sm:gap-2 sm:rounded-none sm:border-0 sm:border-b sm:bg-transparent sm:p-0 sm:shadow-none"
        >
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const selected = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl py-2 text-xs font-bold transition sm:justify-start sm:rounded-none sm:border-b-2 sm:px-4 sm:pb-3 sm:pt-1 sm:text-sm ${
                  selected
                    ? 'bg-brand text-white shadow-xs sm:border-brand sm:bg-transparent sm:text-brand-text sm:shadow-none'
                    : 'text-ink-secondary hover:text-ink sm:border-transparent sm:text-ink-muted'
                }`}
              >
                <Icon size={14} />
                <span className="sm:hidden">{tab.shortLabel}</span>
                <span className="hidden sm:inline">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Section */}
      {activeTab === 'qr' ? <QrStandeeTab salon={salon} /> : null}
      {activeTab === 'profile' ? (
        <StoreProfileTab
          data={data}
          isSaving={saveProfileMutation.isPending}
          onSave={(input) => saveProfileMutation.mutateAsync(input)}
        />
      ) : null}
      {/* Deferred for future release:
      {activeTab === 'policies' ? (
        <BookingRulesTab
          salon={salon}
          isSaving={saveBookingRulesMutation.isPending}
          onSave={(payload) => saveBookingRulesMutation.mutateAsync(payload)}
        />
      ) : null}
      */}
      {activeTab === 'security' ? (
        <SecurityTab
          isChangingPassword={changePasswordMutation.isPending}
          onChangePassword={(payload) =>
            changePasswordMutation.mutateAsync(payload)
          }
        />
      ) : null}
    </div>
  );
}
