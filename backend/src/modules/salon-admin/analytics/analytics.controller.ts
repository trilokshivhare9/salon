import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AdminRole } from '@prisma/client';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { Roles } from '../../../common/decorators/roles.decorator';
import { CurrentSalonId } from '../../../common/decorators/tenant.decorator';
import { AnalyticsService } from './analytics.service';
import { GetAnalyticsQueryDto } from './dto/get-analytics-query.dto';

@ApiTags('Salon Analytics & Earnings')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Roles(AdminRole.SALON_OWNER, AdminRole.SUPER_ADMIN)
  @Get('overview')
  @ApiOperation({
    summary:
      'Retrieve timezone-accurate salon earnings, service/stylist share, channels, peak hours, and client loyalty analytics',
  })
  async getAnalyticsOverview(
    @CurrentSalonId() salonId: string,
    @Query() query: GetAnalyticsQueryDto,
  ) {
    return this.analyticsService.getAnalyticsOverview(
      salonId,
      query.range || '6m',
    );
  }
}
