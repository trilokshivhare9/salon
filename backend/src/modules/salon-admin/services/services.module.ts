import { Module, forwardRef } from '@nestjs/common';
import { ServicesService } from './services.service';
import { ServiceAnalyticsService } from './service-analytics.helper';
import { ServicesController } from './services.controller';
import { AppointmentsModule } from '../appointments/appointments.module';
import { ServicesAiScannerModule } from './ai-scanner/services-ai-scanner.module';
import { WhatsAppModule } from '../../channels/whatsapp/whatsapp.module';

@Module({
  imports: [AppointmentsModule, forwardRef(() => ServicesAiScannerModule), forwardRef(() => WhatsAppModule)],
  controllers: [ServicesController],
  providers: [ServicesService, ServiceAnalyticsService],
  exports: [ServicesService, ServiceAnalyticsService],
})
export class ServicesModule {}

