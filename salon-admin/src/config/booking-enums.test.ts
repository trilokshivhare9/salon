import { describe, expect, it } from 'vitest';
import {
  AppointmentActionType,
  AppointmentStatus,
  BookingAction,
  BookingSource,
  ClientEtaStatus,
  HAPPY_FLOW_STEPS,
  formatBookingSourceLabel,
  formatCancellationReason,
  formatCancelledByLabel,
  formatClientEtaLabel,
  getStatusMeta,
  hasBookingAction,
  isTerminalAppointmentStatus,
  normalizeAppointmentStatus,
} from '@/config/booking-enums';

describe('booking enums single source of truth', () => {
  it('defines all 10 canonical AppointmentStatus values', () => {
    expect(Object.values(AppointmentStatus)).toHaveLength(10);
    expect(Object.values(AppointmentActionType)).toHaveLength(7);
    expect(Object.values(BookingSource)).toHaveLength(7);
    expect(Object.values(ClientEtaStatus)).toHaveLength(6);
  });

  it('normalizes legacy aliases to canonical AppointmentStatus', () => {
    expect(normalizeAppointmentStatus('IN_SERVICE')).toBe(
      AppointmentStatus.SEATED_IN_CHAIR,
    );
    expect(normalizeAppointmentStatus('arrived')).toBe(AppointmentStatus.CHECKED_IN);
    expect(normalizeAppointmentStatus('DONE')).toBe(AppointmentStatus.COMPLETED);
    expect(normalizeAppointmentStatus('REJECT')).toBe(AppointmentStatus.REJECTED);
  });

  it('maps the 6 happy flow stages cleanly in sequential order', () => {
    expect(HAPPY_FLOW_STEPS.map((s) => s.status)).toEqual([
      AppointmentStatus.BOOKED,
      AppointmentStatus.CONFIRMED,
      AppointmentStatus.ON_THE_WAY,
      AppointmentStatus.CHECKED_IN,
      AppointmentStatus.SEATED_IN_CHAIR,
      AppointmentStatus.COMPLETED,
    ]);

    HAPPY_FLOW_STEPS.forEach((step, idx) => {
      expect(getStatusMeta(step.status).happyStepIndex).toBe(idx);
    });
  });

  it('keeps exception & terminal states out of the 6-step bar with clear conditions', () => {
    for (const s of [
      AppointmentStatus.PENDING_ACCEPTANCE,
      AppointmentStatus.PENDING_RESCHEDULE,
      AppointmentStatus.CANCELLED,
      AppointmentStatus.REJECTED,
    ]) {
      const meta = getStatusMeta(s);
      expect(meta.happyStepIndex).toBe(-1);
      expect(meta.conditionSummary.length).toBeGreaterThan(10);
    }

    expect(isTerminalAppointmentStatus(AppointmentStatus.COMPLETED)).toBe(true);
    expect(isTerminalAppointmentStatus(AppointmentStatus.CANCELLED)).toBe(true);
    expect(isTerminalAppointmentStatus(AppointmentStatus.ON_THE_WAY)).toBe(false);
  });

  it('enforces allowed actions per status', () => {
    expect(hasBookingAction(AppointmentStatus.BOOKED, BookingAction.SKIP_CUTOFF)).toBe(
      true,
    );
    expect(
      hasBookingAction(AppointmentStatus.SEATED_IN_CHAIR, BookingAction.COMPLETE_VISIT),
    ).toBe(true);
    expect(hasBookingAction(AppointmentStatus.COMPLETED, BookingAction.CANCEL)).toBe(
      false,
    );
    expect(formatBookingSourceLabel(BookingSource.WALK_IN)).toBe('Walk-In');
    expect(formatClientEtaLabel(ClientEtaStatus.RUNNING_LATE_10M)).toBe(
      'Running 10m late',
    );
    expect(formatCancellationReason('CANCELLED_BY_CLIENT_BEFORE_ACCEPTANCE')).toBe(
      'Client cancelled request before confirmation',
    );
    expect(formatCancellationReason('GHOSTED_2H_REMINDER')).toBe(
      'Auto-cancelled after missed 2-hour confirmation',
    );
    expect(formatCancellationReason('SOME_CUSTOM_FLAG')).toBe('Some custom flag');
    expect(formatCancelledByLabel('USER')).toBe('Client');
    expect(formatCancelledByLabel('SYSTEM')).toBe('Auto-System');
    expect(formatCancelledByLabel('SALON')).toBe('Salon Desk');
  });
});
