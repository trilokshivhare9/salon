import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Query,
  Headers,
  UseGuards,
  Sse,
  MessageEvent,
  Req,
  UnauthorizedException,
  ForbiddenException,
  BadRequestException,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { AppointmentsService } from './appointments.service';
import { AppointmentEventsService } from './events/appointment-events.service';
import { SseTicketGuard } from './guards/sse-ticket.guard';
import {
  CreateAppointmentDto,
  UpdateAppointmentStatusDto,
  RescheduleAppointmentDto,
  ReassignStylistDto,
  CancelBookingContext,
} from './dto/create-appointment.dto';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { CurrentSalonId } from '../../../common/decorators/tenant.decorator';
import { CurrentUser, AuthenticatedUser } from '../../../common/decorators/current-user.decorator';
import { Public } from '../../../common/decorators/public.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import { AppointmentStatus, AdminRole } from '@prisma/client';
import { Observable, interval, merge } from 'rxjs';
import { map } from 'rxjs/operators';
import { RemindersService } from './reminders/reminders.service';
import { AppointmentQueueService } from './queue/queue.service';
import { GetQueueQueryDto } from './queue/dto/get-queue.dto';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('appointments')
export class AppointmentsController {
  constructor(
    private readonly appointmentsService: AppointmentsService,
    private readonly remindersService: RemindersService,
    private readonly queueService: AppointmentQueueService,
    private readonly eventsService: AppointmentEventsService,
  ) { }

  @Public()
  @Post('reminders/tick')
  async triggerReminderTick() {
    return this.remindersService.processReminders();
  }

  @HttpCode(HttpStatus.OK)
  @Post('stream-ticket')
  issueStreamTicket(
    @Req() req: any,
    @CurrentUser() user: AuthenticatedUser,
    @Body('salonId') requestedSalonId?: string,
  ) {
    const cleanRequested = requestedSalonId?.trim();
    let targetSalonId: string | undefined;

    if (user?.role === AdminRole.SUPER_ADMIN) {
      targetSalonId = cleanRequested || req?.tenantSalonId || user?.salonId || undefined;
      if (!targetSalonId) {
        throw new BadRequestException('salonId is required for platform SSE tickets.');
      }
    } else {
      targetSalonId = req?.tenantSalonId || user?.salonId || undefined;
      if (!targetSalonId) {
        throw new ForbiddenException('Salon account context is required.');
      }
      if (cleanRequested && cleanRequested !== targetSalonId) {
        throw new ForbiddenException('Cross-tenant SSE ticket request rejected.');
      }
    }

    return this.eventsService.issueStreamTicket(targetSalonId, user.id);
  }

  @Public()
  @UseGuards(SseTicketGuard)
  @Sse('stream/:salonId')
  stream(
    @Param('salonId') salonId: string,
    @Headers('last-event-id') lastEventIdHeader?: string,
    @Headers('x-client-id') clientIdHeader?: string,
    @Query('lastEventId') lastEventIdQuery?: string,
    @Query('clientId') clientIdQuery?: string,
  ): Observable<MessageEvent> {
    const lastEventId = lastEventIdHeader || lastEventIdQuery;
    const clientId = clientIdHeader || clientIdQuery;
    const events$ = this.appointmentsService.getSalonEvents(salonId, lastEventId, clientId).pipe(
      map((event) => ({
        id: String(event.id || ''),
        data: event,
      } as MessageEvent)),
    );

    // 20-second heartbeat keep-alive ping prevents reverse proxies and carrier NAT from silently terminating the socket
    const heartbeat$ = interval(20000).pipe(
      map(() => ({
        id: 'ping',
        data: { type: 'PING', timestamp: new Date().toISOString() },
      } as MessageEvent)),
    );

    return merge(events$, heartbeat$);
  }

  @Get()
  async getAppointments(
    @CurrentSalonId() salonId: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('date') date?: string,
    @Query('staffId') staffId?: string,
    @Query('stylistId') stylistId?: string,
    @Query('status') status?: AppointmentStatus,
    @Query('customerId') customerId?: string,
  ) {
    return this.appointmentsService.getAppointments(salonId, {
      startDate: startDate || date,
      endDate: endDate || date,
      staffId: staffId || stylistId,
      stylistId: stylistId || staffId,
      status,
      customerId,
    });
  }

  @Get('queue')
  async getQueue(
    @CurrentSalonId() salonId: string,
    @Query() query: GetQueueQueryDto,
  ) {
    return this.queueService.getQueue(salonId, query);
  }

  @Roles(AdminRole.SALON_OWNER, AdminRole.SUPER_ADMIN)
  @Get('walk-in/availability')
  async getWalkInAvailability(
    @CurrentSalonId() salonId: string,
    @Query('serviceIds') serviceIds?: string | string[],
    @Query('stylistId') stylistId?: string,
    @Query('staffId') staffId?: string,
    @Query('date') date?: string,
  ) {
    const rawList = Array.isArray(serviceIds)
      ? serviceIds
      : typeof serviceIds === 'string'
        ? serviceIds.split(',')
        : [];
    const parsedServiceIds = Array.from(
      new Set(rawList.map((id) => id.trim()).filter(Boolean)),
    );
    if (parsedServiceIds.length === 0) {
      throw new BadRequestException('At least one serviceId is required.');
    }
    return this.appointmentsService.getWalkInAvailability(
      salonId,
      parsedServiceIds,
      (stylistId || staffId)?.trim() || undefined,
      date?.trim() || undefined,
    );
  }

  @Get(':id')
  async getAppointmentById(
    @CurrentSalonId() salonId: string,
    @Param('id') appointmentId: string,
  ) {
    return this.appointmentsService.getAppointmentById(salonId, appointmentId);
  }

  @Post()
  async createAppointment(
    @CurrentSalonId() salonId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateAppointmentDto,
  ) {
    return this.appointmentsService.createAppointment(salonId, dto, user.id);
  }

  @Patch(':id/status')
  async updateStatus(
    @CurrentSalonId() salonId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') appointmentId: string,
    @Body() dto: UpdateAppointmentStatusDto,
  ) {
    const adminId = (user?.role === AdminRole.SALON_OWNER || user?.role === AdminRole.SUPER_ADMIN)
      ? user.id
      : undefined;
    return this.appointmentsService.updateStatus(salonId, appointmentId, dto, adminId);
  }

  @Post(':id/accept-quick-booking')
  async acceptQuickBooking(
    @CurrentSalonId() salonId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') appointmentId: string,
  ) {
    const adminId = (user?.role === AdminRole.SALON_OWNER || user?.role === AdminRole.SUPER_ADMIN)
      ? user.id
      : undefined;
    return this.appointmentsService.acceptQuickBooking(salonId, appointmentId, adminId);
  }

  @Post(':id/decline-quick-booking')
  async declineQuickBooking(
    @CurrentSalonId() salonId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') appointmentId: string,
    @Body('reason') reason?: string,
  ) {
    const adminId = (user?.role === AdminRole.SALON_OWNER || user?.role === AdminRole.SUPER_ADMIN)
      ? user.id
      : undefined;
    return this.appointmentsService.declineQuickBooking(salonId, appointmentId, adminId, reason);
  }

  @Post(':id/cancel')
  async cancelBooking(
    @CurrentSalonId() salonId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') appointmentId: string,
    @Body() context: CancelBookingContext,
  ) {
    return this.appointmentsService.cancelBooking(salonId, appointmentId, {
      ...context,
      source: context?.source || 'ADMIN_DASHBOARD',
      adminId: user?.id,
    });
  }

  @Post(':id/reschedule')
  async rescheduleAppointment(
    @CurrentSalonId() salonId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') appointmentId: string,
    @Body() dto: RescheduleAppointmentDto,
  ) {
    return this.appointmentsService.rescheduleAppointment(
      salonId,
      appointmentId,
      dto,
      user.id,
    );
  }

  @Patch(':id/stylist')
  async reassignStylist(
    @CurrentSalonId() salonId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') appointmentId: string,
    @Body() dto: ReassignStylistDto,
  ) {
    return this.appointmentsService.reassignStylist(
      salonId,
      appointmentId,
      dto,
      user.id,
    );
  }

  @Patch(':id/propose-reschedule')
  async proposeAdminReschedule(
    @CurrentSalonId() salonId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') appointmentId: string,
    @Body('newStartAt') newStartAt: string,
    @Body('newEndAt') newEndAt: string,
    @Body('proposedStylistId') proposedStylistId?: string,
  ) {
    return this.appointmentsService.proposeAdminReschedule(
      salonId,
      appointmentId,
      new Date(newStartAt),
      new Date(newEndAt),
      user.id,
      proposedStylistId,
    );
  }

  @Get(':id/eligible-addons')
  async getEligibleAddons(
    @CurrentSalonId() salonId: string,
    @Param('id') appointmentId: string,
  ) {
    return this.appointmentsService.getEligibleAddons(salonId, appointmentId);
  }

  @Post(':id/addons')
  async addAddon(
    @CurrentSalonId() salonId: string,
    @Param('id') appointmentId: string,
    @Body('serviceId') serviceId: string,
  ) {
    return this.appointmentsService.addServiceToAppointment(salonId, appointmentId, serviceId, {
      throwOnConflict: true,
    });
  }
}
