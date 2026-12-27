import { Controller, Get, Header } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../../common/decorators/public.decorator';
import { PublicStatsService } from './public-stats.service';

@ApiTags('Public Platform Stats')
@Public()
@Controller('public')
export class PublicStatsController {
  constructor(private readonly publicStatsService: PublicStatsService) {}

  @Get('platform-stats')
  @Header('Cache-Control', 'public, max-age=300, stale-while-revalidate=60')
  @Header('X-Content-Type-Options', 'nosniff')
  @ApiOperation({ summary: 'Aggregated non-PII live platform counters for landing website' })
  async getPlatformStats() {
    return this.publicStatsService.getPlatformStats();
  }
}
