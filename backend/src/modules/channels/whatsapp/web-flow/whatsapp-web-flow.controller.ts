import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../../../common/decorators/public.decorator';
import { ConfirmWebFlowBookingDto } from './dto/confirm-web-flow-booking.dto';
import { WhatsAppWebFlowHeadersInterceptor } from './guards/whatsapp-web-flow-headers.interceptor';
import {
  WebFlowRateLimit,
  WhatsAppWebFlowRateLimitGuard,
} from './guards/whatsapp-web-flow-rate-limit.guard';
import { WhatsAppWebFlowService } from './whatsapp-web-flow.service';

@ApiTags('WhatsApp Web Flow')
@Public()
@UseGuards(WhatsAppWebFlowRateLimitGuard)
@UseInterceptors(WhatsAppWebFlowHeadersInterceptor)
@Controller('whatsapp/web-flow')
export class WhatsAppWebFlowController {
  constructor(private readonly webFlowService: WhatsAppWebFlowService) { }

  @Get('session/:token')
  @WebFlowRateLimit({ bucket: 'session', limit: 30, windowSec: 60 })
  @ApiOperation({ summary: 'Resolve WhatsApp Web-Flow booking session or consumed receipt' })
  async getSession(
    @Param('token') token: string,
    @Query('slug') slug?: string,
  ) {
    return this.webFlowService.getSessionState(token, slug);
  }

  @Get('availability')
  @WebFlowRateLimit({ bucket: 'availability', limit: 60, windowSec: 60 })
  @ApiOperation({ summary: 'Check qualified stylists & slots for multi-service WhatsApp Web-Flow selection' })
  async getAvailability(
    @Query('token') token: string,
    @Query('serviceIds') serviceIds: string,
    @Query('date') date: string,
    @Query('stylistId') stylistId?: string,
    @Query('slug') slug?: string,
  ) {
    return this.webFlowService.getAvailabilityForSession(token, serviceIds, date, stylistId, slug);
  }

  @Post('confirm')
  @WebFlowRateLimit({ bucket: 'confirm', limit: 12, windowSec: 60 })
  @ApiOperation({ summary: 'Confirm WhatsApp Web-Flow booking and dispatch WhatsApp confirmation back to chat' })
  async confirmBooking(@Body() dto: ConfirmWebFlowBookingDto) {
    return this.webFlowService.confirmBooking(dto);
  }
}

