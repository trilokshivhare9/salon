import {
  Injectable,
  Logger,
  BadRequestException,
  ConflictException,
  NotFoundException,
  Inject,
  forwardRef,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../../../../database/prisma.service';
import { AvailabilityService } from '../../availability/availability.service';
import { CancellationService } from '../cancellation/cancellation.service';
import { WhatsAppService } from '../../../channels/whatsapp/whatsapp.service';
import { WhatsAppTemplateService } from '../../../channels/whatsapp/services/whatsapp-template.service';
import { UpdateAppointmentStatusDto } from '../dto/create-appointment.dto';
import {
  AppointmentStatus,
  BookingSource,
  ClientEtaStatus,
  CancelledBy,
  StylistStatus,
} from '@prisma/client';
import { DateTime } from 'luxon';
import { TimeUtility } from '../../../../common/utils/time.utility';
import {
  AppointmentActionType,
  BOOKING_POLICY,
} from '../../../../common/constants/booking-policy.constants';
import {
  appointmentInclude,
  formatAppointment,
  VALID_STATUS_TRANSITIONS,
} from '../utils/appointment-helpers';

import { AppointmentModifierService } from '../modifier/appointment-modifier.service';
import { QuickBookingService } from '../../quick-booking/quick-booking.service';

export interface ApplyStatusChangeDto {
  status: AppointmentStatus;
  notes?: string;
  reason?: string;
  reasonCategory?: string;
  cancellationReason?: string;
  cancelledAt?: Date;
  cancelledBy?: CancelledBy;
  penaltyApplied?: boolean;
  proposedStartAt?: Date | null;
  proposedEndAt?: Date | null;
  proposedStylistId?: string | null;
  proposedByAdminId?: string | null;
  expiresAt?: Date | null;
  appointmentDate?: Date;
  startAt?: Date;
  endAt?: Date;
  stylistId?: string;
  reminder2hSentAt?: Date | null;
  reminder10mSentAt?: Date | null;
  clientEtaStatus?: ClientEtaStatus | null;
  adminId?: string;
  skipTransitionValidation?: boolean;
  existingAppointment?: any;
  tx?: any;
}

@Injectable()
export class AppointmentStatusService {
  private readonly logger = new Logger(AppointmentStatusService.name);

  constructor(
    private prisma: PrismaService,
    @Inject(forwardRef(() => AppointmentModifierService))
    private modifierService: AppointmentModifierService,
    @Inject(forwardRef(() => CancellationService))
    @Optional() private cancellationService?: CancellationService,
    @Inject(forwardRef(() => QuickBookingService))
    @Optional() private quickBookingService?: QuickBookingService,
    @Inject(forwardRef(() => WhatsAppService))
    @Optional() private whatsappService?: WhatsAppService,
    @Inject(forwardRef(() => WhatsAppTemplateService))
    @Optional() private templates?: WhatsAppTemplateService,
    @Optional() private availabilityService?: AvailabilityService,
  ) {}

  /**
   * Helper: fetches appointment by salon and ID with complete relations
   */
  private async getAppointment(salonId: string, appointmentId: string) {
    return this.modifierService.getAppointment(salonId, appointmentId);
  }

  /**
   * Delegates alarm synchronization to AppointmentModifierService
   */
  async syncAppointmentAlarm(
    appointmentId: string,
  ): Promise<{ nextActionAt: Date | null; nextActionType: AppointmentActionType }> {
    return this.modifierService.syncAlarm(appointmentId);
  }

  /**
   * Delegates appointment mutation to AppointmentModifierService (the sole Appointment table writer)
   */
  async applyStatusChange(
    salonId: string,
    appointmentId: string,
    data: ApplyStatusChangeDto,
  ) {
    return this.modifierService.modifyStatus(salonId, appointmentId, data);
  }

  /**
   * Master Status Transition Handler:
   * 1. Validates status transition against VALID_STATUS_TRANSITIONS
   * 2. Delegates to cancellationService if CANCELLED (which invokes applyStatusChange)
   * 3. Calls applyStatusChange for atomic DB and Redis synchronization
   * 4. Dispatches customer WhatsApp alerts (Quick booking accept/reject, emergency cancel apology, checked in, completed receipt)
   */
  async updateAppointmentStatus(
    salonId: string,
    appointmentId: string,
    dto: UpdateAppointmentStatusDto,
    adminId?: string,
    appointmentsService?: any,
  ) {
    const appointment = appointmentsService
      ? await appointmentsService.getAppointmentById(salonId, appointmentId)
      : await this.getAppointment(salonId, appointmentId);

    // 1. Centralized Quick Booking Delegation (Accept / Decline)
    if (appointment.status === AppointmentStatus.PENDING_ACCEPTANCE) {
      if (dto.status === AppointmentStatus.CANCELLED || dto.status === AppointmentStatus.REJECTED) {
        if (this.quickBookingService) {
          const res = await this.quickBookingService.declineQuickBooking(salonId, appointmentId, adminId, dto.reason);
          return res.appointment;
        }
      } else if (dto.status === AppointmentStatus.CHECKED_IN || dto.status === AppointmentStatus.CONFIRMED) {
        if (this.quickBookingService) {
          return this.quickBookingService.acceptQuickBooking(salonId, appointmentId, adminId, dto.status);
        }
      }
    }

    // 2. Centralized Cancellation / Rejection Delegation for all other appointments
    if (dto.status === AppointmentStatus.CANCELLED || dto.status === AppointmentStatus.REJECTED) {
      if (this.cancellationService) {
        const result = await this.cancellationService.cancelBooking(salonId, appointmentId, {
          source: adminId ? 'ADMIN_DASHBOARD' : 'CUSTOMER_WHATSAPP',
          fault: dto.reasonCategory === 'SALON_EMERGENCY' ? 'SALON' : 'CLIENT',
          reason: dto.reason || 'Status updated to CANCELLED',
          reasonCategory: dto.reasonCategory || (adminId ? 'SALON_ADMIN_CANCELLED' : 'CLIENT_MISTAKE'),
          cancelledBy: CancelledBy.SALON,
          adminId,
        });
        return result.appointment;
      }
    }

    // 3. Centralized applyStatusChange executes DB update + Redis alarm update + STATUS_UPDATED event
    // (Note: modifierService internally checks idempotency and validates VALID_STATUS_TRANSITIONS)
    const updated = await this.applyStatusChange(salonId, appointmentId, {
      status: dto.status,
      notes: dto.reason ? `${appointment.notes || ''} [Note: ${dto.reason}]`.trim() : appointment.notes,
      reason: dto.reason,
      reasonCategory: dto.reasonCategory,
      adminId,
      existingAppointment: appointment,
    });

    // 4. Dispatch Customer WhatsApp Notifications asynchronously in the background
    this.dispatchStatusNotification(salonId, appointment, updated, dto);

    return updated;
  }

  /**
   * Helper: Dispatches customer WhatsApp alerts
   */
  private dispatchStatusNotification(
    salonId: string,
    previousAppointment: any,
    updated: any,
    dto: UpdateAppointmentStatusDto,
  ) {
    setImmediate(async () => {
      try {
        const salon = await this.prisma.salon.findUnique({
          where: { id: salonId },
          include: { whatsappAccount: true },
        });

        const userPhone = updated.salonUser?.user?.phone;
        const userName = updated.salonUser?.user?.name || 'Customer';

        const canSendWa =
          salon &&
          userPhone &&
          this.whatsappService &&
          (typeof (this.whatsappService as any).canSendForSalon === 'function'
            ? (this.whatsappService as any).canSendForSalon(salon)
            : Boolean(salon.whatsappAccount?.phoneNumberId || process.env.WHATSAPP_PHONE_NUMBER_ID));

        if (!canSendWa) {
          return;
        }

        const phoneNumberId = salon.whatsappAccount?.phoneNumberId || undefined;
        const tz = salon.timezone || 'Asia/Kolkata';

        if (dto.status === AppointmentStatus.CHECKED_IN) {
          const welcomeMsg = `👋 *WELCOME TO ${salon.name.toUpperCase()}!*\n\nHi *${userName}*, you are checked in! Your stylist *${updated.stylist?.name || 'Stylist'}* will call you to the chair shortly.`;
          await this.whatsappService.sendMetaMessage(
            userPhone,
            {
              bodyText: welcomeMsg,
              interactiveType: 'button',
              buttons: [{ id: 'btn_start', title: '🏠 Main Menu' }],
            },
            phoneNumberId,
            salonId,
          ).catch((err) => {
            this.logger.error(`Failed to send WhatsApp CHECKED_IN notification: ${err?.message || err}`);
          });
        } else if (dto.status === AppointmentStatus.SEATED_IN_CHAIR) {
          if (this.templates) {
            const seatedMsg = this.templates.buildSeatedInChairReply(
              salon.name,
              updated.stylist?.name || 'Stylist',
              updated.serviceNameSnapshot || 'Hair & Grooming',
            );
            await this.whatsappService.sendMetaMessage(userPhone, seatedMsg, phoneNumberId, salonId).catch((err) => {
              this.logger.error(`Failed to send WhatsApp SEATED_IN_CHAIR notification: ${err?.message || err}`);
            });
          }
        } else if (dto.status === AppointmentStatus.COMPLETED) {
          if (typeof (this.whatsappService as any).sendCompletedReceipt === 'function') {
            await (this.whatsappService as any)
              .sendCompletedReceipt({
                salonId,
                salonName: salon.name,
                salonCode: (salon as any).salonCode,
                phoneNumberId,
                userPhone,
                customerName: userName,
                appointmentId: updated.id,
                serviceName: updated.serviceNameSnapshot || 'Hair & Grooming',
                stylistName: updated.stylist?.name || 'Stylist',
                price: updated.price ? Number(updated.price) : 0,
              })
              .catch((err: any) => {
                this.logger.error(`Failed to send WhatsApp COMPLETED receipt notification: ${err?.message || err}`);
              });
          } else if (this.templates) {
            const receiptMsg = this.templates.buildCompletedReceiptReply({
              salonName: salon.name,
              serviceName: updated.serviceNameSnapshot || 'Hair & Grooming',
              stylistName: updated.stylist?.name || 'Stylist',
              price: updated.price ? Number(updated.price) : 0,
              customerName: userName,
              salonCode: (salon as any).salonCode,
              appointmentId: updated.id,
            });
            await this.whatsappService.sendMetaMessage(userPhone, receiptMsg, phoneNumberId, salonId).catch((err) => {
              this.logger.error(`Failed to send WhatsApp COMPLETED receipt notification: ${err?.message || err}`);
            });
          }
        }
      } catch (bgErr: any) {
        this.logger.error(`Background WhatsApp notification error: ${bgErr?.message || bgErr}`);
      }
    });
  }

  /**
   * Updates customer ETA status (e.g. ARRIVED, RUNNING_LATE_10M) and notifies dashboard
   */
  async updateEtaStatus(salonId: string, appointmentId: string, etaStatus: any) {
    const appointment = await this.getAppointment(salonId, appointmentId);

    return this.modifierService.modifyStatus(salonId, appointmentId, {
      status: appointment.status,
      clientEtaStatus: etaStatus as ClientEtaStatus,
      skipTransitionValidation: true,
      existingAppointment: appointment,
    });
  }

  /**
   * Admin Proposes Alternative Reschedule Time
   */
  async proposeAdminReschedule(
    salonId: string,
    appointmentId: string,
    newStartAt: Date,
    newEndAt: Date,
    adminId?: string,
    proposedStylistId?: string,
  ) {
    const appointment = await this.getAppointment(salonId, appointmentId);
    const salon = await this.prisma.salon.findUnique({
      where: { id: salonId },
      include: { whatsappAccount: true },
    });
    if (!salon) throw new NotFoundException('Salon not found');

    const allowedStatuses: AppointmentStatus[] = [
      AppointmentStatus.BOOKED,
      AppointmentStatus.CONFIRMED,
      AppointmentStatus.ON_THE_WAY,
      AppointmentStatus.CHECKED_IN,
    ];
    if (!allowedStatuses.includes(appointment.status)) {
      throw new BadRequestException(
        `Cannot reschedule a booking with status ${appointment.status}.`,
      );
    }

    if (
      !(newStartAt instanceof Date) ||
      Number.isNaN(newStartAt.getTime()) ||
      !(newEndAt instanceof Date) ||
      Number.isNaN(newEndAt.getTime()) ||
      newEndAt.getTime() <= newStartAt.getTime()
    ) {
      throw new BadRequestException('Select a valid reschedule date and time slot.');
    }

    const tz = salon.timezone || 'Asia/Kolkata';
    const startDt = DateTime.fromJSDate(newStartAt).setZone(tz);
    const leadMinutes = (newStartAt.getTime() - Date.now()) / (1000 * 60);
    if (leadMinutes < BOOKING_POLICY.MIN_RESCHEDULE_LEAD_MINUTES) {
      throw new BadRequestException(
        `Proposed reschedule slot must be at least ${BOOKING_POLICY.MIN_RESCHEDULE_LEAD_HOURS} hours in the future.`,
      );
    }

    const targetStylistId = proposedStylistId || appointment.stylistId || undefined;
    if (targetStylistId && this.prisma.stylist?.findFirst) {
      const targetStylist = await this.prisma.stylist.findFirst({
        where: { id: targetStylistId, salonId, status: StylistStatus.ACTIVE },
        select: { id: true, name: true },
      });
      if (!targetStylist) {
        throw new ConflictException('Selected specialist is inactive or unavailable.');
      }
    }

    const proposalDateStr = startDt.toISODate()!;
    const proposalTimeStr = startDt.toFormat('HH:mm');
    const serviceIds: string[] = Array.from(
      new Set(
        [
          ...(Array.isArray(appointment.services)
            ? appointment.services.map((s: any) => s?.serviceId).filter(Boolean)
            : []),
          appointment.serviceId,
        ].filter(Boolean),
      ),
    );

    if (this.availabilityService && serviceIds.length > 0) {
      const availability = await this.availabilityService.getAvailableSlots(
        salonId,
        serviceIds,
        proposalDateStr,
        targetStylistId,
        appointmentId,
        30,
        BOOKING_POLICY.MIN_RESCHEDULE_LEAD_MINUTES,
      );
      if (availability.status === 'MAX_ADVANCE_EXCEEDED') {
        throw new BadRequestException(
          availability.statusReason ||
            `Bookings can only be rescheduled up to ${salon.maxAdvanceDays || BOOKING_POLICY.MAX_ADVANCE_BOOKING_DAYS} days in advance.`,
        );
      }
      const matchingSlot = availability.availableSlots.find(
        (slot) => slot.startTime === proposalTimeStr,
      );
      if (!matchingSlot) {
        throw new ConflictException(
          availability.statusReason && availability.availableSlots.length === 0
            ? availability.statusReason
            : 'Selected slot is no longer available. Please pick another time.',
        );
      }
    }

    if (targetStylistId && this.prisma.appointment?.findFirst) {
      const overlap = await this.prisma.appointment.findFirst({
        where: {
          salonId,
          id: { not: appointmentId },
          OR: [
            {
              stylistId: targetStylistId,
              status: {
                in: [
                  AppointmentStatus.BOOKED,
                  AppointmentStatus.CONFIRMED,
                  AppointmentStatus.ON_THE_WAY,
                  AppointmentStatus.CHECKED_IN,
                  AppointmentStatus.SEATED_IN_CHAIR,
                ],
              },
              startAt: { lt: newEndAt },
              endAt: { gt: newStartAt },
            },
            {
              status: AppointmentStatus.PENDING_RESCHEDULE,
              proposedStartAt: { lt: newEndAt },
              proposedEndAt: { gt: newStartAt },
              OR: [
                { proposedStylistId: targetStylistId },
                { proposedStylistId: null, stylistId: targetStylistId },
              ],
            },
          ],
        },
        select: { id: true },
      });
      if (overlap) {
        throw new ConflictException(
          'Selected specialist already has another booking or pending hold at this time.',
        );
      }
    }

    const now = new Date();
    // 1-hour response window for customer, capped at 60 minutes before proposed slot
    const oneHourFromNow = new Date(now.getTime() + 60 * 60 * 1000);
    const sixtyMinBeforeSlot = new Date(newStartAt.getTime() - 60 * 60 * 1000);
    const proposalExpiresAt = oneHourFromNow < sixtyMinBeforeSlot ? oneHourFromNow : sixtyMinBeforeSlot;

    const formatted = await this.applyStatusChange(salonId, appointmentId, {
      status: AppointmentStatus.PENDING_RESCHEDULE,
      proposedStartAt: newStartAt,
      proposedEndAt: newEndAt,
      proposedStylistId: proposedStylistId || null,
      proposedByAdminId: adminId,
      expiresAt: proposalExpiresAt,
      skipTransitionValidation: true,
      existingAppointment: appointment,
    });

    const dateStr = TimeUtility.formatDateFriendly(newStartAt, tz);
    const timeStr = TimeUtility.formatTime12h(newStartAt, tz);
    const userPhone = appointment.salonUser?.user?.phone;

    let stylistDisplayName = appointment.stylist?.name || 'Stylist';
    if (proposedStylistId && proposedStylistId !== appointment.stylistId) {
      const peer = await this.prisma.stylist.findUnique({
        where: { id: proposedStylistId },
        select: { name: true },
      });
      if (peer?.name) stylistDisplayName = peer.name;
    }

    const canSendProposal =
      userPhone &&
      this.whatsappService &&
      (typeof (this.whatsappService as any).canSendForSalon === 'function'
        ? (this.whatsappService as any).canSendForSalon(salon)
        : Boolean(salon.whatsappAccount?.phoneNumberId || process.env.WHATSAPP_PHONE_NUMBER_ID));

    if (canSendProposal && this.whatsappService) {
      const proposalPayload = this.templates!.buildRescheduleProposalPrompt({
        salonName: salon.name,
        customerName: appointment.salonUser?.user?.name || 'Customer',
        dateFriendly: dateStr,
        timeFriendly: timeStr,
        stylistName: stylistDisplayName,
        appointmentId: appointment.id,
      });

      await this.whatsappService.sendMetaMessage(
        userPhone,
        proposalPayload,
        salon.whatsappAccount?.phoneNumberId || undefined,
        salonId,
      ).catch((err) => { });
    }

    return formatted;
  }

  /**
   * Periodic sweep: auto-declines quick bookings in PENDING_ACCEPTANCE after start time passes
   */
  async autoDeclineExpiredQuickBookings(salonId: string) {
    const now = new Date();
    try {
      const expiredAppts = await this.prisma.appointment.findMany({
        where: {
          salonId,
          status: AppointmentStatus.PENDING_ACCEPTANCE,
          startAt: { lt: now },
        },
        include: appointmentInclude,
      });

      if (expiredAppts.length === 0) return;

      for (const appt of expiredAppts) {
        await this.cancellationService.cancelBooking(salonId, appt.id, {
          source: 'SYSTEM_AUTO_EXPIRED',
          fault: 'SYSTEM',
          reason: 'Auto-declined: Appointment start time passed without salon check-in approval',
          skipMoveUp: true,
        }).catch((err) => {
          this.logger.error(`Failed to auto-decline quick booking ${appt.id}: ${err.message}`);
        });
      }
    } catch (err: any) {
      this.logger.error(`Error in autoDeclineExpiredQuickBookings: ${err.message}`);
    }
  }

  /**
   * Periodic sweep: auto-completes checked-in appointments whose duration has elapsed
   */
  async autoCompleteElapsedAppointments(salonId?: string): Promise<number> {
    const nowJS = new Date();
    const whereCondition: any = {
      status: { in: [AppointmentStatus.CHECKED_IN, AppointmentStatus.SEATED_IN_CHAIR, AppointmentStatus.ON_THE_WAY] },
      endAt: { lte: nowJS },
    };
    if (salonId) {
      whereCondition.salonId = salonId;
    }

    const elapsed = await this.prisma.appointment.findMany({
      where: whereCondition,
      select: { id: true, salonId: true, appointmentNumber: true, status: true },
    });

    if (elapsed.length === 0) return 0;

    let count = 0;
    for (const appt of elapsed) {
      try {
        await this.applyStatusChange(appt.salonId, appt.id, {
          status: AppointmentStatus.COMPLETED,
          reason: 'AUTO_COMPLETE_DURATION_ELAPSED',
          skipTransitionValidation: true,
        });
        count++;
      } catch (err: any) {
        this.logger.warn(`Failed to auto-complete elapsed appt #${appt.appointmentNumber}: ${err.message}`);
      }
    }

    return count;
  }
}
