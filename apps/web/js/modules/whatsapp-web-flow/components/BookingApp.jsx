import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { WhatsAppWebFlowApi } from '../whatsapp-web-flow-api';
import styles from '../styles/booking-flow.module.css';
import {
  buildDateOptions,
  isServiceAllowedForAudience,
  isSlotWithinMinutes,
  MAX_SELECTED_SERVICES,
  resolveAvailableGenders,
} from '../utils/booking-helpers';
import { BookingHeader } from './BookingHeader';
import { StepOneServices } from './StepOneServices';
import { StepTwoSchedule } from './StepTwoSchedule';
import { StickyFooterBar } from './StickyFooterBar';
import { BookingStatusScreens } from './BookingStatusScreens';

export function BookingApp({ token, salonSlug = null }) {
  const availabilitySeqRef = useRef(0);

  const [view, setView] = useState('LOADING');
  const [session, setSession] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [notice, setNotice] = useState(null);

  const [availableGenders, setAvailableGenders] = useState([]);
  const [selectedGender, setSelectedGender] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategoryId, setActiveCategoryId] = useState('ALL');
  const [selectedServiceIds, setSelectedServiceIds] = useState([]);
  const [expandedDescIds, setExpandedDescIds] = useState(() => new Set());
  const [cartOpen, setCartOpen] = useState(false);

  const [selectedStylistId, setSelectedStylistId] = useState(null);
  const [selectedDate, setSelectedDate] = useState(null);
  const [selectedStartTime, setSelectedStartTime] = useState(null);
  const [customerName, setCustomerName] = useState('');
  const [nameError, setNameError] = useState('');
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const [availability, setAvailability] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadSession() {
      if (!token) {
        setView('ERROR');
        setErrorMessage('Booking link is missing or incomplete. Please request a new link in WhatsApp.');
        return;
      }

      setView('LOADING');
      try {
        const data = await WhatsAppWebFlowApi.getSession(token, salonSlug);
        if (cancelled) return;
        setSession(data);

        if (data.status === 'CONSUMED' && data.receipt) {
          setReceipt(data.receipt);
          setView('RECEIPT');
          return;
        }
        if (data.status === 'BLOCKED') {
          setView('BLOCKED');
          return;
        }
        if (data.status === 'ACTIVE_BOOKING_EXISTS') {
          setView('ACTIVE_BOOKING');
          return;
        }

        const genders = resolveAvailableGenders(data.salon);
        setAvailableGenders(genders);
        setCustomerName(data.customerName || '');

        if (genders.length === 1) {
          setSelectedGender(genders[0]);
        } else if (data.savedGender && genders.includes(data.savedGender)) {
          setSelectedGender(data.savedGender);
        } else {
          setSelectedGender(genders[0] || null);
        }

        const dates = buildDateOptions(data.salon?.timezone, data.salon?.maxAdvanceDays || 3);
        setSelectedDate(dates[0]?.iso || null);
        setView('STEP1');
      } catch (err) {
        if (cancelled) return;
        setView('ERROR');
        setErrorMessage(
          err?.message || 'This booking link has expired or been replaced. Reply "Hi" in WhatsApp for a fresh link.',
        );
      }
    }

    loadSession();
    return () => {
      cancelled = true;
    };
  }, [token, salonSlug]);

  const selectedServices = useMemo(() => {
    const all = session?.salon?.services || [];
    const byId = new Map(all.map((s) => [s.id, s]));
    return selectedServiceIds.map((id) => byId.get(id)).filter(Boolean);
  }, [session?.salon?.services, selectedServiceIds]);

  const fetchAvailability = useCallback(
    async (svcIds, date, stylistId) => {
      if (!svcIds.length || !date) return;
      const reqId = ++availabilitySeqRef.current;
      setAvailabilityLoading(true);
      try {
        const res = await WhatsAppWebFlowApi.getAvailability(
          token,
          svcIds,
          date,
          stylistId,
          salonSlug,
        );
        if (reqId !== availabilitySeqRef.current) return;
        setAvailability(res);
      } catch (err) {
        if (reqId !== availabilitySeqRef.current) return;
        setAvailability({ availableSlots: [], qualifiedStylists: [] });
        setNotice({ tone: 'error', text: err?.message || 'Failed to load slots.' });
      } finally {
        if (reqId === availabilitySeqRef.current) {
          setAvailabilityLoading(false);
        }
      }
    },
    [token, salonSlug],
  );

  useEffect(() => {
    if (view === 'STEP2' && selectedServiceIds.length > 0 && selectedDate) {
      fetchAvailability(selectedServiceIds, selectedDate, selectedStylistId);
    }
  }, [view, selectedServiceIds, selectedDate, selectedStylistId, fetchAvailability]);

  const handleSelectGender = (nextGender) => {
    if (nextGender === selectedGender) return;
    const allById = new Map((session?.salon?.services || []).map((s) => [s.id, s]));
    const kept = [];
    let droppedCount = 0;

    for (const id of selectedServiceIds) {
      const svc = allById.get(id);
      if (svc && isServiceAllowedForAudience(svc.targetGender || 'UNISEX', nextGender)) {
        kept.push(id);
      } else {
        droppedCount += 1;
      }
    }

    setSelectedGender(nextGender);
    setSelectedServiceIds(kept);
    setActiveCategoryId('ALL');
    setSearchQuery('');
    if (droppedCount > 0) {
      setNotice({
        tone: 'warn',
        text: `Removed ${droppedCount} service${droppedCount > 1 ? 's' : ''} not available for ${nextGender.toLowerCase()}.`,
      });
    } else {
      setNotice(null);
    }
  };

  const handleToggleService = (svcId) => {
    setSelectedServiceIds((prev) => {
      if (prev.includes(svcId)) {
        const next = prev.filter((id) => id !== svcId);
        if (next.length === 0) setCartOpen(false);
        return next;
      }
      if (prev.length >= MAX_SELECTED_SERVICES) {
        setNotice({
          tone: 'warn',
          text: `You can combine up to ${MAX_SELECTED_SERVICES} services per booking.`,
        });
        return prev;
      }
      setNotice(null);
      return [...prev, svcId];
    });
  };

  const handleToggleExpandDesc = (svcId) => {
    setExpandedDescIds((prev) => {
      const next = new Set(prev);
      if (next.has(svcId)) next.delete(svcId);
      else next.add(svcId);
      return next;
    });
  };

  const handleProceedToStep2 = () => {
    if (selectedServiceIds.length === 0) return;
    setNotice(null);
    setCartOpen(false);
    setSelectedStartTime(null);
    setView('STEP2');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleConfirmBooking = async () => {
    if (isSubmitting || !selectedStartTime || !selectedDate) return;
    const trimmedName = customerName.trim();
    if (trimmedName.length < 2) {
      setNameError('Please enter your name (at least 2 characters).');
      return;
    }

    setNameError('');
    setNotice(null);
    setIsSubmitting(true);

    try {
      const res = await WhatsAppWebFlowApi.confirmBooking({
        token,
        salonSlug: salonSlug || undefined,
        serviceIds: selectedServiceIds,
        stylistId: selectedStylistId || undefined,
        date: selectedDate,
        startTime: selectedStartTime,
        customerName: trimmedName,
        gender: selectedGender || undefined,
      });
      setReceipt(res);
      setView('RECEIPT');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setNotice({
        tone: 'error',
        text: err?.message || 'Could not confirm booking. Please pick another time slot.',
      });
      setIsSubmitting(false);
      if (err?.status === 409) {
        setSelectedStartTime(null);
        fetchAvailability(selectedServiceIds, selectedDate, selectedStylistId);
      }
    }
  };

  const isBookingStep = view === 'STEP1' || view === 'STEP2';
  const isQuickSlotSelected = useMemo(
    () =>
      isSlotWithinMinutes(
        selectedDate,
        selectedStartTime,
        session?.salon?.timezone || 'Asia/Kolkata',
        15,
      ),
    [selectedDate, selectedStartTime, session?.salon?.timezone],
  );

  return (
    <div className={styles.wfViewport}>
      <div className={styles.wfShell}>
        {isBookingStep ? (
          <>
            <BookingHeader
              salon={session?.salon}
              step={view === 'STEP1' ? 1 : 2}
              onBack={view === 'STEP2' ? () => setView('STEP1') : undefined}
            />

            {view === 'STEP1' ? (
              <StepOneServices
                salon={session?.salon}
                availableGenders={availableGenders}
                selectedGender={selectedGender}
                onSelectGender={handleSelectGender}
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                activeCategoryId={activeCategoryId}
                onSelectCategory={setActiveCategoryId}
                selectedServiceIds={selectedServiceIds}
                onToggleService={handleToggleService}
                expandedDescIds={expandedDescIds}
                onToggleExpandDesc={handleToggleExpandDesc}
                notice={notice}
                onDismissNotice={() => setNotice(null)}
              />
            ) : (
              <StepTwoSchedule
                salon={session?.salon}
                maskedPhone={session?.maskedPhone}
                selectedServices={selectedServices}
                selectedStylistId={selectedStylistId}
                onSelectStylist={(id) => {
                  setSelectedStylistId(id);
                  setSelectedStartTime(null);
                }}
                selectedDate={selectedDate}
                onSelectDate={(iso) => {
                  setSelectedDate(iso);
                  setSelectedStartTime(null);
                }}
                selectedStartTime={selectedStartTime}
                onSelectTime={setSelectedStartTime}
                availability={availability}
                availabilityLoading={availabilityLoading}
                customerName={customerName}
                onCustomerNameChange={(val) => {
                  setCustomerName(val);
                  if (nameError) setNameError('');
                }}
                nameError={nameError}
                notice={notice}
                onEditServices={() => setView('STEP1')}
              />
            )}

            <StickyFooterBar
              step={view === 'STEP1' ? 1 : 2}
              selectedServices={selectedServices}
              cartOpen={cartOpen}
              onToggleCart={() => setCartOpen((v) => !v)}
              onRemoveService={handleToggleService}
              onProceedToStep2={handleProceedToStep2}
              selectedStartTime={selectedStartTime}
              isQuickSlotSelected={isQuickSlotSelected}
              isSubmitting={isSubmitting}
              onConfirmBooking={handleConfirmBooking}
            />
          </>
        ) : (
          <BookingStatusScreens
            view={view}
            session={session}
            receipt={receipt}
            errorMessage={errorMessage}
          />
        )}
      </div>
    </div>
  );
}
