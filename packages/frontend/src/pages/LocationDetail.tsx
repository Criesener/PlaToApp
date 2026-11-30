import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { locationsApi, type OperatingInterval, type LocationException } from '../services/locations';
import { usersApi } from '../services/users';
import { HourPicker } from '../components/HourPicker';

const DAY_KEYS = [
  'employee.sunday',
  'employee.monday',
  'employee.tuesday',
  'employee.wednesday',
  'employee.thursday',
  'employee.friday',
  'employee.saturday',
];

type Tab = 'settings' | 'schedule' | 'roles';

export function LocationDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<Tab>('settings');

  const { data: location, isLoading } = useQuery({
    queryKey: ['location', id],
    queryFn: () => locationsApi.get(id!),
    enabled: !!id,
  });

  if (isLoading) return <div className="text-gray-500">{t('common.loading')}</div>;
  if (!location) return <div className="text-gray-500">{t('common.noData')}</div>;

  const tabs: { key: Tab; label: string }[] = [
    { key: 'settings', label: t('location.tabSettings') },
    { key: 'schedule', label: t('location.tabSchedule') },
    { key: 'roles', label: t('roles.title') },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <button
            onClick={() => navigate('/locations')}
            className="text-sm text-blue-600 hover:text-blue-800 mb-1"
          >
            &larr; {t('common.back')}
          </button>
          <h1 className="text-2xl font-bold text-gray-900">{location.name}</h1>
          {location.address && (
            <p className="text-sm text-gray-500 mt-1">{location.address}</p>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-gray-200">
        <nav className="flex gap-6">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`pb-3 text-sm font-medium border-b-2 transition-colors ${
                activeTab === tab.key
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </div>

      {/* Tab Content */}
      {activeTab === 'settings' && <SettingsTab locationId={id!} location={location} />}
      {activeTab === 'schedule' && <ScheduleTab locationId={id!} location={location} />}
      {activeTab === 'roles' && <RolesTab locationId={id!} />}
    </div>
  );
}

// ─── Settings Tab ──────────────────────────────────────────────

function SettingsTab({ locationId, location }: { locationId: string; location: any }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [formData, setFormData] = useState({
    name: location.name,
    address: location.address || '',
    visibility: location.visibility,
    weekStartDay: location.weekStartDay,
    maxDeploymentHoursPerDay: location.maxDeploymentHoursPerDay?.toString() || '',
    maxDeploymentsPerDay: location.maxDeploymentsPerDay?.toString() || '1',
    requireConnectedShifts: location.requireConnectedShifts ?? false,
  });
  const [saved, setSaved] = useState(false);

  const updateMutation = useMutation({
    mutationFn: (data: any) => locationsApi.update(locationId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['location', locationId] });
      queryClient.invalidateQueries({ queryKey: ['all-locations'] });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateMutation.mutate({
      name: formData.name,
      address: formData.address || null,
      visibility: formData.visibility,
      weekStartDay: formData.weekStartDay,
      maxDeploymentHoursPerDay: formData.maxDeploymentHoursPerDay
        ? parseFloat(formData.maxDeploymentHoursPerDay)
        : null,
      maxDeploymentsPerDay: parseInt(formData.maxDeploymentsPerDay, 10),
      requireConnectedShifts: formData.requireConnectedShifts,
    });
  };

  const inputClass = 'w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500';

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-6">
      <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">{t('location.name')}</label>
          <input
            type="text"
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            required
            className={inputClass}
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">{t('location.address')}</label>
          <input
            type="text"
            value={formData.address}
            onChange={(e) => setFormData({ ...formData, address: e.target.value })}
            className={inputClass}
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">{t('location.visibility')}</label>
          <select
            value={formData.visibility}
            onChange={(e) => setFormData({ ...formData, visibility: e.target.value })}
            className={inputClass}
          >
            <option value="PUBLIC">{t('location.public')}</option>
            <option value="INTERNAL">{t('location.internal')}</option>
            <option value="PRIVATE">{t('location.private')}</option>
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">{t('location.weekStartDay')}</label>
          <select
            value={formData.weekStartDay}
            onChange={(e) => setFormData({ ...formData, weekStartDay: e.target.value })}
            className={inputClass}
          >
            <option value="MONDAY">{t('location.monday')}</option>
            <option value="SUNDAY">{t('location.sunday')}</option>
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">{t('location.maxHours')}</label>
          <input
            type="number"
            step="0.5"
            value={formData.maxDeploymentHoursPerDay}
            onChange={(e) => setFormData({ ...formData, maxDeploymentHoursPerDay: e.target.value })}
            placeholder="Optional"
            className={inputClass}
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">{t('location.maxDeployments')}</label>
          <input
            type="number"
            value={formData.maxDeploymentsPerDay}
            onChange={(e) => setFormData({ ...formData, maxDeploymentsPerDay: e.target.value })}
            min="1"
            required
            className={inputClass}
          />
        </div>
        {parseInt(formData.maxDeploymentsPerDay, 10) > 1 && (
          <div className="flex items-center">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={formData.requireConnectedShifts}
                onChange={(e) => setFormData({ ...formData, requireConnectedShifts: e.target.checked })}
                className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
              />
              <span className="text-sm text-gray-700">{t('location.requireConnectedShifts')}</span>
            </label>
          </div>
        )}
        <div className="md:col-span-2 flex items-center gap-3 justify-end">
          {saved && (
            <span className="text-sm text-green-600">{t('common.success')}</span>
          )}
          <button
            type="submit"
            disabled={updateMutation.isPending}
            className="bg-blue-600 text-white px-4 py-2 rounded-md text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
          >
            {t('common.save')}
          </button>
        </div>
      </form>
    </div>
  );
}

// ─── Schedule Tab (Operating Intervals + Exceptions) ───────────

function ScheduleTab({ locationId, location }: { locationId: string; location: any }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  // --- Operating Intervals ---
  const [showIntervalForm, setShowIntervalForm] = useState(false);
  const [intervalForm, setIntervalForm] = useState({
    dayOfWeek: '1',
    startTime: '09:00',
    endTime: '17:00',
    requiredPersonnel: '1',
    isCritical: false,
  });

  const addIntervalMutation = useMutation({
    mutationFn: (data: { dayOfWeek: number; startTime: string; endTime: string; requiredPersonnel: number; isCritical: boolean }) =>
      locationsApi.addInterval(locationId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['location', locationId] });
      setShowIntervalForm(false);
      setIntervalForm({ dayOfWeek: '1', startTime: '09:00', endTime: '17:00', requiredPersonnel: '1', isCritical: false });
    },
  });

  const removeIntervalMutation = useMutation({
    mutationFn: (intervalId: string) => locationsApi.removeInterval(intervalId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['location', locationId] }),
  });

  // --- Exceptions ---
  const [showExceptionForm, setShowExceptionForm] = useState(false);
  const [exceptionForm, setExceptionForm] = useState({
    date: '',
    isClosed: true,
    note: '',
    startTime: '09:00',
    endTime: '17:00',
    requiredPersonnel: '1',
    isCritical: false,
  });

  const addExceptionMutation = useMutation({
    mutationFn: (data: { date: string; isClosed: boolean; note?: string; intervals?: Array<{ startTime: string; endTime: string; requiredPersonnel?: number; isCritical?: boolean }> }) =>
      locationsApi.addException(locationId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['location', locationId] });
      setShowExceptionForm(false);
      setExceptionForm({ date: '', isClosed: true, note: '', startTime: '09:00', endTime: '17:00', requiredPersonnel: '1', isCritical: false });
    },
  });

  const removeExceptionMutation = useMutation({
    mutationFn: (exceptionId: string) => locationsApi.removeException(exceptionId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['location', locationId] }),
  });

  // Group intervals by day
  const intervalsByDay: Record<number, OperatingInterval[]> = {};
  location?.operatingIntervals?.forEach((iv: OperatingInterval) => {
    if (!intervalsByDay[iv.dayOfWeek]) intervalsByDay[iv.dayOfWeek] = [];
    intervalsByDay[iv.dayOfWeek].push(iv);
  });

  const inputClass = 'w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500';

  return (
    <div className="space-y-8">
      {/* Operating Intervals */}
      <div className="bg-white rounded-lg border border-gray-200">
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-gray-900">{t('location.operatingIntervals')}</h2>
          <button
            onClick={() => setShowIntervalForm(!showIntervalForm)}
            className="bg-blue-600 text-white px-3 py-1.5 rounded-md text-sm font-medium hover:bg-blue-700"
          >
            {t('common.create')}
          </button>
        </div>

        {showIntervalForm && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              addIntervalMutation.mutate({
                dayOfWeek: parseInt(intervalForm.dayOfWeek, 10),
                startTime: intervalForm.startTime,
                endTime: intervalForm.endTime,
                requiredPersonnel: parseInt(intervalForm.requiredPersonnel, 10),
                isCritical: intervalForm.isCritical,
              });
            }}
            className="px-6 py-4 border-b border-gray-200 bg-gray-50"
          >
            <div className="grid grid-cols-2 md:grid-cols-6 gap-3 items-end">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">{t('employee.day')}</label>
                <select
                  value={intervalForm.dayOfWeek}
                  onChange={(e) => setIntervalForm({ ...intervalForm, dayOfWeek: e.target.value })}
                  className={inputClass}
                >
                  {DAY_KEYS.map((key, i) => (
                    <option key={i} value={i}>{t(key)}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">{t('employee.start')}</label>
                <HourPicker value={intervalForm.startTime} onChange={(v) => setIntervalForm({ ...intervalForm, startTime: v })} required className={inputClass} />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">{t('employee.end')}</label>
                <HourPicker value={intervalForm.endTime} onChange={(v) => setIntervalForm({ ...intervalForm, endTime: v })} required className={inputClass} />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">{t('location.requiredPersonnel')}</label>
                <input type="number" min="1" value={intervalForm.requiredPersonnel} onChange={(e) => setIntervalForm({ ...intervalForm, requiredPersonnel: e.target.value })} className={inputClass} />
              </div>
              <div className="flex items-center gap-2 pt-4">
                <input type="checkbox" id="interval-critical" checked={intervalForm.isCritical} onChange={(e) => setIntervalForm({ ...intervalForm, isCritical: e.target.checked })} className="rounded border-gray-300" />
                <label htmlFor="interval-critical" className="text-sm text-gray-700">{t('location.critical')}</label>
              </div>
              <div className="flex gap-2">
                <button type="submit" className="bg-blue-600 text-white px-3 py-2 rounded-md text-sm font-medium hover:bg-blue-700">{t('common.save')}</button>
                <button type="button" onClick={() => setShowIntervalForm(false)} className="text-gray-600 px-3 py-2 rounded-md text-sm hover:bg-gray-100">{t('common.cancel')}</button>
              </div>
            </div>
          </form>
        )}

        {Object.keys(intervalsByDay).length === 0 ? (
          <div className="px-6 py-8 text-center text-gray-500">{t('common.noData')}</div>
        ) : (
          <div className="divide-y divide-gray-100">
            {[0, 1, 2, 3, 4, 5, 6].map((day) => {
              const dayIntervals = intervalsByDay[day];
              if (!dayIntervals || dayIntervals.length === 0) return null;
              return (
                <div key={day} className="px-6 py-3">
                  <div className="text-sm font-semibold text-gray-700 mb-2">{t(DAY_KEYS[day])}</div>
                  <div className="space-y-1">
                    {dayIntervals.map((iv) => (
                      <div key={iv.id} className="flex items-center justify-between text-sm">
                        <div className="flex items-center gap-3">
                          <span className="font-mono text-gray-900">{iv.startTime} - {iv.endTime}</span>
                          <span className="text-gray-500">{iv.requiredPersonnel} {t('location.requiredPersonnel')}</span>
                          {iv.isCritical && (
                            <span className="text-xs px-2 py-0.5 rounded-full bg-red-50 text-red-700 font-medium">{t('location.critical')}</span>
                          )}
                        </div>
                        <button
                          onClick={() => { if (confirm(t('common.delete') + '?')) removeIntervalMutation.mutate(iv.id); }}
                          className="text-red-400 hover:text-red-600 p-1"
                          title={t('common.delete')}
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                            <path fillRule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clipRule="evenodd" />
                          </svg>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Exceptions */}
      <div className="bg-white rounded-lg border border-gray-200">
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-gray-900">{t('location.exceptions')}</h2>
          <button
            onClick={() => setShowExceptionForm(!showExceptionForm)}
            className="bg-blue-600 text-white px-3 py-1.5 rounded-md text-sm font-medium hover:bg-blue-700"
          >
            {t('common.create')}
          </button>
        </div>

        {showExceptionForm && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const data: any = {
                date: exceptionForm.date,
                isClosed: exceptionForm.isClosed,
                note: exceptionForm.note || undefined,
              };
              if (!exceptionForm.isClosed) {
                data.intervals = [{
                  startTime: exceptionForm.startTime,
                  endTime: exceptionForm.endTime,
                  requiredPersonnel: parseInt(exceptionForm.requiredPersonnel, 10),
                  isCritical: exceptionForm.isCritical,
                }];
              }
              addExceptionMutation.mutate(data);
            }}
            className="px-6 py-4 border-b border-gray-200 bg-gray-50"
          >
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 items-end">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">{t('absence.startDate')}</label>
                <input type="date" value={exceptionForm.date} onChange={(e) => setExceptionForm({ ...exceptionForm, date: e.target.value })} required className={inputClass} />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">{t('absence.note')}</label>
                <input type="text" value={exceptionForm.note} onChange={(e) => setExceptionForm({ ...exceptionForm, note: e.target.value })} placeholder={t('employee.optional')} className={inputClass} />
              </div>
              <div className="flex items-center gap-2 pt-4">
                <input type="checkbox" id="exception-closed" checked={exceptionForm.isClosed} onChange={(e) => setExceptionForm({ ...exceptionForm, isClosed: e.target.checked })} className="rounded border-gray-300" />
                <label htmlFor="exception-closed" className="text-sm text-gray-700">{t('location.closed')}</label>
              </div>
            </div>

            {!exceptionForm.isClosed && (
              <div className="grid grid-cols-2 md:grid-cols-5 gap-3 items-end mt-3">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">{t('employee.start')}</label>
                  <HourPicker value={exceptionForm.startTime} onChange={(v) => setExceptionForm({ ...exceptionForm, startTime: v })} required className={inputClass} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">{t('employee.end')}</label>
                  <HourPicker value={exceptionForm.endTime} onChange={(v) => setExceptionForm({ ...exceptionForm, endTime: v })} required className={inputClass} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">{t('location.requiredPersonnel')}</label>
                  <input type="number" min="1" value={exceptionForm.requiredPersonnel} onChange={(e) => setExceptionForm({ ...exceptionForm, requiredPersonnel: e.target.value })} className={inputClass} />
                </div>
                <div className="flex items-center gap-2 pt-4">
                  <input type="checkbox" id="exception-critical" checked={exceptionForm.isCritical} onChange={(e) => setExceptionForm({ ...exceptionForm, isCritical: e.target.checked })} className="rounded border-gray-300" />
                  <label htmlFor="exception-critical" className="text-sm text-gray-700">{t('location.critical')}</label>
                </div>
              </div>
            )}

            <div className="flex gap-2 mt-3">
              <button type="submit" className="bg-blue-600 text-white px-3 py-2 rounded-md text-sm font-medium hover:bg-blue-700">{t('common.save')}</button>
              <button type="button" onClick={() => setShowExceptionForm(false)} className="text-gray-600 px-3 py-2 rounded-md text-sm hover:bg-gray-100">{t('common.cancel')}</button>
            </div>
          </form>
        )}

        {(!location.exceptions || location.exceptions.length === 0) ? (
          <div className="px-6 py-8 text-center text-gray-500">{t('common.noData')}</div>
        ) : (
          <div className="divide-y divide-gray-100">
            {location.exceptions.map((exc: LocationException) => (
              <div key={exc.id} className="px-6 py-3 flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-gray-900">{new Date(exc.date).toLocaleDateString()}</span>
                    {exc.isClosed ? (
                      <span className="text-xs px-2 py-0.5 rounded-full bg-red-50 text-red-700 font-medium">{t('location.closed')}</span>
                    ) : (
                      <span className="text-xs px-2 py-0.5 rounded-full bg-yellow-50 text-yellow-700 font-medium">{t('location.modifiedHours')}</span>
                    )}
                    {exc.note && <span className="text-sm text-gray-500">{exc.note}</span>}
                  </div>
                  {!exc.isClosed && exc.intervals.length > 0 && (
                    <div className="mt-1 text-sm text-gray-500">
                      {exc.intervals.map((iv, i) => (
                        <span key={i}>
                          {i > 0 && ', '}
                          <span className="font-mono">{iv.startTime} - {iv.endTime}</span>
                          {' '}({iv.requiredPersonnel}p{iv.isCritical ? ', ' + t('location.critical') : ''})
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <button
                  onClick={() => { if (confirm(t('common.delete') + '?')) removeExceptionMutation.mutate(exc.id); }}
                  className="text-red-400 hover:text-red-600 p-1"
                  title={t('common.delete')}
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clipRule="evenodd" />
                  </svg>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Roles Tab ─────────────────────────────────────────────────

function RolesTab({ locationId }: { locationId: string }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  const { data: roles } = useQuery({
    queryKey: ['location-roles', locationId],
    queryFn: () => locationsApi.getRoles(locationId),
  });

  const { data: allUsers } = useQuery({
    queryKey: ['users'],
    queryFn: usersApi.list,
  });

  const [roleForm, setRoleForm] = useState({ userId: '', role: 'LOCATION_ADMIN' });

  const assignRoleMutation = useMutation({
    mutationFn: (data: { userId: string; role: string }) =>
      locationsApi.assignRole(locationId, data.userId, data.role),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['location-roles', locationId] });
      setRoleForm({ userId: '', role: 'LOCATION_ADMIN' });
    },
  });

  const removeRoleMutation = useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: string }) =>
      locationsApi.removeRole(locationId, userId, role),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['location-roles', locationId] }),
  });

  const inputClass = 'w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500';

  return (
    <div className="bg-white rounded-lg border border-gray-200">
      {/* Assign Role Form */}
      <div className="px-6 py-4 border-b border-gray-200 bg-gray-50">
        <div className="flex gap-3 items-end">
          <div className="flex-1">
            <label className="block text-xs font-medium text-gray-600 mb-1">{t('roles.user')}</label>
            <select
              value={roleForm.userId}
              onChange={(e) => setRoleForm({ ...roleForm, userId: e.target.value })}
              className={inputClass}
            >
              <option value="">--</option>
              {allUsers?.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.firstName} {u.lastName} ({u.email})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">{t('roles.role')}</label>
            <select
              value={roleForm.role}
              onChange={(e) => setRoleForm({ ...roleForm, role: e.target.value })}
              className={inputClass}
            >
              <option value="LOCATION_ADMIN">{t('roles.locationAdmin')}</option>
              <option value="EMPLOYEE">{t('roles.employee')}</option>
            </select>
          </div>
          <button
            onClick={() => { if (roleForm.userId) assignRoleMutation.mutate(roleForm); }}
            disabled={!roleForm.userId}
            className="bg-blue-600 text-white px-3 py-2 rounded-md text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
          >
            {t('roles.assign')}
          </button>
        </div>
      </div>

      {/* Roles List */}
      {(!roles || roles.length === 0) ? (
        <div className="px-6 py-8 text-center text-gray-500">{t('common.noData')}</div>
      ) : (
        <div className="divide-y divide-gray-100">
          {roles.map((r) => (
            <div key={r.id} className="px-6 py-3 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="text-sm font-medium text-gray-900">
                  {r.user.firstName} {r.user.lastName}
                </span>
                <span className="text-sm text-gray-500">{r.user.email}</span>
                <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                  r.role === 'LOCATION_ADMIN'
                    ? 'bg-purple-100 text-purple-800'
                    : 'bg-blue-100 text-blue-800'
                }`}>
                  {r.role === 'LOCATION_ADMIN' ? t('roles.locationAdmin') : t('roles.employee')}
                </span>
              </div>
              <button
                onClick={() => removeRoleMutation.mutate({ userId: r.userId, role: r.role })}
                className="text-red-400 hover:text-red-600 p-1"
                title={t('common.delete')}
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clipRule="evenodd" />
                </svg>
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
