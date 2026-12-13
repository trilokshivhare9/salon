import * as crypto from 'crypto';
import { BookingSource, ConversationState, SalonStatus, ServiceGender } from '@prisma/client';
import { DateTime } from 'luxon';
import { WhatsAppFlowCryptoService } from '../../../../src/modules/channels/whatsapp/flows/whatsapp-flow-crypto.service';
import { WhatsAppFlowService } from '../../../../src/modules/channels/whatsapp/flows/whatsapp-flow.service';
import { BookingAction } from '../../../../src/modules/channels/whatsapp/actions/booking.action';
import { WhatsAppTemplateService } from '../../../../src/modules/channels/whatsapp/services/whatsapp-template.service';

describe('WhatsApp Flow Booking — Crypto, Cart Engine & Fallback', () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });

  function makeConfigService(overrides: Record<string, any> = {}) {
    const map: Record<string, any> = {
      nodeEnv: 'development',
      'jwt.secret': 'test-jwt-secret-min-32-chars-xxxxxxxxxxxx',
      'whatsapp.flowPrivateKey': privateKey,
      'whatsapp.metaAppSecret': 'test-app-secret',
      'whatsapp.flowTokenSecret': 'test-flow-token-secret',
      'whatsapp.flowId': '1581517863044075',
      'whatsapp.flowMode': 'draft',
      'whatsapp.phoneNumberId': '1344691785393273',
      ...overrides,
    };
    return {
      get: jest.fn((k: string) => map[k]),
    } as any;
  }

  function encryptLikeMeta(payload: Record<string, any>) {
    const aesKey = crypto.randomBytes(16);
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv('aes-128-gcm', aesKey, iv);
    const encryptedData = Buffer.concat([
      cipher.update(JSON.stringify(payload), 'utf8'),
      cipher.final(),
      cipher.getAuthTag(),
    ]);
    const encryptedAesKey = crypto.publicEncrypt(
      { key: publicKey, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' },
      aesKey,
    );
    return {
      body: {
        encrypted_aes_key: encryptedAesKey.toString('base64'),
        encrypted_flow_data: encryptedData.toString('base64'),
        initial_vector: iv.toString('base64'),
      },
      aesKey,
      iv,
    };
  }

  function decryptMetaResponse(base64Resp: string, aesKey: Buffer, reqIv: Buffer) {
    const flippedIv = Buffer.alloc(reqIv.length);
    for (let i = 0; i < reqIv.length; i++) flippedIv[i] = reqIv[i] ^ 0xff;
    const raw = Buffer.from(base64Resp, 'base64');
    const decipher = crypto.createDecipheriv('aes-128-gcm', aesKey, flippedIv);
    decipher.setAuthTag(raw.subarray(-16));
    const json = Buffer.concat([decipher.update(raw.subarray(0, -16)), decipher.final()]).toString('utf8');
    return JSON.parse(json);
  }

  describe('WhatsAppFlowCryptoService', () => {
    it('roundtrips Meta RSA-2048 OAEP + AES-128-GCM request & bitwise-inverted IV response', () => {
      const cryptoSvc = new WhatsAppFlowCryptoService(makeConfigService());
      const { body, aesKey, iv } = encryptLikeMeta({ version: '3.0', action: 'ping' });

      const decrypted = cryptoSvc.decryptRequest(body);
      expect(decrypted.decryptedBody).toEqual({ version: '3.0', action: 'ping' });

      const encryptedResp = cryptoSvc.encryptResponse(
        { version: '3.0', data: { status: 'active' } },
        decrypted.aesKeyBuffer,
        decrypted.initialVectorBuffer,
      );
      expect(decryptMetaResponse(encryptedResp, aesKey, iv)).toEqual({
        version: '3.0',
        data: { status: 'active' },
      });
    });

    it('verifies X-Hub-Signature-256 strictly and rejects tampered payloads', () => {
      const cryptoSvc = new WhatsAppFlowCryptoService(makeConfigService());
      const rawBody = Buffer.from('{"hello":"world"}', 'utf8');
      const sig = 'sha256=' + crypto.createHmac('sha256', 'test-app-secret').update(rawBody).digest('hex');

      expect(cryptoSvc.verifySignature(rawBody, sig)).toBe(true);
      expect(cryptoSvc.verifySignature(Buffer.from('{"hello":"tampered"}', 'utf8'), sig)).toBe(false);
      expect(cryptoSvc.verifySignature(rawBody, 'sha256=deadbeef')).toBe(false);
    });

    it('fails closed in production when META_APP_SECRET is missing', () => {
      const cryptoSvc = new WhatsAppFlowCryptoService(
        makeConfigService({ nodeEnv: 'production', 'whatsapp.metaAppSecret': '' }),
      );
      expect(cryptoSvc.verifySignature(Buffer.from('{}'), undefined)).toBe(false);
    });

    it('signs and validates flow_token while rejecting tampered or expired tokens', () => {
      const cryptoSvc = new WhatsAppFlowCryptoService(makeConfigService());
      const token = cryptoSvc.signFlowToken({
        salonId: 'salon-1',
        customerPhone: '919999999999',
        phoneNumberId: '1344691785393273',
        nonce: 'abc12345',
      });
      const verified = cryptoSvc.verifyFlowToken(token);
      expect(verified?.sid).toBe('salon-1');
      expect(verified?.ph).toBe('919999999999');

      // Tamper token
      const tampered = 'X' + token.slice(1);
      expect(cryptoSvc.verifyFlowToken(tampered)).toBeNull();

      // Expired token
      const expired = cryptoSvc.signFlowToken(
        { salonId: 'salon-1', customerPhone: '919999999999', phoneNumberId: '134', nonce: 'n1' },
        -10,
      );
      expect(cryptoSvc.verifyFlowToken(expired)).toBeNull();
    });
  });

  describe('WhatsAppFlowService', () => {
    const salonFixture = {
      id: 'salon-1',
      name: 'Glam Studio',
      status: SalonStatus.ACTIVE,
      timezone: 'Asia/Kolkata',
      maxAdvanceDays: 3,
      serviceCategories: [
        { id: 'cat-hair', name: 'Hair' },
        { id: 'cat-skin', name: 'Skin' },
      ],
      services: [
        { id: 'svc-cut', name: 'Haircut', price: 300, durationMinutes: 30, categoryId: 'cat-hair', targetGender: ServiceGender.UNISEX },
        { id: 'svc-beard', name: 'Beard Trim', price: 150, durationMinutes: 15, categoryId: 'cat-hair', targetGender: ServiceGender.MALE },
        { id: 'svc-facial', name: 'Cleanup Facial', price: 600, durationMinutes: 45, categoryId: 'cat-skin', targetGender: ServiceGender.UNISEX },
        { id: 'svc-detan', name: 'D-Tan', price: 400, durationMinutes: 30, categoryId: 'cat-skin', targetGender: ServiceGender.UNISEX },
        { id: 'svc-spa', name: 'Head Spa', price: 500, durationMinutes: 30, categoryId: 'cat-skin', targetGender: ServiceGender.UNISEX },
        { id: 'svc-wax', name: 'Face Wax', price: 250, durationMinutes: 20, categoryId: 'cat-skin', targetGender: ServiceGender.FEMALE },
      ],
    };

    function createFlowTestHarness(overrides: { salon?: any; blocked?: boolean; user?: any } = {}) {
      const cryptoSvc = new WhatsAppFlowCryptoService(makeConfigService());
      const prisma: any = {
        user: {
          findFirst: jest.fn().mockResolvedValue(
            overrides.user !== undefined ? overrides.user : { id: 'user-1', name: 'Aarav', phone: '919999999999' },
          ),
          update: jest.fn().mockResolvedValue({}),
        },
        salonUser: {
          findUnique: jest.fn().mockResolvedValue(
            overrides.blocked ? { isBookingBlocked: true, yearlyNoShowCount: 3 } : { isBookingBlocked: false, yearlyNoShowCount: 0 },
          ),
        },
        appointment: { findFirst: jest.fn().mockResolvedValue(null) },
        conversation: { findUnique: jest.fn().mockResolvedValue({ id: 'conv-1' }) },
      };

      const availabilityService: any = {
        getQualifiedStylists: jest.fn().mockResolvedValue([{ id: 'st-1', name: 'Vicram' }]),
        findAvailableDates: jest.fn().mockResolvedValue([
          { dateStr: DateTime.now().setZone('Asia/Kolkata').plus({ days: 1 }).toISODate(), displayLabel: 'Tomorrow' },
        ]),
        getAvailableSlots: jest.fn().mockResolvedValue({
          availableSlots: Array.from({ length: 24 }, (_, idx) => {
            const totalMin = 9 * 60 + idx * 30;
            const hh = String(Math.floor(totalMin / 60)).padStart(2, '0');
            const mm = String(totalMin % 60).padStart(2, '0');
            return { startTime: `${hh}:${mm}` };
          }),
        }),
      };

      const appointmentsService: any = {
        createAppointment: jest.fn().mockResolvedValue({
          id: 'appt-1',
          startAt: DateTime.now().setZone('Asia/Kolkata').plus({ days: 1 }).toJSDate(),
          price: 900,
          stylist: { name: 'Vicram' },
          service: { name: 'Haircut' },
          services: [
            { serviceNameSnapshot: 'Haircut' },
            { serviceNameSnapshot: 'Cleanup Facial' },
          ],
        }),
      };

      const sender: any = { cleanPhone: (p: string) => p.replace(/\D/g, ''), sendMetaMessage: jest.fn().mockResolvedValue(true) };
      const templates = new WhatsAppTemplateService();
      const sessionService: any = { updateConversationState: jest.fn().mockResolvedValue({}) };
      const catalogCache: any = { getCachedSalon: jest.fn().mockResolvedValue(overrides.salon || salonFixture) };
      const redis: any = { isReady: () => false };

      const flowService = new WhatsAppFlowService(
        prisma,
        redis,
        catalogCache,
        availabilityService,
        appointmentsService,
        sender,
        templates,
        sessionService,
        cryptoSvc,
      );

      const flowToken = cryptoSvc.signFlowToken({
        salonId: 'salon-1',
        customerPhone: '919999999999',
        phoneNumberId: '1344691785393273',
        nonce: 'test-nonce-1',
      });

      return { flowService, flowToken, availabilityService, appointmentsService, sender, prisma };
    }

    it('responds active to Meta ping health check', async () => {
      const { flowService } = createFlowTestHarness();
      const res = await flowService.handleDecryptedAction({ version: '3.0', action: 'ping' });
      expect(res).toEqual({ version: '3.0', data: { status: 'active' } });
    });

    it('preserves multi-category service cart across category switches, passes 30m step, and caps slots <= 20', async () => {
      const { flowService, flowToken, availabilityService, appointmentsService, sender } = createFlowTestHarness();

      // 1. INIT
      const initRes = await flowService.handleDecryptedAction({
        version: '3.0',
        action: 'INIT',
        flow_token: flowToken,
      });
      expect(initRes.screen).toBe('SERVICES_SCREEN');
      expect(initRes.data.show_gender).toBe(true);
      expect(initRes.data.init_category_id).toBe('cat-hair');

      // 2. Select Haircut in Hair category
      const pickHair = await flowService.handleDecryptedAction({
        version: '3.0',
        action: 'data_exchange',
        screen: 'SERVICES_SCREEN',
        flow_token: flowToken,
        data: { action_cmd: 'select_service', category_id: 'cat-hair', service_ids: ['svc-cut'] },
      });
      expect(pickHair.data.cart_summary).toContain('Haircut');
      expect(pickHair.data.init_services).toEqual(['svc-cut']);

      // 3. Switch to Skin category -> Haircut stays in cart while Skin starts unchecked
      const switchSkin = await flowService.handleDecryptedAction({
        version: '3.0',
        action: 'data_exchange',
        screen: 'SERVICES_SCREEN',
        flow_token: flowToken,
        data: { action_cmd: 'select_category', category_id: 'cat-skin', service_ids: ['svc-cut'] },
      });
      expect(switchSkin.data.init_category_id).toBe('cat-skin');
      expect(switchSkin.data.init_services).toEqual([]);
      expect(switchSkin.data.cart_summary).toContain('Haircut');

      // 4. Select Cleanup Facial in Skin -> cart merges Haircut + Cleanup Facial (75 mins, ₹900)
      const pickSkin = await flowService.handleDecryptedAction({
        version: '3.0',
        action: 'data_exchange',
        screen: 'SERVICES_SCREEN',
        flow_token: flowToken,
        data: { action_cmd: 'select_service', category_id: 'cat-skin', service_ids: ['svc-facial'] },
      });
      expect(pickSkin.data.cart_summary).toContain('Selected (2): Haircut + Cleanup Facial • ₹900 • 75 mins');

      // 5. Switch back to Hair -> Haircut still ticked via init-value
      const backToHair = await flowService.handleDecryptedAction({
        version: '3.0',
        action: 'data_exchange',
        screen: 'SERVICES_SCREEN',
        flow_token: flowToken,
        data: { action_cmd: 'select_category', category_id: 'cat-hair', service_ids: ['svc-facial'] },
      });
      expect(backToHair.data.init_services).toEqual(['svc-cut']);

      // 6. Click Next: Pick Slot -> transitions to SLOT_SCREEN with <= 20 chips & period filter
      const nextSlots = await flowService.handleDecryptedAction({
        version: '3.0',
        action: 'data_exchange',
        screen: 'SERVICES_SCREEN',
        flow_token: flowToken,
        data: { action_cmd: 'next_to_slots', category_id: 'cat-hair', service_ids: ['svc-cut'] },
      });
      expect(nextSlots.screen).toBe('SLOT_SCREEN');
      expect(nextSlots.data.show_period_filter).toBe(true);
      expect(nextSlots.data.slots.length).toBeLessThanOrEqual(20);
      expect(availabilityService.getAvailableSlots).toHaveBeenCalledWith(
        'salon-1',
        ['svc-cut', 'svc-facial'],
        expect.any(String),
        undefined,
        undefined,
        30,
      );

      // 7. Confirm Booking -> atomically creates multi-service appointment & closes Flow
      const targetDate = DateTime.now().setZone('Asia/Kolkata').plus({ days: 1 }).toISODate();
      const confirmRes = await flowService.handleDecryptedAction({
        version: '3.0',
        action: 'data_exchange',
        screen: 'SLOT_SCREEN',
        flow_token: flowToken,
        data: {
          action_cmd: 'confirm_booking',
          stylist_id: 'st-1',
          date: targetDate,
          time_slot: '10:30',
        },
      });
      expect(confirmRes.screen).toBe('SUCCESS');
      expect(appointmentsService.createAppointment).toHaveBeenCalledWith(
        'salon-1',
        expect.objectContaining({
          serviceIds: ['svc-cut', 'svc-facial'],
          stylistId: 'st-1',
          date: targetDate,
          startTime: '10:30',
          source: BookingSource.WHATSAPP,
        }),
      );
      expect(sender.sendMetaMessage).toHaveBeenCalledWith(
        '919999999999',
        expect.objectContaining({ bodyText: expect.stringContaining('Haircut + Cleanup Facial') }),
        '1344691785393273',
        'salon-1',
      );
    });

    it('recovers inline on SLOT_SCREEN when concurrent booking takes the chosen slot', async () => {
      const { flowService, flowToken, appointmentsService } = createFlowTestHarness();
      appointmentsService.createAppointment.mockRejectedValueOnce(new Error('Slot conflict'));

      await flowService.handleDecryptedAction({ version: '3.0', action: 'INIT', flow_token: flowToken });
      await flowService.handleDecryptedAction({
        version: '3.0',
        action: 'data_exchange',
        screen: 'SERVICES_SCREEN',
        flow_token: flowToken,
        data: { action_cmd: 'select_service', category_id: 'cat-hair', service_ids: ['svc-cut'] },
      });

      const targetDate = DateTime.now().setZone('Asia/Kolkata').plus({ days: 1 }).toISODate();
      const res = await flowService.handleDecryptedAction({
        version: '3.0',
        action: 'data_exchange',
        screen: 'SLOT_SCREEN',
        flow_token: flowToken,
        data: {
          action_cmd: 'confirm_booking',
          stylist_id: 'any',
          date: targetDate,
          time_slot: '10:30',
        },
      });

      expect(res.screen).toBe('SLOT_SCREEN');
      expect(res.data.has_error).toBe(true);
      expect(res.data.error_message).toContain('just taken');
    });

    it('blocks 3-strike customers inside Flow INIT', async () => {
      const { flowService, flowToken } = createFlowTestHarness({ blocked: true });
      const res = await flowService.handleDecryptedAction({
        version: '3.0',
        action: 'INIT',
        flow_token: flowToken,
      });
      expect(res.data.has_error).toBe(true);
      expect(res.data.error_message).toContain('blocked');
    });
  });

  describe('BookingAction Feature-Flag Fallback', () => {
    it('falls back to legacy chat menus when WHATSAPP_FLOW_ID is unset or request comes from Simulator', async () => {
      const sender = { cleanPhone: (p: string) => p, sendMetaMessage: jest.fn().mockResolvedValue(true) } as any;
      const templates = new WhatsAppTemplateService();
      const session = { updateConversationState: jest.fn().mockResolvedValue({}) } as any;
      const cryptoSvc = new WhatsAppFlowCryptoService(makeConfigService({ 'whatsapp.flowId': '' }));
      const flowSvc = { initializeFlowSession: jest.fn() } as any;

      const action = new BookingAction(
        {} as any,
        sender,
        templates,
        session,
        {} as any,
        {} as any,
        {} as any,
        undefined,
        makeConfigService({ 'whatsapp.flowId': '' }),
        cryptoSvc,
        flowSvc,
      );

      const baseCtx: any = {
        input: 'btn_book',
        normalizedInput: 'btn_book',
        cleanNumber: '919999999999',
        phoneNumberId: '1344691785393273',
        salonId: 'salon-1',
        conversation: { id: 'conv-1', state: ConversationState.START },
        salonUser: { isBookingBlocked: false, yearlyNoShowCount: 0 },
        salon: {
          id: 'salon-1',
          name: 'Glam Studio',
          services: [{ id: 's1', targetGender: ServiceGender.MALE }],
          serviceCategories: [{ id: 'c1', name: 'Hair' }],
          staff: [{ id: 'st1', name: 'Vicram' }],
        },
      };

      const res1 = await action.handle(baseCtx);
      expect(res1.state).toBe(ConversationState.SELECT_CATEGORY);
      expect(flowSvc.initializeFlowSession).not.toHaveBeenCalled();

      // Enabled config but from simulator -> must still run legacy menu
      const actionEnabled = new BookingAction(
        {} as any,
        sender,
        templates,
        session,
        {} as any,
        {} as any,
        {} as any,
        undefined,
        makeConfigService({ 'whatsapp.flowId': '1581517863044075' }),
        cryptoSvc,
        flowSvc,
      );
      const resSim = await actionEnabled.handle({ ...baseCtx, phoneNumberId: 'simulator' });
      expect(resSim.state).toBe(ConversationState.SELECT_CATEGORY);
      expect(flowSvc.initializeFlowSession).not.toHaveBeenCalled();
    });
  });
});
