import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from '@/features/auth/hooks';
import {
  ProtectedAdminRoute,
  SessionRecoveryScreen,
} from '@/features/auth/components/ProtectedRoute';
import { LoginPage } from '@/features/auth/pages/LoginPage';
import { ForgotPasswordPage } from '@/features/auth/pages/ForgotPasswordPage';
import { DeskOverviewPage } from '@/features/desk/pages/DeskOverviewPage';
import { AnalyticsPage } from '@/features/analytics/pages/AnalyticsPage';
import { BookingsPage } from '@/features/bookings/pages/BookingsPage';
import { BookingDetailPage } from '@/features/bookings/pages/BookingDetailPage';
import { ClientsPage } from '@/features/bookings/pages/ClientsPage';
import { CustomerDetailPage } from '@/features/bookings/pages/CustomerDetailPage';
import { ServicesPage } from '@/features/services/pages/ServicesPage';
import { ServiceDetailPage } from '@/features/services/pages/ServiceDetailPage';
import { CategoriesPage } from '@/features/services/pages/CategoriesPage';
import { StylistsPage } from '@/features/stylists/pages/StylistsPage';
import { StylistDetailPage } from '@/features/stylists/pages/StylistDetailPage';
import { SalonHoursPage } from '@/features/stylists/pages/SalonHoursPage';
import { SalonClosuresPage } from '@/features/stylists/pages/SalonClosuresPage';
import { NotificationsPage } from '@/features/notifications/pages/NotificationsPage';
import { ReviewsPage } from '@/features/reviews/pages/ReviewsPage';
import { SettingsPage } from '@/features/settings/pages/SettingsPage';
import { FullScreenLoader } from '@/components/ui/Spinner';

function RootRedirect() {
  const { user, isLoading, isAuthenticated, sessionError, refreshProfile, logout } =
    useAuth();

  if (isLoading) {
    return <FullScreenLoader />;
  }

  if (!isAuthenticated && sessionError) {
    return (
      <SessionRecoveryScreen
        message={sessionError}
        onRetry={() => void refreshProfile()}
        onSignOut={() => void logout()}
      />
    );
  }

  if (isAuthenticated && user?.salon?.slug) {
    return <Navigate to={`/admin/${user.salon.slug}/desk`} replace />;
  }

  return <Navigate to="/login" replace />;
}

export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<RootRedirect />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />

        <Route path="/admin/:salonSlug" element={<ProtectedAdminRoute />}>
          <Route index element={<Navigate to="desk" replace />} />
          <Route path="desk" element={<DeskOverviewPage />} />
          <Route path="analytics" element={<AnalyticsPage />} />
          <Route path="bookings" element={<BookingsPage />} />
          <Route path="bookings/:appointmentId" element={<BookingDetailPage />} />
          <Route path="clients" element={<ClientsPage />} />
          <Route path="clients/:customerId" element={<CustomerDetailPage />} />
          <Route path="services" element={<ServicesPage />} />
          <Route path="services/categories" element={<CategoriesPage />} />
          <Route path="services/:serviceId" element={<ServiceDetailPage />} />
          <Route path="stylists" element={<StylistsPage />} />
          <Route path="stylists/:staffId" element={<StylistDetailPage />} />
          <Route path="stylists/salon-hours" element={<Navigate to="../salon-hours" replace />} />
          <Route path="salon-hours" element={<SalonHoursPage />} />
          <Route path="salon-closures" element={<SalonClosuresPage />} />
          <Route path="closures" element={<Navigate to="../salon-closures" replace />} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="reviews" element={<ReviewsPage />} />
          <Route path="team" element={<Navigate to="../stylists" replace />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>

        <Route path="*" element={<RootRedirect />} />
      </Routes>
    </BrowserRouter>
  );
}
