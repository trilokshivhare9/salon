import { Body, Controller, Get, Header, HttpCode, HttpStatus, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../../common/decorators/public.decorator';
import { RegisterPublicSalonDto } from './dto/register-public-salon.dto';
import {
  ConfirmRegistrationEmailOtpDto,
  SendRegistrationEmailOtpDto,
} from './dto/verify-registration-email.dto';
import { PublicOnboardingRateLimitGuard } from './public-onboarding-rate-limit.guard';
import { PublicOnboardingService } from './public-onboarding.service';

@ApiTags('Public Salon Onboarding')
@Public()
@Controller('public/salons')
export class PublicOnboardingController {
  constructor(private readonly publicOnboardingService: PublicOnboardingService) {}

  @Get('check-code')
  @UseGuards(PublicOnboardingRateLimitGuard)
  @Header('Cache-Control', 'no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  @ApiOperation({ summary: 'Check whether a WhatsApp Salon Code is available and suggest alternatives' })
  async checkSalonCode(@Query('code') code = '') {
    return this.publicOnboardingService.checkSalonCodeAvailability(code);
  }

  @Post('verify-email/send')
  @UseGuards(PublicOnboardingRateLimitGuard)
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  @ApiOperation({ summary: 'Send a 6-digit StyleSlot email verification OTP before salon registration' })
  async sendVerificationEmail(@Body() dto: SendRegistrationEmailOtpDto) {
    return this.publicOnboardingService.sendRegistrationEmailOtp(dto);
  }

  @Post('verify-email/confirm')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  @ApiOperation({ summary: 'Verify 6-digit email OTP and receive single-use registration verification token' })
  async confirmVerificationEmail(@Body() dto: ConfirmRegistrationEmailOtpDto) {
    return this.publicOnboardingService.confirmRegistrationEmailOtp(dto);
  }

  @Post('register')
  @UseGuards(PublicOnboardingRateLimitGuard)
  @Header('Cache-Control', 'no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  @ApiOperation({ summary: 'Self-register a new salon workspace and owner account from landing website' })
  async registerSalon(@Body() dto: RegisterPublicSalonDto) {
    return this.publicOnboardingService.registerSalon(dto);
  }
}
