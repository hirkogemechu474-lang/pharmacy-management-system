import type { ReactNode } from 'react';
import type { User } from '../../features/auth/types/auth.types';
import {
  CatalogIcon,
  CalendarIcon,
  DashboardIcon,
  DeliveryIcon,
  BellIcon,
  InventoryIcon,
  MessageIcon,
  PurchasesIcon,
  ReportsIcon,
  SalesIcon,
  SettingsIcon,
} from '../components/AppIcons';

export interface NavigationItem {
  label: string;
  to: string;
  icon: ReactNode;
  roles: User['role'][];
  section: string;
}

const navigationItems: NavigationItem[] = [
  {
    label: 'Dashboard',
    to: '/dashboard',
    icon: <DashboardIcon className="nav-icon" />,
    roles: ['admin', 'employee'],
    section: 'Workspace',
  },
  {
    label: 'Messages',
    to: '/messages',
    icon: <MessageIcon className="nav-icon" />,
    roles: ['admin', 'employee', 'customer'],
    section: 'Communication',
  },
  {
    label: 'Notifications',
    to: '/notifications',
    icon: <BellIcon className="nav-icon" />,
    roles: ['admin', 'employee', 'customer'],
    section: 'Communication',
  },
  {
    label: 'Meetings',
    to: '/meetings',
    icon: <CalendarIcon className="nav-icon" />,
    roles: ['admin', 'employee'],
    section: 'Communication',
  },
  {
    label: 'Inventory',
    to: '/inventory',
    icon: <InventoryIcon className="nav-icon" />,
    roles: ['admin', 'employee'],
    section: 'Pharmacy operations',
  },
  {
    label: 'Point of Sale',
    to: '/sales',
    icon: <SalesIcon className="nav-icon" />,
    roles: ['admin', 'employee'],
    section: 'Pharmacy operations',
  },
  {
    label: 'Purchases',
    to: '/purchases',
    icon: <PurchasesIcon className="nav-icon" />,
    roles: ['admin', 'employee'],
    section: 'Pharmacy operations',
  },
  {
    label: 'Reports',
    to: '/reports',
    icon: <ReportsIcon className="nav-icon" />,
    roles: ['admin', 'employee'],
    section: 'Insights',
  },
  {
    label: 'Catalog',
    to: '/catalog',
    icon: <CatalogIcon className="nav-icon" />,
    roles: ['customer'],
    section: 'Shop',
  },
  {
    label: 'Orders',
    to: '/orders',
    icon: <DeliveryIcon className="nav-icon" />,
    roles: ['admin', 'employee', 'customer'],
    section: 'Orders',
  },
  {
    label: 'Settings',
    to: '/settings',
    icon: <SettingsIcon className="nav-icon" />,
    roles: ['admin', 'employee', 'customer'],
    section: 'Account',
  },
];

const customerNavigationItems: NavigationItem[] = [
  {
    label: 'Catalog',
    to: '/catalog',
    icon: <CatalogIcon className="nav-icon" />,
    roles: ['customer'],
    section: 'Shop',
  },
  {
    label: 'Cart',
    to: '/cart',
    icon: <PurchasesIcon className="nav-icon" />,
    roles: ['customer'],
    section: 'Shop',
  },
  {
    label: 'Orders',
    to: '/orders',
    icon: <DeliveryIcon className="nav-icon" />,
    roles: ['customer'],
    section: 'Orders',
  },
  {
    label: 'Messages',
    to: '/messages',
    icon: <MessageIcon className="nav-icon" />,
    roles: ['customer'],
    section: 'Communication',
  },
  {
    label: 'Notifications',
    to: '/notifications',
    icon: <BellIcon className="nav-icon" />,
    roles: ['customer'],
    section: 'Communication',
  },
  {
    label: 'Account',
    to: '/settings',
    icon: <SettingsIcon className="nav-icon" />,
    roles: ['customer'],
    section: 'Account',
  },
];

export function getNavigationForRole(role: User['role']) {
  if (role === 'customer') {
    return customerNavigationItems;
  }

  return navigationItems.filter((item) => item.roles.includes(role));
}
