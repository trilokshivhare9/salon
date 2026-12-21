import { Module, forwardRef } from '@nestjs/common';
import { SalonsService } from './salons.service';
import { SalonsController } from './salons.controller';
import { SalonsPlatformAnalyticsService } from './salons-platform-analytics.service';
import { WhatsAppModule } from '../../channels/whatsapp/whatsapp.module';
import { AppointmentsModule } from '../appointments/appointments.module';
import { MailModule } from '../../core/mail/mail.module';

@Module({
  imports: [WhatsAppModule, MailModule, forwardRef(() => AppointmentsModule)],
  controllers: [SalonsController],
  providers: [SalonsService, SalonsPlatformAnalyticsService],
  exports: [SalonsService, SalonsPlatformAnalyticsService],
})
export class SalonsModule {}
