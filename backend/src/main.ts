import { NestFactory, Reflector } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import * as compression from 'compression';
import { json, urlencoded } from 'express';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/http-exception.filter';
import { TransformInterceptor } from './common/interceptors/transform.interceptor';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { TenantContextGuard } from './modules/core/auth/guards/tenant-context.guard';
import { PrismaService } from './database/prisma.service';
import { ErrorLogService } from './modules/super-admin/error-logs/error-log.service';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create(AppModule);

  // Respect X-Forwarded-* headers behind Nginx / Cloudflare / load balancers
  const expressInstance = app.getHttpAdapter().getInstance();
  if (typeof expressInstance?.set === 'function') {
    expressInstance.set('trust proxy', 1);
  }

  // Configure body limit for menu card scanning and photo uploads (15MB)
  app.use(json({ limit: '15mb' }));
  app.use(urlencoded({ extended: true, limit: '15mb' }));

  // Enable Gzip/Deflate compression for JSON payloads while skipping SSE streams
  app.use(
    compression({
      filter: (req, res) => {
        if (
          req.path.includes('/appointments/stream') ||
          String(req.headers.accept || '').includes('text/event-stream')
        ) {
          return false;
        }
        return compression.filter(req, res);
      },
    }),
  );

  // Global API Prefix
  app.setGlobalPrefix('api/v1');

  // CORS Configuration (strict allowlist in production when CORS_ORIGINS is configured)
  const rawCorsOrigins = (process.env.CORS_ORIGINS || '').trim();
  const isProd = process.env.NODE_ENV === 'production';
  const corsOriginOption: boolean | string[] =
    isProd && rawCorsOrigins && rawCorsOrigins !== '*'
      ? rawCorsOrigins
          .split(',')
          .map((o) => o.trim().replace(/\/+$/, ''))
          .filter(Boolean)
      : true;

  app.enableCors({
    origin: corsOriginOption,
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    credentials: true,
  });

  // Global Pipes & Interceptors
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: false },
    }),
  );

  const errorLogService = app.get(ErrorLogService);
  app.useGlobalFilters(new AllExceptionsFilter(errorLogService));
  app.useGlobalInterceptors(new TransformInterceptor());

  // Global Auth, RBAC & Tenant Context Guards
  const reflector = app.get(Reflector);
  const prisma = app.get(PrismaService);
  app.useGlobalGuards(
    new JwtAuthGuard(reflector),
    new RolesGuard(reflector),
    new TenantContextGuard(prisma, reflector),
  );

  // Swagger Documentation Setup
  const config = new DocumentBuilder()
    .setTitle('Salon SaaS Operations & Booking API')
    .setDescription('Multi-tenant salon appointment, customer management, availability engine, and centralized error logging API.')
    .setVersion('1.0.0')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document);

  const port = process.env.PORT || 3000;
  await app.listen(port, '0.0.0.0');
  logger.log(`🚀 Salon SaaS Backend running at http://0.0.0.0:${port}/api/v1`);
  logger.log(`📖 Swagger API Documentation available at http://localhost:${port}/api/docs`);
}

bootstrap();
