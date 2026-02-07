import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';

export function DashboardPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const navigate = useNavigate();

  const adminLocations = user?.locationRoles.filter(
    (r) => r.role === 'ADMIN' || r.role === 'MANAGER',
  ) ?? [];

  const employeeLocations = user?.locationRoles.filter(
    (r) => r.role === 'EMPLOYEE',
  ) ?? [];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">{t('dashboard.title')}</h1>
        <p className="mt-1 text-gray-500">
          {t('dashboard.welcome', { name: user?.firstName })}
        </p>
      </div>

      {/* Quick Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-lg border border-gray-200 p-5">
          <div className="text-sm font-medium text-gray-500">{t('dashboard.adminLocations')}</div>
          <div className="mt-1 text-3xl font-bold text-blue-600">{adminLocations.length}</div>
        </div>
        <div className="bg-white rounded-lg border border-gray-200 p-5">
          <div className="text-sm font-medium text-gray-500">{t('dashboard.employeeLocations')}</div>
          <div className="mt-1 text-3xl font-bold text-green-600">{employeeLocations.length}</div>
        </div>
        <div className="bg-white rounded-lg border border-gray-200 p-5">
          <div className="text-sm font-medium text-gray-500">{t('dashboard.totalLocations')}</div>
          <div className="mt-1 text-3xl font-bold text-gray-900">
            {(user?.locationRoles.length ?? 0)}
          </div>
        </div>
      </div>

      {/* Admin Locations */}
      <div className="bg-white rounded-lg border border-gray-200">
        <div className="px-6 py-4 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900">{t('dashboard.adminLocations')}</h2>
        </div>
        {adminLocations.length === 0 ? (
          <div className="px-6 py-8 text-center text-gray-500">{t('dashboard.noLocations')}</div>
        ) : (
          <ul className="divide-y divide-gray-100">
            {adminLocations.map((loc) => (
              <li
                key={loc.id}
                className="px-6 py-4 flex items-center justify-between hover:bg-gray-50 cursor-pointer transition-colors"
                onClick={() => navigate('/scheduling')}
              >
                <div>
                  <div className="font-medium text-gray-900">{loc.locationName}</div>
                  <div className="text-sm text-gray-500">{t(`dashboard.role_${loc.role}`, loc.role)}</div>
                </div>
                <span className="text-xs font-medium text-blue-600 bg-blue-50 px-2.5 py-1 rounded-full">
                  {loc.role}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Employee Locations */}
      <div className="bg-white rounded-lg border border-gray-200">
        <div className="px-6 py-4 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900">{t('dashboard.employeeLocations')}</h2>
        </div>
        {employeeLocations.length === 0 ? (
          <div className="px-6 py-8 text-center text-gray-500">{t('dashboard.noLocations')}</div>
        ) : (
          <ul className="divide-y divide-gray-100">
            {employeeLocations.map((loc) => (
              <li
                key={loc.id}
                className="px-6 py-4 flex items-center justify-between hover:bg-gray-50 cursor-pointer transition-colors"
                onClick={() => navigate('/scheduling')}
              >
                <div>
                  <div className="font-medium text-gray-900">{loc.locationName}</div>
                </div>
                <span className="text-xs font-medium text-green-600 bg-green-50 px-2.5 py-1 rounded-full">
                  {t('nav.employees')}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Business Roles (for SuperAdmin / Business Admins) */}
      {user?.businessRoles && user.businessRoles.length > 0 && (
        <div className="bg-white rounded-lg border border-gray-200">
          <div className="px-6 py-4 border-b border-gray-200">
            <h2 className="text-lg font-semibold text-gray-900">{t('dashboard.businessRoles')}</h2>
          </div>
          <ul className="divide-y divide-gray-100">
            {user.businessRoles.map((biz) => (
              <li
                key={biz.id}
                className="px-6 py-4 flex items-center justify-between hover:bg-gray-50 cursor-pointer transition-colors"
                onClick={() => navigate('/businesses')}
              >
                <div className="font-medium text-gray-900">{biz.businessName}</div>
                <span className="text-xs font-medium text-purple-600 bg-purple-50 px-2.5 py-1 rounded-full">
                  {biz.role}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
