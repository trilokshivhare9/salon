import { Module, forwardRef } from '@nestjs/common';
import { DatabaseModule } from '../../../database/database.module';
import { WhatsAppModule } from '../../channels/whatsapp/whatsapp.module';
import { PersonalProfileController } from './personal-profile.controller';
import { PersonalProfileService } from './personal-profile.service';

@Module({
  imports: [DatabaseModule, forwardRef(() => WhatsAppModule)],
  controllers: [PersonalProfileController],
  providers: [PersonalProfileService],
  exports: [PersonalProfileService],
})
export class PersonalProfileModule {}
