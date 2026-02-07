import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { businessesApi, type Business } from '../services/businesses';

export function BusinessesPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);
  const [editBusiness, setEditBusiness] = useState<Business | null>(null);
  const [name, setName] = useState('');
  const [crossVisibility, setCrossVisibility] = useState(false);

  const { data: businesses, isLoading } = useQuery({
    queryKey: ['businesses'],
    queryFn: businessesApi.list,
  });

  const createMutation = useMutation({
    mutationFn: (data: { name: string; crossBusinessVisibility?: boolean }) => businessesApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['businesses'] });
      setShowCreate(false);
      setName('');
      setCrossVisibility(false);
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: { name?: string; crossBusinessVisibility?: boolean } }) =>
      businessesApi.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['businesses'] });
      setEditBusiness(null);
      setName('');
      setCrossVisibility(false);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => businessesApi.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['businesses'] }),
  });

  if (isLoading) return <div className="text-gray-500">{t('common.loading')}</div>;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-900">{t('nav.businesses')}</h1>
        <button
          onClick={() => { setShowCreate(true); setName(''); setCrossVisibility(false); }}
          className="bg-blue-600 text-white px-4 py-2 rounded-md text-sm font-medium hover:bg-blue-700"
        >
          {t('common.create')}
        </button>
      </div>

      {/* Create/Edit form */}
      {(showCreate || editBusiness) && (
        <div className="bg-white rounded-lg shadow p-6 mb-6">
          <h2 className="text-lg font-semibold mb-4">
            {editBusiness ? t('common.edit') : t('common.create')}
          </h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (editBusiness) {
                updateMutation.mutate({ id: editBusiness.id, data: { name, crossBusinessVisibility: crossVisibility } });
              } else {
                createMutation.mutate({ name, crossBusinessVisibility: crossVisibility });
              }
            }}
            className="space-y-4"
          >
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">{t('business.name')}</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>
            <div className="flex items-center">
              <input
                type="checkbox"
                id="crossVisibility"
                checked={crossVisibility}
                onChange={(e) => setCrossVisibility(e.target.checked)}
                className="h-4 w-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
              />
              <label htmlFor="crossVisibility" className="ml-2 text-sm font-medium text-gray-700">
                {t('business.crossVisibility')}
              </label>
            </div>
            <div className="flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => { setShowCreate(false); setEditBusiness(null); }}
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

      {/* Business list */}
      <div className="bg-white rounded-lg shadow overflow-hidden">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Name</th>
              <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase">{t('business.crossVisibility')}</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">{t('nav.locations')}</th>
              <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">{t('common.actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {businesses?.map((biz) => (
              <tr key={biz.id} className="hover:bg-gray-50">
                <td className="px-6 py-4 text-sm font-medium text-gray-900">{biz.name}</td>
                <td className="px-6 py-4 text-sm text-center">
                  {biz.crossBusinessVisibility ? (
                    <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-green-100 text-green-800">
                      {t('common.yes')}
                    </span>
                  ) : (
                    <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-gray-100 text-gray-600">
                      {t('common.no')}
                    </span>
                  )}
                </td>
                <td className="px-6 py-4 text-sm text-gray-500">
                  {biz.locations?.length ?? 0}
                </td>
                <td className="px-6 py-4 text-right space-x-2">
                  <button
                    onClick={() => { setEditBusiness(biz); setName(biz.name); setCrossVisibility(biz.crossBusinessVisibility); }}
                    className="text-blue-600 hover:text-blue-800 text-sm"
                  >
                    {t('common.edit')}
                  </button>
                  <button
                    onClick={() => { if (confirm('Delete?')) deleteMutation.mutate(biz.id); }}
                    className="text-red-600 hover:text-red-800 text-sm"
                  >
                    {t('common.delete')}
                  </button>
                </td>
              </tr>
            ))}
            {businesses?.length === 0 && (
              <tr>
                <td colSpan={4} className="px-6 py-8 text-center text-gray-500">{t('common.noData')}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
