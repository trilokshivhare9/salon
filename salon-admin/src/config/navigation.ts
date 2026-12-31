import {
  Bell,
  CalendarDays,
  CalendarX2,
  Clock,
  LayoutDashboard,
  MessageSquareHeart,
  Scissors,
  Settings,
  ShieldCheck,
  TrendingUp,
  Users,
  type LucideIcon,
} from 'lucide-react';

export type AdminNavGroupKey = 'daily' | 'catalog' | 'business';

export interface AdminNavItem {
  key: 'desk' | 'analytics' | 'reviews' | 'bookings' | 'clients' | 'services' | 'team' | 'hours' | 'closures' | 'notifications' | 'settings';
  label: string;
  shortLabel: string;
  path: string;
  group: AdminNavGroupKey;
  icon: LucideIcon;
  sectionReady: boolean;
}

export const ADMIN_NAV_GROUPS: Array<{ key: AdminNavGroupKey; label: string }> = [
  { key: 'daily', label: 'Daily Desk' },
  { key: 'catalog', label: 'Catalog & Team' },
  { key: 'business', label: 'Business & Store' },
];

export const ADMIN_NAV_ITEMS: AdminNavItem[] = [
  {
    key: 'desk',
    label: 'Live Desk & Queue',
    shortLabel: 'Desk',
    path: 'desk',
    group: 'daily',
    icon: LayoutDashboard,
    sectionReady: true,
  },
  {
    key: 'bookings',
    label: 'Appointments',
    shortLabel: 'Bookings',
    path: 'bookings',
    group: 'daily',
    icon: CalendarDays,
    sectionReady: true,
  },
  {
    key: 'clients',
    label: 'Clients & Strikes',
    shortLabel: 'Clients',
    path: 'clients',
    group: 'daily',
    icon: ShieldCheck,
    sectionReady: true,
  },
  {
    key: 'notifications',
    label: 'Notifications',
    shortLabel: 'Alerts',
    path: 'notifications',
    group: 'daily',
    icon: Bell,
    sectionReady: true,
  },
  {
    key: 'services',
    label: 'Services & Menu',
    shortLabel: 'Menu',
    path: 'services',
    group: 'catalog',
    icon: Scissors,
    sectionReady: true,
  },
  {
    key: 'team',
    label: 'Stylists & Team',
    shortLabel: 'Stylists',
    path: 'stylists',
    group: 'catalog',
    icon: Users,
    sectionReady: true,
  },
  {
    key: 'hours',
    label: 'Timings & Breaks',
    shortLabel: 'Timings',
    path: 'salon-hours',
    group: 'catalog',
    icon: Clock,
    sectionReady: true,
  },
  {
    key: 'closures',
    label: 'Holidays & Off Days',
    shortLabel: 'Closures',
    path: 'salon-closures',
    group: 'catalog',
    icon: CalendarX2,
    sectionReady: true,
  },
  {
    key: 'analytics',
    label: 'Earnings & Insights',
    shortLabel: 'Earnings',
    path: 'analytics',
    group: 'business',
    icon: TrendingUp,
    sectionReady: true,
  },
  {
    key: 'reviews',
    label: 'Reviews & Feedback',
    shortLabel: 'Reviews',
    path: 'reviews',
    group: 'business',
    icon: MessageSquareHeart,
    sectionReady: true,
  },
  {
    key: 'settings',
    label: 'Store & Settings',
    shortLabel: 'Settings',
    path: 'settings',
    group: 'business',
    icon: Settings,
    sectionReady: true,
  },
];

const MOBILE_TAB_ORDER: AdminNavItem['key'][] = [
  'desk',
  'bookings',
  'services',
  'team',
  'analytics',
];

export const ADMIN_MOBILE_TABS: AdminNavItem[] = MOBILE_TAB_ORDER
  .map((key) => ADMIN_NAV_ITEMS.find((item) => item.key === key))
  .filter((item): item is AdminNavItem => Boolean(item));
