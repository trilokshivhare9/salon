import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service';
import { AvailabilityService } from '../../salon-admin/availability/availability.service';
import { AppointmentsService } from '../../salon-admin/appointments/appointments.service';
import { CreateAppointmentDto } from '../../salon-admin/appointments/dto/create-appointment.dto';
import { BookingSource } from '@prisma/client';
import { resolveSalonDirectionsUrl } from '../../../common/utils/location.utility';

@Injectable()
export class BookingService {
  constructor(
    private prisma: PrismaService,
    private availabilityService: AvailabilityService,
    private appointmentsService: AppointmentsService,
  ) {}

  async getSalonBySlug(slug: string) {
    const salon = await this.prisma.salon.findUnique({
      where: { slug },
      select: {
        id: true,
        name: true,
        slug: true,
        logoUrl: true,
        phone: true,
        email: true,
        address: true,
        city: true,
        state: true,
        country: true,
        latitude: true,
        longitude: true,
        googleMapsUrl: true,
        locationType: true,
        timezone: true,
        description: true,
        status: true,
        defaultStartTime: true,
        defaultEndTime: true,
        maxAdvanceDays: true,
        cancelWindowHours: true,
        allowSpecificStylist: true,
        services: {
          where: {
            status: 'ACTIVE',
            stylists: {
              some: {
                stylist: { status: 'ACTIVE' },
              },
            },
          },
          select: {
            id: true,
            name: true,
            description: true,
            price: true,
            durationMinutes: true,
            category: true,
          },
          orderBy: { category: 'asc' },
        },
        stylists: {
          where: { status: 'ACTIVE' },
          select: {
            id: true,
            name: true,
            profileImageUrl: true,
            services: { select: { serviceId: true } },
          },
        },
      },
    });

    if (!salon || salon.status !== 'ACTIVE') {
      throw new NotFoundException('Salon not found or inactive.');
    }

    const directionsUrl = resolveSalonDirectionsUrl(salon);

    return {
      ...salon,
      directionsUrl,
      allowSpecificStaff: salon.allowSpecificStylist,
      staff: salon.stylists,
    };
  }

  async getAvailability(
    slug: string,
    serviceIdOrIds: string | string[],
    date: string,
    staffId?: string,
    minLeadTimeMinutes?: number,
    excludeAppointmentId?: string,
    candidateStepMinutes?: number,
  ) {
    const salon = await this.getSalonBySlug(slug);
    return this.availabilityService.getAvailableSlots(
      salon.id,
      serviceIdOrIds,
      date,
      staffId,
      excludeAppointmentId,
      candidateStepMinutes,
      minLeadTimeMinutes,
    );
  }

  async createPublicAppointment(slug: string, dto: CreateAppointmentDto) {
    const salon = await this.getSalonBySlug(slug);
    dto.source = BookingSource.WEB;

    const appointment: any = await this.appointmentsService.createAppointment(
      salon.id,
      dto,
    );

    return {
      appointmentId: appointment.id,
      appointmentNumber: appointment.appointmentNumber,
      status: appointment.status,
      serviceName: appointment.serviceNameSnapshot || appointment.service?.name,
      stylistName: appointment.stylist?.name,
      staffName: appointment.stylist?.name, // backward compatibility
      appointmentDate: appointment.appointmentDate,
      startAt: appointment.startAt,
      endAt: appointment.endAt,
      price: appointment.price,
      customer: {
        name: appointment.user?.name || appointment.salonUser?.user?.name,
        phone: appointment.user?.phone || appointment.salonUser?.user?.phone,
      },
      salon: {
        name: salon.name,
        address: salon.address,
        phone: salon.phone,
      },
    };
  }
}
