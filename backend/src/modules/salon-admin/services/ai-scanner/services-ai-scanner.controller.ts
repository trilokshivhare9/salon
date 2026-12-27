import {
  Controller,
  Post,
  Body,
  UseGuards,
  Logger,
  BadRequestException,
} from '@nestjs/common';
import { ServicesAiScannerService } from './services-ai-scanner.service';
import { ScanMenuRequestDto } from './dto/scan-menu-request.dto';
import { SuggestServiceDescriptionDto } from './dto/suggest-service-description.dto';
import { BulkImportServicesDto } from './dto/bulk-import-services.dto';
import { ServicesService } from '../services.service';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../../common/guards/roles.guard';
import { Roles } from '../../../../common/decorators/roles.decorator';
import { CurrentSalonId } from '../../../../common/decorators/tenant.decorator';
import { AdminRole } from '@prisma/client';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('services')
export class ServicesAiScannerController {
  private readonly logger = new Logger(ServicesAiScannerController.name);

  constructor(
    private readonly aiScannerService: ServicesAiScannerService,
    private readonly servicesService: ServicesService,
  ) {}

  /**
   * POST /api/v1/services/ai-scan
   * Accepts a base64 encoded photo of a salon menu/rate card and extracts structured services
   */
  @Roles(AdminRole.SALON_OWNER, AdminRole.SUPER_ADMIN)
  @Post('ai-scan')
  async scanMenuCard(
    @CurrentSalonId() salonId: string,
    @Body() dto: ScanMenuRequestDto,
  ) {
    if (!dto.imageBase64) {
      throw new BadRequestException('imageBase64 is required');
    }

    this.logger.log(`[AI Scanner] Processing menu card scan for salon [${salonId}]...`);
    const services = await this.aiScannerService.scanMenuCard(dto.imageBase64, dto.mimeType);

    return {
      success: true,
      count: services.length,
      services,
    };
  }

  /**
   * POST /api/v1/services/suggest-description
   * Returns a crisp, market-matched 1-sentence service description using Gemini + catalog fallback
   */
  @Roles(AdminRole.SALON_OWNER, AdminRole.SUPER_ADMIN)
  @Post('suggest-description')
  async suggestServiceDescription(@Body() dto: SuggestServiceDescriptionDto) {
    return this.aiScannerService.suggestServiceDescription(dto);
  }

  /**
   * POST /api/v1/services/bulk-import
   * Imports an array of reviewed/edited services into the salon catalog
   */
  @Roles(AdminRole.SALON_OWNER, AdminRole.SUPER_ADMIN)
  @Post('bulk-import')
  async bulkImportServices(
    @CurrentSalonId() salonId: string,
    @Body() dto: BulkImportServicesDto,
  ) {
    if (!dto.services || !Array.isArray(dto.services) || dto.services.length === 0) {
      throw new BadRequestException('No services provided for import.');
    }

    this.logger.log(`[Bulk Import] Fast-batch importing ${dto.services.length} services for salon [${salonId}]...`);

    const result = await this.servicesService.bulkCreateServices(salonId, dto.services);

    return {
      success: true,
      importedCount: result.importedCount,
      failedCount: 0,
      services: result.services,
      salonStatus: result.salonStatus,
    };
  }
}
