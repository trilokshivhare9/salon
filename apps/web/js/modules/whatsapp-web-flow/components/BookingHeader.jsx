import React from 'react';
import { ArrowLeft, BadgeCheck } from 'lucide-react';
import styles from '../styles/booking-flow.module.css';

export function BookingHeader({ salon, step, onBack }) {
  const name = salon?.name || 'StyleSlot Salon';
  const initial = (name[0] || 'S').toUpperCase();
  const subParts = [salon?.city, salon?.todayHoursText].filter(Boolean);
  const subtitle = subParts.join(' • ') || 'Instant WhatsApp Booking';

  return (
    <header className={styles.header}>
      <div className={styles.headerRow}>
        <div className={styles.headerLeft}>
          {step === 2 && onBack ? (
            <button
              type="button"
              className={styles.backBtn}
              onClick={onBack}
              aria-label="Back to services"
            >
              <ArrowLeft size={18} />
            </button>
          ) : null}

          <div className={styles.salonAvatar}>
            {salon?.logoUrl ? (
              <img src={salon.logoUrl} alt={name} className={styles.salonAvatarImg} />
            ) : (
              initial
            )}
          </div>

          <div className={styles.salonTitleGroup}>
            <div className={styles.salonTitleLine}>
              <h1 className={styles.salonName}>{name}</h1>
              <BadgeCheck size={16} className={styles.verifiedIcon} aria-label="Verified salon" />
            </div>
            <p className={styles.salonSub}>{subtitle}</p>
          </div>
        </div>

        <span
          className={`${styles.stepPill} ${step === 2 ? styles.stepPillActive : ''}`}
        >
          Step {step} of 2
        </span>
      </div>
    </header>
  );
}
