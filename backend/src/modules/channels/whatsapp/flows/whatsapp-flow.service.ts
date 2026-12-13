import { Injectable, Logger, Inject, Optional, forwardRef } from '@nestjs/common';
import { AppointmentStatus, BookingSource, ConversationState, SalonStatus, ServiceGender } from '@prisma/client';
import { PrismaService } from '../../../../database/prisma.service';
import { RedisService } from '../../../../database/redis.service';
import { AvailabilityService } from '../../../salon-admin/availability/availability.service';
import { AppointmentsService } from '../../../salon-admin/appointments/appointments.service';
import { BOOKING_POLICY, QUICK_BOOKING_POLICY } from '../../../../common/constants/booking-policy.constants';
import { TimeUtility } from '../../../../common/utils/time.utility';
import { PhoneUtility } from '../../../../common/utils/phone.utility';
import { CatalogCacheService } from '../actions/shared/catalog-cache.service';
import { ActionUtils, ACTIVE_LOCK_BOOKING_STATUSES } from '../actions/shared/action-utils';
import { WhatsAppSenderService } from '../services/whatsapp-sender.service';
import { WhatsAppTemplateService } from '../services/whatsapp-template.service';
import { WhatsAppSessionService } from '../services/whatsapp-session.service';
import { WhatsAppService } from '../whatsapp.service';
import { WhatsAppFlowCryptoService, FlowTokenPayload } from './whatsapp-flow-crypto.service';

export interface FlowCartSession {
  salonId: string;
  customerPhone: string;
  phoneNumberId: string;
  gender: ServiceGender | null;
  activeCategoryId: string;
  cartIds: string[];
  updatedAt: number;
}

type SlotPeriod = 'MORNING' | 'AFTERNOON' | 'EVENING';

const MAX_FLOW_CART_SERVICES = 5;
const FLOW_SESSION_TTL_SEC = 1800; // 30 minutes
const MAX_CHIPS_PER_GROUP = 20;

@Injectable()
export class WhatsAppFlowService {
  private readonly logger = new Logger(WhatsAppFlowService.name);
  private readonly memoryCartFallback = new Map<string, FlowCartSession>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly catalogCache: CatalogCacheService,
    private readonly availabilityService: AvailabilityService,
    @Inject(forwardRef(() => AppointmentsService))
    private readonly appointmentsService: AppointmentsService,
    private readonly sender: WhatsAppSenderService,
    private readonly templates: WhatsAppTemplateService,
    private readonly sessionService: WhatsAppSessionService,
    private readonly cryptoService: WhatsAppFlowCryptoService,
    @Inject(forwardRef(() => WhatsAppService))
    @Optional() private readonly whatsAppService?: WhatsAppService,
  ) {}

  private cartKey(nonce: string): string {
    return `whatsapp:flow:cart:${nonce}`;
  }

  public async initializeFlowSession(input: {
    salonId: string;
    customerPhone: string;
    phoneNumberId: string;
    nonce: string;
    gender?: ServiceGender | null;
    activeCategoryId?: string;
  }): Promise<void> {
    const state: FlowCartSession = {
      salonId: input.salonId,
      customerPhone: input.customerPhone,
      phoneNumberId: input.phoneNumberId,
      gender: input.gender || null,
      activeCategoryId: input.activeCategoryId || '',
      cartIds: [],
      updatedAt: Date.now(),
    };
    await this.saveSession(input.nonce, state);
  }

  private async loadSession(nonce: string, token: FlowTokenPayload): Promise<FlowCartSession> {
    const fallback: FlowCartSession = {
      salonId: token.sid,
      customerPhone: token.ph,
      phoneNumberId: token.pid,
      gender: null,
      activeCategoryId: '',
      cartIds: [],
      updatedAt: Date.now(),
    };

    try {
      if (this.redis?.isReady()) {
        const raw = await this.redis.client.get(this.cartKey(nonce));
        if (raw) {
          return { ...fallback, ...JSON.parse(raw) };
        }
      }
    } catch (err: any) {
      this.logger.warn(`[FlowService] Redis load fallback: ${err?.message || err}`);
    }

    const mem = this.memoryCartFallback.get(nonce);
    if (mem && Date.now() - mem.updatedAt < FLOW_SESSION_TTL_SEC * 1000) {
      return { ...fallback, ...mem };
    }

    return fallback;
  }

  private async saveSession(nonce: string, state: FlowCartSession): Promise<void> {
    state.updatedAt = Date.now();
    this.memoryCartFallback.set(nonce, state);
    if (this.memoryCartFallback.size > 2000) {
      const oldestKey = this.memoryCartFallback.keys().next().value;
      if (oldestKey) this.memoryCartFallback.delete(oldestKey);
    }

    try {
      if (this.redis?.isReady()) {
        await this.redis.client.set(
          this.cartKey(nonce),
          JSON.stringify(state),
          'EX',
          FLOW_SESSION_TTL_SEC,
        );
      }
    } catch (err: any) {
      this.logger.warn(`[FlowService] Redis save fallback: ${err?.message || err}`);
    }
  }

  private async clearSession(nonce: string): Promise<void> {
    this.memoryCartFallback.delete(nonce);
    try {
      if (this.redis?.isReady()) {
        await this.redis.client.del(this.cartKey(nonce));
      }
    } catch {
      // non-fatal cleanup
    }
  }

  private async sendMessage(
    toPhone: string,
    payload: any,
    phoneNumberId?: string,
    salonId?: string,
  ): Promise<boolean> {
    if (this.whatsAppService) {
      return this.whatsAppService.sendMetaMessage(toPhone, payload, phoneNumberId, salonId);
    }
    return this.sender.sendMetaMessage(toPhone, payload, phoneNumberId, salonId);
  }

  private normalizeStringOrFirst(val: unknown): string {
    if (Array.isArray(val)) {
      return typeof val[0] === 'string' ? val[0].trim() : '';
    }
    return typeof val === 'string' ? val.trim() : '';
  }

  private normalizeStringArray(val: unknown): string[] {
    if (!Array.isArray(val)) return [];
    return val.map((v) => String(v || '').trim()).filter(Boolean);
  }

  /**
   * Main dispatcher for decrypted Meta Flow Data Exchange requests.
   */
  public async handleDecryptedAction(body: Record<string, any>): Promise<Record<string, any>> {
    const version = body?.version || '3.0';
    const action = String(body?.action || '').trim();

    if (action === 'ping') {
      return {
        version,
        data: { status: 'active' },
      };
    }

    const tokenPayload = this.cryptoService.verifyFlowToken(body?.flow_token);
    if (!tokenPayload) {
      return {
        version,
        screen: body?.screen || 'SERVICES_SCREEN',
        data: {
          error_message: 'This booking form has expired. Please tap Book Appointment again in chat.',
          has_error: true,
        },
      };
    }

    const salon = await this.catalogCache.getCachedSalon(tokenPayload.sid);
    if (!salon || salon.status !== SalonStatus.ACTIVE) {
      return this.buildServicesScreenError(
        version,
        'This salon is currently inactive or unavailable for booking.',
      );
    }

    const customerContext = await this.loadCustomerGuards(tokenPayload.sid, tokenPayload.ph);
    if (customerContext.blockReason) {
      return this.buildServicesScreenError(version, customerContext.blockReason);
    }

    const session = await this.loadSession(tokenPayload.nonce, tokenPayload);
    const data = body?.data || {};

    if (action === 'INIT') {
      return this.handleInit(version, tokenPayload, salon, session);
    }

    if (action === 'BACK') {
      return this.buildServicesScreenResponse(version, salon, session);
    }

    if (action === 'data_exchange') {
      const cmd = String(data?.action_cmd || '').trim();
      const screen = String(body?.screen || '').trim();

      if (
        screen === 'SERVICES_SCREEN' ||
        ['select_gender', 'select_category', 'select_service', 'next_to_slots'].includes(cmd)
      ) {
        return this.handleServicesScreenAction(
          version,
          tokenPayload,
          salon,
          session,
          customerContext,
          cmd,
          data,
        );
      }

      if (
        screen === 'SLOT_SCREEN' ||
        ['select_stylist', 'select_date', 'select_period', 'confirm_booking'].includes(cmd)
      ) {
        return this.handleSlotScreenAction(
          version,
          tokenPayload,
          salon,
          session,
          customerContext,
          cmd,
          data,
        );
      }
    }

    return this.buildServicesScreenResponse(version, salon, session);
  }

  private async loadCustomerGuards(salonId: string, customerPhone: string) {
    const cleanPhone = this.sender.cleanPhone(customerPhone);
    const phoneVariants = PhoneUtility.queryVariants(cleanPhone);

    const user = await this.prisma.user.findFirst({
      where: { phone: { in: phoneVariants } },
    });

    const salonUser = user
      ? await this.prisma.salonUser.findUnique({
          where: { salonId_userId: { salonId, userId: user.id } },
        })
      : null;

    if (salonUser?.isBookingBlocked || (salonUser?.yearlyNoShowCount ?? 0) >= 3) {
      return {
        user,
        salonUser,
        blockReason:
          'Your account is blocked from booking due to 3 missed appointments. Please contact the salon desk.',
      };
    }

    if (user?.id) {
      const crossSalonLock = await ActionUtils.findActiveBookingLock(this.prisma, user.id, salonId);
      if (crossSalonLock) {
        return {
          user,
          salonUser,
          blockReason: `You already have an active booking at ${crossSalonLock.salon?.name || 'another salon'}. Complete or cancel it first.`,
        };
      }

      const sameSalonActive = await this.prisma.appointment.findFirst({
        where: {
          salonId,
          salonUser: { userId: user.id },
          status: { in: ACTIVE_LOCK_BOOKING_STATUSES },
        },
        select: { id: true },
      });
      if (sameSalonActive) {
        return {
          user,
          salonUser,
          blockReason:
            'You already have an active appointment at this salon. Manage it from Main Menu -> My Appointment.',
        };
      }
    }

    return { user, salonUser, blockReason: null as string | null };
  }

  private resolveSalonGenderMode(salon: any): {
    isSingleGender: boolean;
    defaultGender: ServiceGender;
    genders: Array<{ id: string; title: string }>;
  } {
    const services: any[] = salon?.services || [];
    const distinctSpecificGenders = new Set(
      services.map((s) => s.targetGender || s.gender).filter((g) => g && g !== 'UNISEX'),
    );

    if (distinctSpecificGenders.size === 1) {
      const only = Array.from(distinctSpecificGenders)[0] as ServiceGender;
      return {
        isSingleGender: true,
        defaultGender: only,
        genders: [{ id: only, title: only === 'MALE' ? 'Men' : 'Women' }],
      };
    }

    return {
      isSingleGender: false,
      defaultGender: ServiceGender.UNISEX,
      genders: [
        { id: ServiceGender.MALE, title: 'Men' },
        { id: ServiceGender.FEMALE, title: 'Women' },
        { id: ServiceGender.UNISEX, title: 'All / Unisex' },
      ],
    };
  }

  private buildCategoriesForGender(salon: any, gender: ServiceGender | null): Array<{ id: string; title: string }> {
    const services: any[] = salon?.services || [];
    const rawCats: any[] = salon?.serviceCategories || [];
    const filteredCats = ActionUtils.filterCategoriesByGender(rawCats, services, gender);

    const list = (filteredCats.length > 0 ? filteredCats : rawCats).map((c) => ({
      id: String(c.id),
      title: String(c.name || 'General').slice(0, 30),
    }));

    const hasUncategorized = ActionUtils.filterCategoryServices(services, 'uncategorized', gender).length > 0;
    if (hasUncategorized && !list.some((c) => c.id === 'uncategorized')) {
      list.push({ id: 'uncategorized', title: 'Other Services' });
    }

    if (list.length === 0) {
      list.push({ id: 'uncategorized', title: 'All Services' });
    }

    return list.slice(0, 200);
  }

  private buildServicesForCategory(
    salon: any,
    categoryId: string,
    gender: ServiceGender | null,
  ): Array<{ id: string; title: string; description: string }> {
    const services: any[] = salon?.services || [];
    const matched = ActionUtils.filterCategoryServices(services, categoryId, gender);
    const list = (matched.length > 0 ? matched : services).slice(0, MAX_CHIPS_PER_GROUP);

    return list.map((s) => ({
      id: String(s.id),
      title: String(s.name || 'Service').slice(0, 30),
      description: `₹${Number(s.price || 0)} • ${Number(s.durationMinutes || 30)} mins`.slice(0, 300),
    }));
  }

  private computeCartMetrics(salon: any, cartIds: string[]) {
    const serviceMap = new Map<string, any>();
    for (const s of salon?.services || []) {
      serviceMap.set(String(s.id), s);
    }
    const chosenServices = cartIds.map((id) => serviceMap.get(id)).filter(Boolean);
    const totalPrice = chosenServices.reduce((sum, s) => sum + Number(s.price || 0), 0);
    const totalDuration = chosenServices.reduce((sum, s) => sum + Number(s.durationMinutes || 0), 0);
    const names = chosenServices.map((s) => s.name);

    const summary =
      chosenServices.length === 0
        ? 'No services selected yet. Pick 1 to 5 services.'
        : `Selected (${chosenServices.length}): ${names.join(' + ')} • ₹${totalPrice} • ${totalDuration} mins`;

    return { chosenServices, totalPrice, totalDuration, names, summary };
  }

  private async handleInit(
    version: string,
    token: FlowTokenPayload,
    salon: any,
    session: FlowCartSession,
  ): Promise<Record<string, any>> {
    const genderCfg = this.resolveSalonGenderMode(salon);
    session.gender = session.gender || genderCfg.defaultGender;
    const categories = this.buildCategoriesForGender(salon, session.gender);
    if (!session.activeCategoryId || !categories.some((c) => c.id === session.activeCategoryId)) {
      session.activeCategoryId = categories[0].id;
    }
    await this.saveSession(token.nonce, session);

    return this.buildServicesScreenResponse(version, salon, session);
  }

  private async handleServicesScreenAction(
    version: string,
    token: FlowTokenPayload,
    salon: any,
    session: FlowCartSession,
    customerContext: { user: any },
    cmd: string,
    data: Record<string, any>,
  ): Promise<Record<string, any>> {
    const genderCfg = this.resolveSalonGenderMode(salon);
    const incomingGender = this.normalizeStringOrFirst(data?.gender) as ServiceGender;
    if (incomingGender && ['MALE', 'FEMALE', 'UNISEX'].includes(incomingGender)) {
      session.gender = incomingGender;
    } else if (!session.gender) {
      session.gender = genderCfg.defaultGender;
    }

    const prevCategoryId = session.activeCategoryId;
    const incomingCategoryId = this.normalizeStringOrFirst(data?.category_id);

    // Only merge service checkboxes from the category currently visible BEFORE switching category.
    if (cmd === 'select_service' || cmd === 'next_to_slots') {
      const targetCat = incomingCategoryId || prevCategoryId;
      const visibleServiceIds = new Set(
        this.buildServicesForCategory(salon, targetCat, session.gender).map((s) => s.id),
      );
      const checkedVisible = this.normalizeStringArray(data?.service_ids).filter((id) =>
        visibleServiceIds.has(id),
      );
      const checkedSet = new Set(checkedVisible);

      const merged: string[] = [];
      for (const existingId of session.cartIds) {
        if (!visibleServiceIds.has(existingId) || checkedSet.has(existingId)) {
          merged.push(existingId);
        }
      }
      for (const newId of checkedVisible) {
        if (!merged.includes(newId)) {
          merged.push(newId);
        }
      }
      if (merged.length > MAX_FLOW_CART_SERVICES) {
        session.cartIds = merged.slice(0, MAX_FLOW_CART_SERVICES);
        await this.saveSession(token.nonce, session);
        return this.buildServicesScreenResponse(
          version,
          salon,
          session,
          `Maximum ${MAX_FLOW_CART_SERVICES} services allowed per appointment.`,
        );
      }
      session.cartIds = merged;
    }

    const categories = this.buildCategoriesForGender(salon, session.gender);
    if (incomingCategoryId && categories.some((c) => c.id === incomingCategoryId)) {
      session.activeCategoryId = incomingCategoryId;
    } else if (!categories.some((c) => c.id === session.activeCategoryId)) {
      session.activeCategoryId = categories[0].id;
    }

    await this.saveSession(token.nonce, session);

    if (cmd === 'select_service' && session.cartIds.length > 1) {
      const stylists = await this.availabilityService.getQualifiedStylists(salon.id, session.cartIds, {
        enrichStatus: false,
      });
      if (stylists.length === 0) {
        return this.buildServicesScreenResponse(
          version,
          salon,
          session,
          'No single specialist performs all selected services together. Adjust your selection.',
        );
      }
    }

    if (cmd === 'next_to_slots') {
      if (session.cartIds.length === 0) {
        return this.buildServicesScreenResponse(
          version,
          salon,
          session,
          'Please select at least 1 service before choosing a time slot.',
        );
      }

      const qualifiedStylists = await this.availabilityService.getQualifiedStylists(
        salon.id,
        session.cartIds,
        { enrichStatus: false },
      );
      if (qualifiedStylists.length === 0) {
        return this.buildServicesScreenResponse(
          version,
          salon,
          session,
          'No single specialist can perform that exact service combination. Please remove 1 service.',
        );
      }

      return this.buildSlotScreenResponse(
        version,
        salon,
        session,
        customerContext.user,
        qualifiedStylists,
        {},
      );
    }

    return this.buildServicesScreenResponse(version, salon, session);
  }

  private async buildServicesScreenResponse(
    version: string,
    salon: any,
    session: FlowCartSession,
    errorMessage?: string,
  ): Promise<Record<string, any>> {
    const genderCfg = this.resolveSalonGenderMode(salon);
    const categories = this.buildCategoriesForGender(salon, session.gender);
    const activeCatId =
      session.activeCategoryId && categories.some((c) => c.id === session.activeCategoryId)
        ? session.activeCategoryId
        : categories[0].id;

    const services = this.buildServicesForCategory(salon, activeCatId, session.gender);
    const visibleIds = new Set(services.map((s) => s.id));
    const initServices = session.cartIds.filter((id) => visibleIds.has(id));
    const cart = this.computeCartMetrics(salon, session.cartIds);

    return {
      version,
      screen: 'SERVICES_SCREEN',
      data: {
        salon_subtitle: `${salon?.name || 'Salon'} • Pick 1–${MAX_FLOW_CART_SERVICES} services`.slice(0, 80),
        error_message: errorMessage || '',
        has_error: Boolean(errorMessage),
        show_gender: !genderCfg.isSingleGender,
        genders: genderCfg.genders,
        init_gender: [session.gender || genderCfg.defaultGender],
        categories,
        init_category_id: activeCatId,
        services:
          services.length > 0
            ? services
            : [{ id: 'none', title: 'No services in category', description: 'Pick another category' }],
        init_services: initServices,
        cart_summary: cart.summary,
      },
    };
  }

  private buildServicesScreenError(version: string, message: string): Record<string, any> {
    return {
      version,
      screen: 'SERVICES_SCREEN',
      data: {
        salon_subtitle: 'Booking Unavailable',
        error_message: message,
        has_error: true,
        show_gender: false,
        genders: [{ id: 'UNISEX', title: 'All / Unisex' }],
        init_gender: ['UNISEX'],
        categories: [{ id: 'none', title: 'Unavailable' }],
        init_category_id: 'none',
        services: [{ id: 'none', title: 'Unavailable', description: message.slice(0, 120) }],
        init_services: [],
        cart_summary: message,
      },
    };
  }

  private classifySlotPeriod(timeStr: string): SlotPeriod {
    const [h] = String(timeStr || '12:00').split(':').map(Number);
    if ((h || 0) < 12) return 'MORNING';
    if ((h || 0) < 17) return 'AFTERNOON';
    return 'EVENING';
  }

  private async handleSlotScreenAction(
    version: string,
    token: FlowTokenPayload,
    salon: any,
    session: FlowCartSession,
    customerContext: { user: any; salonUser: any },
    cmd: string,
    data: Record<string, any>,
  ): Promise<Record<string, any>> {
    if (session.cartIds.length === 0) {
      return this.buildServicesScreenResponse(
        version,
        salon,
        session,
        'Your cart expired or is empty. Please pick services again.',
      );
    }

    const qualifiedStylists = await this.availabilityService.getQualifiedStylists(
      salon.id,
      session.cartIds,
      { enrichStatus: false },
    );
    if (qualifiedStylists.length === 0) {
      return this.buildServicesScreenResponse(
        version,
        salon,
        session,
        'Selected specialists are unavailable. Please adjust your services.',
      );
    }

    const requestedStylist = this.normalizeStringOrFirst(data?.stylist_id) || 'any';
    const requestedDate = this.normalizeStringOrFirst(data?.date);
    const requestedPeriod = this.normalizeStringOrFirst(data?.period) as SlotPeriod | '';
    const requestedTimeSlot = this.normalizeStringOrFirst(data?.time_slot);

    if (cmd !== 'confirm_booking') {
      return this.buildSlotScreenResponse(version, salon, session, customerContext.user, qualifiedStylists, {
        selectedStylistId: requestedStylist,
        selectedDate: cmd === 'select_stylist' ? undefined : requestedDate,
        selectedPeriod: cmd === 'select_period' ? (requestedPeriod as SlotPeriod) : undefined,
      });
    }

    // Confirm Booking validation + execution
    if (!requestedDate || requestedDate === 'none' || !requestedTimeSlot || requestedTimeSlot === 'none') {
      return this.buildSlotScreenResponse(
        version,
        salon,
        session,
        customerContext.user,
        qualifiedStylists,
        { selectedStylistId: requestedStylist, selectedDate: requestedDate },
        'Please pick a valid date and time slot.',
      );
    }

    const tz = salon.timezone || TimeUtility.DEFAULT_TIMEZONE;
    const slotDateTime = TimeUtility.toJSDate(requestedDate, requestedTimeSlot, tz);
    const minutesUntilSlot = (slotDateTime.getTime() - Date.now()) / (1000 * 60);

    if (minutesUntilSlot <= 0) {
      return this.buildSlotScreenResponse(
        version,
        salon,
        session,
        customerContext.user,
        qualifiedStylists,
        { selectedStylistId: requestedStylist, selectedDate: requestedDate },
        'That time has already passed. Please choose an upcoming time slot.',
      );
    }

    const userHasRealName = ActionUtils.hasRealName(customerContext.user);
    const enteredName = typeof data?.customer_name === 'string' ? data.customer_name.trim() : '';
    const finalCustomerName = userHasRealName ? customerContext.user.name.trim() : enteredName;

    if (!userHasRealName && finalCustomerName.length < 2) {
      return this.buildSlotScreenResponse(
        version,
        salon,
        session,
        customerContext.user,
        qualifiedStylists,
        { selectedStylistId: requestedStylist, selectedDate: requestedDate, selectedTimeSlot: requestedTimeSlot },
        'Please enter your full name (at least 2 characters) to confirm.',
      );
    }

    if (!userHasRealName && customerContext.user?.id && finalCustomerName.length >= 2) {
      await this.prisma.user
        .update({
          where: { id: customerContext.user.id },
          data: { name: finalCustomerName.slice(0, 60) },
        })
        .catch(() => {});
    }

    const cleanPhone = this.sender.cleanPhone(token.ph);
    const stylistIdOrUndefined = requestedStylist === 'any' ? undefined : requestedStylist;

    try {
      if (minutesUntilSlot < QUICK_BOOKING_POLICY.IMMEDIATE_WINDOW_MINUTES) {
        const existingPending = await this.prisma.appointment.findFirst({
          where: {
            salonId: salon.id,
            salonUser: {
              user: { phone: { in: PhoneUtility.queryVariants(cleanPhone) } },
            },
            status: AppointmentStatus.PENDING_ACCEPTANCE,
          },
        });
        if (existingPending) {
          return this.buildSlotScreenResponse(
            version,
            salon,
            session,
            customerContext.user,
            qualifiedStylists,
            { selectedStylistId: requestedStylist, selectedDate: requestedDate },
            'You already have a pending request awaiting salon confirmation.',
          );
        }

        const quickAppt = await this.appointmentsService.createAppointment(
          salon.id,
          {
            customerPhone: cleanPhone,
            customerName: finalCustomerName,
            serviceIds: session.cartIds,
            stylistId: stylistIdOrUndefined,
            date: requestedDate,
            startTime: requestedTimeSlot,
            source: BookingSource.QUICK_BOOK,
          },
          undefined,
          { initialStatus: AppointmentStatus.PENDING_ACCEPTANCE } as any,
        );

        await this.syncConversationAfterSuccess(salon.id, cleanPhone, quickAppt?.id, ConversationState.COMPLETED);
        await this.clearSession(token.nonce);

        const pendingReply = this.templates.buildQuickBookPendingReply(quickAppt, true);
        await this.sendMessage(cleanPhone, pendingReply, token.pid || undefined, salon.id);

        return {
          version,
          screen: 'SUCCESS',
          data: {
            extension_message_response: {
              params: {
                flow_token: bodyFlowTokenSafe(token),
                appointment_id: quickAppt?.id || '',
                status: 'PENDING_ACCEPTANCE',
              },
            },
          },
        };
      }

      const newAppt = await this.appointmentsService.createAppointment(salon.id, {
        customerPhone: cleanPhone,
        customerName: finalCustomerName,
        serviceIds: session.cartIds,
        stylistId: stylistIdOrUndefined,
        date: requestedDate,
        startTime: requestedTimeSlot,
        source: BookingSource.WHATSAPP,
      });

      await this.syncConversationAfterSuccess(salon.id, cleanPhone, newAppt?.id, ConversationState.START);
      await this.clearSession(token.nonce);

      const successReply = this.templates.buildBookingSuccessReply(newAppt, tz, salon);
      await this.sendMessage(cleanPhone, successReply, token.pid || undefined, salon.id);

      return {
        version,
        screen: 'SUCCESS',
        data: {
          extension_message_response: {
            params: {
              flow_token: bodyFlowTokenSafe(token),
              appointment_id: newAppt?.id || '',
              status: 'BOOKED',
            },
          },
        },
      };
    } catch (err: any) {
      this.logger.warn(`[FlowService] Appointment creation conflict: ${err?.message || err}`);
      return this.buildSlotScreenResponse(
        version,
        salon,
        session,
        customerContext.user,
        qualifiedStylists,
        { selectedStylistId: requestedStylist, selectedDate: requestedDate },
        'That time slot was just taken or is unavailable. Please choose another available time.',
      );
    }
  }

  private async syncConversationAfterSuccess(
    salonId: string,
    cleanPhone: string,
    appointmentId: string | undefined,
    state: ConversationState,
  ): Promise<void> {
    const conv = await this.prisma.conversation.findUnique({
      where: { salonId_customerPhone: { salonId, customerPhone: cleanPhone } },
      select: { id: true },
    });
    if (conv) {
      await this.sessionService.updateConversationState(
        conv.id,
        state,
        appointmentId || null,
        ActionUtils.getClearDraftData(),
      );
    }
  }

  private async buildSlotScreenResponse(
    version: string,
    salon: any,
    session: FlowCartSession,
    user: any,
    qualifiedStylists: any[],
    selection: {
      selectedStylistId?: string;
      selectedDate?: string;
      selectedPeriod?: SlotPeriod;
      selectedTimeSlot?: string;
    },
    errorMessage?: string,
  ): Promise<Record<string, any>> {
    const cart = this.computeCartMetrics(salon, session.cartIds);
    const stylistOptions = [
      { id: 'any', title: 'Any Available Specialist' },
      ...qualifiedStylists.map((st) => ({
        id: String(st.id),
        title: String(st.name || 'Specialist').slice(0, 30),
      })),
    ];

    const selectedStylistId =
      selection.selectedStylistId && stylistOptions.some((s) => s.id === selection.selectedStylistId)
        ? selection.selectedStylistId
        : 'any';
    const effectiveStaffId = selectedStylistId === 'any' ? null : selectedStylistId;

    const horizon = salon.maxAdvanceDays || BOOKING_POLICY.MAX_ADVANCE_BOOKING_DAYS;
    const candidateStep =
      session.cartIds.length > 1
        ? Math.min(30, cart.totalDuration > 0 ? cart.totalDuration : 30)
        : undefined;

    const openDates = await this.availabilityService.findAvailableDates(
      salon.id,
      session.cartIds,
      effectiveStaffId,
      horizon,
      undefined,
      undefined,
      candidateStep,
    );

    const dateOptions =
      openDates.length > 0
        ? openDates.map((d) => ({
            id: d.dateStr,
            title: String(d.displayLabel || d.dateStr).slice(0, 30),
          }))
        : [{ id: 'none', title: 'No dates available' }];

    const selectedDate =
      selection.selectedDate && dateOptions.some((d) => d.id === selection.selectedDate)
        ? selection.selectedDate
        : dateOptions[0].id;

    let rawSlots: Array<{ startTime: string }> = [];
    if (selectedDate !== 'none') {
      const avail = await this.availabilityService.getAvailableSlots(
        salon.id,
        session.cartIds,
        selectedDate,
        effectiveStaffId || undefined,
        undefined,
        candidateStep,
      );
      rawSlots = avail?.availableSlots || [];
    }

    const formattedSlots = rawSlots.map((s) => ({
      id: s.startTime,
      title: ActionUtils.formatTime12h(s.startTime),
      period: this.classifySlotPeriod(s.startTime),
    }));

    const showPeriodFilter = formattedSlots.length > MAX_CHIPS_PER_GROUP;
    const periodCounts: Record<SlotPeriod, number> = {
      MORNING: formattedSlots.filter((s) => s.period === 'MORNING').length,
      AFTERNOON: formattedSlots.filter((s) => s.period === 'AFTERNOON').length,
      EVENING: formattedSlots.filter((s) => s.period === 'EVENING').length,
    };

    const availablePeriods = (['MORNING', 'AFTERNOON', 'EVENING'] as SlotPeriod[]).filter(
      (p) => periodCounts[p] > 0,
    );

    const periodLabels: Record<SlotPeriod, string> = {
      MORNING: 'Morning',
      AFTERNOON: 'Afternoon',
      EVENING: 'Evening',
    };

    const periodOptions =
      availablePeriods.length > 0
        ? availablePeriods.map((p) => ({ id: p, title: periodLabels[p] }))
        : [{ id: 'MORNING', title: 'Morning' }];

    const activePeriod: SlotPeriod =
      selection.selectedPeriod && availablePeriods.includes(selection.selectedPeriod)
        ? selection.selectedPeriod
        : availablePeriods[0] || 'MORNING';

    const visibleSlots = showPeriodFilter
      ? formattedSlots.filter((s) => s.period === activePeriod).slice(0, MAX_CHIPS_PER_GROUP)
      : formattedSlots.slice(0, MAX_CHIPS_PER_GROUP);

    const hasSlots = visibleSlots.length > 0;
    const slotOptions = hasSlots
      ? visibleSlots.map(({ id, title }) => ({ id, title }))
      : [{ id: 'none', title: 'No slots open' }];

    const initSlot =
      hasSlots && selection.selectedTimeSlot && slotOptions.some((s) => s.id === selection.selectedTimeSlot)
        ? [selection.selectedTimeSlot]
        : hasSlots
          ? [slotOptions[0].id]
          : [];

    const needsName = !ActionUtils.hasRealName(user);
    const derivedError =
      errorMessage ||
      (!hasSlots
        ? 'All slots on this date are booked. Pick another date or switch to Any Specialist.'
        : '');

    return {
      version,
      screen: 'SLOT_SCREEN',
      data: {
        cart_summary: cart.summary,
        error_message: derivedError,
        has_error: Boolean(derivedError),
        stylists: stylistOptions,
        init_stylist_id: selectedStylistId,
        dates: dateOptions,
        init_date: selectedDate,
        show_period_filter: showPeriodFilter,
        periods: periodOptions,
        init_period: [activePeriod],
        has_slots: hasSlots,
        slots: slotOptions,
        init_slot: initSlot,
        needs_name: needsName,
      },
    };
  }
}

function bodyFlowTokenSafe(token: FlowTokenPayload): string {
  return `${token.sid}:${token.nonce}`;
}
