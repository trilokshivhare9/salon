import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import { AdminRole } from '@prisma/client';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { Roles } from '../../../common/decorators/roles.decorator';
import { CurrentSalonId } from '../../../common/decorators/tenant.decorator';
import { GetSalonReviewsQueryDto, ResolveReviewDto } from './reviews.dto';
import { ReviewsService } from './reviews.service';

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(AdminRole.SALON_OWNER, AdminRole.SUPER_ADMIN)
@Controller('reviews')
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Get()
  async getSalonReviews(
    @CurrentSalonId() salonId: string,
    @Query() query: GetSalonReviewsQueryDto,
  ) {
    return this.reviewsService.getSalonReviews(salonId, query);
  }

  @Patch(':id/resolve')
  async resolveReview(
    @CurrentSalonId() salonId: string,
    @Param('id') reviewId: string,
    @Request() req: any,
    @Body() dto: ResolveReviewDto,
  ) {
    const adminId = req.user?.id || req.user?.sub || '';
    return this.reviewsService.resolveReview(salonId, reviewId, adminId, dto);
  }
}
