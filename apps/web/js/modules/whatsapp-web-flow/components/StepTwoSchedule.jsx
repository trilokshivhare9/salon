import React, { useMemo } from 'react';
import {
  CalendarCheck,
  Check,
  CheckCircle2,
  CloudSun,
  Lock,
  Moon,
  Sun,
  UserCheck,
  Zap,
} from 'lucide-react';
import styles from '../styles/booking-flow.module.css';
import {
  buildDateOptions,
  computeEndTime12h,
  formatDuration,
  formatFirstName,
  formatPrice,
  formatTime12h,
  groupSlotsByPeriod,
  isSlotWithinMinutes,
  splitQuickAndStandardSlots,
} from '../utils/booking-helpers';

const PERIOD_ICONS = {
  sun: Sun,
  'cloud-sun': CloudSun,
  moon: Moon,
};

const PERIOD_BADGE_CLASSES = {
  morning: styles.periodBadgeMorning,
  afternoon: styles.periodBadgeAfternoon,
  evening: styles.periodBadgeEvening,
};

export function StepTwoSchedule({
  salon,
  maskedPhone,
  selectedServices,
  selectedStylistId,
  onSelectStylist,
  selectedDate,
  onSelectDate,
  selectedStartTime,
  onSelectTime,
  availability,
  availabilityLoading,
  customerName,
  onCustomerNameChange,
  nameError,
  notice,
  onEditServices,
}) {
  const tz = salon?.timezone || 'Asia/Kolkata';

  const totalStats = useMemo(() => {
    const count = selectedServices.length;
    const duration = selectedServices.reduce((acc, s) => acc + (Number(s.durationMinutes) || 30), 0);
    const price = selectedServices.reduce((acc, s) => acc + (Number(s.price) || 0), 0);
    const names = selectedServices.map((s) => s.name).join(', ');
    return { count, duration, price, names };
  }, [selectedServices]);

  const qualifiedStylists = useMemo(() => {
    if (Array.isArray(availability?.qualifiedStylists)) {
      return availability.qualifiedStylists;
    }
    const selectedIds = selectedServices.map((s) => s.id);
    return (salon?.stylists || []).filter((st) => {
      const owned = new Set(st.serviceIds || []);
      return selectedIds.every((id) => owned.has(id));
    });
  }, [availability?.qualifiedStylists, salon?.stylists, selectedServices]);

  const dateOptions = useMemo(
    () => buildDateOptions(tz, salon?.maxAdvanceDays || 3),
    [tz, salon?.maxAdvanceDays],
  );

  const selectedDateOption = useMemo(
    () => dateOptions.find((d) => d.iso === selectedDate) || null,
    [dateOptions, selectedDate],
  );

  const selectedStylistLabel = useMemo(() => {
    if (!selectedStylistId) return 'Any Free (Fastest)';
    const matched = qualifiedStylists.find((st) => st.id === selectedStylistId);
    return matched ? formatFirstName(matched.name) : 'Selected Stylist';
  }, [selectedStylistId, qualifiedStylists]);

  const endTimeLabel = useMemo(
    () => (selectedStartTime ? computeEndTime12h(selectedStartTime, totalStats.duration) : ''),
    [selectedStartTime, totalStats.duration],
  );

  const { quickSlots, standardSlots } = useMemo(
    () => splitQuickAndStandardSlots(availability?.availableSlots || [], selectedDate, tz, 15),
    [availability?.availableSlots, selectedDate, tz],
  );

  const periodGroups = useMemo(
    () => groupSlotsByPeriod(standardSlots),
    [standardSlots],
  );

  const isUrgentSlot = useMemo(
    () => isSlotWithinMinutes(selectedDate, selectedStartTime, tz, 15),
    [selectedDate, selectedStartTime, tz],
  );

  return (
    <main className={styles.mainBody}>
      {notice ? (
        <div
          className={`${styles.noticeBanner} ${
            notice.tone === 'error'
              ? styles.noticeError
              : notice.tone === 'warn'
                ? styles.noticeWarn
                : styles.noticeInfo
          }`}
          style={{ margin: 0 }}
        >
          <span>{notice.text}</span>
        </div>
      ) : null}

      <div className={styles.summaryCard}>
        <div className={styles.summaryLeft}>
          <p className={styles.summaryStats}>
            {totalStats.count} Service{totalStats.count > 1 ? 's' : ''} •{' '}
            {formatDuration(totalStats.duration)} • {formatPrice(totalStats.price)}
          </p>
          <p className={styles.summaryNames}>{totalStats.names}</p>
        </div>
        <button type="button" className={styles.editLinkBtn} onClick={onEditServices}>
          Change
        </button>
      </div>

      {salon?.allowSpecificStylist !== false ? (
        <section className={styles.sectionBlock}>
          <div className={styles.sectionHeadingRow}>
            <h2 className={styles.sectionHeading}>
              <UserCheck size={14} className={styles.sectionHeadingIcon} />
              <span>1. Choose Stylist</span>
            </h2>
            <span className={styles.sectionCountBadge}>
              {qualifiedStylists.length} available
            </span>
          </div>

          <div className={styles.specialistRow}>
            <button
              type="button"
              className={styles.specialistItem}
              onClick={() => onSelectStylist(null)}
            >
              <span
                className={`${styles.specialistAvatar} ${styles.specialistAvatarAny} ${
                  !selectedStylistId ? styles.specialistAvatarAnySelected : ''
                }`}
              >
                <Zap size={17} fill="currentColor" />
                {!selectedStylistId ? (
                  <span className={styles.avatarCheckBadge} aria-hidden="true">
                    <Check size={9} strokeWidth={3} />
                  </span>
                ) : null}
              </span>
              <span className={styles.specialistName}>Any Free</span>
              <span
                className={`${styles.specialistRole} ${
                  !selectedStylistId ? styles.specialistRoleActive : ''
                }`}
              >
                Fastest
              </span>
            </button>

            {qualifiedStylists.map((st) => {
              const active = selectedStylistId === st.id;
              const firstName = formatFirstName(st.name);
              const initial = (firstName[0] || 'S').toUpperCase();
              return (
                <button
                  key={st.id}
                  type="button"
                  className={styles.specialistItem}
                  onClick={() => onSelectStylist(st.id)}
                >
                  <span
                    className={`${styles.specialistAvatar} ${
                      active ? styles.specialistAvatarSelected : ''
                    }`}
                  >
                    {st.profileImageUrl ? (
                      <img
                        src={st.profileImageUrl}
                        alt={firstName}
                        className={styles.salonAvatarImg}
                      />
                    ) : (
                      initial
                    )}
                    {active ? (
                      <span className={styles.avatarCheckBadge} aria-hidden="true">
                        <Check size={9} strokeWidth={3} />
                      </span>
                    ) : null}
                  </span>
                  <span className={styles.specialistName}>{firstName}</span>
                  <span
                    className={`${styles.specialistRole} ${
                      active ? styles.specialistRoleActive : ''
                    }`}
                  >
                    {active ? 'Selected' : 'Stylist'}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      ) : null}

      <section className={styles.sectionBlock}>
        <div className={styles.sectionHeadingRow}>
          <h2 className={styles.sectionHeading}>
            <span>{salon?.allowSpecificStylist !== false ? '2. Pick Date' : '1. Pick Date'}</span>
          </h2>
          <span className={styles.sectionMeta}>{formatDuration(totalStats.duration)} visit</span>
        </div>

        <div className={dateOptions.length <= 3 ? styles.dateGrid : styles.dateScrollRow}>
          {dateOptions.map((d) => {
            const active = selectedDate === d.iso;
            return (
              <button
                key={d.iso}
                type="button"
                className={`${styles.dateCard} ${active ? styles.dateCardSelected : ''}`}
                onClick={() => onSelectDate(d.iso)}
              >
                <span className={styles.dateDayLabel}>{d.dayLabel}</span>
                <span className={styles.dateNumLabel}>{d.dateLabel}</span>
              </button>
            );
          })}
        </div>
      </section>

      {availabilityLoading ? (
        <section className={styles.sectionBlock}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className={styles.loadingSkeleton} />
            <div className={styles.loadingSkeleton} />
          </div>
        </section>
      ) : quickSlots.length === 0 && periodGroups.length === 0 ? (
        <div className={styles.emptyBox}>
          No free slots available on this date
          {selectedStylistId ? ' for this stylist.' : '.'}
          {selectedStylistId ? (
            <div>
              <button
                type="button"
                className={styles.emptyResetBtn}
                onClick={() => onSelectStylist(null)}
              >
                Show All Stylists
              </button>
            </div>
          ) : null}
        </div>
      ) : (
        <>
          {/* Separate Express Quick Booking Slots (starting within <= 15m) */}
          {quickSlots.length > 0 ? (
            <section className={styles.quickSectionBlock} aria-label="Quick walk-in slots">
              <div className={styles.quickHeaderRow}>
                <span className={styles.quickTitleBadge}>
                  <Zap size={12.5} fill="currentColor" />
                  <span>Quick Walk-In Slots</span>
                </span>
                <span className={styles.quickCountBadge}>
                  {quickSlots.length} ready now
                </span>
              </div>
              <p className={styles.quickHelperText}>
                Starts within 15 mins • Salon confirms within 5 mins on WhatsApp
              </p>

              <div className={styles.slotGrid}>
                {quickSlots.map((slot) => {
                  const active = selectedStartTime === slot.startTime;
                  return (
                    <button
                      key={slot.startTime}
                      type="button"
                      className={`${styles.quickSlotBtn} ${
                        active ? styles.quickSlotBtnSelected : ''
                      }`}
                      onClick={() => onSelectTime(slot.startTime)}
                    >
                      <span className={styles.slotTimeMain}>{formatTime12h(slot.startTime)}</span>
                      <span className={styles.quickSlotSub}>In {slot.minsLeft}m</span>
                    </button>
                  );
                })}
              </div>
            </section>
          ) : null}

          {/* Normal Advance / Scheduled Slots */}
          {periodGroups.length > 0 ? (
            <section className={styles.sectionBlock} aria-label="Scheduled booking slots">
              <div className={styles.sectionHeadingRow}>
                <h2 className={styles.sectionHeading}>
                  <CalendarCheck size={14} className={styles.sectionHeadingIcon} />
                  <span>
                    {salon?.allowSpecificStylist !== false ? '3. Pick Time' : '2. Pick Time'}
                  </span>
                </h2>
                <span className={styles.standardBadge}>
                  {standardSlots.length} regular slot{standardSlots.length === 1 ? '' : 's'}
                </span>
              </div>

              {periodGroups.map((group) => {
                const IconComp = PERIOD_ICONS[group.icon] || Sun;
                const badgeClass = PERIOD_BADGE_CLASSES[group.key] || styles.periodBadgeMorning;
                return (
                  <div key={group.key} className={styles.periodGroup}>
                    <div className={styles.periodLabelRow}>
                      <span className={`${styles.periodBadge} ${badgeClass}`}>
                        <IconComp size={11.5} />
                        <span>{group.label}</span>
                      </span>
                    </div>
                    <div className={styles.slotGrid}>
                      {group.items.map((slot) => {
                        const active = selectedStartTime === slot.startTime;
                        return (
                          <button
                            key={slot.startTime}
                            type="button"
                            className={`${styles.slotBtn} ${active ? styles.slotBtnSelected : ''}`}
                            onClick={() => onSelectTime(slot.startTime)}
                          >
                            {formatTime12h(slot.startTime)}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </section>
          ) : null}
        </>
      )}

      {isUrgentSlot ? (
        <div className={styles.urgentPill}>
          <Zap size={13.5} />
          <span>
            Quick Walk-In selected: the salon desk will confirm within 5 minutes in WhatsApp.
          </span>
        </div>
      ) : null}

      <section className={styles.sectionBlock}>
        <label className={styles.fieldLabel} htmlFor="wf-customer-name">
          Your Name (for the salon desk)
        </label>
        <input
          id="wf-customer-name"
          type="text"
          className={`${styles.textInput} ${nameError ? styles.textInputError : ''}`}
          placeholder="Enter your name"
          value={customerName}
          onChange={(e) => onCustomerNameChange(e.target.value)}
        />
        {nameError ? <p className={styles.fieldError}>{nameError}</p> : null}
        {maskedPhone ? (
          <div className={styles.verifiedFooterRow}>
            <Lock size={11} className={styles.verifiedFooterIcon} />
            <span>WhatsApp verified booking: {maskedPhone}</span>
          </div>
        ) : null}
      </section>

      {/* Order/Bill-Style Booking Summary Card */}
      <section className={styles.billCard} aria-label="Booking summary">
        <div className={styles.billHeader}>
          <span className={styles.billTitle}>Bill Summary</span>
          <span className={styles.billPayBadge}>
            <CheckCircle2 size={10.5} />
            Pay at Salon
          </span>
        </div>

        <div className={styles.billItems}>
          {selectedServices.map((svc) => (
            <div key={svc.id} className={styles.billItemRow}>
              <span className={styles.billItemName}>
                {svc.name}
                <span className={styles.billItemDur}>
                  {' '}
                  • {formatDuration(svc.durationMinutes)}
                </span>
              </span>
              <span className={styles.billItemPrice}>{formatPrice(svc.price)}</span>
            </div>
          ))}
        </div>

        <div className={styles.billMetaList}>
          <div className={styles.billMetaRow}>
            <span className={styles.billMetaLabel}>Stylist</span>
            <span className={styles.billMetaVal}>{selectedStylistLabel}</span>
          </div>
          <div className={styles.billMetaRow}>
            <span className={styles.billMetaLabel}>Slot</span>
            <span
              className={`${styles.billMetaVal} ${
                !selectedStartTime ? styles.reviewValuePending : ''
              }`}
            >
              {selectedDateOption
                ? `${selectedDateOption.dayLabel}, ${selectedDateOption.dateLabel}`
                : selectedDate || 'Today'}
              {selectedStartTime
                ? ` • ${formatTime12h(selectedStartTime)}${endTimeLabel ? ` – ${endTimeLabel}` : ''}`
                : ' • Pick a time above'}
            </span>
          </div>
          <div className={styles.billMetaRow}>
            <span className={styles.billMetaLabel}>Total Duration</span>
            <span className={styles.billMetaVal}>{formatDuration(totalStats.duration)}</span>
          </div>
        </div>

        <div className={styles.billTotalRow}>
          <div>
            <p className={styles.billTotalLabel}>To Pay at Salon</p>
            <p className={styles.billTotalHint}>Pay after your visit</p>
          </div>
          <span className={styles.billTotalVal}>{formatPrice(totalStats.price)}</span>
        </div>
      </section>
    </main>
  );
}
