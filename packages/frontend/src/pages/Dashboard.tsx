import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../hooks/useAuth';
import { businessesApi } from '../services/businesses';
import { locationsApi, type LocationData } from '../services/locations';
import {
  Building2,
  MapPin,
  Users,
  Shield,
  ChevronRight,
  MapPinned,
} from 'lucide-react';

export function DashboardPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const navigate = useNavigate();
  const isSuperAdmin = user?.isSuperAdmin ?? false;

  // For SuperAdmin: fetch all businesses and their locations
  const { data: businesses } = useQuery({
    queryKey: ['businesses'],
    queryFn: businessesApi.list,
    enabled: isSuperAdmin,
  });

  const { data: allLocations } = useQuery({
    queryKey: ['all-locations'],
    queryFn: async () => {
      if (!businesses || businesses.length === 0) return [];
      const arrays = await Promise.all(
        businesses.map((biz) => locationsApi.listByBusiness(biz.id)),
      );
      return arrays.flat();
    },
    enabled: isSuperAdmin && !!businesses && businesses.length > 0,
  });

  // Role-based data for non-SuperAdmin users
  const adminLocations = user?.locationRoles.filter(
    (r) => r.role === 'ADMIN' || r.role === 'MANAGER',
  ) ?? [];

  const employeeLocations = user?.locationRoles.filter(
    (r) => r.role === 'EMPLOYEE',
  ) ?? [];

  // Stats
  const totalLocationsCount = isSuperAdmin
    ? (allLocations?.length ?? 0)
    : (user?.locationRoles.length ?? 0);
  const totalBusinessesCount = isSuperAdmin
    ? (businesses?.length ?? 0)
    : (user?.businessRoles.length ?? 0);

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
        <div className="bg-white rounded-xl border border-gray-200 p-5 flex items-center gap-4 shadow-sm hover:shadow-md transition-shadow">
          <div className="w-12 h-12 rounded-lg bg-purple-100 flex items-center justify-center flex-shrink-0">
            <Building2 className="w-6 h-6 text-purple-600" />
          </div>
          <div>
            <div className="text-sm font-medium text-gray-500">{t('nav.businesses')}</div>
            <div className="text-3xl font-bold text-purple-600">{totalBusinessesCount}</div>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-5 flex items-center gap-4 shadow-sm hover:shadow-md transition-shadow">
          <div className="w-12 h-12 rounded-lg bg-blue-100 flex items-center justify-center flex-shrink-0">
            <MapPin className="w-6 h-6 text-blue-600" />
          </div>
          <div>
            <div className="text-sm font-medium text-gray-500">{t('dashboard.totalLocations')}</div>
            <div className="text-3xl font-bold text-blue-600">{totalLocationsCount}</div>
          </div>
        </div>
        {!isSuperAdmin && (
          <div className="bg-white rounded-xl border border-gray-200 p-5 flex items-center gap-4 shadow-sm hover:shadow-md transition-shadow">
            <div className="w-12 h-12 rounded-lg bg-green-100 flex items-center justify-center flex-shrink-0">
              <Users className="w-6 h-6 text-green-600" />
            </div>
            <div>
              <div className="text-sm font-medium text-gray-500">{t('dashboard.employeeLocations')}</div>
              <div className="text-3xl font-bold text-green-600">{employeeLocations.length}</div>
            </div>
          </div>
        )}
        {isSuperAdmin && (
          <div className="bg-white rounded-xl border border-gray-200 p-5 flex items-center gap-4 shadow-sm hover:shadow-md transition-shadow">
            <div className="w-12 h-12 rounded-lg bg-amber-100 flex items-center justify-center flex-shrink-0">
              <Shield className="w-6 h-6 text-amber-600" />
            </div>
            <div>
              <div className="text-sm font-medium text-gray-500">{t('dashboard.superAdmin')}</div>
              <div className="mt-0.5 text-sm font-medium text-gray-700">{t('dashboard.fullAccess')}</div>
            </div>
          </div>
        )}
      </div>

      {/* SuperAdmin: All businesses with their locations */}
      {isSuperAdmin && (
        <div className="space-y-4">
          {businesses?.map((biz) => {
            const bizLocations = allLocations?.filter((l) => l.businessId === biz.id) ?? [];
            return (
              <div key={biz.id} className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
                <div
                  className="px-6 py-4 border-b border-gray-200 flex items-center justify-between cursor-pointer hover:bg-gray-50 transition-colors"
                  onClick={() => navigate('/businesses')}
                >
                  <div className="flex items-center gap-3">
                    <Building2 className="w-5 h-5 text-purple-500" />
                    <h2 className="text-lg font-semibold text-gray-900">{biz.name}</h2>
                  </div>
                  <span className="text-xs font-medium text-purple-600 bg-purple-50 px-2.5 py-1 rounded-full">
                    {bizLocations.length} {t('nav.locations')}
                  </span>
                </div>
                {bizLocations.length === 0 ? (
                  <div className="px-6 py-4 text-sm text-gray-500">{t('dashboard.noLocations')}</div>
                ) : (
                  <ul className="divide-y divide-gray-100">
                    {bizLocations.map((loc) => (
                      <li
                        key={loc.id}
                        className="px-6 py-4 flex items-center justify-between hover:bg-gray-50 cursor-pointer transition-colors group"
                        onClick={() => navigate('/scheduling')}
                      >
                        <div className="flex items-center gap-3">
                          <MapPinned className="w-4 h-4 text-gray-400 group-hover:text-blue-500 transition-colors" />
                          <div>
                            <div className="font-medium text-gray-900">{loc.name}</div>
                            {loc.address && (
                              <div className="text-sm text-gray-500">{loc.address}</div>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-medium text-blue-600 bg-blue-50 px-2.5 py-1 rounded-full">
                            {t(`location.${loc.visibility.toLowerCase()}`)}
                          </span>
                          <ChevronRight className="w-4 h-4 text-gray-300 group-hover:text-gray-500 transition-colors" />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
          {(!businesses || businesses.length === 0) && (
            <div className="bg-white rounded-xl border border-gray-200 p-8 text-center text-gray-500">
              {t('common.noData')}
            </div>
          )}
        </div>
      )}

      {/* Non-SuperAdmin: Role-based views */}
      {!isSuperAdmin && (
        <>
          {/* Admin Locations */}
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-200 flex items-center gap-3">
              <MapPin className="w-5 h-5 text-blue-500" />
              <h2 className="text-lg font-semibold text-gray-900">{t('dashboard.adminLocations')}</h2>
            </div>
            {adminLocations.length === 0 ? (
              <div className="px-6 py-8 text-center text-gray-500">{t('dashboard.noLocations')}</div>
            ) : (
              <ul className="divide-y divide-gray-100">
                {adminLocations.map((loc) => (
                  <li
                    key={loc.id}
                    className="px-6 py-4 flex items-center justify-between hover:bg-gray-50 cursor-pointer transition-colors group"
                    onClick={() => navigate('/scheduling')}
                  >
                    <div className="flex items-center gap-3">
                      <MapPinned className="w-4 h-4 text-gray-400 group-hover:text-blue-500 transition-colors" />
                      <div>
                        <div className="font-medium text-gray-900">{loc.locationName}</div>
                        <div className="text-sm text-gray-500">{loc.role}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium text-blue-600 bg-blue-50 px-2.5 py-1 rounded-full">
                        {loc.role}
                      </span>
                      <ChevronRight className="w-4 h-4 text-gray-300 group-hover:text-gray-500 transition-colors" />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Employee Locations */}
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-200 flex items-center gap-3">
              <Users className="w-5 h-5 text-green-500" />
              <h2 className="text-lg font-semibold text-gray-900">{t('dashboard.employeeLocations')}</h2>
            </div>
            {employeeLocations.length === 0 ? (
              <div className="px-6 py-8 text-center text-gray-500">{t('dashboard.noLocations')}</div>
            ) : (
              <ul className="divide-y divide-gray-100">
                {employeeLocations.map((loc) => (
                  <li
                    key={loc.id}
                    className="px-6 py-4 flex items-center justify-between hover:bg-gray-50 cursor-pointer transition-colors group"
                    onClick={() => navigate('/my-schedule')}
                  >
                    <div className="flex items-center gap-3">
                      <MapPinned className="w-4 h-4 text-gray-400 group-hover:text-green-500 transition-colors" />
                      <div className="font-medium text-gray-900">{loc.locationName}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium text-green-600 bg-green-50 px-2.5 py-1 rounded-full">
                        {t('nav.employees')}
                      </span>
                      <ChevronRight className="w-4 h-4 text-gray-300 group-hover:text-gray-500 transition-colors" />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Business Roles */}
          {user?.businessRoles && user.businessRoles.length > 0 && (
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
              <div className="px-6 py-4 border-b border-gray-200 flex items-center gap-3">
                <Building2 className="w-5 h-5 text-purple-500" />
                <h2 className="text-lg font-semibold text-gray-900">{t('dashboard.businessRoles')}</h2>
              </div>
              <ul className="divide-y divide-gray-100">
                {user.businessRoles.map((biz) => (
                  <li
                    key={biz.id}
                    className="px-6 py-4 flex items-center justify-between hover:bg-gray-50 cursor-pointer transition-colors group"
                    onClick={() => navigate('/businesses')}
                  >
                    <div className="flex items-center gap-3">
                      <Building2 className="w-4 h-4 text-gray-400 group-hover:text-purple-500 transition-colors" />
                      <div className="font-medium text-gray-900">{biz.businessName}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium text-purple-600 bg-purple-50 px-2.5 py-1 rounded-full">
                        {biz.role}
                      </span>
                      <ChevronRight className="w-4 h-4 text-gray-300 group-hover:text-gray-500 transition-colors" />
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </div>
  );
}
