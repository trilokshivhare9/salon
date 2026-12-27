import React, { useMemo } from 'react';
import { Lock, Zap } from 'lucide-react';
import styles from '../styles/booking-flow.module.css';
import {
  buildDateOptions,
  formatDuration,
  formatPrice,
  formatTime12h,
  groupSlotsByPeriod,
  isSlotWithinMinutes,
} from '../utils/booking-helpers';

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

  const periodGroups = useMemo(
    () => groupSlotsByPeriod(availability?.availableSlots || []),
    [availability?.availableSlots],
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
          Edit Services
        </button>
      </div>

      {salon?.allowSpecificStylist !== false ? (
        <section className={styles.sectionBlock}>
          <div className={styles.sectionHeadingRow}>
            <h2 className={styles.sectionHeading}>Choose Specialist</h2>
            <span className={styles.sectionMeta}>{qualifiedStylists.length} available</span>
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
                <Zap size={20} fill="currentColor" />
              </span>
              <span className={styles.specialistName}>Any</span>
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
              const initial = (st.name?.[0] || 'S').toUpperCase();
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
                        alt={st.name}
                        className={styles.salonAvatarImg}
                      />
                    ) : (
                      initial
                    )}
                  </span>
                  <span className={styles.specialistName}>{st.name}</span>
                  <span
                    className={`${styles.specialistRole} ${
                      active ? styles.specialistRoleActive : ''
                    }`}
                  >
                    Specialist
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      ) : null}

      <section className={styles.sectionBlock}>
        <div className={styles.sectionHeadingRow}>
          <h2 className={styles.sectionHeading}>Pick Date</h2>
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

      <section className={styles.sectionBlock}>
        <div className={styles.sectionHeadingRow}>
          <h2 className={styles.sectionHeading}>Pick Time</h2>
          <span className={styles.sectionMeta}>{formatDuration(totalStats.duration)} visit</span>
        </div>

        {availabilityLoading ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className={styles.loadingSkeleton} />
            <div className={styles.loadingSkeleton} />
          </div>
        ) : periodGroups.length === 0 ? (
          <div className={styles.emptyBox}>
            No free slots available on this date
            {selectedStylistId ? ' for this specialist.' : '.'}
            {selectedStylistId ? (
              <div>
                <button
                  type="button"
                  className={styles.emptyResetBtn}
                  onClick={() => onSelectStylist(null)}
                >
                  Check Any Available Specialist
                </button>
              </div>
            ) : null}
          </div>
        ) : (
          periodGroups.map((group) => (
            <div key={group.key} className={styles.periodGroup}>
              <p className={styles.periodLabel}>{group.label}</p>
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
          ))
        )}

        {isUrgentSlot ? (
          <div className={styles.urgentPill}>
            <Zap size={14} />
            <span>
              Walk-in slot (&lt;15 mins): salon will send instant confirmation in WhatsApp.
            </span>
          </div>
        ) : null}
      </section>

      <section className={styles.sectionBlock}>
        <label className={styles.fieldLabel} htmlFor="wf-customer-name">
          Full Name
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
            <Lock size={12} />
            <span>WhatsApp Verified: {maskedPhone}</span>
          </div>
        ) : null}
      </section>
    </main>
  );
}
