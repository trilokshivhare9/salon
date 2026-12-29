import React from 'react';
import {
  AlertTriangle,
  CalendarCheck,
  CheckCircle2,
  Clock,
  MapPin,
  MessageCircle,
  ShieldAlert,
} from 'lucide-react';
import styles from '../styles/booking-flow.module.css';
import { formatDuration, formatPrice, formatSalonDisplayName } from '../utils/booking-helpers';

export function BookingStatusScreens({ view, session, receipt, errorMessage }) {
  if (view === 'LOADING') {
    return (
      <div className={styles.statusContainer}>
        <div className={styles.statusCard}>
          <div className={styles.loadingSkeleton} style={{ marginBottom: 12 }} />
          <div className={styles.loadingSkeleton} style={{ width: '70%', margin: '0 auto' }} />
        </div>
      </div>
    );
  }

  if (view === 'ERROR') {
    return (
      <div className={styles.statusContainer}>
        <div className={styles.statusCard}>
          <div className={`${styles.statusIconCircle} ${styles.statusWarn}`}>
            <AlertTriangle size={26} />
          </div>
          <h2 className={styles.statusTitle}>Booking Link Unavailable</h2>
          <p className={styles.statusDesc}>
            {errorMessage || 'This booking link has expired or been replaced. Reply "Hi" in WhatsApp for a fresh link.'}
          </p>
        </div>
      </div>
    );
  }

  if (view === 'BLOCKED') {
    return (
      <div className={styles.statusContainer}>
        <div className={styles.statusCard}>
          <div className={`${styles.statusIconCircle} ${styles.statusError}`}>
            <ShieldAlert size={26} />
          </div>
          <h2 className={styles.statusTitle}>Booking Restricted</h2>
          <p className={styles.statusDesc}>
            {session?.blockReason || 'Please contact the salon desk directly to restore booking access.'}
          </p>
        </div>
      </div>
    );
  }

  if (view === 'ACTIVE_BOOKING') {
    const apt = session?.activeAppointment;
    return (
      <div className={styles.statusContainer}>
        <div className={styles.statusCard}>
          <div className={`${styles.statusIconCircle} ${styles.statusSuccess}`}>
            <CalendarCheck size={26} />
          </div>
          <h2 className={styles.statusTitle}>Active Appointment Exists</h2>
          <p className={styles.statusDesc}>
            You already have an upcoming visit at{' '}
            <strong>{formatSalonDisplayName(apt?.salonName)}</strong> on{' '}
            <strong>{apt?.displayDate}</strong> at <strong>{apt?.displayTime}</strong>.
            Manage or reschedule it directly in WhatsApp.
          </p>
        </div>
      </div>
    );
  }

  if (view === 'RECEIPT' && receipt) {
    const isPending = Boolean(receipt.isPendingAcceptance);
    return (
      <div className={styles.statusContainer}>
        <div className={styles.statusCard}>
          <div
            className={`${styles.statusIconCircle} ${
              isPending ? styles.statusWarn : styles.statusSuccess
            }`}
          >
            {isPending ? <Clock size={26} /> : <CheckCircle2 size={28} />}
          </div>
          <h2 className={styles.statusTitle}>
            {isPending ? 'Walk-In Request Sent!' : 'Booking Confirmed!'}
          </h2>
          <p className={styles.statusDesc}>
            {isPending
              ? `Sent to ${formatSalonDisplayName(receipt.salonName)}. You will receive confirmation in WhatsApp momentarily.`
              : `Your visit at ${formatSalonDisplayName(receipt.salonName)} is locked. Confirmation sent to your WhatsApp chat.`}
          </p>
        </div>

        <div className={styles.receiptDetails}>
          <div className={styles.receiptRow}>
            <span className={styles.receiptLabel}>Booking ID</span>
            <span className={styles.receiptVal}>{receipt.appointmentNumber}</span>
          </div>
          <div className={styles.receiptRow}>
            <span className={styles.receiptLabel}>Date & Time</span>
            <span className={styles.receiptVal}>
              {receipt.displayDate} • {receipt.displayTime}
            </span>
          </div>
          <div className={styles.receiptRow}>
            <span className={styles.receiptLabel}>Specialist</span>
            <span className={styles.receiptVal}>{receipt.stylistName}</span>
          </div>
          <div className={styles.receiptRow}>
            <span className={styles.receiptLabel}>Services</span>
            <span className={styles.receiptVal}>
              {(receipt.serviceNames || []).join(', ')}
            </span>
          </div>
          <div className={styles.receiptRow}>
            <span className={styles.receiptLabel}>Duration</span>
            <span className={styles.receiptVal}>
              {formatDuration(receipt.totalDurationMinutes)}
            </span>
          </div>
          <div className={styles.receiptRow}>
            <span className={styles.receiptLabel}>Total (Pay at Salon)</span>
            <span className={styles.receiptVal}>{formatPrice(receipt.totalPrice)}</span>
          </div>
        </div>

        <div className={styles.actionRow}>
          {receipt.directionsUrl ? (
            <a
              href={receipt.directionsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.secondaryBtn}
            >
              <MapPin size={16} /> Directions
            </a>
          ) : null}
          {receipt.whatsappBookingUrl ? (
            <a
              href={receipt.whatsappBookingUrl}
              className={styles.primaryCtaBtn}
              style={{ flex: 1, textDecoration: 'none' }}
            >
              <MessageCircle size={16} /> Back to WhatsApp
            </a>
          ) : null}
        </div>
      </div>
    );
  }

  return null;
}
