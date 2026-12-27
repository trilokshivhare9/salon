import { Module } from '@nestjs/common';
import { PublicStatsController } from './public-stats.controller';
import { PublicStatsService } from './public-stats.service';

@Module({
  controllers: [PublicStatsController],
  providers: [PublicStatsService],
  exports: [PublicStatsService],
})
export class PublicStatsModule {}
