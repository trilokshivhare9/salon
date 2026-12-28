import {
  Injectable,
  Logger,
  NotFoundException,
  ConflictException,
  BadRequestException,
  Inject,
  forwardRef,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../../../../database/prisma.service';
import { AvailabilityService } from '../../availability/availability.service';
import { AvailabilityEngineService } from '../../availability/availability-engine.service';
import { AppointmentEventsService } from '../events/appointment-events.service';
import { WhatsAppService } from '../../../channels/whatsapp/whatsapp.service';
import { WhatsAppTemplateService } from '../../../channels/whatsapp/services/whatsapp-template.service';
import { RescheduleAppointmentDto } from '../dto/create-appointment.dto';
import {
  AppointmentStatus,
  StylistStatus,
  ServiceStatus,
  AbsenceStatus,
  DayOfWeek,
} from '@prisma/client';
import { DateTime } from 'luxon';
import { BOOKING_POLICY } from '../../../../common/constants/booking-policy.constants';
import { TimeUtility } from '../../../../common/utils/time.utility';
import { AppointmentModifierService } from '../modifier/appointment-modifier.service';
import {
  VALID_STATUS_TRANSITIONS,
  appointmentInclude,
  formatAppointment,
  hashToSignedInt32,
} from '../utils/appointment-helpers';

@Injectable()
export class RescheduleService {
  private readonly logger = new Logger(RescheduleService.name);

  constructor(
    private prisma: PrismaService,
    private availabilityService: AvailabilityService,
    private engine: AvailabilityEngineService,
    private eventsService: AppointmentEventsService,
    @Inject(forwardRef(() => AppointmentModifierService))
    private modifierService: AppointmentModifierService,
    @Inject(forwardRef(() => WhatsAppService))
    @Optional() private whatsappService?: WhatsAppService,
    @Inject(forwardRef(() => WhatsAppTemplateService))
    @Optional() private templates?: WhatsAppTemplateService,
  ) {
    if (!this.templates) {
      this.templates = new WhatsAppTemplateService();
    }
  }

  /**
   * Dedicated Domain Method: Validates whether an appointment is eligible for rescheduling under salon cutoff rules.
   */
  async validateRescheduleEligibility(
    salonId: string,
    appointmentId: string,
    adminId?: string,
  ): Promise<{
    allowed: boolean;
    hoursUntil: number;
    cancelWindowHours: number;
    appointment: any;
    reason?: string;
  }> {
    const appointment = await this.prisma.appointment.findUnique({
      where: { id: appointmentId },
      include: {
        salon: true,
        stylist: true,
        service: true,
      },
    });

    if (!appointment) {
      return {
        allowed: false,
        hoursUntil: 0,
        cancelWindowHours: 2,
        appointment: null,
        reason: 'Appointment not found.',
      };
    }

    if (!([AppointmentStatus.BOOKED, AppointmentStatus.CONFIRMED] as AppointmentStatus[]).includes(appointment.status)) {
      return {
        allowed: false,
        hoursUntil: 0,
        cancelWindowHours: 1.5,
        appointment: formatAppointment(appointment),
        reason: `Only active appointments can be rescheduled. Current status: ${appointment.status}.`,
      };
    }

    const nowMs = Date.now();
    const apptStartMs = new Date(appointment.startAt).getTime();
    const minutesUntil = (apptStartMs - nowMs) / (1000 * 60);

    // Strict 90-minute rule: Rescheduling only permitted > 90 minutes
    if (!adminId && minutesUntil <= 90) {
      return {
        allowed: false,
        hoursUntil: minutesUntil / 60,
        cancelWindowHours: 1.5,
        appointment: formatAppointment(appointment),
        reason: 'Rescheduling is only permitted up to 90 minutes before your appointment. You may either attend or cancel.',
      };
    }

    return {
      allowed: true,
      hoursUntil: minutesUntil / 60,
      cancelWindowHours: 1.5,
      appointment: formatAppointment(appointment),
    };
  }

  /**
   * Reschedules an appointment to a new date, time, or specialist.
   */
  async rescheduleAppointment(
    salonId: string,
    appointmentId: string,
    dto: RescheduleAppointmentDto,
    adminId?: string,
    appointmentsService?: any,
  ) {
    const appointment = appointmentsService
      ? await appointmentsService.getAppointmentById(salonId, appointmentId)
      : await this.getAppointmentById(salonId, appointmentId);

    if (![AppointmentStatus.BOOKED, AppointmentStatus.CONFIRMED].includes(appointment.status)) {
      throw new BadRequestException(
        `Only active appointments can be rescheduled. Current status: ${appointment.status}.`,
      );
    }

    const salon = await this.prisma.salon.findUnique({ where: { id: salonId } });
    if (!salon) throw new NotFoundException('Salon not found.');
    const timezone = salon.timezone || 'Asia/Kolkata';

    // Strict 90-minute cutoff rule for customers (admin can override)
    if (!adminId) {
      const nowMs = Date.now();
      const apptStartMs = new Date(appointment.startAt).getTime();
      const minutesUntil = (apptStartMs - nowMs) / (1000 * 60);
      if (minutesUntil <= 90) {
        throw new BadRequestException(
          'Rescheduling is only permitted up to 90 minutes before your appointment. You may either attend or cancel.',
        );
      }
    }

    const targetStylistId = dto.stylistId || dto.staffId || appointment.stylistId;
    const appointmentServiceIds: string[] = Array.from(
      new Set(
        [
          ...(Array.isArray(appointment.services)
            ? appointment.services.map((s: any) => s?.serviceId).filter(Boolean)
            : []),
          appointment.serviceId,
        ].filter(Boolean),
      ),
    );

    // Check availability across ALL booking services + exclude current appointment
    const availability = await this.availabilityService.getAvailableSlots(
      salonId,
      appointmentServiceIds.length > 0 ? appointmentServiceIds : appointment.serviceId,
      dto.newDate,
      targetStylistId,
      appointmentId,
      30,
      BOOKING_POLICY.MIN_RESCHEDULE_LEAD_MINUTES,
    );

    const matchingSlot = availability.availableSlots.find(
      (slot) => slot.startTime === dto.newStartTime,
    );

    if (availability.status === 'MAX_ADVANCE_EXCEEDED') {
      throw new BadRequestException(
        availability.statusReason || `Appointments can only be rescheduled up to ${salon.maxAdvanceDays || 3} days in advance.`,
      );
    }

    if (!matchingSlot) {
      throw new ConflictException('Requested new slot is not available.');
    }

    const [startH, startM] = dto.newStartTime.split(':').map((v) => parseInt(v, 10));
    const startDt = DateTime.fromISO(dto.newDate, { zone: timezone }).set({
      hour: startH,
      minute: startM,
      second: 0,
      millisecond: 0,
    });
    const endDt = startDt.plus({ minutes: appointment.durationMinutes });
    const dayOfWeek = startDt.toFormat('cccc').toUpperCase() as DayOfWeek;

    const nowLuxon = DateTime.now().setZone(timezone);
    const proposedLeadTimeMinutes = (startDt.toMillis() - nowLuxon.toMillis()) / (1000 * 60);

    const minLeadTimeMins = BOOKING_POLICY.MIN_RESCHEDULE_LEAD_MINUTES;
    const leadHours = BOOKING_POLICY.MIN_RESCHEDULE_LEAD_HOURS;

    if (proposedLeadTimeMinutes < minLeadTimeMins) {
      throw new BadRequestException(
        adminId
          ? `Proposed reschedule slot must be at least ${leadHours} hours in the future to allow client sufficient time to respond and travel.`
          : `Rescheduling requires at least ${leadHours} hours advance notice from the current time.`,
      );
    }

    const newDateStr = dto.newDate.includes('T') ? dto.newDate.split('T')[0] : dto.newDate;

    // Lock hierarchy for rescheduling:
    // Level 1: Schedule lock on new day
    // Level 2: Customer lock on new date
    // Level 3: Stylist lock on new date
    const key1 = hashToSignedInt32(`salon:${salonId}`);
    const newScheduleKey2 = hashToSignedInt32(`schedule:${dayOfWeek}`);
    const customerKey2 = hashToSignedInt32(`cust:${appointment.salonUserId}:${newDateStr}`);
    const targetStylistKey2 = hashToSignedInt32(`stylist:${targetStylistId}:${newDateStr}`);

    try {
      const updated = await this.prisma.$transaction(
        async (tx) => {
          // Level 1: Shared schedule lock
          await tx.$executeRawUnsafe(
            `SELECT pg_advisory_xact_lock_shared(${key1}, ${newScheduleKey2})`,
          );

          // Level 2: Customer lock
          await tx.$executeRawUnsafe(
            `SELECT pg_advisory_xact_lock(${key1}, ${customerKey2})`,
          );

          // Check salon customer overlap (excluding current appointment being rescheduled)
          const custOverlap = await tx.appointment.findFirst({
            where: {
              salonId,
              salonUserId: appointment.salonUserId,
              id: { not: appointmentId },
              status: { in: [AppointmentStatus.BOOKED, AppointmentStatus.CONFIRMED, AppointmentStatus.ON_THE_WAY, AppointmentStatus.CHECKED_IN, AppointmentStatus.SEATED_IN_CHAIR] },
              AND: [
                { startAt: { lt: endDt.toJSDate() } },
                { endAt: { gt: startDt.toJSDate() } },
              ],
            },
          });

          if (custOverlap) {
            throw new ConflictException(
              'You already have another appointment at this salon during this rescheduled time.',
            );
          }

          // Level 3: Stylist lock
          await tx.$executeRawUnsafe(
            `SELECT pg_advisory_xact_lock(${key1}, ${targetStylistKey2})`,
          );

          // Check stylist overlap (with confirmed appointments or pending proposals)
          const stylistOverlap = await tx.appointment.findFirst({
            where: {
              salonId,
              stylistId: targetStylistId,
              id: { not: appointmentId },
              OR: [
                {
                  status: { in: [AppointmentStatus.BOOKED, AppointmentStatus.CONFIRMED, AppointmentStatus.ON_THE_WAY, AppointmentStatus.CHECKED_IN, AppointmentStatus.SEATED_IN_CHAIR] },
                  startAt: { lt: endDt.toJSDate() },
                  endAt: { gt: startDt.toJSDate() },
                },
                {
                  status: AppointmentStatus.PENDING_RESCHEDULE,
                  proposedStartAt: { lt: endDt.toJSDate() },
                  proposedEndAt: { gt: startDt.toJSDate() },
                },
              ],
            },
          });

          if (stylistOverlap) {
            throw new ConflictException(
              'A concurrent booking just took this specialist time. Please choose another slot.',
            );
          }

          const targetDateObj = new Date(`${newDateStr}T00:00:00.000Z`);
          const activeAbsences = await tx.stylistAbsence.findMany({
            where: {
              salonId,
              stylistId: targetStylistId,
              status: AbsenceStatus.ACTIVE,
              startDate: { lte: targetDateObj },
              endDate: { gte: targetDateObj },
            },
          });

          const salonWorkingHours = await tx.salonWorkingHours.findUnique({
            where: { salonId_dayOfWeek: { salonId, dayOfWeek } },
          });

          const targetStylistObj = await tx.stylist.findUnique({
            where: { id: targetStylistId },
            select: { id: true, followsSalonSchedule: true },
          });

          for (const abs of activeAbsences) {
            if (await this.isApptOverlappingAbsence(abs, startDt, endDt, dayOfWeek, salonWorkingHours, tx, targetStylistObj)) {
              throw new ConflictException(
                'Selected specialist is on leave during the requested rescheduled time.',
              );
            }
          }

          // Re-verify target stylist status
          await tx.$executeRawUnsafe(
            `SELECT id FROM stylists WHERE id = '${targetStylistId}' FOR SHARE`,
          );
          const targetStylist = await tx.stylist.findUnique({
            where: { id: targetStylistId },
            select: { id: true, followsSalonSchedule: true, status: true },
          });

          if (!targetStylist || targetStylist.status !== StylistStatus.ACTIVE) {
            throw new ConflictException('Selected specialist is inactive or no longer available.');
          }

          // Re-verify stylist absence status
          const rescheduleAbsence = await tx.stylistAbsence.findFirst({
            where: {
              salonId,
              stylistId: targetStylistId,
              status: AbsenceStatus.ACTIVE,
              startDate: { lte: new Date(`${dto.newDate}T00:00:00.000Z`) },
              endDate: { gte: new Date(`${dto.newDate}T00:00:00.000Z`) },
            },
          });
          if (rescheduleAbsence && !rescheduleAbsence.isPartialDay) {
            throw new ConflictException('Selected specialist is marked absent on the new date.');
          }

          // Re-verify all service statuses
          const activeServices = await tx.service.findMany({
            where: {
              id: { in: appointmentServiceIds },
              salonId,
              status: ServiceStatus.ACTIVE,
            },
          });
          if (activeServices.length !== appointmentServiceIds.length) {
            throw new ConflictException('One or more selected services are inactive or no longer available.');
          }

          // Re-verify stylist-service assignment across all booking services
          const activeAssignments = await tx.stylistService.findMany({
            where: {
              salonId,
              stylistId: targetStylistId,
              serviceId: { in: appointmentServiceIds },
            },
          });
          if (activeAssignments.length !== appointmentServiceIds.length) {
            throw new ConflictException('Specialist is no longer assigned to perform all services in this booking.');
          }

          const currentSalonHours = await tx.salonWorkingHours.findUnique({
            where: { salonId_dayOfWeek: { salonId, dayOfWeek } },
          });

          const stylistHours = tx.stylistWorkingHours
            ? (await (tx.stylistWorkingHours.findUnique
              ? tx.stylistWorkingHours.findUnique({ where: { stylistId_dayOfWeek: { stylistId: targetStylist.id, dayOfWeek } } })
              : tx.stylistWorkingHours.findFirst({ where: { stylistId: targetStylist.id, dayOfWeek } })))
            : null;

          const shiftWindow = this.engine.getEffectiveShiftWindow(
            currentSalonHours,
            targetStylist,
            stylistHours,
          );

          if (!shiftWindow.isWorking || shiftWindow.effectiveOpenMinutes === null || shiftWindow.effectiveCloseMinutes === null) {
            throw new ConflictException(shiftWindow.statusReason || `Salon is closed or specialist is unavailable on ${dayOfWeek}.`);
          }

          const apptStartMin = this.parseTimeStringToMinutes(dto.newStartTime);
          const apptEndMin = apptStartMin + (appointment.durationMinutes || (appointment as any).totalDurationMinutes || 30);

          if (apptStartMin < shiftWindow.effectiveOpenMinutes) {
            const openTimeStr = this.engine.formatMinutesToTime(shiftWindow.effectiveOpenMinutes);
            throw new ConflictException(
              `Rescheduled start time ${dto.newStartTime} is earlier than working opening time ${openTimeStr}.`,
            );
          }
          if (apptEndMin > shiftWindow.effectiveCloseMinutes) {
            const closeTimeStr = this.engine.formatMinutesToTime(shiftWindow.effectiveCloseMinutes);
            throw new ConflictException(
              `Rescheduled end time ${this.engine.formatMinutesToTime(apptEndMin)} exceeds working closing time ${closeTimeStr}.`,
            );
          }
          for (const b of shiftWindow.effectiveBreaks) {
            if (apptStartMin < b.end && apptEndMin > b.start) {
              const bStartStr = this.engine.formatMinutesToTime(b.start);
              const bEndStr = this.engine.formatMinutesToTime(b.end);
              throw new ConflictException(
                `Rescheduled appointment conflicts with break (${bStartStr}-${bEndStr}).`,
              );
            }
          }

          if (adminId) {
            // Salon admin initiated reschedule:
            // Booking status marked PENDING_RESCHEDULE, proposed new slot stored, customer prompted to accept/decline.
            const payload = {
              status: AppointmentStatus.PENDING_RESCHEDULE,
              proposedStartAt: startDt.toJSDate(),
              proposedEndAt: endDt.toJSDate(),
              proposedStylistId: targetStylistId !== appointment.stylistId ? targetStylistId : null,
              proposedByAdminId: adminId,
              notes: `${appointment.notes || ''} [Reschedule proposed by salon admin to ${newDateStr} at ${dto.newStartTime}]`.trim(),
              skipTransitionValidation: true,
              existingAppointment: appointment,
              tx,
            };
            return this.modifierService.modifyStatus(salonId, appointmentId, payload);
          }

          const leadTimeMinutes = (startDt.toMillis() - DateTime.now().setZone(timezone).toMillis()) / (1000 * 60);
          const newStatus = leadTimeMinutes > BOOKING_POLICY.MIN_RESCHEDULE_LEAD_MINUTES ? AppointmentStatus.BOOKED : AppointmentStatus.CONFIRMED;

          // In-place mutation of the appointment for customer self-reschedule via centralized modifier engine
          const reschedulePayload = {
            status: newStatus,
            appointmentDate: TimeUtility.toDbDate(dto.newDate),
            startAt: startDt.toJSDate(),
            endAt: endDt.toJSDate(),
            stylistId: targetStylistId,
            reminder2hSentAt: null,
            reminder10mSentAt: null,
            clientEtaStatus: null,
            skipTransitionValidation: true,
            existingAppointment: appointment,
            tx,
          };
          return this.modifierService.modifyStatus(salonId, appointmentId, reschedulePayload);
        },
        { timeout: 15000 },
      );

      const formatted = formatAppointment(updated);

      if (adminId) {
        // Send WhatsApp message to customer asking to Accept or Decline
        const userPhone = appointment.salonUser?.user?.phone;
        const salon = await this.prisma.salon.findUnique({
          where: { id: salonId },
          include: { whatsappAccount: true },
        });

        const canSendProposal =
          userPhone &&
          salon &&
          this.whatsappService &&
          (typeof (this.whatsappService as any).canSendForSalon === 'function'
            ? (this.whatsappService as any).canSendForSalon(salon)
            : Boolean(salon.whatsappAccount?.phoneNumberId || process.env.WHATSAPP_PHONE_NUMBER_ID));

        if (canSendProposal && this.whatsappService) {
          const dateFriendly = TimeUtility.formatDateFriendly(startDt.toJSDate(), timezone);
          const timeFriendly = TimeUtility.formatTime12h(startDt.toJSDate(), timezone);
          let stylistName = updated.stylist?.name || 'Stylist';
          if (targetStylistId && targetStylistId !== appointment.stylistId) {
            const peer = await this.prisma.stylist.findUnique({
              where: { id: targetStylistId },
              select: { name: true },
            });
            if (peer?.name) stylistName = peer.name;
          }

          const proposalPayload = this.templates!.buildRescheduleProposalPrompt({
            salonName: salon.name,
            customerName: appointment.salonUser?.user?.name || 'Customer',
            dateFriendly,
            timeFriendly,
            stylistName,
            appointmentId: appointment.id,
          });

          await this.whatsappService.sendMetaMessage(
            userPhone,
            proposalPayload,
            salon.whatsappAccount?.phoneNumberId || undefined,
            salonId,
          ).catch((err) => {
            this.logger.warn(`Failed to send reschedule proposal WhatsApp message: ${err.message}`);
          });
        }

        this.eventsService.emitSalonEvent(salonId, 'APPOINTMENT_UPDATED', formatted);
        return formatted;
      }

      this.eventsService.emitSalonEvent(salonId, 'RESCHEDULED', formatted);
      return formatted;
    } catch (err: any) {
      if (err?.code === '23P01') {
        throw new ConflictException(
          'A concurrent booking just took this slot. Please select another time.',
        );
      }
      if (
        err instanceof ConflictException ||
        err instanceof BadRequestException ||
        err instanceof NotFoundException
      ) {
        throw err;
      }
      this.logger.error(`Error rescheduling appointment: ${err.message}`, err.stack);
      throw err;
    }
  }

  private parseTimeStringToMinutes(timeStr: string): number {
    const [hours, mins] = timeStr.split(':').map((v) => parseInt(v, 10));
    return hours * 60 + mins;
  }

  private async isApptOverlappingAbsence(
    absence: any,
    apptStartDt: DateTime,
    apptEndDt: DateTime,
    dayOfWeek: DayOfWeek,
    salonWorkingHours: any,
    tx: any,
    stylist?: any,
  ): Promise<boolean> {
    if (!absence.isPartialDay) {
      return true;
    }

    const apptStartMin = apptStartDt.hour * 60 + apptStartDt.minute;
    const apptEndMin = apptEndDt.hour * 60 + apptEndDt.minute;

    const targetStylist = stylist || (await tx.stylist.findUnique({
      where: { id: absence.stylistId },
      select: { id: true, followsSalonSchedule: true },
    }));

    const stylistHours = tx.stylistWorkingHours
      ? (await (tx.stylistWorkingHours.findUnique
        ? tx.stylistWorkingHours.findUnique({ where: { stylistId_dayOfWeek: { stylistId: absence.stylistId, dayOfWeek } } })
        : tx.stylistWorkingHours.findFirst({ where: { stylistId: absence.stylistId, dayOfWeek } })))
      : null;

    const shiftWindow = this.engine.getEffectiveShiftWindow(
      salonWorkingHours,
      targetStylist,
      stylistHours,
    );

    if (!shiftWindow.isWorking || shiftWindow.effectiveOpenMinutes === null || shiftWindow.effectiveCloseMinutes === null) {
      return true;
    }

    const leaveBlocks = this.engine.getLeaveBlockedIntervals(
      absence,
      shiftWindow.effectiveOpenMinutes,
      shiftWindow.effectiveCloseMinutes,
      shiftWindow.effectiveBreaks,
    );

    for (const lb of leaveBlocks) {
      if (apptStartMin < lb.end && apptEndMin > lb.start) {
        return true;
      }
    }

    return false;
  }

  async reassignStylist(
    salonId: string,
    appointmentId: string,
    stylistId: string,
    adminId?: string,
    reason?: string,
  ) {
    const appointment = await this.getAppointmentById(salonId, appointmentId);

    if (
      ([
        AppointmentStatus.COMPLETED,
        AppointmentStatus.CANCELLED,
        AppointmentStatus.REJECTED,
      ] as AppointmentStatus[]).includes(appointment.status)
    ) {
      throw new BadRequestException(
        `Cannot reassign specialist on a ${appointment.status} booking.`,
      );
    }

    const targetStylist = await this.prisma.stylist.findFirst({
      where: { id: stylistId, salonId, status: StylistStatus.ACTIVE },
    });
    if (!targetStylist) {
      throw new NotFoundException('Selected specialist not found or inactive.');
    }

    if (appointment.stylistId === targetStylist.id) {
      return formatAppointment(appointment);
    }

    const conflict = await this.prisma.appointment.findFirst({
      where: {
        salonId,
        stylistId: targetStylist.id,
        id: { not: appointmentId },
        status: {
          in: [
            AppointmentStatus.BOOKED,
            AppointmentStatus.CONFIRMED,
            AppointmentStatus.ON_THE_WAY,
            AppointmentStatus.CHECKED_IN,
            AppointmentStatus.SEATED_IN_CHAIR,
          ],
        },
        AND: [
          { startAt: { lt: appointment.endAt } },
          { endAt: { gt: appointment.startAt } },
        ],
      },
      include: { salonUser: { include: { user: true } } },
    });

    if (conflict) {
      const clientName = conflict.salonUser?.user?.name || 'another client';
      throw new ConflictException(
        `${targetStylist.name} already has a booking with ${clientName} during this time slot.`,
      );
    }

    const noteSuffix = reason ? ` [Specialist changed to ${targetStylist.name}: ${reason}]` : '';
    return this.modifierService.modifyStatus(salonId, appointmentId, {
      status: appointment.status,
      stylistId: targetStylist.id,
      skipTransitionValidation: true,
      adminId,
      existingAppointment: appointment,
      notes: noteSuffix
        ? `${appointment.notes || ''}${noteSuffix}`.trim()
        : appointment.notes ?? undefined,
    });
  }

  async getAppointmentById(salonId: string, id: string) {
    const appointment = await this.prisma.appointment.findFirst({
      where: { id, salonId },
      include: appointmentInclude,
    });
    if (!appointment) {
      throw new NotFoundException('Appointment not found.');
    }
    return appointment;
  }
}
