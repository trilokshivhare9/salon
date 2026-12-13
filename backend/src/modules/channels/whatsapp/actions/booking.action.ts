import { Injectable, Logger, Inject, forwardRef, Optional } from '@nestjs/common';
import { PrismaService } from '../../../../database/prisma.service';
import { AppointmentsService } from '../../../salon-admin/appointments/appointments.service';
import { AvailabilityService } from '../../../salon-admin/availability/availability.service';
import { WhatsAppSenderService, WhatsAppButtonId } from '../services/whatsapp-sender.service';
import { WhatsAppTemplateService } from '../services/whatsapp-template.service';
import { WhatsAppSessionService } from '../services/whatsapp-session.service';
import { WhatsAppService } from '../whatsapp.service';
import { ConversationState, AppointmentStatus, BookingSource, ServiceGender } from '@prisma/client';
import { TimeUtility } from '../../../../common/utils/time.utility';
import { BOOKING_POLICY } from '../../../../common/constants/booking-policy.constants';
import { ActionContext, ActionResult } from './shared/action-context';
import { ActionUtils } from './shared/action-utils';
import { QuickBookingAction } from './quick-booking.action';
import { SlotWindowType } from '../services/time-slot-window.engine';
import { ConfigService } from '@nestjs/config';
import { WhatsAppFlowCryptoService } from '../flows/whatsapp-flow-crypto.service';
import { WhatsAppFlowService } from '../flows/whatsapp-flow.service';
import * as crypto from 'crypto';

@Injectable()
export class BookingAction {
  private readonly logger = new Logger(BookingAction.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly sender: WhatsAppSenderService,
    private readonly templates: WhatsAppTemplateService,
    private readonly session: WhatsAppSessionService,
    private readonly availabilityService: AvailabilityService,
    private readonly quickBookingAction: QuickBookingAction,
    @Inject(forwardRef(() => AppointmentsService))
    private readonly appointmentsService: AppointmentsService,
    @Inject(forwardRef(() => WhatsAppService))
    @Optional() private readonly whatsAppService?: WhatsAppService,
    @Optional() private readonly configService?: ConfigService,
    @Optional() private readonly flowCryptoService?: WhatsAppFlowCryptoService,
    @Optional() private readonly flowService?: WhatsAppFlowService,
  ) {}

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

  /**
   * Main Dispatcher for Booking Funnel actions
   */
  async handle(ctx: ActionContext): Promise<ActionResult> {
    const { input, normalizedInput, cleanNumber, conversation, salonUser, salon, phoneNumberId, salonId } = ctx;
    this.logger.log(`[BookingAction] Handling input="${input}" in state="${conversation.state}" for user=${cleanNumber}`);

    const isCustomerBlocked = salonUser?.isBookingBlocked || (salonUser?.yearlyNoShowCount ?? 0) >= 3;
    if (isCustomerBlocked) {
      await this.session.updateConversationState(
        conversation.id,
        ConversationState.START,
        null,
        ActionUtils.getClearDraftData(),
      );
      const blockMessage =
        `⚠️ *ACCOUNT BLOCKED*\n\n` +
        `Your account is currently blocked from booking appointments due to *3 penalty strikes* for missed appointments.\n\n` +
        `📞 *Please contact the salon directly to unblock:*\n` +
        `Salon: *${salon?.name || 'Salon'}*\n` +
        `Desk: *${salon?.phone || 'Front Desk'}*\n\n` +
        `_The salon manager can review and restore your booking access from their salon dashboard._`;
      await this.sendMessage(
        cleanNumber,
        {
          bodyText: blockMessage,
          interactiveType: 'button',
          buttons: [{ id: WhatsAppButtonId.INFO, title: '📍 Salon Info' }],
        },
        phoneNumberId,
        salonId,
      );
      return { replyMessage: blockMessage, state: ConversationState.START };
    }

    // 1. Add-on Service Action & Handlers
    if (input === WhatsAppButtonId.ADD_SERVICE || input === 'btn_add_service') {
      return this.handleAddService(ctx);
    }
    if (
      input.startsWith('addon_cat_') ||
      (conversation.state === ConversationState.SELECT_ADDON && input.startsWith('cat_') && input !== 'cat_back')
    ) {
      return this.handleAddonCategorySelected(ctx);
    }
    if (
      input.startsWith('addon_svc_') ||
      input.startsWith('addon_') ||
      (conversation.state === ConversationState.SELECT_ADDON && input.startsWith('svc_'))
    ) {
      return this.handleAddonServiceSelected(ctx);
    }

    // 2. Start Booking / Services / New Booking
    if (['btn_book', 'btn_services', 'btn_book_now', 'btn_new_booking'].includes(input)) {
      return this.handleStartBooking(ctx);
    }

    // 3. Gender Selection / Switch
    if (input === WhatsAppButtonId.SWITCH_GENDER || input === 'btn_switch_gender') {
      return this.handlePromptGenderMenu(ctx);
    }
    if (input.startsWith('gender_select_')) {
      return this.handleGenderSelected(ctx);
    }

    // 4. Back to Category Menu
    if (input === WhatsAppButtonId.CAT_BACK || input === 'cat_back') {
      return this.handleCategoryBack(ctx);
    }

    // 5. Category Selected
    if (input.startsWith('cat_')) {
      return this.handleCategorySelected(ctx);
    }

    // 6. Service Selected
    if (input.startsWith('svc_')) {
      return this.handleServiceSelected(ctx);
    }

    // 7. Staff Selected
    if (input.startsWith('staff_')) {
      return this.handleStaffSelected(ctx);
    }

    // 8. Date Selected
    if (input.startsWith('date_')) {
      return this.handleDateSelected(ctx);
    }

    // 9.0 Time Slot Window Navigation (Afternoon / Evening / Earliest)
    if (input.startsWith('window_')) {
      return this.handleSlotWindowSwitched(ctx);
    }

    // 9. Time Slot Selected
    if (input.startsWith('slot_')) {
      return this.handleSlotSelected(ctx);
    }

    // 9.1 In-Funnel Time / Date Re-selection (Bypasses top-level Collision Guard)
    if (input === WhatsAppButtonId.CHANGE_TIME || input === 'btn_change_time') {
      return this.handleTimeReSelection(ctx);
    }

    if (input === WhatsAppButtonId.CHANGE_DATE || input === 'btn_change_date') {
      return this.handleDateReSelection(ctx);
    }

    // 10. Customer Name Input
    if (conversation.state === ConversationState.COLLECT_NAME) {
      return this.handleNameCollected(ctx);
    }

    // 11. Final Confirmation
    if (
      conversation.state === ConversationState.CONFIRMATION &&
      ['btn_confirm_yes', 'btn_confirm', 'yes', 'confirm'].includes(normalizedInput)
    ) {
      return this.handleFinalConfirmation(ctx);
    }

    // Default Fallback
    let isQuickBookOpen = true;
    try {
      isQuickBookOpen = await this.availabilityService.isQuickBookingOperationalToday(ctx.salonId, ctx.tz);
    } catch (err) {
      isQuickBookOpen = true;
    }
    const defaultWelcome = this.templates.buildWelcomeMessage(ctx.salon, ctx.activeAppointment, { isQuickBookOpen });
    await this.sendMessage(cleanNumber, defaultWelcome, ctx.phoneNumberId, ctx.salonId);
    return { replyMessage: defaultWelcome.bodyText, state: ConversationState.START };
  }

  /**
   * Add-on Service: queries specialist's schedule via AppointmentAddonService (reusing Admin logic)
   * and displays categories that contain eligible add-on services that fit within the free time window.
   */
  private async handleAddService(ctx: ActionContext): Promise<ActionResult> {
    const { cleanNumber, phoneNumberId, salonId, salon, conversation, pendingAppointment } = ctx;
    let activeAppointment = ctx.activeAppointment;

    if (!activeAppointment && pendingAppointment) {
      const blockedReply = this.templates.buildPendingModificationBlockedReply();
      await this.sendMessage(cleanNumber, blockedReply, phoneNumberId, salonId);
      return { replyMessage: blockedReply.bodyText, state: conversation.state };
    }

    if (!activeAppointment && conversation.activeAppointmentId) {
      activeAppointment = await this.prisma.appointment.findFirst({
        where: { id: conversation.activeAppointmentId, salonId },
        include: { service: true, stylist: true },
      });
    }

    if (!activeAppointment) {
      const reply = `⚠️ You don't have an active confirmed reservation to add services to right now.`;
      await this.sendMessage(
        cleanNumber,
        {
          bodyText: reply,
          interactiveType: 'button',
          buttons: [{ id: WhatsAppButtonId.START, title: '🏠 Main Menu' }],
        },
        phoneNumberId,
        salonId,
      );
      return { replyMessage: reply, state: ConversationState.START };
    }

    // Reuse the exact same engine as Admin Dashboard:
    const addonData = await this.appointmentsService.getEligibleAddons(salonId, activeAppointment.id);
    const { maxContinuousMinutes, blocker, services, eligibleCount, stylist } = addonData;

    // 1. If 0 minutes available or no services eligible, explain blocker directly to client
    if (maxContinuousMinutes <= 0 || eligibleCount === 0) {
      const stylistName = stylist?.name || 'Your specialist';
      const blockerTime = blocker?.timeStr ? ` at ${blocker.timeStr}` : '';
      const blockerDesc = blocker?.title ? `(${blocker.title}${blockerTime})` : `(Booked back-to-back)`;
      const reply = `⏱️ *No Extra Time Available*\n\n*${stylistName}* is fully booked with back-to-back appointments today ${blockerDesc}.\n\nTo ensure all clients are served on time, additional services cannot be extended right now.`;
      await this.sendMessage(
        cleanNumber,
        {
          bodyText: reply,
          interactiveType: 'button',
          buttons: [{ id: WhatsAppButtonId.START, title: '🏠 Main Menu' }],
        },
        phoneNumberId,
        salonId,
      );
      return { replyMessage: reply, state: ConversationState.START };
    }

    // 2. Filter categories with at least 1 eligible service
    const eligibleServices = (services || []).filter((s: any) => s.isEligible);
    const eligibleCategoryIds = new Set(
      eligibleServices.map((s: any) => s.categoryId || s.serviceCategoryId).filter(Boolean),
    );

    let eligibleCategories = (salon.serviceCategories || []).filter((c: any) => eligibleCategoryIds.has(c.id));

    if (eligibleCategories.length === 0) {
      // Group by category name if category IDs don't map directly
      const catMap = new Map<string, { id: string; name: string }>();
      for (const s of eligibleServices) {
        const cName = s.categoryName || 'General';
        const cId = s.categoryId || cName;
        if (!catMap.has(cId)) {
          catMap.set(cId, { id: cId, name: cName });
        }
      }
      eligibleCategories = Array.from(catMap.values());
    }

    // 3. Store conversation state as SELECT_ADDON with activeAppointmentId
    await this.session.updateConversationState(
      conversation.id,
      ConversationState.SELECT_ADDON,
      activeAppointment.id,
      ActionUtils.getClearDraftData(),
    );

    // 4. Send Add-on category menu
    const categoryMenu = this.templates.buildAddonCategoryMenu(
      eligibleCategories,
      maxContinuousMinutes,
      stylist?.name,
    );
    await this.sendMessage(cleanNumber, categoryMenu, phoneNumberId, salonId);
    return { replyMessage: categoryMenu.bodyText, state: ConversationState.SELECT_ADDON };
  }

  /**
   * Add-on Category Selected: shows eligible services in that category that fit in the stylist's window
   */
  private async handleAddonCategorySelected(ctx: ActionContext): Promise<ActionResult> {
    const { input, cleanNumber, phoneNumberId, salonId, salon, conversation } = ctx;
    const catId = input.replace('addon_cat_', '').replace('cat_', '');

    let appointmentId = conversation.activeAppointmentId;
    if (!appointmentId && ctx.activeAppointment) {
      appointmentId = ctx.activeAppointment.id;
    }

    if (!appointmentId) {
      return this.handleAddService(ctx);
    }

    const addonData = await this.appointmentsService.getEligibleAddons(salonId, appointmentId);
    const { maxContinuousMinutes, services, stylist } = addonData;

    // Filter eligible services belonging to this category
    const matchingServices = (services || []).filter(
      (s: any) =>
        s.isEligible &&
        ((s.categoryId && s.categoryId === catId) ||
          (s.serviceCategoryId && s.serviceCategoryId === catId) ||
          s.categoryName === catId),
    );

    if (matchingServices.length === 0) {
      const reply = `⚠️ No services in this category fit within your specialist's available window (+${maxContinuousMinutes}m). Please pick another category:`;
      await this.sendMessage(
        cleanNumber,
        {
          bodyText: reply,
          interactiveType: 'button',
          buttons: [{ id: WhatsAppButtonId.ADD_SERVICE, title: '📂 Other Categories' }],
        },
        phoneNumberId,
        salonId,
      );
      return { replyMessage: reply, state: ConversationState.SELECT_ADDON };
    }

    const selectedCategory = (salon.serviceCategories || []).find((c: any) => c.id === catId);
    const categoryName = selectedCategory?.name || matchingServices[0]?.categoryName || 'Services';

    const serviceMenu = this.templates.buildAddonServiceMenu(
      matchingServices,
      categoryName,
      maxContinuousMinutes,
      stylist?.name,
    );
    await this.sendMessage(cleanNumber, serviceMenu, phoneNumberId, salonId);
    return { replyMessage: serviceMenu.bodyText, state: ConversationState.SELECT_ADDON };
  }

  /**
   * Add-on Service Selected: transactionally attaches the service, updates alarms & queue, and confirms
   */
  private async handleAddonServiceSelected(ctx: ActionContext): Promise<ActionResult> {
    const { input, cleanNumber, phoneNumberId, salonId, salon, conversation } = ctx;
    const serviceId = input.replace('addon_svc_', '').replace('addon_', '').replace('svc_', '');

    let appointmentId = conversation.activeAppointmentId;
    if (!appointmentId && ctx.activeAppointment) {
      appointmentId = ctx.activeAppointment.id;
    }

    if (!appointmentId) {
      return this.handleAddService(ctx);
    }

    // Call the Admin Add-on engine
    const result = await this.appointmentsService.addServiceToAppointment(salonId, appointmentId, serviceId);

    if (result.conflict) {
      const reply = `⚠️ *Schedule Conflict*\n\nAnother booking just filled the remaining free window before this service could be confirmed. Your original booking remains unchanged!`;
      await this.sendMessage(
        cleanNumber,
        {
          bodyText: reply,
          interactiveType: 'button',
          buttons: [{ id: WhatsAppButtonId.START, title: '🏠 Main Menu' }],
        },
        phoneNumberId,
        salonId,
      );
      await this.session.updateConversationState(
        conversation.id,
        ConversationState.START,
        appointmentId,
        ActionUtils.getClearDraftData(),
      );
      return { replyMessage: reply, state: ConversationState.START };
    }

    if (!result.success || !result.updatedAppointment) {
      const reply = `⚠️ Could not add the requested service at this time. Please speak with the front desk upon arrival.`;
      await this.sendMessage(
        cleanNumber,
        {
          bodyText: reply,
          interactiveType: 'button',
          buttons: [{ id: WhatsAppButtonId.START, title: '🏠 Main Menu' }],
        },
        phoneNumberId,
        salonId,
      );
      return { replyMessage: reply, state: ConversationState.START };
    }

    // Reset conversation state to START
    await this.session.updateConversationState(
      conversation.id,
      ConversationState.START,
      appointmentId,
      ActionUtils.getClearDraftData(),
    );

    const extraSvc = result.extraService;
    const updated = result.updatedAppointment;
    const tz = salon?.timezone || 'Asia/Kolkata';
    const endVal = updated.endAt || updated.endTime;
    const endStr = endVal ? TimeUtility.formatTime12h(endVal, tz) : '';

    const reply = `🎉 *Add-On Service Confirmed!*\n\n✨ Added: *${extraSvc.name}* (+${extraSvc.durationMinutes} mins)\n💰 Updated Total: *₹${updated.price}*\n⏱️ Estimated Completion: *${endStr}*\n\nYour specialist and front desk have been updated in real-time.`;

    await this.sendMessage(
      cleanNumber,
      {
        bodyText: reply,
        interactiveType: 'button',
        buttons: [{ id: WhatsAppButtonId.START, title: '🏠 Main Menu' }],
      },
      phoneNumberId,
      salonId,
    );

    return { replyMessage: reply, state: ConversationState.START };
  }

  /**
   * Start Booking: Auto-detects single-gender salons and avoids repetitive gender selection
   */
  private async handleStartBooking(ctx: ActionContext): Promise<ActionResult> {
    const { cleanNumber, phoneNumberId, salonId, salon, conversation } = ctx;

    const activeServices = salon?.services || [];
    const activeStaff = salon?.staff || salon?.stylists || [];
    if (activeServices.length === 0 || activeStaff.length === 0) {
      const reply = `⚠️ *${salon?.name || 'Salon'} Notice*\n\nOur service catalog and specialist team are currently being updated. Automated WhatsApp booking will open shortly.\n\nPlease contact us directly at *${salon?.phone || 'our front desk'}* for assistance.`;
      await this.sendMessage(
        cleanNumber,
        {
          bodyText: reply,
          interactiveType: 'button',
          buttons: [{ id: WhatsAppButtonId.START, title: '🏠 Main Menu' }],
        },
        phoneNumberId,
        salonId,
      );
      return { replyMessage: reply, state: ConversationState.START };
    }

    // Clear any stale menu draft and launch dynamic WhatsApp Flow when enabled for live WhatsApp users.
    const flowLaunch = this.resolveFlowLaunchConfig(salon, phoneNumberId);
    if (flowLaunch && this.flowCryptoService && this.flowService) {
      await this.session.updateConversationState(
        conversation.id,
        ConversationState.START,
        undefined,
        ActionUtils.getClearDraftData(),
      );

      const nonce = crypto.randomBytes(8).toString('hex');
      const flowToken = this.flowCryptoService.signFlowToken({
        salonId,
        customerPhone: cleanNumber,
        phoneNumberId: phoneNumberId || '',
        nonce,
      });

      await this.flowService.initializeFlowSession({
        salonId,
        customerPhone: cleanNumber,
        phoneNumberId: phoneNumberId || '',
        nonce,
      });

      const flowBodyText = `✨ *Book at ${salon?.name || 'Our Salon'}*\n\nSelect multiple services across any category, pick your preferred specialist, and choose your exact time slot in one quick form.`;
      const sent = await this.sendMessage(
        cleanNumber,
        {
          interactiveType: 'flow',
          headerText: `${salon?.name || 'StyleSlot'} Booking`,
          bodyText: flowBodyText,
          footerText: 'Pick multiple services & instant slot',
          flowId: flowLaunch.flowId,
          flowMode: flowLaunch.flowMode,
          flowCta: 'Book Appointment',
          flowToken,
          flowAction: 'data_exchange',
        },
        phoneNumberId,
        salonId,
      );

      if (sent) {
        return { replyMessage: flowBodyText, state: ConversationState.START };
      }
      this.logger.warn('[BookingAction] WhatsApp Flow CTA send failed; falling back cleanly to interactive menu.');
    }

    await this.session.updateConversationState(
      conversation.id,
      ConversationState.SELECT_CATEGORY,
      undefined,
      ActionUtils.getClearDraftData(),
    );

    let effectiveGender: ServiceGender | null = null;

    // Auto-detect single-gender salon
    if (salon.services && salon.services.length > 0) {
      const activeTargetGenders = new Set(
        salon.services.map((s: any) => s.targetGender || s.gender).filter((g: any) => g && g !== 'UNISEX'),
      );
      if (activeTargetGenders.size === 1) {
        effectiveGender = Array.from(activeTargetGenders)[0] as ServiceGender;
        await this.session.updateConversationState(conversation.id, ConversationState.SELECT_CATEGORY, undefined, {
          tempBookingGender: effectiveGender,
        });
      }
    }

    if (effectiveGender) {
      const categories = ActionUtils.filterCategoriesByGender(salon.serviceCategories, salon.services, effectiveGender);
      const genderLabel = effectiveGender !== 'UNISEX' ? effectiveGender : undefined;
      const categoryMenu = this.templates.buildCategoryMenu(
        categories.length > 0 ? categories : salon.serviceCategories || [],
        genderLabel,
      );
      await this.sendMessage(cleanNumber, categoryMenu, phoneNumberId, salonId);
      return { replyMessage: categoryMenu.bodyText, state: ConversationState.SELECT_CATEGORY };
    }

    const genderMenu = this.templates.buildGenderSelectionMenu();
    await this.sendMessage(cleanNumber, genderMenu, phoneNumberId, salonId);
    return { replyMessage: genderMenu.bodyText, state: ConversationState.SELECT_CATEGORY };
  }

  private resolveFlowLaunchConfig(
    salon: any,
    phoneNumberId?: string,
  ): { flowId: string; flowMode: 'draft' | 'published' } | null {
    if (!phoneNumberId || phoneNumberId === 'simulator') {
      return null;
    }

    const flowId = (
      this.configService?.get<string>('whatsapp.flowId') ||
      process.env.WHATSAPP_FLOW_ID ||
      ''
    ).trim();
    if (!flowId || !this.flowCryptoService?.isConfigured()) {
      return null;
    }

    // Only use central Flow ID on SHARED accounts (or when phoneNumberId matches central .env number).
    const centralPhoneId = (
      this.configService?.get<string>('whatsapp.phoneNumberId') ||
      process.env.WHATSAPP_PHONE_NUMBER_ID ||
      ''
    ).trim();
    const accMode = salon?.whatsappAccount?.mode;
    if (accMode === 'DEDICATED' && (!centralPhoneId || phoneNumberId.trim() !== centralPhoneId)) {
      return null;
    }

    const modeRaw = (
      this.configService?.get<string>('whatsapp.flowMode') ||
      process.env.WHATSAPP_FLOW_MODE ||
      'draft'
    ).toLowerCase();

    return {
      flowId,
      flowMode: modeRaw === 'published' ? 'published' : 'draft',
    };
  }

  private async handlePromptGenderMenu(ctx: ActionContext): Promise<ActionResult> {
    const { cleanNumber, phoneNumberId, salonId, conversation } = ctx;
    await this.session.updateConversationState(conversation.id, ConversationState.SELECT_CATEGORY);
    const genderMenu = this.templates.buildGenderSelectionMenu();
    await this.sendMessage(cleanNumber, genderMenu, phoneNumberId, salonId);
    return { replyMessage: genderMenu.bodyText, state: ConversationState.SELECT_CATEGORY };
  }

  private async handleGenderSelected(ctx: ActionContext): Promise<ActionResult> {
    const { input, cleanNumber, phoneNumberId, salonId, salon, conversation } = ctx;
    const tempBookingGender = input.replace('gender_select_', '') as ServiceGender;
    await this.session.updateConversationState(conversation.id, ConversationState.SELECT_CATEGORY, undefined, {
      tempBookingGender,
    });

    const categories = ActionUtils.filterCategoriesByGender(salon.serviceCategories, salon.services, tempBookingGender);
    const genderLabel = tempBookingGender !== 'UNISEX' ? tempBookingGender : undefined;
    const categoryMenu = this.templates.buildCategoryMenu(
      categories.length > 0 ? categories : salon.serviceCategories || [],
      genderLabel,
    );
    await this.sendMessage(cleanNumber, categoryMenu, phoneNumberId, salonId);
    return { replyMessage: categoryMenu.bodyText, state: ConversationState.SELECT_CATEGORY };
  }

  private async handleCategoryBack(ctx: ActionContext): Promise<ActionResult> {
    const { cleanNumber, phoneNumberId, salonId, salon, conversation } = ctx;
    await this.session.updateConversationState(conversation.id, ConversationState.SELECT_CATEGORY);
    const gender = conversation.tempBookingGender;
    const categories = ActionUtils.filterCategoriesByGender(salon.serviceCategories, salon.services, gender);
    const genderLabel = gender && gender !== 'UNISEX' ? gender : undefined;
    const categoryMenu = this.templates.buildCategoryMenu(
      categories.length > 0 ? categories : salon.serviceCategories || [],
      genderLabel,
    );
    await this.sendMessage(cleanNumber, categoryMenu, phoneNumberId, salonId);
    return { replyMessage: categoryMenu.bodyText, state: ConversationState.SELECT_CATEGORY };
  }

  private async handleCategorySelected(ctx: ActionContext): Promise<ActionResult> {
    const { input, cleanNumber, phoneNumberId, salonId, salon, conversation } = ctx;
    const catId = input.replace('cat_', '');
    const selectedCategory = salon.serviceCategories?.find((c: any) => c.id === catId);
    const gender = conversation.tempBookingGender;

    const categoryServices = ActionUtils.filterCategoryServices(salon.services, catId, gender);

    if (categoryServices.length === 0) {
      const reply = `⚠️ No services found in this category for the selected section. Please pick another category:`;
      const categories = ActionUtils.filterCategoriesByGender(salon.serviceCategories, salon.services, gender);
      const categoryMenu = this.templates.buildCategoryMenu(
        categories.length > 0 ? categories : salon.serviceCategories || [],
      );
      categoryMenu.bodyText = reply;
      await this.sendMessage(cleanNumber, categoryMenu, phoneNumberId, salonId);
      return { replyMessage: reply, state: ConversationState.SELECT_CATEGORY };
    }

    await this.session.updateConversationState(conversation.id, ConversationState.SELECT_SERVICE, undefined, {
      selectedCategoryId: catId,
    });

    const serviceMenu = this.templates.buildServiceMenu(categoryServices, selectedCategory?.name || 'Services');
    await this.sendMessage(cleanNumber, serviceMenu, phoneNumberId, salonId);
    return { replyMessage: serviceMenu.bodyText, state: ConversationState.SELECT_SERVICE };
  }

  private async handleServiceSelected(ctx: ActionContext): Promise<ActionResult> {
    const { input, cleanNumber, phoneNumberId, salonId, salon, conversation } = ctx;
    const svcId = input.replace('svc_', '');
    const selectedService = (salon.services || []).find((s: any) => s.id === svcId);

    if (!selectedService) {
      const reply = `⚠️ Selected service not found. Please choose another service:`;
      const serviceMenu = this.templates.buildServiceMenu(salon.services || [], 'Services');
      serviceMenu.bodyText = reply;
      await this.sendMessage(cleanNumber, serviceMenu, phoneNumberId, salonId);
      return { replyMessage: reply, state: ConversationState.SELECT_SERVICE };
    }

    const bookingType = this.session.getBookingType(conversation);

    if (bookingType === 'QUICK') {
      return this.quickBookingAction.handleQuickServiceSelection(ctx, svcId, selectedService);
    }

    const qualifiedStylists = await this.availabilityService.getQualifiedStylists(salonId, svcId);

    if (qualifiedStylists.length === 0) {
      const reply = `⚠️ Sorry, no specialists are currently assigned to perform *${selectedService.name}*. Please choose another service:`;
      await this.sendMessage(
        cleanNumber,
        {
          bodyText: reply,
          interactiveType: 'button',
          buttons: [
            { id: WhatsAppButtonId.SERVICES, title: '✂️ All Services' },
            { id: WhatsAppButtonId.START, title: '🏠 Main Menu' },
          ],
        },
        phoneNumberId,
        salonId,
      );
      return { replyMessage: reply, state: ConversationState.SELECT_SERVICE };
    }

    await this.session.updateConversationState(conversation.id, ConversationState.SELECT_STAFF, undefined, {
      selectedServiceId: svcId,
    });

    const staffMenu = this.templates.buildStaffSelectionMenu(qualifiedStylists);
    await this.sendMessage(cleanNumber, staffMenu, phoneNumberId, salonId);
    return { replyMessage: staffMenu.bodyText, state: ConversationState.SELECT_STAFF };
  }

  private async handleMissingServiceFallback(ctx: ActionContext): Promise<ActionResult> {
    const { cleanNumber, phoneNumberId, salonId, salon, conversation } = ctx;
    const reply = `⚠️ The selected service is no longer available. Please select a service to continue:`;
    const availableServices = conversation.selectedCategoryId
      ? ActionUtils.filterCategoryServices(salon.services || [], conversation.selectedCategoryId, conversation.tempBookingGender)
      : salon.services || [];
    const servicesToOffer = availableServices.length > 0 ? availableServices : salon.services || [];

    if (servicesToOffer.length > 0) {
      await this.session.updateConversationState(conversation.id, ConversationState.SELECT_SERVICE, undefined, {
        selectedServiceId: null,
        selectedStaffId: null,
        selectedDate: null,
        selectedStartTime: null,
      });
      const serviceMenu = this.templates.buildServiceMenu(servicesToOffer, 'Services');
      serviceMenu.bodyText = reply;
      await this.sendMessage(cleanNumber, serviceMenu, phoneNumberId, salonId);
      return { replyMessage: reply, state: ConversationState.SELECT_SERVICE };
    }

    // Clear any stale menu draft and launch dynamic WhatsApp Flow when enabled for live WhatsApp users.
    const flowLaunch = this.resolveFlowLaunchConfig(salon, phoneNumberId);
    if (flowLaunch && this.flowCryptoService && this.flowService) {
      await this.session.updateConversationState(
        conversation.id,
        ConversationState.START,
        undefined,
        ActionUtils.getClearDraftData(),
      );

      const nonce = crypto.randomBytes(8).toString('hex');
      const flowToken = this.flowCryptoService.signFlowToken({
        salonId,
        customerPhone: cleanNumber,
        phoneNumberId: phoneNumberId || '',
        nonce,
      });

      await this.flowService.initializeFlowSession({
        salonId,
        customerPhone: cleanNumber,
        phoneNumberId: phoneNumberId || '',
        nonce,
      });

      const flowBodyText = `✨ *Book at ${salon?.name || 'Our Salon'}*\n\nSelect multiple services across any category, pick your preferred specialist, and choose your exact time slot in one quick form.`;
      const sent = await this.sendMessage(
        cleanNumber,
        {
          interactiveType: 'flow',
          headerText: `${salon?.name || 'StyleSlot'} Booking`,
          bodyText: flowBodyText,
          footerText: 'Pick multiple services & instant slot',
          flowId: flowLaunch.flowId,
          flowMode: flowLaunch.flowMode,
          flowCta: 'Book Appointment',
          flowToken,
          flowAction: 'data_exchange',
        },
        phoneNumberId,
        salonId,
      );

      if (sent) {
        return { replyMessage: flowBodyText, state: ConversationState.START };
      }
      this.logger.warn('[BookingAction] WhatsApp Flow CTA send failed; falling back cleanly to interactive menu.');
    }

    await this.session.updateConversationState(
      conversation.id,
      ConversationState.SELECT_CATEGORY,
      undefined,
      ActionUtils.getClearDraftData(),
    );
    const categoryMenu = this.templates.buildCategoryMenu(salon.serviceCategories || []);
    categoryMenu.bodyText = reply;
    await this.sendMessage(cleanNumber, categoryMenu, phoneNumberId, salonId);
    return { replyMessage: reply, state: ConversationState.SELECT_CATEGORY };
  }

  private async handleStaffSelected(ctx: ActionContext): Promise<ActionResult> {
    const { input, cleanNumber, phoneNumberId, salonId, salon, conversation } = ctx;
    if (!conversation.selectedServiceId || !(salon.services || []).some((s: any) => s.id === conversation.selectedServiceId)) {
      return this.handleMissingServiceFallback(ctx);
    }

    const staffId = input.replace('staff_', '');
    const selectedStaffId = staffId === 'any' ? null : staffId;

    await this.session.updateConversationState(conversation.id, ConversationState.SELECT_DATE, undefined, {
      selectedStaffId,
    });

    const horizon = salon.maxAdvanceDays || BOOKING_POLICY.MAX_ADVANCE_BOOKING_DAYS;
    const openDates = await this.availabilityService.findAvailableDates(
      salonId,
      conversation.selectedServiceId,
      selectedStaffId,
      horizon,
    );

    if (openDates.length === 0) {
      const isSpecificStaff = !!selectedStaffId;
      const reply = isSpecificStaff
        ? `⚠️ No available slots found in the next ${horizon} days for the selected specialist. Would you like to check with Any Specialist or choose another service?`
        : `⚠️ All slots in the next ${horizon} days are fully booked for this service. Please choose another service or contact the salon directly.`;

      const buttons = isSpecificStaff
        ? [
            { id: WhatsAppButtonId.STAFF_ANY, title: '✨ Any Specialist' },
            { id: WhatsAppButtonId.SERVICES, title: '✂️ Other Services' },
            { id: WhatsAppButtonId.START, title: '🏠 Main Menu' },
          ]
        : [
            { id: WhatsAppButtonId.SERVICES, title: '✂️ Other Services' },
            { id: WhatsAppButtonId.START, title: '🏠 Main Menu' },
          ];

      await this.sendMessage(
        cleanNumber,
        {
          bodyText: reply,
          interactiveType: 'button',
          buttons,
        },
        phoneNumberId,
        salonId,
      );
      return { replyMessage: reply, state: ConversationState.SELECT_STAFF };
    }

    const dateMenu = this.templates.buildDateSelectionMenu(openDates);
    await this.sendMessage(cleanNumber, dateMenu, phoneNumberId, salonId);
    return { replyMessage: dateMenu.bodyText, state: ConversationState.SELECT_DATE };
  }

  private async handleDateSelected(ctx: ActionContext): Promise<ActionResult> {
    const { input, cleanNumber, phoneNumberId, salonId, salon, conversation } = ctx;
    if (!conversation.selectedServiceId || !(salon.services || []).some((s: any) => s.id === conversation.selectedServiceId)) {
      return this.handleMissingServiceFallback(ctx);
    }

    const tz = salon.timezone || TimeUtility.DEFAULT_TIMEZONE;
    const dateStr = input.replace('date_', '');

    const availability = await this.availabilityService.getAvailableSlots(
      salonId,
      conversation.selectedServiceId,
      dateStr,
      conversation.selectedStaffId || undefined,
    );

    if (!availability.availableSlots || availability.availableSlots.length === 0) {
      let reasonText = `No slots available on *${dateStr}*.`;
      if (availability.status === 'SALON_CLOSED') {
        reasonText = `The salon is closed on this date (${availability.statusReason || 'Salon Closed'}).`;
      } else if (availability.status === 'FULLY_BOOKED') {
        reasonText = `All time slots on *${dateStr}* are fully booked!`;
      } else if (availability.status === 'STAFF_UNAVAILABLE') {
        reasonText = `The selected specialist is not available on *${dateStr}*.`;
      }

      const altDates = await this.availabilityService.findAvailableDates(
        salonId,
        conversation.selectedServiceId,
        conversation.selectedStaffId,
        2,
      );

      if (altDates.length > 0) {
        const dateMenu = this.templates.buildDateSelectionMenu(altDates);
        dateMenu.bodyText = `⚠️ ${reasonText}\n\nPlease choose another date below:`;
        await this.sendMessage(cleanNumber, dateMenu, phoneNumberId, salonId);
        return { replyMessage: dateMenu.bodyText, state: ConversationState.SELECT_DATE };
      }

      const reply = `⚠️ ${reasonText}\n\nNo available slots were found in the near future. Please choose another service or contact the salon.`;
      await this.sendMessage(
        cleanNumber,
        {
          bodyText: reply,
          interactiveType: 'button',
          buttons: [
            { id: WhatsAppButtonId.SERVICES, title: '✂️ Other Services' },
            { id: WhatsAppButtonId.START, title: '🏠 Main Menu' },
          ],
        },
        phoneNumberId,
        salonId,
      );
      return { replyMessage: reply, state: ConversationState.START };
    }

    await this.session.updateConversationState(conversation.id, ConversationState.SELECT_TIME, undefined, {
      selectedDate: TimeUtility.toDbDate(dateStr),
    });

    const slotRows = availability.availableSlots.map((s) => ({
      timeStr: s.startTime,
      displayTime: ActionUtils.formatTime12h(s.startTime),
    }));

    const nowDt = TimeUtility.now(tz);
    const isToday = dateStr === nowDt.toISODate();
    const nowMinutes = nowDt.hour * 60 + nowDt.minute;

    const slotMenu = this.templates.buildTimeSlotMenu(slotRows, false, SlotWindowType.EARLIEST, {
      isToday,
      nowMinutes,
      salonName: salon.name,
    });
    await this.sendMessage(cleanNumber, slotMenu, phoneNumberId, salonId);
    return { replyMessage: slotMenu.bodyText, state: ConversationState.SELECT_TIME };
  }

  private async handleSlotWindowSwitched(ctx: ActionContext): Promise<ActionResult> {
    const { input, cleanNumber, phoneNumberId, salonId, salon, conversation, tz } = ctx;
    if (!conversation.selectedServiceId || !(salon.services || []).some((s: any) => s.id === conversation.selectedServiceId)) {
      return this.handleMissingServiceFallback(ctx);
    }

    const targetWindow = input.replace('window_', '') as SlotWindowType;

    const datePart = conversation.selectedDate || new Date();
    const dateStr = TimeUtility.formatDateToISO(datePart, tz);

    const availability = await this.availabilityService.getAvailableSlots(
      salonId,
      conversation.selectedServiceId,
      dateStr,
      conversation.selectedStaffId || undefined,
    );

    const slotRows = (availability.availableSlots || []).map((s: any) => ({
      timeStr: s.startTime,
      displayTime: ActionUtils.formatTime12h(s.startTime),
    }));

    const nowDt = TimeUtility.now(tz);
    const isToday = dateStr === nowDt.toISODate();
    const nowMinutes = nowDt.hour * 60 + nowDt.minute;

    const slotMenu = this.templates.buildTimeSlotMenu(slotRows, false, targetWindow, {
      isToday,
      nowMinutes,
    });
    await this.sendMessage(cleanNumber, slotMenu, phoneNumberId, salonId);
    return { replyMessage: slotMenu.bodyText, state: ConversationState.SELECT_TIME };
  }

  private async handleSlotSelected(ctx: ActionContext): Promise<ActionResult> {
    const { input, cleanNumber, phoneNumberId, salonId, salon, user, conversation, tz } = ctx;
    const timeStr = input.replace('slot_', '');
    const selectedService = (salon.services || []).find((s: any) => s.id === conversation.selectedServiceId);
    if (!selectedService) {
      return this.handleMissingServiceFallback(ctx);
    }
    const selectedStaff = salon.stylists?.find((st: any) => st.id === conversation.selectedStaffId);

    const datePart = conversation.selectedDate || new Date();
    const slotDateTime = TimeUtility.toJSDate(datePart, timeStr, tz);

    const formattedDate = ActionUtils.formatDateFriendly(datePart, tz, 'dd LLL, EEEE');
    const formattedTime = ActionUtils.formatTime12h(timeStr);

    const minutesUntilSlot = (slotDateTime.getTime() - Date.now()) / (1000 * 60);

    // Pillar 1: Pre-Commit Clock & Availability Freshness Guard
    // If the slot has already passed the clock (e.g. user replied minutes late)
    if (minutesUntilSlot <= 0) {
      this.logger.warn(
        `[BookingAction] Slot ${timeStr} on ${formattedDate} has already passed clock (${minutesUntilSlot.toFixed(1)}m ago). Auto-refreshing.`,
      );

      const dateStr = TimeUtility.formatDateToISO(datePart, tz);
      const availability = await this.availabilityService.getAvailableSlots(
        salonId,
        conversation.selectedServiceId,
        dateStr,
        conversation.selectedStaffId || undefined,
      );

      if (availability.availableSlots && availability.availableSlots.length > 0) {
        const slotRows = availability.availableSlots.map((s: any) => ({
          timeStr: s.startTime,
          displayTime: ActionUtils.formatTime12h(s.startTime),
        }));
        const nowDt = TimeUtility.now(tz);
        const isToday = dateStr === nowDt.toISODate();
        const nowMinutes = nowDt.hour * 60 + nowDt.minute;

        const slotMenu = this.templates.buildTimeSlotMenu(slotRows, false, SlotWindowType.EARLIEST, {
          isToday,
          nowMinutes,
        });
        slotMenu.bodyText = `⚠️ *Slot Passed*\n\nThe slot at *${formattedTime}* has already passed. Please select from the latest available times today:`;
        await this.sendMessage(cleanNumber, slotMenu, phoneNumberId, salonId);
        return { replyMessage: slotMenu.bodyText, state: ConversationState.SELECT_TIME };
      } else {
        const noMoreMsg = {
          bodyText: `⚠️ *Slot Passed & No More Slots Today*\n\nThe slot at *${formattedTime}* has passed, and all other appointments for today are fully booked.\n\nWould you like to pick an upcoming date?`,
          interactiveType: 'button' as const,
          buttons: [
            { id: WhatsAppButtonId.CHANGE_DATE, title: '📅 Pick Another Date' },
            { id: WhatsAppButtonId.START, title: '🏠 Main Menu' },
          ],
        };
        await this.sendMessage(cleanNumber, noMoreMsg, phoneNumberId, salonId);
        return { replyMessage: noMoreMsg.bodyText, state: ConversationState.SELECT_DATE };
      }
    }

    const hasReal = ActionUtils.hasRealName(user);
    const effectiveName = conversation.customerName || (hasReal ? user.name : null);
    const isUrgentWithin15Min = minutesUntilSlot >= 0 && minutesUntilSlot < 15;

    if (!effectiveName) {
      await this.session.updateConversationState(conversation.id, ConversationState.COLLECT_NAME, undefined, {
        selectedStartTime: slotDateTime,
      });

      const namePrompt = this.templates.buildCollectNamePrompt({
        serviceName: selectedService?.name || 'Service',
        dateStr: formattedDate,
        timeStr: formattedTime,
      });
      await this.sendMessage(cleanNumber, namePrompt, phoneNumberId, salonId);
      return { replyMessage: namePrompt.bodyText, state: ConversationState.COLLECT_NAME };
    }

    await this.session.updateConversationState(conversation.id, ConversationState.CONFIRMATION, undefined, {
      selectedStartTime: slotDateTime,
      customerName: effectiveName,
    });

    const confirmPrompt = this.templates.buildBookingConfirmationPrompt({
      serviceName: selectedService?.name || 'Service',
      staffName: selectedStaff?.name || 'Any Specialist',
      dateStr: formattedDate,
      timeStr: formattedTime,
      price: selectedService?.price || 0,
      customerName: effectiveName,
      isUrgentWithin15Min,
    });
    await this.sendMessage(cleanNumber, confirmPrompt, phoneNumberId, salonId);
    return { replyMessage: confirmPrompt.bodyText, state: ConversationState.CONFIRMATION };
  }

  private async handleNameCollected(ctx: ActionContext): Promise<ActionResult> {
    const { input, cleanNumber, phoneNumberId, salonId, salon, conversation, tz } = ctx;
    const enteredName = (input || '').trim();

    if (
      !enteredName ||
      enteredName.length < 2 ||
      enteredName.startsWith('btn_') ||
      enteredName.startsWith('cat_') ||
      enteredName.startsWith('svc_') ||
      enteredName.startsWith('slot_') ||
      enteredName.startsWith('staff_')
    ) {
      const retryMsg = `⚠️ Please reply with your full name (at least 2 letters) so our team can prepare for your visit:`;
      await this.sendMessage(cleanNumber, { bodyText: retryMsg }, phoneNumberId, salonId);
      return { replyMessage: retryMsg, state: ConversationState.COLLECT_NAME };
    }

    await this.prisma.user.updateMany({
      where: {
        phone: { in: [cleanNumber, `+${cleanNumber}`, cleanNumber.replace(/^\+/, '')] },
      },
      data: { name: enteredName },
    });

    this.session.invalidateUserCache(salonId, cleanNumber);

    await this.session.updateConversationState(conversation.id, ConversationState.CONFIRMATION, undefined, {
      customerName: enteredName,
    });

    const selectedService = (salon.services || []).find((s: any) => s.id === conversation.selectedServiceId);
    const selectedStaff = salon.stylists?.find((st: any) => st.id === conversation.selectedStaffId);
    const datePart = conversation.selectedDate || new Date();
    const timeStr = conversation.selectedStartTime
      ? TimeUtility.formatTime24h(conversation.selectedStartTime, tz)
      : '10:00';
    const formattedDate = ActionUtils.formatDateFriendly(datePart, tz, 'dd LLL, EEEE');
    const formattedTime = ActionUtils.formatTime12h(timeStr);
    const slotDateTime = TimeUtility.toJSDate(datePart, timeStr, tz);
    const minutesUntilSlot = (slotDateTime.getTime() - Date.now()) / (1000 * 60);
    const isUrgentWithin15Min = minutesUntilSlot >= 0 && minutesUntilSlot < 15;

    const confirmPrompt = this.templates.buildBookingConfirmationPrompt({
      serviceName: selectedService?.name || 'Service',
      staffName: selectedStaff?.name || 'Any Specialist',
      dateStr: formattedDate,
      timeStr: formattedTime,
      price: selectedService?.price || 0,
      customerName: enteredName,
      isUrgentWithin15Min,
    });
    await this.sendMessage(cleanNumber, confirmPrompt, phoneNumberId, salonId);
    return { replyMessage: confirmPrompt.bodyText, state: ConversationState.CONFIRMATION };
  }

  private async handleFinalConfirmation(ctx: ActionContext): Promise<ActionResult> {
    const { cleanNumber, phoneNumberId, salonId, salon, user, conversation, tz } = ctx;

    const timeStr = conversation.selectedStartTime
      ? TimeUtility.formatTime24h(conversation.selectedStartTime, tz)
      : '10:00';
    const dateStr = conversation.selectedDate
      ? TimeUtility.toDateString(conversation.selectedDate)
      : TimeUtility.getTodayDate(tz);

    const finalCustomerName =
      conversation.customerName ||
      (user?.name && ActionUtils.hasRealName(user) ? user.name : null) ||
      'Valued Customer';

    // 15-Minute Slot Auto-Redirect Check
    const slotDateTime = TimeUtility.toJSDate(dateStr, timeStr, tz);
    const minutesUntilSlot = (slotDateTime.getTime() - Date.now()) / (1000 * 60);

    try {
      if (minutesUntilSlot < 15) {
        // Check if user already has an active pending quick booking request
        const existingPending = await this.prisma.appointment.findFirst({
          where: {
            salonId,
            salonUser: {
              user: {
                phone: { in: [cleanNumber, `+${cleanNumber}`, cleanNumber.replace(/^\+/, '')] },
              },
            },
            status: AppointmentStatus.PENDING_ACCEPTANCE,
          },
          include: { service: true, stylist: true },
          orderBy: { createdAt: 'desc' },
        });

        if (existingPending) {
          const timeStrFormatted = ActionUtils.formatTime12h(existingPending.startAt, tz);
          const conflictPrompt = this.templates.buildPendingRequestConflictPrompt({
            serviceName: existingPending.service?.name || existingPending.serviceNameSnapshot || 'Service',
            timeStr: timeStrFormatted,
            stylistName: existingPending.stylist?.name,
          });
          await this.sendMessage(cleanNumber, conflictPrompt, phoneNumberId, salonId);
          return { replyMessage: conflictPrompt.bodyText, state: conversation.state };
        }

        const newAppt = await this.appointmentsService.createAppointment(
          salonId,
          {
            customerPhone: cleanNumber,
            customerName: finalCustomerName,
            serviceIds: [conversation.selectedServiceId],
            stylistId: conversation.selectedStaffId || undefined,
            date: dateStr,
            startTime: timeStr,
            source: BookingSource.QUICK_BOOK,
          },
          undefined,
          { initialStatus: AppointmentStatus.PENDING_ACCEPTANCE } as any,
        );

        await this.session.updateConversationState(
          conversation.id,
          ConversationState.COMPLETED,
          newAppt?.id,
          ActionUtils.getClearDraftData(),
        );
        const pendingReply = this.templates.buildQuickBookPendingReply(newAppt, true);
        await this.sendMessage(cleanNumber, pendingReply, phoneNumberId, salonId);
        return { replyMessage: pendingReply.bodyText, state: ConversationState.COMPLETED };
      }

      const newAppt = await this.appointmentsService.createAppointment(salonId, {
        customerPhone: cleanNumber,
        customerName: finalCustomerName,
        serviceIds: [conversation.selectedServiceId],
        stylistId: conversation.selectedStaffId || undefined,
        date: dateStr,
        startTime: timeStr,
        source: BookingSource.WHATSAPP,
      });

      await this.session.updateConversationState(
        conversation.id,
        ConversationState.START,
        newAppt.id,
        ActionUtils.getClearDraftData(),
      );
      const successReply = this.templates.buildBookingSuccessReply(newAppt, tz, salon);
      await this.sendMessage(cleanNumber, successReply, phoneNumberId, salonId);
      return { replyMessage: successReply.bodyText, state: ConversationState.START };
    } catch (err: any) {
      this.logger.warn(`[BookingAction] Failed creating appointment: ${err?.message}`);

      // Pillar 2: Toxic State Eviction & Direct Slot Recovery
      // 1. Immediately wipe the dead slot in DB so draft is clean and never deadlocks
      await this.session.updateConversationState(
        conversation.id,
        ConversationState.SELECT_TIME,
        undefined,
        { selectedStartTime: null },
      );

      // 2. Query fresh live slots for this date
      const availability = await this.availabilityService.getAvailableSlots(
        salonId,
        conversation.selectedServiceId,
        dateStr,
        conversation.selectedStaffId || undefined,
      );

      const nowDt = TimeUtility.now(tz);
      const isToday = dateStr === nowDt.toISODate();
      const nowMinutes = nowDt.hour * 60 + nowDt.minute;

      if (availability.availableSlots && availability.availableSlots.length > 0) {
        const slotRows = availability.availableSlots.map((s: any) => ({
          timeStr: s.startTime,
          displayTime: ActionUtils.formatTime12h(s.startTime),
        }));
        const slotMenu = this.templates.buildTimeSlotMenu(slotRows, false, SlotWindowType.EARLIEST, {
          isToday,
          nowMinutes,
          salonName: salon.name,
        });
        slotMenu.bodyText = `⚠️ *Slot Unavailable*\n\nThe slot at *${ActionUtils.formatTime12h(timeStr)}* was just booked or is no longer available. Please select another time slot from the list below:`;
        await this.sendMessage(cleanNumber, slotMenu, phoneNumberId, salonId);
        return { replyMessage: slotMenu.bodyText, state: ConversationState.SELECT_TIME };
      } else {
        const noMoreMsg = {
          bodyText: `⚠️ *No More Slots Available Today*\n\nThe slot at *${ActionUtils.formatTime12h(timeStr)}* is no longer available, and all remaining slots for today are fully booked.\n\nWould you like to pick another date?`,
          interactiveType: 'button' as const,
          buttons: [
            { id: WhatsAppButtonId.CHANGE_DATE, title: '📅 Pick Another Date' },
            { id: WhatsAppButtonId.START, title: '🏠 Main Menu' },
          ],
        };
        await this.sendMessage(cleanNumber, noMoreMsg, phoneNumberId, salonId);
        return { replyMessage: noMoreMsg.bodyText, state: ConversationState.SELECT_DATE };
      }
    }
  }

  /**
   * Direct Service Chosen handler for catalog lists
   */
  async handleServiceChosen(
    conversationId: string,
    customerPhone: string,
    salon: any,
    service: any,
    phoneNumberId?: string,
  ): Promise<ActionResult> {
    const cleanNumber = this.sender.cleanPhone(customerPhone);
    const tz = salon.timezone || 'Asia/Kolkata';
    const todayDateStr = TimeUtility.getTodayDate(tz);

    const availableSlots: any = await this.availabilityService.getAvailableSlots(
      salon.id,
      service.id,
      todayDateStr,
    );

    if (!availableSlots || !availableSlots.availableSlots || availableSlots.availableSlots.length === 0) {
      const reply = `⚠️ *Fully Booked Today!*\n\nSorry, no available slots remain for *${service.name}* today. Please select another date or service.`;
      await this.sendMessage(
        cleanNumber,
        {
          bodyText: reply,
          interactiveType: 'button',
          buttons: [
            { id: WhatsAppButtonId.BOOK, title: '📅 Select Date' },
            { id: WhatsAppButtonId.START, title: '🏠 Main Menu' },
          ],
        },
        phoneNumberId,
        salon.id,
      );
      return { replyMessage: reply, state: ConversationState.START };
    }

    await this.session.updateConversationState(conversationId, ConversationState.SELECT_STAFF, undefined, {
      selectedServiceId: service.id,
    });

    const qualifiedStylists = await this.availabilityService.getQualifiedStylists(salon.id, service.id);
    const staffMenu = this.templates.buildStaffSelectionMenu(qualifiedStylists);
    await this.sendMessage(cleanNumber, staffMenu, phoneNumberId, salon.id);
    return { replyMessage: staffMenu.bodyText, state: ConversationState.SELECT_STAFF };
  }

  /**
   * In-Funnel Time Slot Re-Selection (Bypasses Entry Collision Guard)
   */
  async handleTimeReSelection(ctx: ActionContext): Promise<ActionResult> {
    const { cleanNumber, phoneNumberId, salonId, salon, conversation } = ctx;
    const tz = salon.timezone || TimeUtility.DEFAULT_TIMEZONE;
    if (!conversation.selectedServiceId) {
      return this.handleStartBooking(ctx);
    }
    const datePart = conversation.selectedDate || new Date();
    const dateStr = TimeUtility.formatDateToISO(datePart, tz);
    const nowDt = TimeUtility.now(tz);
    const isToday = dateStr === nowDt.toISODate();
    const nowMinutes = nowDt.hour * 60 + nowDt.minute;

    await this.session.updateConversationState(
      conversation.id,
      ConversationState.SELECT_TIME,
      undefined,
      { selectedStartTime: null },
    );

    const availability = await this.availabilityService.getAvailableSlots(
      salonId,
      conversation.selectedServiceId,
      dateStr,
      conversation.selectedStaffId || undefined,
    );

    if (availability.availableSlots && availability.availableSlots.length > 0) {
      const slotRows = availability.availableSlots.map((s: any) => ({
        timeStr: s.startTime,
        displayTime: ActionUtils.formatTime12h(s.startTime),
      }));
      const slotMenu = this.templates.buildTimeSlotMenu(slotRows, false, SlotWindowType.EARLIEST, {
        isToday,
        nowMinutes,
        salonName: salon.name,
      });
      await this.sendMessage(cleanNumber, slotMenu, phoneNumberId, salonId);
      return { replyMessage: slotMenu.bodyText, state: ConversationState.SELECT_TIME };
    }

    return this.handleDateReSelection(ctx);
  }

  /**
   * In-Funnel Date Re-Selection (Bypasses Entry Collision Guard)
   */
  async handleDateReSelection(ctx: ActionContext): Promise<ActionResult> {
    const { cleanNumber, phoneNumberId, salonId, conversation } = ctx;
    if (!conversation.selectedServiceId) {
      return this.handleStartBooking(ctx);
    }

    await this.session.updateConversationState(
      conversation.id,
      ConversationState.SELECT_DATE,
      undefined,
      { selectedStartTime: null, selectedDate: null },
    );

    const openDates = await this.availabilityService.findAvailableDates(
      salonId,
      conversation.selectedServiceId,
      conversation.selectedStaffId || undefined,
      7,
    );

    const dateMenu = this.templates.buildDateSelectionMenu(openDates);
    await this.sendMessage(cleanNumber, dateMenu, phoneNumberId, salonId);
    return { replyMessage: dateMenu.bodyText, state: ConversationState.SELECT_DATE };
  }
}
