import { AppointmentStatus, ClientEtaStatus } from '@prisma/client';
import { RemindersService } from './reminders.service';
import { AppointmentActionType } from '../../../../common/constants/booking-policy.constants';

describe('RemindersService AUTO_COMPLETE receipt guard', () => {
  const buildService = (appointmentOverrides: Partial<any> = {}) => {
    const baseAppointment = {
      id: 'appt-1',
      status: AppointmentStatus.SEATED_IN_CHAIR,
      clientEtaStatus: null,
      serviceNameSnapshot: 'Beard Trim',
      price: 250,
      stylist: { id: 'st-1', name: 'Rohan' },
      service: { name: 'Beard Trim' },
      salon: {
        id: 'salon-1',
        name: 'Royal Cuts',
        salonCode: 'ROY1',
        status: 'ACTIVE',
        timezone: 'Asia/Kolkata',
        whatsappAccount: { phoneNumberId: 'phone-1' },
      },
      salonUser: {
        id: 'su-1',
        user: { id: 'u-1', name: 'Trilok', phone: '+919999999999' },
      },
      ...appointmentOverrides,
    };

    const prisma: any = {
      appointment: {
        findUnique: jest.fn().mockResolvedValue(baseAppointment),
      },
    };
    const redisService: any = { clearAlarm: jest.fn().mockResolvedValue(undefined) };
    const modifierService: any = {
      modifyStatus: jest.fn().mockResolvedValue({}),
      syncAlarm: jest.fn().mockResolvedValue({}),
    };
    const whatsAppService: any = {
      canSendForSalon: jest.fn().mockReturnValue(true),
      sendCompletedReceipt: jest.fn().mockResolvedValue(true),
    };
    const appointmentsService: any = {};
    const whatsAppTemplateService: any = {};

    const service = new RemindersService(
      prisma,
      redisService,
      modifierService,
      whatsAppService,
      appointmentsService,
      whatsAppTemplateService,
    );

    return { service, modifierService, whatsAppService };
  };

  it('sends completion receipt when client was SEATED_IN_CHAIR', async () => {
    const { service, whatsAppService } = buildService({
      status: AppointmentStatus.SEATED_IN_CHAIR,
    });

    const outcome = await service.executeAlarm('appt-1', AppointmentActionType.AUTO_COMPLETE);

    expect(outcome).toBe('AUTO_COMPLETE');
    expect(whatsAppService.sendCompletedReceipt).toHaveBeenCalledWith(
      expect.objectContaining({
        salonId: 'salon-1',
        appointmentId: 'appt-1',
        userPhone: '+919999999999',
      }),
    );
  });

  it('sends completion receipt when client was CHECKED_IN', async () => {
    const { service, whatsAppService } = buildService({
      status: AppointmentStatus.CHECKED_IN,
    });

    await service.executeAlarm('appt-1', AppointmentActionType.AUTO_COMPLETE);
    expect(whatsAppService.sendCompletedReceipt).toHaveBeenCalledTimes(1);
  });

  it('sends completion receipt when status is CONFIRMED and clientEtaStatus is ARRIVED', async () => {
    const { service, whatsAppService } = buildService({
      status: AppointmentStatus.CONFIRMED,
      clientEtaStatus: ClientEtaStatus.ARRIVED,
    });

    await service.executeAlarm('appt-1', AppointmentActionType.AUTO_COMPLETE);
    expect(whatsAppService.sendCompletedReceipt).toHaveBeenCalledTimes(1);
  });

  it('does NOT send feedback prompt for unattended CONFIRMED booking without ARRIVED status', async () => {
    const { service, modifierService, whatsAppService } = buildService({
      status: AppointmentStatus.CONFIRMED,
      clientEtaStatus: null,
    });

    const outcome = await service.executeAlarm('appt-1', AppointmentActionType.AUTO_COMPLETE);

    expect(outcome).toBe('AUTO_COMPLETE');
    expect(modifierService.modifyStatus).toHaveBeenCalledWith(
      'salon-1',
      'appt-1',
      expect.objectContaining({ status: AppointmentStatus.COMPLETED }),
    );
    expect(whatsAppService.sendCompletedReceipt).not.toHaveBeenCalled();
  });
});
