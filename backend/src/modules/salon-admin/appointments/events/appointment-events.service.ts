import { Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import { Subject, Observable, concat, from } from 'rxjs';
import { filter } from 'rxjs/operators';
import { getRequestClientId } from '../../../../common/middleware/correlation-id.middleware';

export interface SalonRealtimeEvent {
  id: number;
  salonId: string;
  type:
    | 'NEW_BOOKING'
    | 'STATUS_UPDATED'
    | 'RESCHEDULED'
    | 'CANCELLED'
    | 'BOOKING_CANCELLED'
    | 'APPOINTMENT_UPDATED'
    | 'STAFF_UPDATED'
    | 'SERVICE_UPDATED'
    | 'CUSTOMER_UPDATED'
    | 'NOTIFICATIONS_UPDATED'
    | 'FEEDBACK_RECEIVED'
    | 'WHATSAPP_DELIVERY_FAILED';
  data: any;
  timestamp: string;
  originatorClientId?: string;
}

const SSE_TICKET_TTL_SEC = 60;

@Injectable()
export class AppointmentEventsService {
  private readonly logger = new Logger(AppointmentEventsService.name);
  private readonly events$ = new Subject<SalonRealtimeEvent>();

  // Monotonic sequential event ID
  private currentEventId = 0;

  // Circular ring buffer per salon (retains last 100 events for Last-Event-ID catchup)
  private readonly ringBuffer = new Map<string, SalonRealtimeEvent[]>();
  private static readonly MAX_BUFFER_PER_SALON = 100;

  constructor(@Optional() private readonly configService?: ConfigService) {}

  private getTicketSecret(): string {
    return (
      this.configService?.get<string>('jwt.secret') ||
      process.env.JWT_SECRET ||
      'default-secret-key-min32chars'
    );
  }

  /**
   * Mints a short-lived HMAC-signed ticket bound to a verified salon & admin ID
   * so native EventSource connections cannot listen without authenticated permission.
   */
  issueStreamTicket(
    salonId: string,
    adminId: string,
  ): { ticket: string; expiresInSeconds: number } {
    const exp = Date.now() + SSE_TICKET_TTL_SEC * 1000;
    const jti = crypto.randomBytes(12).toString('hex');
    const payloadB64 = Buffer.from(
      JSON.stringify({ salonId, adminId, exp, jti }),
      'utf8',
    ).toString('base64url');
    const sig = crypto
      .createHmac('sha256', this.getTicketSecret())
      .update(payloadB64)
      .digest('base64url');

    return {
      ticket: `${payloadB64}.${sig}`,
      expiresInSeconds: SSE_TICKET_TTL_SEC,
    };
  }

  verifyStreamTicket(ticket: string | undefined, expectedSalonId: string): boolean {
    if (!ticket || !expectedSalonId) return false;
    const dotIdx = ticket.indexOf('.');
    if (dotIdx <= 0) return false;

    const payloadB64 = ticket.slice(0, dotIdx);
    const sig = ticket.slice(dotIdx + 1);
    if (!payloadB64 || !sig) return false;

    const expectedSig = crypto
      .createHmac('sha256', this.getTicketSecret())
      .update(payloadB64)
      .digest('base64url');

    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return false;
    }

    try {
      const parsed = JSON.parse(
        Buffer.from(payloadB64, 'base64url').toString('utf8'),
      ) as { salonId?: string; exp?: number };
      if (!parsed.salonId || parsed.salonId !== expectedSalonId) return false;
      if (typeof parsed.exp !== 'number' || Date.now() > parsed.exp) return false;
      return true;
    } catch {
      return false;
    }
  }

  getSalonEvents(
    salonId: string,
    lastEventId?: string | number,
    clientId?: string,
  ): Observable<SalonRealtimeEvent> {
    const liveEvents$ = this.events$.asObservable().pipe(
      filter((event) => event.salonId === salonId),
    );

    if (lastEventId !== undefined && lastEventId !== null && lastEventId !== '') {
      const parsedLastId =
        typeof lastEventId === 'number'
          ? lastEventId
          : parseInt(String(lastEventId), 10);
      if (!isNaN(parsedLastId) && parsedLastId >= 0) {
        const salonBuffer = this.ringBuffer.get(salonId) || [];
        const missedEvents = salonBuffer.filter((e) => e.id > parsedLastId);
        if (missedEvents.length > 0) {
          this.logger.log(
            `[AppointmentEventsService] 🔁 Replaying ${missedEvents.length} missed events for salon ${salonId} (Last-Event-ID: ${parsedLastId}, clientId: ${clientId || 'anonymous'})`,
          );
          return concat(from(missedEvents), liveEvents$);
        }
      }
    }

    return liveEvents$;
  }

  emitSalonEvent(
    salonId: string,
    type: SalonRealtimeEvent['type'],
    data: any,
    explicitClientId?: string,
  ) {
    this.currentEventId++;
    const originatorClientId = explicitClientId || getRequestClientId();
    const event: SalonRealtimeEvent = {
      id: this.currentEventId,
      salonId,
      type,
      data,
      timestamp: new Date().toISOString(),
      ...(originatorClientId ? { originatorClientId } : {}),
    };

    // Store in ring buffer
    let salonBuffer = this.ringBuffer.get(salonId);
    if (!salonBuffer) {
      salonBuffer = [];
      this.ringBuffer.set(salonId, salonBuffer);
    }

    salonBuffer.push(event);
    if (salonBuffer.length > AppointmentEventsService.MAX_BUFFER_PER_SALON) {
      salonBuffer.shift();
    }

    this.events$.next(event);
  }
}
