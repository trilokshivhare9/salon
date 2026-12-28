import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
} from '@nestjs/common';
import { BookingService } from './booking.service';
import { CreateAppointmentDto } from '../../salon-admin/appointments/dto/create-appointment.dto';
import { Public } from '../../../common/decorators/public.decorator';

@Public()
@Controller('booking')
export class BookingController {
  constructor(private readonly bookingService: BookingService) {}

  @Get(':salonSlug')
  async getSalon(@Param('salonSlug') salonSlug: string) {
    return this.bookingService.getSalonBySlug(salonSlug);
  }

  @Get(':salonSlug/availability')
  async getAvailability(
    @Param('salonSlug') salonSlug: string,
    @Query('serviceId') serviceId: string | undefined,
    @Query('serviceIds') serviceIds: string | string[] | undefined,
    @Query('date') date: string,
    @Query('staffId') staffId?: string,
    @Query('minLeadTimeMinutes') minLeadTimeMinutes?: string,
    @Query('excludeAppointmentId') excludeAppointmentId?: string,
    @Query('stepMinutes') stepMinutes?: string,
  ) {
    const rawList = Array.isArray(serviceIds)
      ? serviceIds
      : typeof serviceIds === 'string'
        ? serviceIds.split(',')
        : [];
    const parsedIds = Array.from(
      new Set(
        [...rawList, ...(serviceId ? [serviceId] : [])]
          .map((id) => id.trim())
          .filter(Boolean),
      ),
    );
    const parsedStep = stepMinutes ? parseInt(stepMinutes, 10) : undefined;
    const validStep =
      parsedStep && Number.isFinite(parsedStep) && parsedStep >= 15 && parsedStep <= 60
        ? parsedStep
        : undefined;

    return this.bookingService.getAvailability(
      salonSlug,
      parsedIds.length > 0 ? parsedIds : serviceId || '',
      date,
      staffId,
      minLeadTimeMinutes ? parseInt(minLeadTimeMinutes, 10) : undefined,
      excludeAppointmentId?.trim() || undefined,
      validStep,
    );
  }

  @Post(':salonSlug/appointments')
  async createAppointment(
    @Param('salonSlug') salonSlug: string,
    @Body() dto: CreateAppointmentDto,
  ) {
    return this.bookingService.createPublicAppointment(salonSlug, dto);
  }
}
