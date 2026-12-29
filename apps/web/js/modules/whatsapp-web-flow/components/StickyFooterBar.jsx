import React from 'react';
import { ArrowRight, ChevronDown, ChevronUp, Zap } from 'lucide-react';
import styles from '../styles/booking-flow.module.css';
import { formatDuration, formatPrice, formatTime12h } from '../utils/booking-helpers';

export function StickyFooterBar({
  step,
  selectedServices,
  cartOpen,
  onToggleCart,
  onRemoveService,
  onProceedToStep2,
  selectedStartTime,
  isQuickSlotSelected = false,
  isSubmitting,
  onConfirmBooking,
}) {
  const count = selectedServices.length;
  const totalDuration = selectedServices.reduce((acc, s) => acc + (Number(s.durationMinutes) || 30), 0);
  const totalPrice = selectedServices.reduce((acc, s) => acc + (Number(s.price) || 0), 0);

  if (step === 1) {
    return (
      <footer className={styles.stickyFooter}>
        {cartOpen && count > 0 ? (
          <div className={styles.cartDrawer}>
            {selectedServices.map((svc) => (
              <div key={svc.id} className={styles.cartItem}>
                <span>
                  {svc.name} ({formatDuration(svc.durationMinutes)})
                </span>
                <button
                  type="button"
                  className={styles.cartRemoveBtn}
                  onClick={() => onRemoveService(svc.id)}
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        ) : null}

        <div className={styles.footerRow}>
          <button
            type="button"
            className={styles.footerSummaryBtn}
            onClick={count > 0 ? onToggleCart : undefined}
            disabled={count === 0}
          >
            <div className={styles.footerMainText}>
              {count === 0 ? (
                'Select services above'
              ) : (
                <>
                  {count} Selected • {formatPrice(totalPrice)}
                  {cartOpen ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
                </>
              )}
            </div>
            <div className={styles.footerSubText}>
              {count > 0
                ? `${formatDuration(totalDuration)} total • Pay at salon`
                : 'No online payment needed'}
            </div>
          </button>

          <button
            type="button"
            className={styles.primaryCtaBtn}
            disabled={count === 0}
            onClick={onProceedToStep2}
          >
            Pick Slot <ArrowRight size={15} />
          </button>
        </div>
      </footer>
    );
  }

  return (
    <footer className={styles.stickyFooter}>
      <div className={styles.footerRow}>
        <div style={{ minWidth: 0 }}>
          <div className={styles.footerMainText}>
            {formatPrice(totalPrice)} • {formatDuration(totalDuration)}
          </div>
          <div className={styles.footerSubText}>
            {selectedStartTime ? (
              isQuickSlotSelected ? (
                <span className={styles.footerQuickText}>
                  <Zap size={10.5} /> {formatTime12h(selectedStartTime)} • Quick (~5m reply)
                </span>
              ) : (
                `Slot: ${formatTime12h(selectedStartTime)} • Pay at salon`
              )
            ) : (
              'Tap a time slot above'
            )}
          </div>
        </div>

        <button
          type="button"
          className={`${styles.primaryCtaBtn} ${
            selectedStartTime && isQuickSlotSelected ? styles.quickCtaBtn : ''
          }`}
          disabled={!selectedStartTime || isSubmitting}
          onClick={onConfirmBooking}
        >
          {isSubmitting ? 'Booking…' : isQuickSlotSelected ? (
            <>
              Quick Book <ArrowRight size={15} />
            </>
          ) : (
            <>
              Confirm Booking <ArrowRight size={15} />
            </>
          )}
        </button>
      </div>
    </footer>
  );
}
