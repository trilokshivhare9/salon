import React from 'react';
import { ArrowRight, ChevronDown, ChevronUp } from 'lucide-react';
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
                'Add services to book'
              ) : (
                <>
                  {count} Service{count > 1 ? 's' : ''} • {formatPrice(totalPrice)}
                  {cartOpen ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
                </>
              )}
            </div>
            <div className={styles.footerSubText}>
              {count > 0
                ? `${formatDuration(totalDuration)} • Pay at salon after visit`
                : 'Pay at salon after visit'}
            </div>
          </button>

          <button
            type="button"
            className={styles.primaryCtaBtn}
            disabled={count === 0}
            onClick={onProceedToStep2}
          >
            Pick Slot <ArrowRight size={16} />
          </button>
        </div>
      </footer>
    );
  }

  return (
    <footer className={styles.stickyFooter}>
      <div className={styles.footerRow}>
        <div>
          <div className={styles.footerMainText}>
            {formatPrice(totalPrice)} • {formatDuration(totalDuration)}
          </div>
          <div className={styles.footerSubText}>
            {selectedStartTime
              ? `Slot: ${formatTime12h(selectedStartTime)} • Pay at salon`
              : 'Pick a time slot above'}
          </div>
        </div>

        <button
          type="button"
          className={styles.primaryCtaBtn}
          disabled={!selectedStartTime || isSubmitting}
          onClick={onConfirmBooking}
        >
          {isSubmitting ? 'Confirming…' : (
            <>
              Confirm Booking <ArrowRight size={16} />
            </>
          )}
        </button>
      </div>
    </footer>
  );
}
