import {
  Controller,
  Get,
  Put,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
  Optional,
} from '@nestjs/common';
import { SalonsService } from './salons.service';
import { SalonsPlatformAnalyticsService } from './salons-platform-analytics.service';
import { CreateSalonPlatformDto } from './dto/create-salon-platform.dto';
import { UpdateSalonDto } from './dto/update-salon.dto';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { Roles } from '../../../common/decorators/roles.decorator';
import { CurrentSalonId } from '../../../common/decorators/tenant.decorator';
import { AdminRole } from '@prisma/client';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('salons')
export class SalonsController {
  constructor(
    private readonly salonsService: SalonsService,
    @Optional() private readonly platformAnalytics?: SalonsPlatformAnalyticsService,
  ) {}

  // -------------------------------------------------------------
  // SUPER ADMIN (PLATFORM OWNER) ENDPOINTS
  // -------------------------------------------------------------
  @Roles(AdminRole.SUPER_ADMIN)
  @Get('platform/all')
  async getAllSalons() {
    if (this.platformAnalytics) {
      return this.platformAnalytics.getAllSalonsOverview();
    }
    return this.salonsService.getAllSalonsForPlatformAdmin();
  }

  @Roles(AdminRole.SUPER_ADMIN)
  @Get('platform/:id/analytics')
  async getSalonAnalytics(
    @Param('id') salonId: string,
    @Query('days') days?: string,
  ) {
    if (this.platformAnalytics) {
      return this.platformAnalytics.getSalonDetailedAnalytics(salonId, days ? Number(days) : undefined);
    }
    return this.salonsService.getSalonProfile(salonId);
  }

  @Roles(AdminRole.SUPER_ADMIN)
  @Post('platform/create')
  async createSalonBySuperAdmin(@Request() req: any, @Body() dto: CreateSalonPlatformDto) {
    const superAdminId = req.user?.id || req.user?.sub;
    return this.salonsService.createSalonBySuperAdmin(superAdminId, dto);
  }

  @Roles(AdminRole.SUPER_ADMIN)
  @Get('platform/suggest-code')
  async suggestSalonCode(@Query('name') name: string) {
    return this.salonsService.suggestSalonCode(name);
  }

  @Roles(AdminRole.SUPER_ADMIN)
  @Get('platform/check-code')
  async checkSalonCode(@Query('code') code: string) {
    return this.salonsService.checkSalonCodeAvailability(code);
  }

  @Roles(AdminRole.SUPER_ADMIN)
  @Get('platform/central-whatsapp')
  async getCentralWhatsAppInfo() {
    return this.salonsService.getCentralWhatsAppInfo();
  }

  @Roles(AdminRole.SUPER_ADMIN)
  @Get('platform/:id/deactivation-preview')
  async getDeactivationPreview(@Param('id') salonId: string) {
    return this.salonsService.getDeactivationPreview(salonId);
  }

  @Roles(AdminRole.SUPER_ADMIN)
  @Patch('platform/:id/toggle-status')
  async toggleSalonStatus(
    @Param('id') salonId: string,
    @Body('forceCancelBookings') forceCancelBookings?: boolean,
    @Query('forceCancel') forceCancelQuery?: string,
  ) {
    const forceCancel = forceCancelBookings === true || forceCancelQuery === 'true';
    return this.salonsService.toggleSalonStatus(salonId, forceCancel);
  }

  @Roles(AdminRole.SUPER_ADMIN)
  @Post('platform/verify-phone-number')
  async verifyPhoneNumber(@Body() body: { phone: string; usePlatformBot?: boolean }) {
    return this.salonsService.verifyPhoneNumberWithMeta(body.phone, body.usePlatformBot);
  }

  @Roles(AdminRole.SUPER_ADMIN)
  @Get('platform/verify-meta-phone/:phoneId')
  async verifyMetaPhoneId(@Param('phoneId') phoneId: string) {
    return this.salonsService.verifyMetaPhoneNumberId(phoneId);
  }

  @Roles(AdminRole.SUPER_ADMIN)
  @Post('platform/:id/link-whatsapp')
  async linkWhatsApp(
    @Param('id') salonId: string,
    @Body() dto: { phoneNumberId: string },
  ) {
    return this.salonsService.linkSalonWhatsAppAccount(salonId, dto.phoneNumberId);
  }

  @Roles(AdminRole.SUPER_ADMIN)
  @Delete('platform/:id')
  async deleteSalon(@Param('id') salonId: string) {
    return this.salonsService.deleteSalonBySuperAdmin(salonId);
  }

  @Roles(AdminRole.SUPER_ADMIN, AdminRole.SALON_OWNER)
  @Post(':id/whatsapp-config')
  async updateWhatsAppConfig(
    @Param('id') salonId: string,
    @Body() dto: { phoneNumberId: string; wabaId?: string; accessToken?: string },
  ) {
    return this.salonsService.updateSalonWhatsAppConfig(salonId, dto);
  }

  // -------------------------------------------------------------
  // SALON OWNER ENDPOINTS
  // -------------------------------------------------------------
  @Roles(AdminRole.SALON_OWNER, AdminRole.SUPER_ADMIN)
  @Get('profile')
  async getProfile(@CurrentSalonId() salonId: string) {
    return this.salonsService.getSalonProfile(salonId);
  }

  @Roles(AdminRole.SALON_OWNER, AdminRole.SUPER_ADMIN)
  @Put('profile')
  async updateProfile(
    @CurrentSalonId() salonId: string,
    @Body() dto: UpdateSalonDto,
  ) {
    return this.salonsService.updateSalonProfile(salonId, dto);
  }

}
