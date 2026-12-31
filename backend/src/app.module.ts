import { Module, NestModule, MiddlewareConsumer } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import configuration from './config/configuration';
import { DatabaseModule } from './database/database.module';
// Core & Infrastructure
import { AuthModule } from './modules/core/auth/auth.module';
import { HealthModule } from './modules/core/health/health.module';
import { PublicStatsModule } from './modules/core/public-stats/public-stats.module';
import { PublicOnboardingModule } from './modules/core/public-onboarding/public-onboarding.module';

// Super Admin Domain
import { MasterCategoriesModule } from './modules/super-admin/master-categories/master-categories.module';
import { ErrorLogModule } from './modules/super-admin/error-logs/error-log.module';
import { SuperAdminReviewsModule } from './modules/super-admin/reviews/super-admin-reviews.module';

// Salon Admin Domain
import { SalonsModule } from './modules/salon-admin/salons/salons.module';
import { StaffModule } from './modules/salon-admin/staff/staff.module';
import { ServicesModule } from './modules/salon-admin/services/services.module';
import { AvailabilityModule } from './modules/salon-admin/availability/availability.module';
import { AppointmentsModule } from './modules/salon-admin/appointments/appointments.module';
import { CustomersModule } from './modules/salon-admin/customers/customers.module';
import { NotificationsModule } from './modules/salon-admin/notifications/notifications.module';
import { ReportsModule } from './modules/salon-admin/reports/reports.module';
import { AnalyticsModule } from './modules/salon-admin/analytics/analytics.module';
import { QuickBookingModule } from './modules/salon-admin/quick-booking/quick-booking.module';
import { BreaksModule } from './modules/salon-admin/breaks/breaks.module';
import { WorkingHoursModule } from './modules/salon-admin/working-hours/working-hours.module';
import { ClosuresModule } from './modules/salon-admin/closures/closures.module';
import { PersonalProfileModule } from './modules/salon-admin/personal-profile/personal-profile.module';
import { ReviewsModule } from './modules/salon-admin/reviews/reviews.module';

// Customer Channels
import { WhatsAppModule } from './modules/channels/whatsapp/whatsapp.module';
import { BookingModule } from './modules/channels/booking/booking.module';

import { CorrelationIdMiddleware } from './common/middleware/correlation-id.middleware';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [
        `.env.${process.env.NODE_ENV || 'development'}`,
        '.env.development',
        '.env.local',
        '.env',
      ],
      load: [configuration],
    }),
    DatabaseModule,

    // Core & Infrastructure
    AuthModule,
    HealthModule,
    PublicStatsModule,
    PublicOnboardingModule,

    // Super Admin Domain
    MasterCategoriesModule,
    ErrorLogModule,
    SuperAdminReviewsModule,

    // Salon Admin Domain
    SalonsModule,
    StaffModule,
    ServicesModule,
    AvailabilityModule,
    AppointmentsModule,
    CustomersModule,
    NotificationsModule,
    ReportsModule,
    AnalyticsModule,
    QuickBookingModule,
    BreaksModule,
    WorkingHoursModule,
    ClosuresModule,
    PersonalProfileModule,
    ReviewsModule,

    // Customer Channels
    WhatsAppModule,
    BookingModule,
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(CorrelationIdMiddleware).forRoutes('*');
  }
}
