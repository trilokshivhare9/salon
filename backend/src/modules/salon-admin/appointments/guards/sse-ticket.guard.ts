import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { AppointmentEventsService } from '../events/appointment-events.service';

@Injectable()
export class SseTicketGuard implements CanActivate {
  constructor(private readonly eventsService: AppointmentEventsService) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const salonId = String(req?.params?.salonId || '');
    const ticket = typeof req?.query?.ticket === 'string' ? req.query.ticket : undefined;

    if (!this.eventsService.verifyStreamTicket(ticket, salonId)) {
      throw new UnauthorizedException('Valid realtime stream ticket is required.');
    }

    // Must be set before NestJS @Sse() flushes 200 text/event-stream headers
    const res = context.switchToHttp().getResponse();
    if (res && !res.headersSent && typeof res.setHeader === 'function') {
      res.setHeader('X-Accel-Buffering', 'no');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
    }

    return true;
  }
}
