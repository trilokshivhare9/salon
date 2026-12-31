import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../../database/database.module';
import { SuperAdminReviewsController } from './super-admin-reviews.controller';
import { SuperAdminReviewsService } from './super-admin-reviews.service';

@Module({
  imports: [DatabaseModule],
  controllers: [SuperAdminReviewsController],
  providers: [SuperAdminReviewsService],
  exports: [SuperAdminReviewsService],
})
export class SuperAdminReviewsModule {}
