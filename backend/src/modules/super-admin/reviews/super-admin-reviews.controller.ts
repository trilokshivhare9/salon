import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AdminRole, FeedbackSentiment, FeedbackStatus } from '@prisma/client';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { Roles } from '../../../common/decorators/roles.decorator';
import { SuperAdminReviewsService } from './super-admin-reviews.service';

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(AdminRole.SUPER_ADMIN)
@Controller('super-admin/reviews')
export class SuperAdminReviewsController {
  constructor(private readonly superAdminReviewsService: SuperAdminReviewsService) {}

  @Get()
  async getPlatformReviews(
    @Query('salonId') salonId?: string,
    @Query('sentiment') sentiment?: FeedbackSentiment,
    @Query('status') status?: FeedbackStatus,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.superAdminReviewsService.getPlatformReviews({
      salonId,
      sentiment,
      status,
      page,
      limit,
    });
  }
}
