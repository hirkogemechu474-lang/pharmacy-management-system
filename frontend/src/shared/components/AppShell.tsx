import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../../features/auth/hooks/useAuth';
import { CallSessionModal } from '../../features/calls/components/CallSessionModal';
import { useRealtime } from '../../features/realtime/hooks/useRealtime';
import {
  getNotificationInitial,
  getNotificationTargetPath,
  getNotificationToneLabel,
} from '../../features/notifications/utils/notification-ui';
import { formatDateTime, formatRole } from '../utils/format';
import {
  BellIcon,
  ChevronDownIcon,
  LogoIcon,
  LogoutIcon,
  MenuIcon,
  ShieldIcon,
  UserIcon,
} from './AppIcons';
import { getNavigationForRole } from '../navigation/app-navigation';

interface AppShellProps {
  pageTitle: string;
  pageSubtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
}

export function AppShell({
  pageTitle,
  pageSubtitle,
  actions,
  children,
}: AppShellProps) {
  const { user } = useAuth();
  const {
    connectionState,
    activeCall,
    dismissActiveCall,
    dismissToast,
    markAllNotificationsRead,
    markNotificationRead,
    notifications,
    toasts,
    unreadMessagingCount,
    unreadNotificationCount,
  } = useRealtime();
  const navigate = useNavigate();
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    if (!mobileNavOpen) {
      return;
    }

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileNavOpen(false);
      }
    };

    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [mobileNavOpen]);

  if (!user) {
    return null;
  }

  const navigation = getNavigationForRole(user.role);
  const navigationSections = navigation.reduce<
    Array<{ title: string; items: typeof navigation }>
  >((sections, item) => {
    let section = sections.find((candidate) => candidate.title === item.section);

    if (!section) {
      section = { title: item.section, items: [] };
      sections.push(section);
    }

    section.items.push(item);
    return sections;
  }, []);
  const isCustomer = user.role === 'customer';
  const displayName =
    `${user.firstName} ${user.lastName}`.trim() || user.email.split('@')[0];
  const visibleNotifications = notifications
    .filter((notification) => !notification.isResolved)
    .slice(0, 5);

  return (
    <div className={`workspace-shell${isCustomer ? ' client-shell' : ''}`}>
      {mobileNavOpen ? (
        <button
          type="button"
          className="workspace-mobile-backdrop"
          aria-label="Close navigation"
          onClick={() => setMobileNavOpen(false)}
        />
      ) : null}
      <aside
        id="workspace-sidebar"
        className={`workspace-sidebar${mobileNavOpen ? ' mobile-open' : ''}`}
      >
        <button
          type="button"
          className="workspace-sidebar-close"
          aria-label="Close navigation"
          onClick={() => setMobileNavOpen(false)}
        >
          <span aria-hidden="true">&times;</span>
        </button>
        <div className="workspace-brand-glow-top" aria-hidden="true" />
        <div className="workspace-brand-glow-bottom" aria-hidden="true" />
        <div className="workspace-brand">
          <div className="workspace-brand-mark">
            <span className="workspace-mark-glyph">+</span>
          </div>
          <div className="workspace-brand-identity">
            <strong className="workspace-brand-name">PharmaFlow</strong>
            <span className="workspace-brand-kind">Pharmacy ERP</span>
          </div>
          <div className="workspace-brand-tagline">
            Secure access to inventory, sales, purchasing, and reporting
          </div>
        </div>

        <nav className="workspace-nav" aria-label="Primary navigation">
          {navigationSections.map((section) => (
            <div className="workspace-nav-section" key={section.title}>
              <span className="workspace-nav-section-title">{section.title}</span>
              {section.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `workspace-nav-link${isActive ? ' active' : ''}`
                  }
                  onClick={() => setMobileNavOpen(false)}
                >
                  {item.icon}
                  <span>{item.label}</span>
                  {item.to === '/messages' && unreadMessagingCount ? (
                    <span className="workspace-nav-badge" aria-label="Unread messages">
                      {unreadMessagingCount > 9 ? '9+' : unreadMessagingCount}
                    </span>
                  ) : null}
                  {item.to === '/notifications' && unreadNotificationCount ? (
                    <span className="workspace-nav-badge" aria-label="Unread notifications">
                      {unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}
                    </span>
                  ) : null}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="workspace-sidebar-stats">
          <div className="workspace-stat">
            <strong>98%</strong>
            <span>Stock health</span>
          </div>
          <div className="workspace-stat">
            <strong>24/7</strong>
            <span>Secure access</span>
          </div>
        </div>

        <div className="workspace-sidebar-footer">
          <div className="workspace-user-chip">
            <UserIcon className="workspace-mini-icon" />
            <div>
              <strong>{displayName}</strong>
              <span>{formatRole(user.role)}</span>
            </div>
          </div>
          <button
            type="button"
            className="workspace-icon-button workspace-logout-button"
            onClick={() => navigate('/auth/logout')}
            aria-label="Sign out"
            title="Sign out"
          >
            <LogoutIcon className="workspace-mini-icon" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      <main className="workspace-main">
        <header className="workspace-topbar">
          <div className="workspace-topbar-left">
            <button
              type="button"
              className="workspace-mobile-menu"
              aria-label={mobileNavOpen ? 'Close navigation' : 'Open navigation'}
              aria-expanded={mobileNavOpen}
              aria-controls="workspace-sidebar"
              onClick={() => setMobileNavOpen((current) => !current)}
            >
              <MenuIcon className="workspace-mini-icon" />
            </button>
            {!isCustomer ? (
              <div className="workspace-page-eyebrow">Pharma & Analytics</div>
            ) : null}
            <div className="workspace-topbar-title">
              <h1>{pageTitle}</h1>
              {pageSubtitle ? (
                <p className="workspace-page-subtitle">{pageSubtitle}</p>
              ) : null}
            </div>
          </div>

          <div className="workspace-search-shell" role="search">
            <span aria-hidden="true">☰</span>
            <input
              className="workspace-global-search"
              type="search"
              placeholder="Search"
              aria-label="Search workspace"
            />
            <span className="workspace-search-shortcut" aria-hidden="true">⌕</span>
          </div>

          <div className="workspace-topbar-right">
            {actions}
            <div className="workspace-utility-group">
              <button
                type="button"
                className="workspace-utility workspace-utility-bell"
                aria-label="Open notifications"
                aria-expanded={notificationsOpen}
                aria-controls="workspace-notifications"
                onClick={() => setNotificationsOpen((current) => !current)}
              >
                <BellIcon className="workspace-mini-icon" />
                {unreadNotificationCount ? (
                  <span className="workspace-utility-badge">
                    {unreadNotificationCount}
                  </span>
                ) : null}
              </button>
              <button
                type="button"
                className="workspace-utility"
                aria-label="Open security settings"
                onClick={() => navigate('/settings')}
              >
                <ShieldIcon className="workspace-mini-icon" />
              </button>
            </div>
            {notificationsOpen ? (
              <div
                id="workspace-notifications"
                className="workspace-notification-drawer"
                role="dialog"
                aria-label="Notifications"
              >
                <div className="workspace-notification-header">
                  <div>
                    <span className="surface-card-eyebrow">Notifications</span>
                    <strong>{unreadNotificationCount} unread</strong>
                  </div>
                  <span className={`notification-connection ${connectionState}`}>
                    {connectionState === 'connected' ? 'Live' : 'Syncing'}
                  </span>
                </div>

                {visibleNotifications.length ? (
                  <div className="workspace-notification-list">
                    {visibleNotifications.map((notification) => (
                      <button
                        key={notification.id}
                        type="button"
                        className={`workspace-notification-item notification-${notification.severity}${
                          notification.isRead ? '' : ' unread'
                        }`}
                        onClick={() => {
                          if (!notification.isRead) {
                            void markNotificationRead(notification.id);
                          }

                          const targetPath = getNotificationTargetPath(notification);
                          if (targetPath) {
                            navigate(targetPath);
                          }

                          setNotificationsOpen(false);
                        }}
                      >
                        <span className="workspace-notification-icon">
                          {getNotificationInitial(notification)}
                        </span>
                        <div className="workspace-notification-title">
                          <div>
                            <strong>{notification.title}</strong>
                            <span>{formatDateTime(notification.createdAt)}</span>
                          </div>
                          <small>{getNotificationToneLabel(notification.severity)}</small>
                        </div>
                        <p>{notification.body}</p>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="surface-empty">
                    No live notifications yet.
                  </div>
                )}
                <div className="workspace-notification-footer">
                  <button
                    type="button"
                    className="workspace-inline-link"
                    onClick={() => {
                      void markAllNotificationsRead();
                    }}
                    disabled={!unreadNotificationCount}
                  >
                    Mark all read
                  </button>
                  <button
                    type="button"
                    className="workspace-primary-action"
                    onClick={() => {
                      setNotificationsOpen(false);
                      navigate('/notifications');
                    }}
                  >
                    Open center
                  </button>
                </div>
              </div>
            ) : null}
            <button
              type="button"
              className="workspace-profile"
              onClick={() => navigate('/settings')}
              aria-label="Open profile settings"
            >
              <div className="workspace-profile-avatar">
                {displayName.charAt(0).toUpperCase()}
              </div>
              <div className="workspace-profile-copy">
                <span>Welcome</span>
                <strong>{displayName}</strong>
              </div>
              <ChevronDownIcon className="workspace-mini-icon" />
            </button>
          </div>
        </header>

        <div className="workspace-content">{children}</div>
      </main>

      {toasts.length ? (
        <div className="workspace-toast-stack">
          {toasts.map((toast) => (
            <button
              key={toast.id}
              type="button"
              className={`workspace-toast workspace-toast-${toast.tone}`}
              onClick={() => dismissToast(toast.id)}
            >
              <strong>{toast.title}</strong>
              <span>{toast.body}</span>
            </button>
          ))}
        </div>
      ) : null}

      {activeCall ? (
        <CallSessionModal
          key={activeCall.id}
          call={activeCall}
          onClose={dismissActiveCall}
        />
      ) : null}
    </div>
  );
}
