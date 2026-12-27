import { Module, forwardRef } from '@nestjs/common';
import { MasterCategoriesService } from './master-categories.service';
import { MasterCategoriesController } from './master-categories.controller';
import { AppointmentsModule } from '../../salon-admin/appointments/appointments.module';
import { WhatsAppModule } from '../../channels/whatsapp/whatsapp.module';

@Module({
  imports: [forwardRef(() => AppointmentsModule), forwardRef(() => WhatsAppModule)],
  controllers: [MasterCategoriesController],
  providers: [MasterCategoriesService],
  exports: [MasterCategoriesService],
})
export class MasterCategoriesModule {}
