import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../hooks/useAuth';
import { LanguageSwitcher } from './LanguageSwitcher';

export function Layout() {
  const { t } = useTranslation();
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `px-3 py-2 rounded-md text-sm font-medium transition-colors ${
      isActive
        ? 'bg-blue-100 text-blue-700'
        : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
    }`;

  return (
    <div className="min-h-screen bg-gray-50">
      <nav className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-2">
              <span className="text-xl font-bold text-gray-900">{t('common.appName')}</span>
              <div className="hidden md:flex items-center ml-8 gap-1">
                <NavLink to="/" className={navLinkClass} end>
                  {t('nav.dashboard')}
                </NavLink>
                {user?.isSuperAdmin && (
                  <NavLink to="/businesses" className={navLinkClass}>
                    {t('nav.businesses')}
                  </NavLink>
                )}
                <NavLink to="/locations" className={navLinkClass}>
                  {t('nav.locations')}
                </NavLink>
                <NavLink to="/employees" className={navLinkClass}>
                  {t('nav.employees')}
                </NavLink>
                <NavLink to="/scheduling" className={navLinkClass}>
                  {t('nav.scheduling')}
                </NavLink>
                <NavLink to="/my-schedule" className={navLinkClass}>
                  {t('nav.mySchedule')}
                </NavLink>
              </div>
            </div>

            <div className="flex items-center gap-4">
              <LanguageSwitcher />
              <NavLink
                to="/profile"
                className="flex items-center gap-2 text-sm text-gray-600 hover:text-gray-900"
              >
                {user?.avatarUrl ? (
                  <img
                    src={user.avatarUrl}
                    alt=""
                    className="w-7 h-7 rounded-full object-cover"
                  />
                ) : (
                  <span className="w-7 h-7 rounded-full bg-blue-100 flex items-center justify-center text-xs font-bold text-blue-600">
                    {user?.firstName?.[0]}{user?.lastName?.[0]}
                  </span>
                )}
                <span className="hidden sm:inline">{user?.firstName} {user?.lastName}</span>
              </NavLink>
              <button
                onClick={handleLogout}
                className="text-sm text-gray-600 hover:text-red-600 transition-colors"
              >
                {t('auth.logout')}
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
