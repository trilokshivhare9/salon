import { useEffect, useMemo, useState } from 'react';
import { Check, Plus, Search } from 'lucide-react';
import type { CatalogService, StaffMember } from '@/features/desk/types';
import { walkInSchema } from '@/features/desk/schemas';
import { sanitizePhoneInput } from '@/lib/validation/common';
import { getLocalIsoDate, getNextWalkInTimeHHmm } from '@/lib/utils/date-time';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';

interface WalkInModalProps {
  open: boolean;
  onClose: () => void;
  defaultStylistId?: string;
  defaultDate?: string;
  title?: string;
  services: CatalogService[];
  staff: StaffMember[];
  submitting: boolean;
  onCreateWalkIn: (payload: {
    customerPhone: string;
    customerName?: string;
    serviceIds: string[];
    stylistId?: string;
    date: string;
    startTime: string;
    notes?: string;
  }) => Promise<unknown>;
}

export function WalkInModal({
  open,
  onClose,
  defaultStylistId = '',
  defaultDate,
  title = 'New Walk-In Booking',
  services,
  staff,
  submitting,
  onCreateWalkIn,
}: WalkInModalProps) {
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);
  const [stylistId, setStylistId] = useState(defaultStylistId);

  useEffect(() => {
    if (open) {
      setStylistId(defaultStylistId);
      setDate(defaultDate || getLocalIsoDate());
      setStartTime(getNextWalkInTimeHHmm());
    }
  }, [open, defaultStylistId, defaultDate]);
  const [date, setDate] = useState(() => getLocalIsoDate());
  const [startTime, setStartTime] = useState(() => getNextWalkInTimeHHmm());
  const [searchQuery, setSearchQuery] = useState('');
  const [errorText, setErrorText] = useState('');

  const activeServices = useMemo(
    () =>
      services.filter(
        (s) => (s.status ? s.status === 'ACTIVE' : s.isActive !== false),
      ),
    [services],
  );

  const filteredServices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return activeServices;
    return activeServices.filter((s) => s.name.toLowerCase().includes(q));
  }, [activeServices, searchQuery]);

  const activeStaff = useMemo(
    () => staff.filter((s) => !s.status || s.status === 'ACTIVE'),
    [staff],
  );

  const selectedSummary = useMemo(() => {
    const picked = activeServices.filter((s) => selectedServiceIds.includes(s.id));
    return {
      count: picked.length,
      totalMins: picked.reduce((sum, s) => sum + Number(s.durationMinutes || 0), 0),
      totalPrice: picked.reduce((sum, s) => sum + Number(s.price || 0), 0),
    };
  }, [activeServices, selectedServiceIds]);

  const toggleService = (id: string) => {
    setSelectedServiceIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const resetAndClose = () => {
    setErrorText('');
    setCustomerPhone('');
    setCustomerName('');
    setSelectedServiceIds([]);
    setStylistId('');
    setSearchQuery('');
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorText('');

    const parsed = walkInSchema.safeParse({
      customerPhone,
      customerName: customerName.trim() || undefined,
      serviceIds: selectedServiceIds,
      stylistId: stylistId || undefined,
      date,
      startTime,
    });

    if (!parsed.success) {
      setErrorText(parsed.error.issues[0]?.message || 'Check walk-in details.');
      return;
    }

    await onCreateWalkIn(parsed.data);
    resetAndClose();
  };

  return (
    <Modal
      open={open}
      onClose={resetAndClose}
      title={title}
      subtitle="Add a counter client directly into your synchronized calendar"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {errorText ? (
          <div
            role="alert"
            className="rounded-xl border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-xs font-semibold text-red-600 dark:text-red-400"
          >
            {errorText}
          </div>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            id="walkin-phone"
            label="Customer Mobile *"
            type="tel"
            inputMode="tel"
            placeholder="e.g. 98*** *****"
            value={customerPhone}
            onChange={(e) => setCustomerPhone(sanitizePhoneInput(e.target.value))}
          />

          <Input
            id="walkin-name"
            label="Customer Name (Optional)"
            type="text"
            placeholder="e.g. Rahul"
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-ink-secondary">
              Stylist
            </label>
            <select
              value={stylistId}
              onChange={(e) => setStylistId(e.target.value)}
              className="h-11 w-full rounded-xl border border-hairline bg-canvas px-3 text-xs font-semibold text-ink outline-none focus:border-brand"
            >
              <option value="">Any Available</option>
              {activeStaff.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-ink-secondary">
              Date *
            </label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="h-11 w-full rounded-xl border border-hairline bg-canvas px-3 text-xs font-semibold text-ink outline-none focus:border-brand"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-ink-secondary">
              Start Time *
            </label>
            <input
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="h-11 w-full rounded-xl border border-hairline bg-canvas px-3 text-xs font-semibold text-ink outline-none focus:border-brand"
            />
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-ink-secondary">
            <span>Select Services *</span>
            {selectedSummary.count > 0 ? (
              <span className="font-bold text-brand-text">
                {selectedSummary.count} picked • {selectedSummary.totalMins}m • ₹
                {selectedSummary.totalPrice}
              </span>
            ) : null}
          </div>

          <div className="mb-2 flex items-center gap-2 rounded-xl border border-hairline bg-canvas px-3">
            <Search size={14} className="text-ink-muted" />
            <input
              type="text"
              placeholder="Search services..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-9 w-full bg-transparent text-xs text-ink outline-none"
            />
          </div>

          <div className="max-h-48 space-y-1.5 overflow-y-auto pr-1">
            {filteredServices.length === 0 ? (
              <p className="py-4 text-center text-xs text-ink-muted">
                No active services found. Add services first.
              </p>
            ) : (
              filteredServices.map((svc) => {
                const active = selectedServiceIds.includes(svc.id);
                return (
                  <button
                    key={svc.id}
                    type="button"
                    onClick={() => toggleService(svc.id)}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition ${
                      active
                        ? 'border-brand bg-tint/50'
                        : 'border-hairline bg-canvas hover:border-brand/50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold text-ink">{svc.name}</div>
                      <div className="text-[11px] text-ink-muted">
                        {svc.durationMinutes} mins • ₹{Number(svc.price)}
                      </div>
                    </div>
                    <span
                      className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                        active
                          ? 'bg-brand text-white'
                          : 'border border-hairline bg-surface text-ink-muted'
                      }`}
                    >
                      {active ? <Check size={14} /> : <Plus size={14} />}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        <Button type="submit" size="lg" loading={submitting} className="w-full">
          Confirm Walk-In Slot
        </Button>
      </form>
    </Modal>
  );
}
