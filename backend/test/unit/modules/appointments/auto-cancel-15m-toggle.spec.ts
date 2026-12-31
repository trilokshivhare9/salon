import { AppointmentStatus } from '@prisma/client';
import { AppointmentActionType } from '../../../../src/common/constants/booking-policy.constants';
import { RemindersService } from '../../../../src/modules/salon-admin/appointments/reminders/reminders.service';
import { WhatsAppTemplateService } from '../../../../src/modules/channels/whatsapp/services/whatsapp-template.service';

describe('15-Minute Arrival Auto-Cancel Toggle (RemindersService + WhatsAppTemplateService)', () => {
  let templateService: WhatsAppTemplateService;
  let mockPrisma: any;
  let mockRedis: any;
  let mockModifier: any;
  let mockWhatsApp: any;
  let mockAppointments: any;
  let remindersService: RemindersService;

  beforeEach(() => {
    templateService = new WhatsAppTemplateService();
    mockPrisma = {
      appointment: {
        findUnique: jest.fn(),
      },
    };
    mockRedis = {
      setAlarm: jest.fn().mockResolvedValue('OK'),
      clearAlarm: jest.fn().mockResolvedValue(1),
      isReady: jest.fn().mockReturnValue(true),
    };
    mockModifier = {
      modifyStatus: jest.fn().mockResolvedValue({}),
      syncAlarm: jest.fn().mockResolvedValue({ nextActionType: AppointmentActionType.AUTO_COMPLETE }),
    };
    mockWhatsApp = {
      sendMetaMessage: jest.fn().mockResolvedValue(true),
      canSendForSalon: jest.fn().mockReturnValue(true),
    };
    mockAppointments = {
      cancelBooking: jest.fn().mockResolvedValue({ status: AppointmentStatus.CANCELLED }),
    };

    remindersService = new RemindersService(
      mockPrisma,
      mockRedis,
      mockModifier,
      mockWhatsApp,
      mockAppointments,
      templateService,
    );
  });

  it('build15MinArrivalPrompt omits auto-cancel threat by default (OFF) and keeps all 3 action buttons', () => {
    const prompt = templateService.build15MinArrivalPrompt(
      'StyleSlot',
      'Rahul',
      'Aarav',
      '4:00 PM',
      'TRILO01',
      'appt-1',
    );

    expect(prompt.bodyText).not.toContain('automatically released');
    expect(prompt.bodyText).toContain('Please tap a button below to let us know your status.');
    expect(prompt.buttons.map((b) => b.title)).toEqual([
      "📍 I've Arrived",
      '🚗 On My Way',
      '❌ Cancel Visit',
    ]);
  });

  it('build15MinArrivalPrompt includes 10-minute auto-release warning when autoCancelEnabled is true', () => {
    const prompt = templateService.build15MinArrivalPrompt(
      'StyleSlot',
      'Rahul',
      'Aarav',
      '4:00 PM',
      'TRILO01',
      'appt-1',
      true,
    );

    expect(prompt.bodyText).toContain('automatically released');
    expect(prompt.buttons).toHaveLength(3);
  });

  it('executeAlarm(ARRIVAL_15M) sends non-cancelling prompt when salon autoCancelOn15mNoReply is false', async () => {
    mockPrisma.appointment.findUnique.mockResolvedValue({
      id: 'appt-arr-1',
      status: AppointmentStatus.CONFIRMED,
      startAt: new Date(Date.now() + 15 * 60 * 1000),
      endAt: new Date(Date.now() + 45 * 60 * 1000),
      reminder10mSentAt: null,
      clientEtaStatus: null,
      stylist: { name: 'Aarav' },
      salonUser: { user: { name: 'Rahul', phone: '+919999999999' } },
      salon: {
        id: 'salon-1',
        name: 'StyleSlot',
        status: 'ACTIVE',
        timezone: 'Asia/Kolkata',
        salonCode: 'TRILO01',
        whatsappAccount: { phoneNumberId: 'phone-1' },
        autoCancelOn15mNoReply: false,
      },
    });

    const outcome = await remindersService.executeAlarm('appt-arr-1', AppointmentActionType.ARRIVAL_15M);

    expect(outcome).toBe('STAGE_2_ARRIVAL');
    expect(mockWhatsApp.sendMetaMessage).toHaveBeenCalledWith(
      '+919999999999',
      expect.objectContaining({
        bodyText: expect.not.stringContaining('automatically released'),
      }),
      'phone-1',
      'salon-1',
    );
    expect(mockModifier.modifyStatus).toHaveBeenCalledWith(
      'salon-1',
      'appt-arr-1',
      expect.objectContaining({
        status: AppointmentStatus.CONFIRMED,
        reminder10mSentAt: expect.any(Date),
      }),
    );
  });

  it('executeAlarm(ARRIVAL_15M) sends 10m auto-release warning when salon autoCancelOn15mNoReply is true', async () => {
    mockPrisma.appointment.findUnique.mockResolvedValue({
      id: 'appt-arr-2',
      status: AppointmentStatus.CONFIRMED,
      startAt: new Date(Date.now() + 15 * 60 * 1000),
      endAt: new Date(Date.now() + 45 * 60 * 1000),
      reminder10mSentAt: null,
      clientEtaStatus: null,
      stylist: { name: 'Aarav' },
      salonUser: { user: { name: 'Rahul', phone: '+919999999999' } },
      salon: {
        id: 'salon-1',
        name: 'StyleSlot',
        status: 'ACTIVE',
        timezone: 'Asia/Kolkata',
        salonCode: 'TRILO01',
        whatsappAccount: { phoneNumberId: 'phone-1' },
        autoCancelOn15mNoReply: true,
      },
    });

    const outcome = await remindersService.executeAlarm('appt-arr-2', AppointmentActionType.ARRIVAL_15M);

    expect(outcome).toBe('STAGE_2_ARRIVAL');
    expect(mockWhatsApp.sendMetaMessage).toHaveBeenCalledWith(
      '+919999999999',
      expect.objectContaining({
        bodyText: expect.stringContaining('automatically released'),
      }),
      'phone-1',
      'salon-1',
    );
  });

  it('executeAlarm(CUTOFF_10M) skips cancellation and resyncs alarm when salon autoCancelOn15mNoReply is false', async () => {
    mockPrisma.appointment.findUnique.mockResolvedValue({
      id: 'appt-stale-cutoff',
      status: AppointmentStatus.CONFIRMED,
      clientEtaStatus: null,
      salon: {
        id: 'salon-1',
        name: 'StyleSlot',
        timezone: 'Asia/Kolkata',
        autoCancelOn15mNoReply: false,
      },
      salonUser: { user: { name: 'Rahul', phone: '+919999999999' } },
    });

    const outcome = await remindersService.executeAlarm('appt-stale-cutoff', AppointmentActionType.CUTOFF_10M);

    expect(outcome).toBeNull();
    expect(mockAppointments.cancelBooking).not.toHaveBeenCalled();
    expect(mockModifier.syncAlarm).toHaveBeenCalledWith('appt-stale-cutoff');
  });

  it('executeAlarm(CUTOFF_10M) cancels booking with GHOSTED_15M_ALERT when salon autoCancelOn15mNoReply is true', async () => {
    mockPrisma.appointment.findUnique.mockResolvedValue({
      id: 'appt-enabled-cutoff',
      status: AppointmentStatus.CONFIRMED,
      clientEtaStatus: null,
      salon: {
        id: 'salon-1',
        name: 'StyleSlot',
        timezone: 'Asia/Kolkata',
        autoCancelOn15mNoReply: true,
      },
      salonUser: { user: { name: 'Rahul', phone: '+919999999999' } },
    });

    const outcome = await remindersService.executeAlarm('appt-enabled-cutoff', AppointmentActionType.CUTOFF_10M);

    expect(outcome).toBe('STAGE_2_CUTOFF');
    expect(mockAppointments.cancelBooking).toHaveBeenCalledWith('salon-1', 'appt-enabled-cutoff', {
      source: 'SYSTEM_AUTO_CUTOFF',
      fault: 'CLIENT',
      reasonCategory: 'CLIENT_UNRESPONSIVE',
      reason: 'GHOSTED_15M_ALERT',
    });
  });
});
