import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { locationsApi, type LocationData } from '../services/locations';
import { businessesApi } from '../services/businesses';

export function LocationsPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);
  const [editLocation, setEditLocation] = useState<LocationData | null>(null);
  const [formData, setFormData] = useState({
    name: '',
    address: '',
    businessId: '',
    visibility: 'INTERNAL',
    weekStartDay: 'MONDAY',
    maxDeploymentHoursPerDay: '',
    maxDeploymentsPerDay: '1',
    isCritical: false,
  });

  const { data: businesses } = useQuery({
    queryKey: ['businesses'],
    queryFn: businessesApi.list,
  });

  // Fetch all locations for all businesses
  const { data: allLocations, isLoading } = useQuery({
    queryKey: ['all-locations'],
    queryFn: async () => {
      if (!businesses || businesses.length === 0) return [];
      const locationsPromises = businesses.map((biz) => locationsApi.listByBusiness(biz.id));
      const locationsArrays = await Promise.all(locationsPromises);
      return locationsArrays.flat();
    },
    enabled: !!businesses && businesses.length > 0,
  });

  const createMutation = useMutation({
    mutationFn: (data: Partial<LocationData> & { name: string; businessId: string }) =>
      locationsApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['all-locations'] });
      setShowCreate(false);
      resetForm();
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<LocationData> }) =>
      locationsApi.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['all-locations'] });
      setEditLocation(null);
      resetForm();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => locationsApi.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['all-locations'] }),
  });

  const resetForm = () => {
    setFormData({
      name: '',
      address: '',
      businessId: '',
      visibility: 'INTERNAL',
      weekStartDay: 'MONDAY',
      maxDeploymentHoursPerDay: '',
      maxDeploymentsPerDay: '1',
      isCritical: false,
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const submitData: any = {
      name: formData.name,
      address: formData.address || null,
      businessId: formData.businessId,
      visibility: formData.visibility,
      weekStartDay: formData.weekStartDay,
      maxDeploymentHoursPerDay: formData.maxDeploymentHoursPerDay
        ? parseFloat(formData.maxDeploymentHoursPerDay)
        : null,
      maxDeploymentsPerDay: parseInt(formData.maxDeploymentsPerDay, 10),
      isCritical: formData.isCritical,
    };

    if (editLocation) {
      updateMutation.mutate({ id: editLocation.id, data: submitData });
    } else {
      createMutation.mutate(submitData);
    }
  };

  const handleEdit = (location: LocationData) => {
    setEditLocation(location);
    setFormData({
      name: location.name,
      address: location.address || '',
      businessId: location.businessId,
      visibility: location.visibility,
      weekStartDay: location.weekStartDay,
      maxDeploymentHoursPerDay: location.maxDeploymentHoursPerDay?.toString() || '',
      maxDeploymentsPerDay: location.maxDeploymentsPerDay.toString(),
      isCritical: location.isCritical,
    });
  };

  if (isLoading) return <div className="text-gray-500">{t('common.loading')}</div>;

  // Group locations by business
  const locationsByBusiness = allLocations?.reduce((acc, loc) => {
    const businessName = businesses?.find((b) => b.id === loc.businessId)?.name || 'Unknown';
    if (!acc[businessName]) acc[businessName] = [];
    acc[businessName].push(loc);
    return acc;
  }, {} as Record<string, LocationData[]>) || {};

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-900">{t('nav.locations')}</h1>
        <button
          onClick={() => { setShowCreate(true); resetForm(); }}
          className="bg-blue-600 text-white px-4 py-2 rounded-md text-sm font-medium hover:bg-blue-700"
        >
          {t('common.create')}
        </button>
      </div>

      {/* Create/Edit form */}
      {(showCreate || editLocation) && (
        <div className="bg-white rounded-lg shadow p-6 mb-6">
          <h2 className="text-lg font-semibold mb-4">
            {editLocation ? t('common.edit') : t('common.create')} {t('nav.locations')}
          </h2>
          <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                {t('location.name')}
              </label>
              <input
                type="text"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                required
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                {t('location.address')}
              </label>
              <input
                type="text"
                value={formData.address}
                onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                {t('location.selectBusiness')}
              </label>
              <select
                value={formData.businessId}
                onChange={(e) => setFormData({ ...formData, businessId: e.target.value })}
                required
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              >
                <option value="">--</option>
                {businesses?.map((biz) => (
                  <option key={biz.id} value={biz.id}>
                    {biz.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                {t('location.visibility')}
              </label>
              <select
                value={formData.visibility}
                onChange={(e) => setFormData({ ...formData, visibility: e.target.value })}
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              >
                <option value="PUBLIC">{t('location.public')}</option>
                <option value="INTERNAL">{t('location.internal')}</option>
                <option value="PRIVATE">{t('location.private')}</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                {t('location.weekStartDay')}
              </label>
              <select
                value={formData.weekStartDay}
                onChange={(e) => setFormData({ ...formData, weekStartDay: e.target.value })}
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              >
                <option value="MONDAY">{t('location.monday')}</option>
                <option value="SUNDAY">{t('location.sunday')}</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                {t('location.maxHours')}
              </label>
              <input
                type="number"
                step="0.5"
                value={formData.maxDeploymentHoursPerDay}
                onChange={(e) =>
                  setFormData({ ...formData, maxDeploymentHoursPerDay: e.target.value })
                }
                placeholder="Optional"
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                {t('location.maxDeployments')}
              </label>
              <input
                type="number"
                value={formData.maxDeploymentsPerDay}
                onChange={(e) =>
                  setFormData({ ...formData, maxDeploymentsPerDay: e.target.value })
                }
                min="1"
                required
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>

            <div className="flex items-center">
              <input
                type="checkbox"
                id="isCritical"
                checked={formData.isCritical}
                onChange={(e) => setFormData({ ...formData, isCritical: e.target.checked })}
                className="h-4 w-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
              />
              <label htmlFor="isCritical" className="ml-2 text-sm font-medium text-gray-700">
                {t('location.critical')}
              </label>
            </div>

            <div className="md:col-span-2 flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => {
                  setShowCreate(false);
                  setEditLocation(null);
                  resetForm();
                }}
                className="text-gray-600 px-4 py-2 rounded-md text-sm hover:bg-gray-100"
              >
                {t('common.cancel')}
              </button>
              <button
                type="submit"
                className="bg-blue-600 text-white px-4 py-2 rounded-md text-sm font-medium hover:bg-blue-700"
              >
                {t('common.save')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Locations list grouped by business */}
      <div className="space-y-6">
        {Object.entries(locationsByBusiness).map(([businessName, locations]) => (
          <div key={businessName} className="bg-white rounded-lg shadow overflow-hidden">
            <div className="bg-gray-50 px-6 py-3 border-b border-gray-200">
              <h3 className="text-sm font-semibold text-gray-700">{businessName}</h3>
            </div>
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    {t('location.name')}
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    {t('location.address')}
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    {t('location.visibility')}
                  </th>
                  <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase">
                    {t('location.critical')}
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">
                    {t('common.actions')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {locations.map((loc) => (
                  <tr key={loc.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 text-sm font-medium text-gray-900">{loc.name}</td>
                    <td className="px-6 py-4 text-sm text-gray-500">{loc.address || '-'}</td>
                    <td className="px-6 py-4 text-sm text-gray-500">
                      {t(`location.${loc.visibility.toLowerCase()}`)}
                    </td>
                    <td className="px-6 py-4 text-sm text-center">
                      {loc.isCritical && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-red-100 text-red-800">
                          {t('location.critical')}
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-right space-x-2">
                      <button
                        onClick={() => handleEdit(loc)}
                        className="text-blue-600 hover:text-blue-800 text-sm"
                      >
                        {t('common.edit')}
                      </button>
                      <button
                        onClick={() => {
                          if (confirm('Delete?')) deleteMutation.mutate(loc.id);
                        }}
                        className="text-red-600 hover:text-red-800 text-sm"
                      >
                        {t('common.delete')}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
        {Object.keys(locationsByBusiness).length === 0 && (
          <div className="bg-white rounded-lg shadow p-8 text-center text-gray-500">
            {t('common.noData')}
          </div>
        )}
      </div>
    </div>
  );
}
