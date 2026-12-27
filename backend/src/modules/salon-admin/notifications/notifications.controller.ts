import {
  Body,
  Controller,
  Get,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AdminRole } from '@prisma/client';
import { NotificationsService } from './notifications.service';
import {
  DismissWhatsAppFailuresDto,
  GetNotificationsQueryDto,
  MarkNotificationsReadDto,
} from './dto/notifications.dto';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { Roles } from '../../../common/decorators/roles.decorator';
import { CurrentSalonId } from '../../../common/decorators/tenant.decorator';

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(AdminRole.SALON_OWNER, AdminRole.SUPER_ADMIN)
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  async getInbox(
    @CurrentSalonId() salonId: string,
    @Query() query: GetNotificationsQueryDto,
  ) {
    return this.notificationsService.getInbox(salonId, query.limit);
  }

  @Patch('read')
  async markRead(
    @CurrentSalonId() salonId: string,
    @Body() body: MarkNotificationsReadDto,
  ) {
    return this.notificationsService.markRead(salonId, body);
  }

  @Post('clear')
  async clearInbox(@CurrentSalonId() salonId: string) {
    return this.notificationsService.clearInbox(salonId);
  }

  @Patch('whatsapp-failures/dismiss')
  async dismissWhatsAppFailures(
    @CurrentSalonId() salonId: string,
    @Body() body: DismissWhatsAppFailuresDto,
  ) {
    return this.notificationsService.dismissWhatsAppFailures(
      salonId,
      body.logIds,
    );
  }
}
