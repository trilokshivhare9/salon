import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CalendarClock,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Store,
} from 'lucide-react';
import { useStoreSettings } from '@/features/settings/hooks/useStoreSettings';
import type { StoreSettingsTab } from '@/features/settings/types';
import { QrStandeeTab } from '@/features/settings/components/QrStandeeTab';
import { StoreProfileTab } from '@/features/settings/components/StoreProfileTab';
import { BookingRulesTab } from '@/features/settings/components/BookingRulesTab';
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
  { key: 'policies', label: 'Booking Rules', shortLabel: 'Rules', icon: CalendarClock },
  { key: 'security', label: 'Security', shortLabel: 'Security', icon: ShieldCheck },
];

function parseTabParam(raw: string | null): StoreSettingsTab {
  if (raw === 'profile' || raw === 'policies' || raw === 'security' || raw === 'qr') {
    return raw;
  }
  return 'qr';
}

export function SettingsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState<StoreSettingsTab>(() =>
    parseTabParam(searchParams.get('tab')),
  );

  useEffect(() => {
    const paramTab = searchParams.get('tab');
    if (paramTab) {
      setActiveTab(parseTabParam(paramTab));
    }
  }, [searchParams]);

  const handleSelectTab = (tab: StoreSettingsTab) => {
    setActiveTab(tab);
    const next = new URLSearchParams(searchParams);
    next.set('tab', tab);
    if (tab !== 'profile') next.delete('focus');
    setSearchParams(next, { replace: true });
  };
  const {
    data,
    isLoading,
    isError,
    error,
    refetch,
    saveProfileMutation,
    saveBookingRulesMutation,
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
    <div className="mx-auto w-full min-w-0 max-w-5xl space-y-4 sm:space-y-5">
      {/* Unified Header + Pill-Segmented Tabs */}
      <div className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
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
              Manage your booking QR &amp; links, salon details, arrival rules, and login security.
            </p>
          </div>

          {salon.salonCode ? (
            <span className="inline-flex items-center rounded-full border border-mintborder bg-tint px-2.5 py-1 font-mono text-[11px] font-extrabold text-brand-text sm:px-3 sm:text-xs">
              #{salon.salonCode}
            </span>
          ) : null}
        </div>

        {/* Consistent Pill-Segmented Navigation on Mobile & Desktop */}
        <div
          role="tablist"
          aria-label="Store settings sections"
          className="grid grid-cols-4 gap-1 rounded-2xl border border-hairline bg-surface p-1 shadow-2xs sm:inline-flex sm:gap-1 sm:p-1.5"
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
                onClick={() => handleSelectTab(tab.key)}
                className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2 py-2 text-xs font-bold transition sm:px-3.5 sm:py-2 sm:text-[13px] ${
                  selected
                    ? 'bg-brand text-white shadow-xs'
                    : 'text-ink-secondary hover:bg-canvas hover:text-ink'
                }`}
              >
                <Icon size={14} className="shrink-0" />
                <span className="truncate sm:hidden">{tab.shortLabel}</span>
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
      {activeTab === 'policies' ? (
        <BookingRulesTab
          salon={salon}
          isSaving={saveBookingRulesMutation.isPending}
          onSave={(payload) => saveBookingRulesMutation.mutateAsync(payload)}
        />
      ) : null}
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
