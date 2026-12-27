import { Module } from '@nestjs/common';
import { MailModule } from '../mail/mail.module';
import { PublicOnboardingController } from './public-onboarding.controller';
import { PublicOnboardingRateLimitGuard } from './public-onboarding-rate-limit.guard';
import { PublicOnboardingService } from './public-onboarding.service';

@Module({
  imports: [MailModule],
  controllers: [PublicOnboardingController],
  providers: [PublicOnboardingService, PublicOnboardingRateLimitGuard],
  exports: [PublicOnboardingService],
})
export class PublicOnboardingModule {}
