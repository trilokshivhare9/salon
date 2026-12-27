import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MailModule } from '../mail/mail.module';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { JwtStrategy } from './jwt.strategy';
import { PasswordService } from './services/password.service';
import { TokenService } from './services/token.service';
import { SessionService } from './services/session.service';
import { TenantContextGuard } from './guards/tenant-context.guard';
import { AuthRateLimitGuard } from './guards/auth-rate-limit.guard';
import { PlatformBootstrapService } from './services/platform-bootstrap.service';

@Module({
  imports: [
    MailModule,
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>('jwt.secret') || 'default-secret-key-min32chars',
        signOptions: {
          expiresIn: config.get<string>('jwt.expiresIn') || '15m',
        },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    JwtStrategy,
    PasswordService,
    TokenService,
    SessionService,
    TenantContextGuard,
    AuthRateLimitGuard,
    PlatformBootstrapService,
  ],
  exports: [
    AuthService,
    JwtStrategy,
    PasswordService,
    TokenService,
    SessionService,
    TenantContextGuard,
    AuthRateLimitGuard,
    PlatformBootstrapService,
    PassportModule,
  ],
})
export class AuthModule {}

