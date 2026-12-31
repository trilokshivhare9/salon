import { Injectable, Optional } from '@nestjs/common';
import { WhatsAppButtonId, InteractiveButton, InteractiveListRow } from './whatsapp-sender.service';
import { TimeUtility } from '../../../../common/utils/time.utility';
import { AppointmentStatus } from '@prisma/client';
import { TimeSlotWindowEngine, SlotWindowType } from './time-slot-window.engine';
import { ActionUtils } from '../actions/shared/action-utils';

@Injectable()
export class WhatsAppTemplateService {
  // 1. Welcome & Active Hub Templates
  buildPendingRequestWelcomeMessage(salon: any, pendingAppointment: any) {
    const salonName = salon?.name || 'our Salon';
    const isLocalDev = process.env.NODE_ENV === 'development';
    const localTag = isLocalDev ? '💻 [LOCAL DEV SERVER]\n\n' : '';
    const tz = salon?.timezone || TimeUtility.DEFAULT_TIMEZONE;
    const startTimeVal = pendingAppointment.startTime || pendingAppointment.startAt;
    const date = startTimeVal ? TimeUtility.formatDateFriendly(startTimeVal, tz, 'dd LLL, EEE') : 'Today';
    const time = startTimeVal ? TimeUtility.formatTime12h(startTimeVal, tz) : '';
    const serviceName = pendingAppointment.service?.name || pendingAppointment.serviceNameSnapshot || 'Hair & Grooming';
    const stylistText = pendingAppointment.stylist?.name ? `\n✂️ Stylist: *${pendingAppointment.stylist.name}*` : '';

    return {
      bodyText: `${localTag}👋 Welcome back to *${salonName}*!\n\n⏳ *Pending Quick Booking Request:*\n📅 ${date} at ${time}\n💈 Service: *${serviceName}*${stylistText}\n📊 Status: *Awaiting Salon Confirmation* ⏳\n\nThe salon desk is currently reviewing your request. We'll notify you here the moment it's confirmed!`,
      interactiveType: 'button' as const,
      buttons: [
        { id: WhatsAppButtonId.CANCEL_PENDING_QUICK, title: '❌ Cancel Request' },
        { id: WhatsAppButtonId.INFO, title: '📍 Salon Info' },
      ],
    };
  }

  buildPendingModificationBlockedReply() {
    return {
      bodyText: `⚠️ *Request Awaiting Salon Approval*\n\nYour quick booking request has been sent to the salon desk and is awaiting review.\n\nYou cannot add extra services or reschedule until the salon desk accepts your booking.\n\nWould you like to cancel this request instead?`,
      interactiveType: 'button' as const,
      buttons: [
        { id: WhatsAppButtonId.CANCEL_PENDING_QUICK, title: '❌ Cancel Request' },
        { id: WhatsAppButtonId.START, title: '🏠 Main Menu' },
      ],
    };
  }

  buildWelcomeMessage(
    salon: any,
    activeAppointment?: any,
    options?: { isQuickBookOpen?: boolean },
  ) {
    const salonName = salon?.name || 'our Salon';
    const isLocalDev = process.env.NODE_ENV === 'development';
    const localTag = isLocalDev ? '💻 [LOCAL DEV SERVER]\n\n' : '';

    if (activeAppointment && activeAppointment.status !== AppointmentStatus.PENDING_ACCEPTANCE) {
      const tz = salon?.timezone || TimeUtility.DEFAULT_TIMEZONE;
      const startTimeVal = activeAppointment.startTime || activeAppointment.startAt;
      const date = startTimeVal ? TimeUtility.formatDateFriendly(startTimeVal, tz, 'dd LLL, EEE') : '';
      const time = startTimeVal ? TimeUtility.formatTime12h(startTimeVal, tz) : '';
      const statusMap: Record<string, string> = {
        BOOKED: 'Confirmed',
        CONFIRMED: 'Confirmed',
        ON_THE_WAY: 'On The Way',
        CHECKED_IN: 'Checked In',
        SEATED_IN_CHAIR: 'In Service',
        PENDING_RESCHEDULE: 'Reschedule Requested',
      };
      const friendlyStatus = statusMap[activeAppointment.status] || activeAppointment.status;

      const isQuickBooking =
        activeAppointment.source === 'QUICK_BOOK' ||
        activeAppointment.bookingType === 'QUICK';

      const isCheckedInOrLater = [
        AppointmentStatus.CHECKED_IN,
        AppointmentStatus.SEATED_IN_CHAIR,
      ].includes(activeAppointment.status);

      const buttons: Array<{ id: string; title: string }> = [
        { id: WhatsAppButtonId.ADD_SERVICE, title: '➕ Add Service' },
      ];

      // Never show reschedule for Quick Bookings or if already checked-in/seated
      if (!isQuickBooking && !isCheckedInOrLater) {
        buttons.push({ id: WhatsAppButtonId.RESCHEDULE, title: '🔄 Reschedule' });
      } else if (!isCheckedInOrLater && activeAppointment.status === AppointmentStatus.CONFIRMED) {
        if (activeAppointment.clientEtaStatus === 'ON_THE_WAY') {
          buttons.push({ id: WhatsAppButtonId.ETA_ARRIVED, title: "📍 I've Arrived" });
        } else {
          buttons.push({ id: WhatsAppButtonId.ETA_ON_THE_WAY, title: '🚗 On My Way' });
        }
      } else {
        buttons.push({ id: WhatsAppButtonId.INFO, title: '📍 Salon Info' });
      }

      if (activeAppointment.status !== AppointmentStatus.SEATED_IN_CHAIR) {
        buttons.push({ id: WhatsAppButtonId.CANCEL_APPT, title: '✕ Cancel Booking' });
      } else {
        buttons.push({ id: WhatsAppButtonId.START, title: '🏠 Main Menu' });
      }

      return {
        bodyText: `${localTag}👋 Welcome back to *${salonName}*!\n\n📋 *Active Reservation:*\n📅 ${date} at ${time}\n💈 Status: *${friendlyStatus}*\n\nHow can we assist you today?`,
        interactiveType: 'button' as const,
        buttons,
      };
    }

    const showQuickBook = options?.isQuickBookOpen !== false;

    const buttons = [
      { id: WhatsAppButtonId.BOOK, title: '📅 Book Slot' },
      ...(showQuickBook ? [{ id: WhatsAppButtonId.QUICK_BOOK, title: '⚡ Quick Book' }] : []),
      { id: WhatsAppButtonId.INFO, title: '📍 Salon Info' },
    ];

    const bodyDescription = showQuickBook
      ? 'Book your appointment in a few quick taps or choose Quick Book for express walk-in check-in.'
      : 'Book your appointment in a few quick taps or view salon information.';

    return {
      bodyText: `${localTag}👋 Welcome to *${salonName}*!\n\n${bodyDescription}`,
      interactiveType: 'button' as const,
      buttons,
    };
  }

  buildQuickBookClosedReply(
    salonName: string,
    options?: { nextOpeningTimeFormatted?: string; reason?: string },
  ) {
    const nextOpen = options?.nextOpeningTimeFormatted || '09:00 AM';
    let detail = `We are currently closed for today (opens tomorrow at ${nextOpen}).`;

    if (options?.reason === 'FULLY_BOOKED_TODAY') {
      detail = `All appointments for today are fully booked or the salon has reached full walk-in capacity.`;
    } else if (options?.reason === 'INSUFFICIENT_TIME_REMAINING') {
      detail = `The salon is preparing to close soon and cannot accommodate new walk-ins for today.`;
    }

    const bodyText = `⚡ *Quick Booking (Express Walk-in)*\n\n${detail}\n\nWould you like to schedule an upcoming appointment with normal booking?`;

    return {
      bodyText,
      interactiveType: 'button' as const,
      buttons: [
        { id: WhatsAppButtonId.BOOK, title: '📅 Book for Tomorrow' },
        { id: WhatsAppButtonId.START, title: '🏠 Main Menu' },
      ],
    };
  }

  // 2. Salon Info Template
  buildSalonInfoMessage(salon: any, hasActiveAppointment = false, isBlocked = false) {
    const name = salon?.name || 'Salon';
    const address = salon?.address
      ? `${salon.address}${salon.city ? ', ' + salon.city : ''}`
      : 'Address available at desk';
    const phone = salon?.phone || 'Contact desk directly';
    const hours = salon?.openingHours || '9:00 AM - 9:00 PM Daily';

    let mapsLine = '';
    if (salon?.googleMapsUrl) {
      mapsLine = `\n🗺️ *Maps Link:* ${salon.googleMapsUrl}`;
    } else if (salon?.latitude && salon?.longitude) {
      mapsLine = `\n🗺️ *Directions:* https://maps.google.com/?q=${salon.latitude},${salon.longitude}`;
    } else if (salon?.address) {
      mapsLine = `\n🗺️ *Directions:* https://maps.google.com/?q=${encodeURIComponent(salon.address + (salon.city ? ' ' + salon.city : ''))}`;
    }

    const buttons = isBlocked
      ? [{ id: WhatsAppButtonId.INFO, title: '📍 Salon Info' }]
      : hasActiveAppointment
      ? [
        { id: WhatsAppButtonId.CHECK_LAST_BOOKING, title: '📋 Check Booking' },
        { id: WhatsAppButtonId.START, title: '🏠 Main Menu' },
      ]
      : [
        { id: WhatsAppButtonId.BOOK, title: '📅 Book Slot' },
        { id: WhatsAppButtonId.START, title: '🏠 Main Menu' },
      ];

    return {
      bodyText: `📍 *${name} Info*\n\n🏠 *Address:* ${address}\n📞 *Phone:* ${phone}\n🕒 *Hours:* ${hours}${mapsLine}\n\nWe look forward to styling you!`,
      interactiveType: 'button' as const,
      buttons,
    };
  }

  // 3. Gender Selection Menu Template
  buildGenderSelectionMenu() {
    return {
      headerText: '💈 Choose Section',
      bodyText: 'Please select a gender section to view tailored services:',
      buttonText: 'Select Section',
      interactiveType: 'list' as const,
      listRows: [
        { id: 'gender_select_MALE', title: '👨 Men', description: 'Grooming & Haircuts for Gentlemen' },
        { id: 'gender_select_FEMALE', title: '👩 Women', description: 'Styling, Hair Care & Beauty Services' },
        { id: 'gender_select_KIDS', title: '👶 Kids', description: 'Gentle Haircuts for Children' },
        { id: 'gender_select_UNISEX', title: '✂️ Show All Services', description: 'View full menu across all sections' },
      ],
    };
  }

  // 4. Category Selection Menu Template
  buildCategoryMenu(categories: any[], genderLabel?: string) {
    const genderSuffix = genderLabel ? ` (${genderLabel})` : '';
    const rows: InteractiveListRow[] = categories.map((cat) => ({
      id: `cat_${cat.id}`,
      title: cat.name.slice(0, 24),
      description: cat.description ? cat.description.slice(0, 72) : undefined,
    }));

    rows.push({
      id: WhatsAppButtonId.SWITCH_GENDER,
      title: '🔄 Change Section',
      description: 'Switch between Men, Women, Kids & All Services',
    });

    return {
      headerText: `✂️ Categories${genderSuffix}`,
      bodyText: `Please choose a service category below:`,
      buttonText: 'View Categories',
      interactiveType: 'list' as const,
      listRows: rows,
    };
  }

  // 5. Service Selection Menu Template
  buildServiceMenu(services: any[], categoryName: string) {
    const rows: InteractiveListRow[] = services.map((svc) => ({
      id: `svc_${svc.id}`,
      title: svc.name.slice(0, 24),
      description: `⏱️ ${svc.durationMinutes || 30}m | ₹${svc.price || 0}`,
    }));

    rows.push({
      id: WhatsAppButtonId.CAT_BACK,
      title: '🔙 Back to Categories',
      description: 'Choose a different category',
    });

    return {
      headerText: `✂️ ${categoryName.slice(0, 20)}`,
      bodyText: `Select a service to book:`,
      buttonText: 'View Services',
      interactiveType: 'list' as const,
      listRows: rows,
    };
  }

  // 5.1. Add-on Category Selection Menu Template
  buildAddonCategoryMenu(categories: any[], maxContinuousMinutes: number, stylistName?: string) {
    const rows: InteractiveListRow[] = categories.map((cat) => ({
      id: `addon_cat_${cat.id}`,
      title: cat.name.slice(0, 24),
      description: `🟢 Eligible · +${maxContinuousMinutes}m free window`.slice(0, 72),
    }));

    rows.push({
      id: WhatsAppButtonId.START,
      title: '🏠 Main Menu',
      description: 'Keep current appointment unchanged',
    });

    const stylistText = stylistName ? `*${stylistName}*` : 'Your specialist';

    return {
      headerText: '➕ Add-on Categories',
      bodyText: `🟢 *${maxContinuousMinutes} Mins Available* with ${stylistText}!\n\nPlease choose a category to see services that fit within this window:`,
      buttonText: 'View Categories',
      interactiveType: 'list' as const,
      listRows: rows,
    };
  }

  // 5.2. Add-on Service Selection Menu Template
  buildAddonServiceMenu(services: any[], categoryName: string, maxContinuousMinutes: number, stylistName?: string) {
    const rows: InteractiveListRow[] = services.map((svc) => ({
      id: `addon_svc_${svc.id}`,
      title: svc.name.slice(0, 24),
      description: `🟢 Eligible (+${svc.durationMinutes || 15}m) · ₹${svc.price || 0} · Fits slot`.slice(0, 72),
    }));

    rows.push({
      id: WhatsAppButtonId.ADD_SERVICE,
      title: '🔙 Back to Categories',
      description: 'Choose a different category',
    });

    const specialistNote = stylistName ? ` with *${stylistName}*` : '';

    return {
      headerText: `➕ ${categoryName.slice(0, 20)}`,
      bodyText: `🟢 *${maxContinuousMinutes} mins available*${specialistNote}.\nSelect an eligible service to add:`,
      buttonText: 'Choose Service',
      interactiveType: 'list' as const,
      listRows: rows,
    };
  }

  // 6. Staff Selection Menu Template
  buildStaffSelectionMenu(staffList: any[]) {
    const rows: InteractiveListRow[] = [
      {
        id: WhatsAppButtonId.STAFF_ANY,
        title: '✨ Any Specialist',
        description: 'Fastest available appointment slot',
      },
      ...staffList.map((st) => ({
        id: `staff_${st.id}`,
        title: st.name.slice(0, 24),
        description: (st.customerStatusText || st.role || 'Specialist').slice(0, 72),
      })),
    ];

    return {
      headerText: '💇‍♂️ Choose Specialist',
      bodyText: 'Select your preferred stylist or pick Any Specialist:',
      buttonText: 'Select Specialist',
      interactiveType: 'list' as const,
      listRows: rows,
    };
  }

  // 7. Date Selection Menu Template
  buildDateSelectionMenu(dates: { dateStr: string; displayLabel: string }[], isReschedule = false) {
    const prefix = isReschedule ? 'rdate_' : 'date_';
    const buttons: InteractiveButton[] = dates.slice(0, 2).map((d) => ({
      id: `${prefix}${d.dateStr}`,
      title: d.displayLabel.slice(0, 20),
    }));

    buttons.push({ id: WhatsAppButtonId.START, title: '🏠 Main Menu' });

    return {
      bodyText: isReschedule
        ? `🔄 *Select New Date*\n\nPlease choose a new date for your appointment:`
        : `📅 *Select Appointment Date*\n\nPlease choose a date:`,
      interactiveType: 'button' as const,
      buttons,
    };
  }

  constructor(@Optional() private windowEngine?: TimeSlotWindowEngine) {
    if (!this.windowEngine) {
      this.windowEngine = new TimeSlotWindowEngine();
    }
  }

  // 8. Time Slot Menu Template
  buildTimeSlotMenu(
    slots: { timeStr: string; displayTime: string }[],
    isReschedule = false,
    activeWindow: SlotWindowType = SlotWindowType.EARLIEST,
    options?: { isToday?: boolean; nowMinutes?: number; salonName?: string },
  ) {
    const prefix = isReschedule ? 'rslot_' : 'slot_';
    return this.windowEngine.buildWindowedMenu(slots, prefix, activeWindow, {
      ...options,
      isReschedule,
    });
  }

  // 8B. Collect Customer Name Prompt
  buildCollectNamePrompt(details: { serviceName: string; dateStr: string; timeStr: string }) {
    return {
      bodyText: `👤 *What is your name?*\n\nTo complete your booking for *${details.serviceName}* on *${details.dateStr} at ${details.timeStr}*, please reply with your *full name*:`,
    };
  }

  // 8C. No Immediate Slot Notice (Quick-to-Normal Pivot)
  buildNoImmediateSlotNotice(serviceName?: string, earliestTime?: string): string {
    return `⚡ *No Quick Booking slot available right now.*\n\nYou can choose a time slot for today from the list below:`;
  }

  // 9. Booking Confirmation Prompt Template
  buildBookingConfirmationPrompt(summary: {
    serviceName: string;
    staffName: string;
    dateStr: string;
    timeStr: string;
    price: number;
    customerName?: string | null;
    isUrgentWithin15Min?: boolean;
  }) {
    const nameLine = summary.customerName ? `👤 *Name:* ${summary.customerName}\n` : '';
    const urgentNotice = summary.isUrgentWithin15Min
      ? `\n⚡ *Express Quick Booking Notice:* Because this slot begins in *less than 15 minutes*, confirming will alert our salon desk with an express request to hold your chair immediately. Pay at the salon!\n`
      : `\n✅ *Instant Auto-Confirmation:* Your chair will be locked in real-time upon confirmation. Pay at the salon after your service.\n⏱️ *Arrival:* Please arrive ~5 minutes prior to your time.\n`;
    return {
      bodyText: `📋 *Booking Confirmation*\n\n${nameLine}✂️ *Service:* ${summary.serviceName}\n💇‍♂️ *Specialist:* ${summary.staffName}\n📅 *Date:* ${summary.dateStr}\n🕒 *Time:* ${summary.timeStr}\n💵 *Price:* ₹${summary.price}\n${urgentNotice}\nWould you like to confirm this reservation?`,
      interactiveType: 'button' as const,
      buttons: [
        { id: WhatsAppButtonId.CONFIRM_YES, title: '✅ Confirm Booking' },
        { id: WhatsAppButtonId.START, title: '✕ Cancel' },
      ],
    };
  }

  // 10. Booking Success Reply Template
  buildBookingSuccessReply(appointment: any, timezone?: string, salon?: any) {
    const tz = timezone || TimeUtility.DEFAULT_TIMEZONE;
    const startTimeVal = appointment?.startTime || appointment?.startAt;
    const date = startTimeVal ? TimeUtility.formatDateFriendly(startTimeVal, tz, 'dd LLL, EEE') : '';
    const time = startTimeVal ? TimeUtility.formatTime12h(startTimeVal, tz) : '';
    const serviceName = appointment?.service?.name || appointment?.serviceNameSnapshot || 'Hair & Grooming';
    const stylistName = appointment?.stylist?.name || 'Any Specialist';
    const price = appointment?.price ? `₹${appointment.price}` : '';
    const salonName = salon?.name || appointment?.salon?.name || 'Our Salon';

    return {
      bodyText: `🎉 *Booking Confirmed!*\n\nYour reservation at *${salonName}* has been scheduled successfully.\n\n✂️ *Service:* ${serviceName}\n💇‍♂️ *Specialist:* ${stylistName}\n📅 *Date:* ${date}\n🕒 *Time:* ${time}${price ? `\n💵 *Total:* ${price}` : ''}\n\n⏱️ *Arrival:* Please arrive ~5 minutes before your time.\n\nWe look forward to serving you!`,
      interactiveType: 'button' as const,
      buttons: [
        { id: WhatsAppButtonId.INFO, title: '📍 Directions & Info' },
        { id: WhatsAppButtonId.START, title: '🏠 Main Menu' },
      ],
    };
  }

  // 11. Cancellation Templates
  buildCancelConfirmationPrompt(strikeWarning: boolean) {
    if (strikeWarning) {
      return {
        bodyText: `⚠️ *Cancellation Warning*\n\nCancelling with less than 90 minutes remaining before your appointment will result in a *Penalty Strike*.\n\nAre you sure you want to cancel?`,
        interactiveType: 'button' as const,
        buttons: [
          { id: WhatsAppButtonId.CANCEL_YES, title: '⚠️ Cancel (1 Strike)' },
          { id: WhatsAppButtonId.CANCEL_NO, title: '🔙 Keep Appointment' },
        ],
      };
    }

    return {
      bodyText: `❓ Are you sure you want to cancel your reservation?`,
      interactiveType: 'button' as const,
      buttons: [
        { id: WhatsAppButtonId.CANCEL_YES, title: '✅ Yes, Cancel' },
        { id: WhatsAppButtonId.CANCEL_NO, title: '🔙 Keep Appointment' },
      ],
    };
  }

  buildCancelSuccessReply() {
    return {
      bodyText: `✅ *Appointment Cancelled*\n\nYour reservation has been cancelled and your slot released. We hope to see you again soon!`,
      interactiveType: 'button' as const,
      buttons: [
        { id: WhatsAppButtonId.BOOK, title: '📅 Book New Slot' },
        { id: WhatsAppButtonId.START, title: '🏠 Main Menu' },
      ],
    };
  }

  buildCancelKeepReply() {
    return {
      bodyText: `👍 *Your appointment remains confirmed!* See you at your scheduled time.`,
      interactiveType: 'button' as const,
      buttons: [{ id: WhatsAppButtonId.START, title: '🏠 Main Menu' }],
    };
  }

  // 12. Check-In / ETA Templates
  buildCheckinSuccessReply() {
    return {
      bodyText: `✅ *Checked In Successfully!*\n\nOur staff has been notified of your arrival. Please have a seat in the waiting section!`,
      interactiveType: 'button' as const,
      buttons: [{ id: WhatsAppButtonId.START, title: '🏠 Main Menu' }],
    };
  }

  buildSeatedInChairReply(salonName: string, stylistName: string, serviceName: string) {
    return {
      bodyText: `💺 *YOU'RE IN THE CHAIR!*\n\nHi! You are now seated with *${stylistName}* for *${serviceName}* at *${salonName}*.\n\nSit back, relax, and enjoy your grooming experience! ✨`,
      interactiveType: 'button' as const,
      buttons: [{ id: WhatsAppButtonId.START, title: '🏠 Main Menu' }],
    };
  }

  buildCompletedReceiptReply(details: {
    salonName: string;
    serviceName: string;
    stylistName: string;
    price: number | string | any;
    customerName?: string;
    salonCode?: string | null;
    appointmentId?: string;
  }) {
    const greeting = details.customerName ? `Hi *${details.customerName}*, thank` : 'Thank';
    return {
      bodyText: `✨ *THANK YOU FOR VISITING ${details.salonName.toUpperCase()}!*\n\n${greeting} you for visiting us today! We hope you loved your new look!\n\n• *Service:* *${details.serviceName}*\n• *Stylist:* *${details.stylistName}*\n• *Total Paid:* *₹${details.price}*\n\n⭐ *How was your experience today?*`,
      interactiveType: 'button' as const,
      buttons: [
        {
          id: ActionUtils.scopeButtonId(
            details.salonCode,
            WhatsAppButtonId.FEEDBACK_GREAT,
            details.appointmentId,
          ),
          title: '😍 Loved It!',
        },
        {
          id: ActionUtils.scopeButtonId(
            details.salonCode,
            WhatsAppButtonId.FEEDBACK_BETTER,
            details.appointmentId,
          ),
          title: '🙂 Could Be Better',
        },
        {
          id: ActionUtils.scopeButtonId(
            details.salonCode,
            WhatsAppButtonId.FEEDBACK_UNHAPPY,
            details.appointmentId,
          ),
          title: '😕 Not Happy',
        },
      ],
    };
  }

  buildFeedbackThanksReply(salonName: string, googleReviewUrl?: string) {
    if (googleReviewUrl) {
      return {
        bodyText: `💖 *THANK YOU FOR THE LOVE!*\n\nWe're thrilled you loved your visit at *${salonName}*! Your feedback makes our day.\n\nIf you have 10 seconds, sharing a quick Google review helps local clients discover us too:`,
        interactiveType: 'cta_url' as const,
        ctaUrl: {
          displayText: '⭐ Google Review',
          url: googleReviewUrl,
        },
      };
    }

    return {
      bodyText: `💖 *THANK YOU FOR YOUR FEEDBACK!*\n\nWe are delighted to hear that you had a wonderful experience at *${salonName}*! Your kind words mean the world to our team.`,
      interactiveType: 'button' as const,
      buttons: [
        { id: WhatsAppButtonId.BOOK, title: '📅 Book Next Visit' },
        { id: WhatsAppButtonId.START, title: '🏠 Main Menu' },
      ],
    };
  }

  buildFeedbackFollowUpPrompt(
    salonName: string,
    sentiment: 'NEUTRAL' | 'NEGATIVE',
    salonCode?: string | null,
    appointmentId?: string,
  ) {
    const headline =
      sentiment === 'NEGATIVE'
        ? `🙏 *WE'RE SORRY IT WASN'T PERFECT*`
        : `🙏 *THANK YOU FOR HELPING US IMPROVE*`;
    const subtext =
      sentiment === 'NEGATIVE'
        ? `Your comfort matters to *${salonName}*. Our salon manager will review this right away.`
        : `Thank you for sharing honest feedback with *${salonName}*. We always want your visit to be 5-star!`;

    return {
      bodyText: `${headline}\n\n${subtext}\n\n*What could we have done better?*`,
      interactiveType: 'button' as const,
      buttons: [
        {
          id: ActionUtils.scopeButtonId(
            salonCode,
            WhatsAppButtonId.FEEDBACK_TAG_WAIT,
            appointmentId,
          ),
          title: '⏳ Wait Time',
        },
        {
          id: ActionUtils.scopeButtonId(
            salonCode,
            WhatsAppButtonId.FEEDBACK_TAG_QUALITY,
            appointmentId,
          ),
          title: '✂️ Service Quality',
        },
        {
          id: ActionUtils.scopeButtonId(
            salonCode,
            WhatsAppButtonId.FEEDBACK_TAG_NOTE,
            appointmentId,
          ),
          title: '💬 Type a Note',
        },
      ],
    };
  }

  buildFeedbackPromptForNoteReply() {
    return {
      bodyText: `💬 *SHARE YOUR THOUGHTS*\n\nPlease reply with a short message about what happened, and we'll send it directly to the salon manager.`,
    };
  }

  buildFeedbackRecordedReply(salonName: string, hasNote: boolean) {
    return {
      bodyText: hasNote
        ? `✅ *FEEDBACK RECEIVED*\n\nThank you — your note has been shared with the *${salonName}* management team so we can make your next visit better.`
        : `✅ *THANK YOU!*\n\nWe've noted your feedback for *${salonName}*. You can always tap below to book again or return to the menu.`,
      interactiveType: 'button' as const,
      buttons: [
        { id: WhatsAppButtonId.BOOK, title: '📅 Book Next Visit' },
        { id: WhatsAppButtonId.START, title: '🏠 Main Menu' },
      ],
    };
  }

  buildLateNotificationReply(minutes: number) {
    return {
      bodyText: `⏱️ *Duly Noted!*\n\nWe have updated your status and informed your stylist that you will be arriving ~${minutes} mins late.`,
      interactiveType: 'button' as const,
      buttons: [{ id: WhatsAppButtonId.START, title: '🏠 Main Menu' }],
    };
  }

  // 13. Reschedule Templates
  buildReschedulePrompt() {
    return {
      bodyText: `📅 *Reschedule Appointment*\n\nPlease choose a new date for your visit:`,
      interactiveType: 'button' as const,
      buttons: [
        { id: 'rdate_today', title: 'Today' },
        { id: 'rdate_tmrw', title: 'Tomorrow' },
        { id: WhatsAppButtonId.START, title: '🏠 Main Menu' },
      ],
    };
  }

  buildRescheduleSuccessReply(newDateStr: string, newTimeStr: string) {
    return {
      bodyText: `🎉 *Appointment Rescheduled!*\n\nYour reservation is now set for *${newDateStr} at ${newTimeStr}*. See you soon!`,
      interactiveType: 'button' as const,
      buttons: [{ id: WhatsAppButtonId.START, title: '🏠 Main Menu' }],
    };
  }

  // 14. Quick Booking Templates
  buildQuickBookCategoryMenu(categories: any[]) {
    return {
      headerText: '⚡ Quick Booking',
      bodyText: `⚡ *IN-SALON QUICK BOOKING*\n\nWelcome! Please choose a service category below:`,
      buttonText: 'View Categories',
      interactiveType: 'list' as const,
      listRows: categories.map((cat) => ({
        id: `cat_${cat.id}`,
        title: cat.name.slice(0, 24),
        description: cat.description ? cat.description.slice(0, 72) : undefined,
      })),
    };
  }

  buildQuickBookConfirmationPrompt(details: {
    salonName: string;
    serviceName: string;
    price: number;
    duration: number;
    dateFormatted: string;
    timeFormatted: string;
    stylistName?: string;
  }) {
    return {
      headerText: '⚡ Quick Booking Confirmation',
      bodyText:
        `⚡ *QUICK BOOKING DETAILS*\n\n` +
        `• *Salon:* *${details.salonName}*\n` +
        `• *Service:* *${details.serviceName}*\n` +
        `• *Duration:* ${details.duration} mins\n` +
        `• *Price:* ₹${details.price}\n` +
        `• *Earliest Slot Today:* ${details.dateFormatted} at *${details.timeFormatted}*\n` +
        `• *Specialist:* *${details.stylistName || 'First Available Specialist'}*\n\n` +
        `Tap *⚡ Confirm Quick Book* below to submit your check-in request to the salon desk.`,
      interactiveType: 'button' as const,
      buttons: [
        { id: WhatsAppButtonId.CONFIRM_QUICK, title: '⚡ Confirm Quick Book' },
        { id: WhatsAppButtonId.SERVICES, title: '✂️ Other Service' },
        { id: WhatsAppButtonId.START, title: '🏠 Main Menu' },
      ],
    };
  }

  buildQuickBookPendingReply(appointment: any, isUrgentWithin15Min = false) {
    if (isUrgentWithin15Min) {
      return {
        bodyText: `⚡ *Quick Booking Request Sent!*\n\nSince this appointment begins in *less than 15 minutes*, our salon desk has received your express request to prepare your chair immediately.\n\n🔔 *Status:* Awaiting Salon Confirmation\n⏱️ *Expected Response:* Under 2–3 minutes\n\nWe will notify you here the second your chair is confirmed!`,
        interactiveType: 'button' as const,
        buttons: [
          { id: WhatsAppButtonId.CANCEL_PENDING_QUICK, title: '❌ Cancel Request' },
          { id: WhatsAppButtonId.START, title: '🏠 Main Menu' },
        ],
      };
    }

    return {
      bodyText: `⏳ *Quick Booking Request Sent!*\n\nYour request for *${appointment?.serviceNameSnapshot || 'Service'}* is *Pending Approval* by our salon desk.\n\n⏱️ *Expected Response:* Under 2–3 minutes\nWe'll notify you here the moment it's confirmed!`,
      interactiveType: 'button' as const,
      buttons: [
        { id: WhatsAppButtonId.CANCEL_PENDING_QUICK, title: '❌ Cancel Request' },
        { id: WhatsAppButtonId.START, title: '🏠 Main Menu' },
      ],
    };
  }

  buildQuickBookAcceptedReply(appointment: any, timezone?: string, salon?: any) {
    const tz = timezone || TimeUtility.DEFAULT_TIMEZONE;
    const startTimeVal = appointment?.startTime || appointment?.startAt;
    const time = startTimeVal ? TimeUtility.formatTime12h(startTimeVal, tz) : '';
    const serviceName = appointment?.service?.name || appointment?.serviceNameSnapshot || 'Hair & Grooming';
    const stylistName = appointment?.stylist?.name || 'Rahul Sharma';
    const salonName = salon?.name || appointment?.salon?.name || 'Our Salon';
    const customerName = appointment?.salonUser?.user?.name || appointment?.customerName || 'Customer';
    const bookingNumber = appointment?.bookingNumber ? `\n• *Booking #:* *${appointment.bookingNumber}*` : '';

    return {
      bodyText:
        `🎉 *QUICK BOOKING ACCEPTED!*\n\n` +
        `Hi *${customerName}*, your quick booking check-in at *${salonName}* has been accepted!\n` +
        bookingNumber +
        `\n• *Service:* *${serviceName}*` +
        `\n• *Time:* *${time}*` +
        `\n• *Specialist:* *${stylistName}*` +
        `\n• *Status:* *Checked In*` +
        `\n\nPlease take a seat! ${stylistName} will call you to the chair shortly.`,
      interactiveType: 'button' as const,
      buttons: [
        { id: WhatsAppButtonId.START, title: '🏠 Main Menu' },
      ],
    };
  }

  buildQuickBookDeclinedReply(salonName: string, reason?: string) {
    const reasonText = reason ? ` (${reason})` : '';
    return {
      bodyText:
        `❌ *QUICK BOOKING DECLINED*\n\n` +
        `We are sorry, but *${salonName}* is currently unable to accept quick bookings at this moment${reasonText}. Please speak to salon reception or book a regular appointment.`,
      interactiveType: 'button' as const,
      buttons: [
        { id: WhatsAppButtonId.BOOK, title: '📅 Book Appointment' },
        { id: WhatsAppButtonId.START, title: '🏠 Main Menu' },
      ],
    };
  }

  buildPendingRequestConflictPrompt(details: { serviceName: string; timeStr: string; stylistName?: string }) {
    const stylistLine = details.stylistName ? `\n✂️ Stylist: *${details.stylistName}*` : '';
    return {
      bodyText:
        `⚠️ *Quick Booking Already In Progress*\n\n` +
        `You already have an active Quick Booking request awaiting salon confirmation:\n\n` +
        `📅 Time: *${details.timeStr}*\n` +
        `💈 Service: *${details.serviceName}*` +
        `${stylistLine}\n` +
        `📊 Status: *Awaiting Salon Confirmation* ⏳\n\n` +
        `Please wait for the salon owner to confirm, or cancel your current request to choose another slot:`,
      interactiveType: 'button' as const,
      buttons: [
        { id: WhatsAppButtonId.CANCEL_PENDING_QUICK, title: '❌ Cancel Request' },
        { id: WhatsAppButtonId.START, title: '🏠 Main Menu' },
      ],
    };
  }

  buildPendingRequestCancelledReply() {
    return {
      bodyText:
        `✅ *Pending Request Cancelled*\n\n` +
        `Your previous booking request has been cancelled with *no penalty*. You are free to book a new appointment!`,
      interactiveType: 'button' as const,
      buttons: [
        { id: WhatsAppButtonId.BOOK, title: '📅 Book Appointment' },
        { id: WhatsAppButtonId.QUICK_BOOK, title: '⚡ Quick Book' },
        { id: WhatsAppButtonId.START, title: '🏠 Main Menu' },
      ],
    };
  }

  buildSlotAutoRefreshedReply(details: {
    oldTimeStr: string;
    newTimeStr: string;
    serviceName: string;
    stylistName?: string;
    minutesUntilNewSlot?: number;
  }) {
    const countdown =
      details.minutesUntilNewSlot !== undefined && details.minutesUntilNewSlot > 0
        ? ` (in ${Math.round(details.minutesUntilNewSlot)} mins)`
        : '';
    const stylistLine = details.stylistName ? `\n• *Specialist:* *${details.stylistName}*` : '';

    const introText =
      details.oldTimeStr && details.newTimeStr && details.oldTimeStr !== details.newTimeStr
        ? `Your previous *${details.oldTimeStr}* slot has just passed by clock.\n\nWe've held the next earliest slot for you:`
        : `We've refreshed and held the earliest available slot for you:`;

    return {
      headerText: '⚡ Slot Time Updated',
      bodyText:
        `⚡ *SLOT TIME UPDATED*\n\n` +
        `${introText}\n` +
        `• *Earliest Slot:* *Today at ${details.newTimeStr}*${countdown}\n` +
        `• *Service:* *${details.serviceName}*` +
        stylistLine +
        `\n\nTap *⚡ Confirm Quick Book* below to confirm right away!`,
      interactiveType: 'button' as const,
      buttons: [
        { id: WhatsAppButtonId.CONFIRM_QUICK, title: '⚡ Confirm Quick Book' },
        { id: WhatsAppButtonId.START, title: '🏠 Main Menu' },
      ],
    };
  }

  // 15. Expired Action Template
  buildExpiredActionReply(isPostBooking: boolean) {
    if (isPostBooking) {
      return {
        bodyText: `⚠️ This option has expired. You can check your last booking or start a new one.`,
        interactiveType: 'button' as const,
        buttons: [
          { id: WhatsAppButtonId.CHECK_LAST_BOOKING, title: '📋 Check Booking' },
          { id: WhatsAppButtonId.NEW_BOOKING, title: '📅 New Booking' },
        ],
      };
    }

    return {
      bodyText: `⚠️ Expired option. You tapped an older action from chat history.\n\nWould you like to continue your current booking or start a new one?`,
      interactiveType: 'button' as const,
      buttons: [
        { id: WhatsAppButtonId.RESUME_BOOKING, title: '▶️ Continue Booking' },
        { id: WhatsAppButtonId.NEW_BOOKING, title: '📅 New Booking' },
      ],
    };
  }

  // 15B. Booking Details & Status Template
  buildBookingDetailsPrompt(appointment: any, salon: any) {
    const tz = salon?.timezone || TimeUtility.DEFAULT_TIMEZONE;
    const startTimeVal = appointment?.startTime || appointment?.startAt;
    const date = startTimeVal ? TimeUtility.formatDateFriendly(startTimeVal, tz, 'dd LLL, EEEE') : 'N/A';
    const time = startTimeVal ? TimeUtility.formatTime12h(startTimeVal, tz) : 'N/A';
    const serviceName = appointment?.service?.name || appointment?.serviceNameSnapshot || 'Service';
    const stylistName = appointment?.stylist?.name || 'Any Specialist';
    const price = appointment?.price || appointment?.totalPrice || appointment?.priceSnapshot || '0';

    const activeStatuses: AppointmentStatus[] = [
      AppointmentStatus.BOOKED,
      AppointmentStatus.CONFIRMED,
      AppointmentStatus.ON_THE_WAY,
      AppointmentStatus.CHECKED_IN,
      AppointmentStatus.SEATED_IN_CHAIR,
      AppointmentStatus.PENDING_RESCHEDULE,
    ];

    if (activeStatuses.includes(appointment?.status)) {
      return {
        bodyText: `📋 *Your Active Booking Details:*\n\n✂️ *Service:* ${serviceName}\n💇‍♂️ *Stylist:* ${stylistName}\n📅 *Date:* ${date}\n🕒 *Time:* ${time}\n💈 *Status:* *${appointment.status}*\n💵 *Price:* ₹${price}\n\nHow would you like to proceed?`,
        interactiveType: 'button' as const,
        buttons: [
          { id: WhatsAppButtonId.RESCHEDULE, title: '🔄 Reschedule' },
          { id: WhatsAppButtonId.CANCEL_APPT, title: '✕ Cancel Booking' },
          { id: WhatsAppButtonId.START, title: '🏠 Main Menu' },
        ],
      };
    }

    if (appointment?.status === AppointmentStatus.PENDING_ACCEPTANCE) {
      return {
        bodyText: `⏳ *Booking Request Pending Approval:*\n\n✂️ *Service:* ${serviceName}\n📅 *Date:* ${date} at ${time}\n💈 *Status:* *Pending Salon Acceptance*\n\nYour request has been received. The salon will notify you once confirmed!`,
        interactiveType: 'button' as const,
        buttons: [
          { id: WhatsAppButtonId.START, title: '🏠 Main Menu' },
        ],
      };
    }

    return {
      bodyText: `📋 *Your Last Booking:*\n\n✂️ *Service:* ${serviceName}\n📅 *Date:* ${date} at ${time}\n💈 *Status:* *${appointment?.status || 'N/A'}*\n\nWould you like to book a new appointment?`,
      interactiveType: 'button' as const,
      buttons: [
        { id: WhatsAppButtonId.BOOK, title: '📅 Book Slot' },
        { id: WhatsAppButtonId.QUICK_BOOK, title: '⚡ Quick Book' },
        { id: WhatsAppButtonId.START, title: '🏠 Main Menu' },
      ],
    };
  }

  buildNoBookingsReply(salon: any) {
    const salonName = salon?.name || 'our Salon';
    return {
      bodyText: `ℹ️ You don't have any bookings with *${salonName}* yet.\n\nWould you like to book your first appointment?`,
      interactiveType: 'button' as const,
      buttons: [
        { id: WhatsAppButtonId.BOOK, title: '📅 Book Slot' },
        { id: WhatsAppButtonId.QUICK_BOOK, title: '⚡ Quick Book' },
        { id: WhatsAppButtonId.START, title: '🏠 Main Menu' },
      ],
    };
  }

  // 16. Reminder & Penalty Templates
  build2HourReminderPrompt(
    salonName: string,
    userName: string,
    serviceName: string,
    price: number,
    stylistName: string,
    dateStr: string,
    timeStr: string,
    salonAddress: string,
    directionsUrl?: string,
    salonCode?: string | null,
    appointmentId?: string | null,
  ) {
    const directionsBlock = directionsUrl ? `\n🚗 *Get Directions:*\n${directionsUrl}` : '';
    return {
      bodyText: `⏰ *APPOINTMENT REMINDER*\n\nHello *${userName || 'Customer'}*, your upcoming visit at *${salonName}* is in ~2 hours:\n\n• *Service:* *${serviceName}* (₹${price})\n• *Stylist:* *${stylistName}*\n• *Date:* *${dateStr}*\n• *Time:* *${timeStr}*\n\n📍 *${salonName}*\n${salonAddress || ''}${directionsBlock}\n\n⚠️ *Action Required within 1 Hour:*\nPlease tap *Confirm Booking* below. If not confirmed at least 1 hour before your slot, the appointment will be *automatically canceled with a penalty strike* to release the slot for other waiting clients.`,
      interactiveType: 'button' as const,
      buttons: [
        { id: ActionUtils.scopeButtonId(salonCode, WhatsAppButtonId.REMIND_CONFIRM, appointmentId), title: '✅ Confirm Booking' },
        { id: ActionUtils.scopeButtonId(salonCode, WhatsAppButtonId.REMIND_RESCHEDULE, appointmentId), title: '🔄 Reschedule' },
        { id: ActionUtils.scopeButtonId(salonCode, WhatsAppButtonId.REMIND_CANCEL, appointmentId), title: '❌ Cancel' },
      ],
    };
  }

  buildAppointmentAlreadyCanceledReply(params: {
    timeStr?: string;
    dateStr?: string;
    isAutoCanceled?: boolean;
  }) {
    const timeDetail = params.timeStr ? ` for *${params.timeStr}*` : '';
    const dateDetail = params.dateStr ? ` on *${params.dateStr}*` : '';
    const reasonText = params.isAutoCanceled
      ? `This appointment was *automatically canceled* because confirmation was not received 1 hour prior to your slot, and the slot was released.`
      : `This appointment has already been *canceled*.`;

    return {
      bodyText: `⚠️ *APPOINTMENT ALREADY CANCELED*\n\nYour appointment${timeDetail}${dateDetail} can no longer be modified or confirmed.\n\n${reasonText}\n\nWould you like to book a fresh appointment?`,
      interactiveType: 'button' as const,
      buttons: [
        { id: WhatsAppButtonId.BOOK_NOW, title: '📅 Book New Slot' },
        { id: WhatsAppButtonId.START, title: '🏠 Main Menu' },
      ],
    };
  }

  buildAppointmentAlreadyCompletedReply(params: {
    serviceName?: string;
    dateStr?: string;
  }) {
    const svcText = params.serviceName ? ` for *${params.serviceName}*` : '';
    return {
      bodyText: `✨ *VISIT COMPLETED*\n\nYour appointment${svcText} has already been completed. Thank you for visiting us! 🙏\n\nReady for your next styling session?`,
      interactiveType: 'button' as const,
      buttons: [
        { id: WhatsAppButtonId.BOOK_NOW, title: '📅 Book Again' },
        { id: WhatsAppButtonId.START, title: '🏠 Main Menu' },
      ],
    };
  }

  buildAppointmentAlreadyConfirmedReply(params: {
    timeStr?: string;
    stylistName?: string;
  }) {
    return {
      bodyText: `✅ *APPOINTMENT ALREADY CONFIRMED*\n\nYour visit${params.timeStr ? ` at *${params.timeStr}*` : ''}${params.stylistName ? ` with *${params.stylistName}*` : ''} is confirmed! We look forward to seeing you. 💇`,
      interactiveType: 'button' as const,
      buttons: [
        { id: WhatsAppButtonId.START, title: '🏠 Main Menu' },
      ],
    };
  }

  build15MinArrivalPrompt(
    salonName: string,
    userName: string,
    stylistName: string,
    timeStr: string,
    salonCode?: string | null,
    appointmentId?: string | null,
    autoCancelEnabled = false,
  ) {
    const footerPrompt = autoCancelEnabled
      ? `Please tap below to let us know your status:\n\n_If we don't hear back in 10 minutes, your slot will be automatically released._`
      : `_Please tap a button below to let us know your status._`;

    return {
      bodyText: `👋 Hi *${userName || 'there'}*, just a reminder!\n\nYour appointment with *${stylistName}* at *${salonName}* is coming up at *${timeStr}*.\n\n${footerPrompt}`,
      interactiveType: 'button' as const,
      buttons: [
        { id: ActionUtils.scopeButtonId(salonCode, WhatsAppButtonId.ETA_ARRIVED, appointmentId), title: "📍 I've Arrived" },
        { id: ActionUtils.scopeButtonId(salonCode, WhatsAppButtonId.ETA_ON_THE_WAY, appointmentId), title: '🚗 On My Way' },
        { id: ActionUtils.scopeButtonId(salonCode, WhatsAppButtonId.ETA_CANCEL, appointmentId), title: '❌ Cancel Visit' },
      ],
    };
  }

  buildPenaltyStrikePrompt(
    userName: string,
    timeStr: string,
    stylistName: string,
    remainingPenalties: number,
  ) {
    return {
      bodyText: `⚠️ *LATE CANCELLATION / NO-SHOW PENALTY RECORDED*\n\nHi *${userName || 'Customer'}*, your appointment for *${timeStr}* with *${stylistName}* was canceled with less than 90 minutes remaining.\n\n⚠️ *Penalty Strike Recorded:* You have *1 penalty strike* recorded. You have *${remainingPenalties} penalty strike(s) remaining* this year before automatic slot booking is locked.`,
      interactiveType: 'button' as const,
      buttons: [{ id: WhatsAppButtonId.START, title: '🏠 Main Menu' }],
    };
  }

  buildAccountLockedPrompt(userName: string) {
    return {
      bodyText: `⚠️ *ACCOUNT BOOKING LOCKED*\n\nHi *${userName || 'Customer'}*, you have accumulated *3 penalty strikes* this year for missed or late-canceled appointments. Automatic slot booking is now locked for your account.\n\n📞 *Please contact the Salon Owner* directly to request access unblock.`,
      interactiveType: 'button' as const,
      buttons: [{ id: WhatsAppButtonId.START, title: '🏠 Main Menu' }],
    };
  }

  // 17. Reschedule Flow Templates
  buildRescheduleProposalPrompt(params: {
    salonName: string;
    customerName: string;
    dateFriendly: string;
    timeFriendly: string;
    stylistName: string;
    appointmentId: string;
  }) {
    return {
      bodyText:
        `📅 *RESCHEDULE REQUEST FROM SALON*\n\n` +
        `Hi *${params.customerName || 'Customer'}*, *${params.salonName}* has requested to reschedule your appointment to:\n\n` +
        `• *Date:* *${params.dateFriendly}*\n` +
        `• *Time:* *${params.timeFriendly}*\n` +
        `• *Stylist:* *${params.stylistName || 'Specialist'}*\n\n` +
        `⏳ *Please respond within 1 hour to secure this slot.*\n\n` +
        `Does this new time work for you?`,
      interactiveType: 'button' as const,
      buttons: [
        { id: `${WhatsAppButtonId.PROPOSE_ACCEPT_PREFIX}${params.appointmentId}`, title: '✅ Accept New Time' },
        { id: `${WhatsAppButtonId.PROPOSE_DECLINE_PREFIX}${params.appointmentId}`, title: '❌ Decline & Cancel' },
      ],
    };
  }

  buildRescheduleAcceptedReply(params: {
    salonName: string;
    stylistName: string;
    newTimeStr: string;
  }) {
    return {
      bodyText: `🎉 *RESCHEDULE CONFIRMED!*\n\nThank you for accepting! Your appointment with *${params.stylistName || 'Stylist'}* at *${params.salonName}* is now set for *${params.newTimeStr}*.`,
      interactiveType: 'button' as const,
      buttons: [{ id: WhatsAppButtonId.START, title: '🏠 Main Menu' }],
    };
  }

  buildRescheduleDeclinedReply() {
    return {
      bodyText: `❌ *APPOINTMENT CANCELLED*\n\nYour appointment has been cancelled as you declined the rescheduled time. *No penalty* has been applied to your account.\n\nFeel free to book a new appointment whenever you are ready!`,
      interactiveType: 'button' as const,
      buttons: [
        { id: WhatsAppButtonId.BOOK_NOW, title: '📅 Book New Slot' },
        { id: WhatsAppButtonId.START, title: '🏠 Main Menu' },
      ],
    };
  }

  // 18. Cancellation Notice Templates
  buildAdminCancelledNotice(params: {
    userName: string;
    dateStr: string;
    timeStr: string;
    salonName: string;
    penaltyApplied: boolean;
    remainingStrikes?: number;
    isBlocked?: boolean;
  }) {
    if (!params.penaltyApplied) {
      return {
        bodyText: `🙏 *APPOINTMENT CANCELLED*\n\nHi *${params.userName || 'Customer'}*, your appointment for *${params.dateStr} at ${params.timeStr}* at *${params.salonName}* has been cancelled.\n\n✨ *No penalty has been applied* to your account. We look forward to seeing you again soon!`,
        interactiveType: 'button' as const,
        buttons: [{ id: WhatsAppButtonId.BOOK, title: '📅 Book New Visit' }],
      };
    }

    if (params.isBlocked) {
      return {
        bodyText: `⚠️ *ACCOUNT BOOKING LOCKED*\n\nHi *${params.userName || 'Customer'}*, you have accumulated *3 penalty strikes* this year for missed or late-canceled appointments. Automatic slot booking is now locked for your account.\n\n📞 *Please contact the Salon Owner* directly to request access unblock.`,
        interactiveType: 'button' as const,
        buttons: [{ id: WhatsAppButtonId.START, title: '🏠 Main Menu' }],
      };
    }

    return {
      bodyText: `⚠️ *LATE CANCELLATION PENALTY RECORDED*\n\nHi *${params.userName || 'Customer'}*, your appointment for *${params.timeStr}* at *${params.salonName}* was canceled with a penalty strike recorded by the salon.\n\n⚠️ *Penalty Strike Recorded:* You have *${params.remainingStrikes ?? 2} penalty strike(s) remaining* this year before automatic slot booking is locked.`,
      interactiveType: 'button' as const,
      buttons: [{ id: WhatsAppButtonId.START, title: '🏠 Main Menu' }],
    };
  }

  buildSystemAutoCutoffNotice(params: {
    userName: string;
    timeStr: string;
    remainingStrikes: number;
    isBlocked: boolean;
  }) {
    if (params.isBlocked) {
      return {
        bodyText: `⚠️ *ACCOUNT BOOKING LOCKED*\n\nHi *${params.userName || 'Customer'}*, you have accumulated *3 penalty strikes* this year for unconfirmed appointments. Automatic slot booking is now locked for your account.\n\n📞 *Please contact the Salon Owner* directly to request access unblock.`,
        interactiveType: 'button' as const,
        buttons: [{ id: WhatsAppButtonId.START, title: '🏠 Main Menu' }],
      };
    }
    return {
      bodyText: `⚠️ *APPOINTMENT AUTO-CANCELED (NO CONFIRMATION)*\n\nHi *${params.userName || 'Customer'}*, your appointment for *${params.timeStr}* was auto-canceled because confirmation was not received 1 hour prior to your slot.\n\n⚠️ *Penalty Strike Recorded:* You have *${params.remainingStrikes} strike(s) remaining* this year before automatic slot booking is locked.`,
      interactiveType: 'button' as const,
      buttons: [{ id: WhatsAppButtonId.START, title: '🏠 Main Menu' }],
    };
  }

  buildSystemAutoNoShowNotice(params: {
    userName: string;
    timeStr: string;
    remainingStrikes: number;
    isBlocked: boolean;
  }) {
    if (params.isBlocked) {
      return {
        bodyText: `⚠️ *ACCOUNT BOOKING LOCKED*\n\nHi *${params.userName || 'Customer'}*, you have accumulated *3 penalty strikes* this year for missed appointments. Automatic slot booking is now locked for your account.\n\n📞 *Please contact the Salon Owner* directly to request access unblock.`,
        interactiveType: 'button' as const,
        buttons: [{ id: WhatsAppButtonId.START, title: '🏠 Main Menu' }],
      };
    }
    return {
      bodyText: `⚠️ *APPOINTMENT AUTO-CANCELED*\n\nHi *${params.userName || 'Customer'}*, your appointment for *${params.timeStr}* was auto-canceled because we did not receive an arrival confirmation.\n\n⚠️ *Penalty Strike Recorded:* You have *${params.remainingStrikes} strike(s) remaining* this year before automatic slot booking is locked.`,
      interactiveType: 'button' as const,
      buttons: [{ id: WhatsAppButtonId.START, title: '🏠 Main Menu' }],
    };
  }

  buildQuickBookingExpiredNotice(params: { salonName: string; timeStr: string }) {
    return {
      bodyText: `⏳ *QUICK BOOKING EXPIRED*\n\nYour quick booking request for *${params.timeStr}* at *${params.salonName}* was not checked in before the start time and has automatically expired.\n\nPlease speak to the front desk for walk-in availability. 🙏`,
      interactiveType: 'button' as const,
      buttons: [{ id: WhatsAppButtonId.START, title: '🏠 Main Menu' }],
    };
  }

  buildSalonDeactivationNotice(params: {
    userName: string;
    salonName: string;
    dateStr: string;
    timeStr: string;
  }) {
    return {
      bodyText: `⚠️ *APPOINTMENT CANCELLED*\n\nHi *${params.userName || 'Customer'}*, your appointment for *${params.dateStr} at ${params.timeStr}* at *${params.salonName}* has been cancelled because the salon account was temporarily deactivated for platform maintenance.\n\nWe apologize for any inconvenience. Please contact the salon directly or visit another location for bookings.`,
      interactiveType: 'button' as const,
      buttons: [{ id: WhatsAppButtonId.START, title: '🏠 Main Menu' }],
    };
  }

  buildSalonClosureNotice(params: { userName: string; salonName: string; timeStr: string }) {
    return {
      bodyText: `🙏 *SALON NOTICE: APPOINTMENT CANCELED*\n\nHi *${params.userName || 'Customer'}*, your appointment for *${params.timeStr}* at *${params.salonName}* was canceled due to a salon emergency.\n\n✨ *No penalty has been applied* to your account. We welcome you to rebook at your convenience!`,
      interactiveType: 'button' as const,
      buttons: [{ id: WhatsAppButtonId.BOOK, title: '📅 Book New Visit' }],
    };
  }

  buildRescheduleCutoffPassedPrompt(salonPhone?: string) {
    const contactLine = salonPhone ? `\n\n• For urgent desk adjustments, call *${salonPhone}*.` : '';
    return {
      bodyText: `⚠️ *Reschedule Cutoff Passed*\n\nRescheduling is only permitted up to 90 minutes before your appointment. You cannot reschedule because the time cutoff has passed.\n\nYou may attend your visit or cancel this booking if you cannot make it.${contactLine}`,
      interactiveType: 'button' as const,
      buttons: [
        { id: WhatsAppButtonId.CANCEL_APPT, title: '❌ Cancel Booking' },
        { id: WhatsAppButtonId.ETA_ON_THE_WAY, title: '🚗 On My Way' },
        { id: WhatsAppButtonId.START, title: '🏠 Main Menu' },
      ],
    };
  }

  buildRescheduleExpiredNotice(params: { salonName: string; proposedTimeStr: string }) {
    return {
      bodyText: `⚠️ *Reschedule Offer Expired*\n\nYour proposed appointment reschedule at *${params.salonName}* for *${params.proposedTimeStr}* has expired because we did not receive a response before the response cutoff.\n\nTo ensure staff availability, your appointment has been cancelled. *No penalty was applied.* We apologize for the inconvenience and look forward to serving you soon!`,
      interactiveType: 'button' as const,
      buttons: [{ id: WhatsAppButtonId.START, title: '🏠 Main Menu' }],
    };
  }

  buildRescheduleStaleExpiredReply() {
    return {
      bodyText: `⚠️ *Offer No Longer Available*\n\nThis reschedule proposal has expired as the response cutoff passed, and the slot was released. Your booking was cancelled with zero penalty.\n\nPlease tap below to return to the main menu.`,
      interactiveType: 'button' as const,
      buttons: [{ id: WhatsAppButtonId.START, title: '🏠 Main Menu' }],
    };
  }

  /**
   * Reply shown when a customer with an active booking attempts to switch to or book at another salon.
   */
  buildSalonSwitchLockedReply(activeAppt: any, requestedSalonName?: string) {
    const activeSalon = activeAppt?.salon;
    const activeSalonName = activeSalon?.name || 'another salon';
    const activeSalonCode = activeSalon?.salonCode || null;
    const tz = activeSalon?.timezone || TimeUtility.DEFAULT_TIMEZONE;
    const startVal = activeAppt?.startAt || activeAppt?.startTime;
    const dateStr = startVal ? TimeUtility.formatDateFriendly(startVal, tz, 'dd LLL, EEE') : 'Upcoming';
    const timeStr = startVal ? TimeUtility.formatTime12h(startVal, tz) : '';
    const serviceName = activeAppt?.service?.name || activeAppt?.serviceNameSnapshot || 'Service';
    const whenLine = timeStr ? `${dateStr} at ${timeStr}` : dateStr;
    const targetPhrase = requestedSalonName ? `before switching to *${requestedSalonName}*` : 'before booking at another salon';

    return {
      bodyText:
        `⚠️ *Active Booking In Progress*\n\n` +
        `You already have an active appointment at *${activeSalonName}*${activeSalonCode ? ` (#${activeSalonCode})` : ''}:\n` +
        `• *Service:* ${serviceName}\n` +
        `• *Time:* ${whenLine}\n\n` +
        `Please finish or cancel your current booking ${targetPhrase}.`,
      interactiveType: 'button' as const,
      buttons: [
        {
          id: ActionUtils.scopeButtonId(activeSalonCode, WhatsAppButtonId.START),
          title: '📋 Manage Booking',
        },
      ],
    };
  }
}
