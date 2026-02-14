import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { employeesApi } from '../services/employees';
import { locationsApi } from '../services/locations';
import { businessesApi } from '../services/businesses';
import { usersApi } from '../services/users';
import { useAuth } from '../hooks/useAuth';
import { Plus, Trash2, Save, X, Users } from 'lucide-react';

export function EmployeesPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const isSuperAdmin = user?.isSuperAdmin;
  const [showCreate, setShowCreate] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    maxDeployableHours: '',
    canSubstitute: false,
    locationIds: [] as string[],
  });

  // Fetch user's locations first (backend scopes by role)
  const { data: userLocations } = useQuery({
    queryKey: ['my-locations'],
    queryFn: () => locationsApi.list(),
  });

  const { data: employees, isLoading } = useQuery({
    queryKey: ['employees', isSuperAdmin ? 'all' : userLocations?.map((l) => l.id).join(',')],
    queryFn: async () => {
      if (isSuperAdmin) return employeesApi.list();
      if (!userLocations || userLocations.length === 0) return [];
      // Fetch employees per location and deduplicate
      const results = await Promise.all(
        userLocations.map((loc) => employeesApi.list(loc.id)),
      );
      const flat = results.flat();
      const seen = new Set<string>();
      return flat.filter((emp) => {
        if (seen.has(emp.id)) return false;
        seen.add(emp.id);
        return true;
      });
    },
    enabled: isSuperAdmin || (!!userLocations && userLocations.length > 0),
  });

  const { data: businesses } = useQuery({
    queryKey: ['businesses'],
    queryFn: businessesApi.list,
    enabled: !!isSuperAdmin,
  });

  const { data: allUsers } = useQuery({
    queryKey: ['users'],
    queryFn: usersApi.list,
    enabled: !!isSuperAdmin,
  });

  const { data: allLocations } = useQuery({
    queryKey: ['all-locations-flat'],
    queryFn: async () => {
      if (isSuperAdmin) {
        if (!businesses || businesses.length === 0) return [];
        const arrays = await Promise.all(
          businesses.map((biz) => locationsApi.listByBusiness(biz.id)),
        );
        return arrays.flat().map((loc) => ({
          ...loc,
          businessName: businesses.find((b) => b.id === loc.businessId)?.name || '',
        }));
      }
      // For location admins, use their locations
      return (userLocations || []).map((loc) => ({ ...loc, businessName: '' }));
    },
    enabled: isSuperAdmin ? (!!businesses && businesses.length > 0) : !!userLocations,
  });

  const createMutation = useMutation({
    mutationFn: async (data: Parameters<typeof employeesApi.create>[0] & { linkUserId?: string }) => {
      const { linkUserId, ...createData } = data;
      const employee = await employeesApi.create(createData);
      if (linkUserId) {
        await employeesApi.linkUser(employee.id, linkUserId);
      }
      return employee;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      setShowCreate(false);
      resetForm();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => employeesApi.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['employees'] }),
  });

  const resetForm = () => {
    setSelectedUserId('');
    setFormData({
      firstName: '',
      lastName: '',
      email: '',
      maxDeployableHours: '',
      canSubstitute: false,
      locationIds: [],
    });
  };

  const toggleLocationId = (locId: string) => {
    setFormData((prev) => ({
      ...prev,
      locationIds: prev.locationIds.includes(locId)
        ? prev.locationIds.filter((id) => id !== locId)
        : [...prev.locationIds, locId],
    }));
  };

  if (isLoading) return <div className="text-gray-500">{t('common.loading')}</div>;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-blue-100 flex items-center justify-center">
            <Users className="w-5 h-5 text-blue-600" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900">{t('nav.employees')}</h1>
        </div>
        {isSuperAdmin && (
          <button
            onClick={() => { setShowCreate(true); resetForm(); }}
            className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-md text-sm font-medium hover:bg-blue-700 shadow-sm"
          >
            <Plus className="w-4 h-4" />
            {t('common.create')}
          </button>
        )}
      </div>

      {/* Create form */}
      {showCreate && (
        <div className="bg-white rounded-lg shadow p-6 mb-6">
          <h2 className="text-lg font-semibold mb-4">
            {t('common.create')} {t('nav.employees')}
          </h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createMutation.mutate({
                firstName: formData.firstName,
                lastName: formData.lastName,
                email: formData.email || undefined,
                maxDeployableHours: formData.maxDeployableHours ? parseFloat(formData.maxDeployableHours) : undefined,
                canSubstitute: formData.canSubstitute,
                locationIds: formData.locationIds.length > 0 ? formData.locationIds : undefined,
                linkUserId: selectedUserId || undefined,
              });
            }}
            className="grid grid-cols-1 md:grid-cols-2 gap-4"
          >
            {/* Pre-fill from existing user */}
            {allUsers && allUsers.length > 0 && (
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  {t('employee.createFromUser')}
                </label>
                <select
                  value={selectedUserId}
                  onChange={(e) => {
                    const userId = e.target.value;
                    setSelectedUserId(userId);
                    if (userId) {
                      const user = allUsers.find((u) => u.id === userId);
                      if (user) {
                        setFormData((prev) => ({ ...prev, firstName: user.firstName, lastName: user.lastName, email: user.email }));
                      }
                    }
                  }}
                  className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                >
                  <option value="">{t('employee.manualEntry')}</option>
                  {allUsers
                    .filter((u) => !employees?.some((emp) => emp.userId === u.id))
                    .map((u) => (
                      <option key={u.id} value={u.id}>{u.firstName} {u.lastName} ({u.email})</option>
                    ))}
                </select>
              </div>
            )}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">{t('employee.firstName')}</label>
              <input type="text" value={formData.firstName} onChange={(e) => setFormData({ ...formData, firstName: e.target.value })} required autoFocus className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">{t('employee.lastName')}</label>
              <input type="text" value={formData.lastName} onChange={(e) => setFormData({ ...formData, lastName: e.target.value })} required className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">{t('auth.email')}</label>
              <input type="email" value={formData.email} onChange={(e) => setFormData({ ...formData, email: e.target.value })} placeholder={t('employee.optional')} autoComplete="new-email" className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">{t('employee.maxHours')}</label>
              <input type="number" step="0.5" value={formData.maxDeployableHours} onChange={(e) => setFormData({ ...formData, maxDeployableHours: e.target.value })} placeholder={t('employee.optional')} className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500" />
            </div>
            <div className="flex items-center">
              <input type="checkbox" id="canSubstitute" checked={formData.canSubstitute} onChange={(e) => setFormData({ ...formData, canSubstitute: e.target.checked })} className="h-4 w-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500" />
              <label htmlFor="canSubstitute" className="ml-2 text-sm font-medium text-gray-700">{t('employee.canSubstitute')}</label>
            </div>

            {allLocations && allLocations.length > 0 && (
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">{t('employee.assignLocations')}</label>
                <div className="flex flex-wrap gap-2">
                  {allLocations.map((loc) => (
                    <button
                      key={loc.id}
                      type="button"
                      onClick={() => toggleLocationId(loc.id)}
                      className={`px-3 py-1 rounded-full text-xs font-medium border ${
                        formData.locationIds.includes(loc.id)
                          ? 'bg-blue-100 text-blue-800 border-blue-300'
                          : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100'
                      }`}
                    >
                      {loc.businessName} / {loc.name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="md:col-span-2 flex gap-2 justify-end">
              <button type="button" onClick={() => { setShowCreate(false); resetForm(); }} className="flex items-center gap-1 text-gray-600 px-4 py-2 rounded-md text-sm hover:bg-gray-100"><X className="w-4 h-4" />{t('common.cancel')}</button>
              <button type="submit" className="flex items-center gap-1 bg-blue-600 text-white px-4 py-2 rounded-md text-sm font-medium hover:bg-blue-700 shadow-sm"><Save className="w-4 h-4" />{t('common.save')}</button>
            </div>
          </form>
        </div>
      )}

      {/* Employee list */}
      <div className="bg-white rounded-lg shadow overflow-hidden">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">{t('employee.name')}</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">{t('auth.email')}</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">{t('nav.locations')}</th>
              <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase">{t('employee.canSubstitute')}</th>
              {isSuperAdmin && <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">{t('common.actions')}</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {employees?.map((emp) => (
              <tr
                key={emp.id}
                className="hover:bg-gray-50 cursor-pointer"
                onClick={() => navigate(`/employees/${emp.id}`)}
              >
                <td className="px-6 py-4 text-sm font-medium text-blue-600 hover:text-blue-800">
                  {emp.lastName}, {emp.firstName}
                </td>
                <td className="px-6 py-4 text-sm text-gray-500">{emp.email || '-'}</td>
                <td className="px-6 py-4 text-sm text-gray-500">
                  <div className="flex flex-wrap gap-1">
                    {emp.locationAssignments.map((a) => (
                      <span key={a.id} className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-50 text-blue-700">
                        {a.location.name}
                      </span>
                    ))}
                    {emp.locationAssignments.length === 0 && '-'}
                  </div>
                </td>
                <td className="px-6 py-4 text-sm text-center">
                  {emp.canSubstitute && (
                    <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-green-100 text-green-800">
                      {t('common.yes')}
                    </span>
                  )}
                </td>
                {isSuperAdmin && (
                <td className="px-6 py-4 text-right">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      if (confirm(t('common.delete') + '?')) deleteMutation.mutate(emp.id);
                    }}
                    className="text-red-400 hover:text-red-600 p-1"
                    title={t('common.delete')}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </td>
                )}
              </tr>
            ))}
            {employees?.length === 0 && (
              <tr>
                <td colSpan={5} className="px-6 py-8 text-center text-gray-500">{t('common.noData')}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
