import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../hooks/useAuth';
import { LanguageSwitcher } from './LanguageSwitcher';
import {
  LayoutDashboard,
  Building2,
  MapPin,
  Users,
  CalendarDays,
  CalendarCheck,
  CalendarOff,
  LogOut,
  BookOpen,
  Clock,
} from 'lucide-react';

export function Layout() {
  const { t } = useTranslation();
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const isAdmin = user?.isSuperAdmin
    || user?.businessRoles.some((r) => r.role === 'ADMIN')
    || user?.locationRoles.some((r) => r.role === 'LOCATION_ADMIN');

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-1.5 px-3 py-2 rounded-md text-sm font-medium whitespace-nowrap transition-colors ${
      isActive
        ? 'bg-white/20 text-white'
        : 'text-blue-100 hover:bg-white/10 hover:text-white'
    }`;

  return (
    <div className="min-h-screen bg-gray-50">
      <nav className="bg-gradient-to-r from-blue-700 via-blue-600 to-indigo-700 shadow-lg">
        <div className="px-4 sm:px-6 lg:px-8">
          <div className="flex items-center h-16">
            {/* Left: Logo */}
            <div className="flex items-center gap-2 shrink-0">
              <BookOpen className="w-7 h-7 text-white" />
              <span className="text-xl font-bold text-white tracking-tight">{t('common.appName')}</span>
            </div>

            {/* Center: Navigation */}
            <div className="hidden md:flex items-center justify-center gap-1 flex-1 min-w-0">
              <NavLink to="/" className={navLinkClass} end>
                <LayoutDashboard className="w-4 h-4" />
                {t('nav.dashboard')}
              </NavLink>
              {user?.isSuperAdmin && (
                <>
                  <NavLink to="/businesses" className={navLinkClass}>
                    <Building2 className="w-4 h-4" />
                    {t('nav.businesses')}
                  </NavLink>
                  <NavLink to="/users" className={navLinkClass}>
                    <Users className="w-4 h-4" />
                    {t('nav.users')}
                  </NavLink>
                </>
              )}
              {isAdmin && (
                <>
                  <NavLink to="/locations" className={navLinkClass}>
                    <MapPin className="w-4 h-4" />
                    {t('nav.locations')}
                  </NavLink>
                  <NavLink to="/employees" className={navLinkClass}>
                    <Users className="w-4 h-4" />
                    {t('nav.employees')}
                  </NavLink>
                  <NavLink to="/scheduling" className={navLinkClass}>
                    <CalendarDays className="w-4 h-4" />
                    {t('nav.scheduling')}
                  </NavLink>
                  <NavLink to="/meetings" className={navLinkClass}>
                    <Clock className="w-4 h-4" />
                    {t('nav.meetings')}
                  </NavLink>
                </>
              )}
              <NavLink to="/my-schedule" className={navLinkClass}>
                <CalendarCheck className="w-4 h-4" />
                {t('nav.mySchedule')}
              </NavLink>
              <NavLink to="/my-absences" className={navLinkClass}>
                <CalendarOff className="w-4 h-4" />
                {t('nav.absences')}
              </NavLink>
            </div>

            {/* Right: Language, User, Logout */}
            <div className="flex items-center gap-4 shrink-0 ml-auto">
              <LanguageSwitcher />
              <NavLink
                to="/profile"
                className="flex items-center gap-2 text-sm text-blue-100 hover:text-white transition-colors"
              >
                {user?.avatarUrl ? (
                  <img
                    src={user.avatarUrl}
                    alt=""
                    className="w-8 h-8 rounded-full object-cover ring-2 ring-white/30"
                  />
                ) : (
                  <span className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center text-xs font-bold text-white ring-2 ring-white/30">
                    {user?.firstName?.[0]}{user?.lastName?.[0]}
                  </span>
                )}
                <span className="hidden sm:inline font-medium">{user?.firstName} {user?.lastName}</span>
              </NavLink>
              <button
                onClick={handleLogout}
                className="flex items-center gap-1 text-sm text-blue-200 hover:text-white transition-colors"
                title={t('auth.logout')}
              >
                <LogOut className="w-4 h-4" />
                <span className="hidden sm:inline">{t('auth.logout')}</span>
              </button>
            </div>
          </div>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <Outlet />
      </main>
    </div>
  );
}
