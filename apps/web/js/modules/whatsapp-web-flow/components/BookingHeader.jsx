import React from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  MapPin,
  Navigation,
  Phone,
  ShieldCheck,
} from 'lucide-react';
import styles from '../styles/booking-flow.module.css';
import { formatSalonDisplayName } from '../utils/booking-helpers';

function FilledVerifiedBadge({ size = 18 }) {
  return (
    <BadgeCheck
      size={size}
      fill="#16a34a"
      stroke="#ffffff"
      strokeWidth={2.2}
      aria-label="Verified salon"
      className={styles.verifiedBadgeSvg}
    />
  );
}

export function BookingHeader({ salon, step, onBack }) {
  const name = formatSalonDisplayName(salon?.name || 'StyleSlot Salon');
  const initial = (name[0] || 'S').toUpperCase();
  const locationParts = [];
  if (salon?.address) {
    locationParts.push(salon.address.trim());
  }
  if (
    salon?.city &&
    !locationParts.some((p) => p.toLowerCase().includes(salon.city.toLowerCase()))
  ) {
    locationParts.push(salon.city);
  }
  const fullLocationText = locationParts.join(', ');
  const hoursText = salon?.todayHoursText || 'Open Today';

  if (step === 2) {
    return (
      <header className={styles.headerStickyBar}>
        <div className={styles.topBarRow}>
          <div className={styles.topBarLeft}>
            {onBack ? (
              <button
                type="button"
                className={styles.backBtn}
                onClick={onBack}
                aria-label="Back to services"
              >
                <ArrowLeft size={16} />
              </button>
            ) : null}

            <div className={styles.miniAvatar}>
              {salon?.logoUrl ? (
                <img src={salon.logoUrl} alt={name} className={styles.salonAvatarImg} />
              ) : (
                initial
              )}
            </div>

            <div className={styles.miniTitleWrap}>
              <span className={styles.miniSalonName}>{name}</span>
              <FilledVerifiedBadge size={16} />
            </div>
          </div>

          <span className={styles.stepPillBadge} aria-label="Step 2 of 2">
            Step 2 of 2
          </span>
        </div>
      </header>
    );
  }

  return (
    <>
      <header className={styles.headerStickyBar}>
        <div className={styles.topBarRow}>
          <span className={styles.officialBrandTag}>
            <ShieldCheck size={13} className={styles.officialBrandIcon} />
            <span>Official Salon Booking</span>
          </span>
          <span className={styles.stepPillBadge} aria-label="Step 1 of 2">
            Step 1 of 2
          </span>
        </div>
      </header>

      <section className={styles.salonHeroBanner} aria-label="Salon storefront">
        <div className={styles.salonHeroMain}>
          <div className={styles.heroAvatar}>
            {salon?.logoUrl ? (
              <img src={salon.logoUrl} alt={name} className={styles.salonAvatarImg} />
            ) : (
              initial
            )}
          </div>

          <div className={styles.heroInfo}>
            <div className={styles.heroTitleRow}>
              <h1 className={styles.heroSalonName}>{name}</h1>
              <FilledVerifiedBadge size={19} />
            </div>

            <div className={styles.heroStatusLine}>
              <span className={styles.heroOpenDot} aria-hidden="true" />
              <span className={styles.heroHoursText}>{hoursText}</span>
            </div>
          </div>
        </div>

        {(fullLocationText || salon?.directionsUrl || salon?.phone) ? (
          <div className={styles.heroDetailsSection}>
            {fullLocationText ? (
              <div className={styles.heroAddressRow}>
                <MapPin size={13} className={styles.heroAddressIcon} />
                <span className={styles.heroAddressText}>{fullLocationText}</span>
              </div>
            ) : null}

            {(salon?.directionsUrl || salon?.phone) ? (
              <div className={styles.heroActionsRow}>
                {salon?.directionsUrl ? (
                  <a
                    href={salon.directionsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className={`${styles.heroActionPill} ${styles.heroActionDir}`}
                  >
                    <Navigation size={12} />
                    <span>Directions</span>
                  </a>
                ) : null}
                {salon?.phone ? (
                  <a
                    href={`tel:${salon.phone}`}
                    className={`${styles.heroActionPill} ${styles.heroActionCall}`}
                  >
                    <Phone size={11.5} />
                    <span>Call</span>
                  </a>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </section>
    </>
  );
}
