import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { employeesApi, type Employee } from '../services/employees';
import { absencesApi, type AbsenceType } from '../services/absences';
import { schedulingApi } from '../services/scheduling';
import { locationsApi } from '../services/locations';
import { HourPicker } from '../components/HourPicker';
import { businessesApi } from '../services/businesses';
import { usersApi, type User } from '../services/users';

type Tab = 'settings' | 'availability' | 'absences';

export function EmployeeDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<Tab>('settings');

  const { data: employee, isLoading } = useQuery({
    queryKey: ['employee', id],
    queryFn: () => employeesApi.get(id!),
    enabled: !!id,
  });

  if (isLoading) return <div className="text-gray-500">{t('common.loading')}</div>;
  if (!employee) return <div className="text-gray-500">{t('common.noData')}</div>;

  const tabs: { key: Tab; label: string }[] = [
    { key: 'settings', label: t('location.tabSettings') },
    { key: 'availability', label: t('employee.availability') },
    { key: 'absences', label: t('absence.absences') },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <button
          onClick={() => navigate('/employees')}
          className="text-sm text-blue-600 hover:text-blue-800 mb-1"
        >
          &larr; {t('common.back')}
        </button>
        <h1 className="text-2xl font-bold text-gray-900">
          {employee.firstName} {employee.lastName}
        </h1>
        {employee.email && (
          <p className="text-sm text-gray-500 mt-1">{employee.email}</p>
        )}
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

      {activeTab === 'settings' && <SettingsTab employee={employee} />}
      {activeTab === 'availability' && <AvailabilityTab employee={employee} />}
      {activeTab === 'absences' && <AbsencesTab employeeId={employee.id} />}
    </div>
  );
}

// ─── Settings Tab ──────────────────────────────────────────────

function SettingsTab({ employee }: { employee: Employee }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [saved, setSaved] = useState(false);
  const [formData, setFormData] = useState({
    firstName: employee.firstName,
    lastName: employee.lastName,
    email: employee.email || '',
    canSubstitute: employee.canSubstitute,
  });

  const { data: businesses } = useQuery({ queryKey: ['businesses'], queryFn: businessesApi.list });
  const { data: allLocations } = useQuery({
    queryKey: ['all-locations-flat'],
    queryFn: async () => {
      if (!businesses || businesses.length === 0) return [];
      const arrays = await Promise.all(businesses.map((biz) => locationsApi.listByBusiness(biz.id)));
      return arrays.flat().map((loc) => ({
        ...loc,
        businessName: businesses.find((b) => b.id === loc.businessId)?.name || '',
      }));
    },
    enabled: !!businesses && businesses.length > 0,
  });

  const { data: allUsers } = useQuery({ queryKey: ['users'], queryFn: usersApi.list });
  const { data: allEmployees } = useQuery({ queryKey: ['employees'], queryFn: () => employeesApi.list() });

  const [linkUserId, setLinkUserId] = useState('');
  const [assignLocationId, setAssignLocationId] = useState('');

  const updateMutation = useMutation({
    mutationFn: (data: Parameters<typeof employeesApi.update>[1]) =>
      employeesApi.update(employee.id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['employee', employee.id] });
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    },
  });

  const assignLocationMutation = useMutation({
    mutationFn: (locationId: string) => employeesApi.assignLocation(employee.id, locationId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['employee', employee.id] });
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      setAssignLocationId('');
    },
  });

  const removeLocationMutation = useMutation({
    mutationFn: (locationId: string) => employeesApi.removeLocation(employee.id, locationId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['employee', employee.id] });
      queryClient.invalidateQueries({ queryKey: ['employees'] });
    },
  });

  const updateAssignmentHoursMutation = useMutation({
    mutationFn: ({ locationId, maxDeployableHours }: { locationId: string; maxDeployableHours: number | null }) =>
      employeesApi.updateAssignmentHours(employee.id, locationId, maxDeployableHours),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['employee', employee.id] });
      queryClient.invalidateQueries({ queryKey: ['employees'] });
    },
  });

  const linkUserMutation = useMutation({
    mutationFn: (userId: string) => employeesApi.linkUser(employee.id, userId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['employee', employee.id] });
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      setLinkUserId('');
    },
  });

  const unlinkUserMutation = useMutation({
    mutationFn: () => employeesApi.unlinkUser(employee.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['employee', employee.id] });
      queryClient.invalidateQueries({ queryKey: ['employees'] });
    },
  });

  const availableUsers = allUsers?.filter(
    (u) => !allEmployees?.some((emp) => emp.userId === u.id) || u.id === employee.userId,
  ) || [];

  const assignedLocationIds = employee.locationAssignments.map((a) => a.location.id);
  const availableLocations = (allLocations || []).filter((loc) => !assignedLocationIds.includes(loc.id));

  const inputClass = 'w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500';

  return (
    <div className="space-y-6">
      {/* Basic Info */}
      <div className="bg-white rounded-lg border border-gray-200 p-6">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateMutation.mutate({
              firstName: formData.firstName,
              lastName: formData.lastName,
              email: formData.email || null,
              canSubstitute: formData.canSubstitute,
            });
          }}
          className="grid grid-cols-1 md:grid-cols-2 gap-4"
        >
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">{t('employee.firstName')}</label>
            <input type="text" value={formData.firstName} onChange={(e) => setFormData({ ...formData, firstName: e.target.value })} required className={inputClass} />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">{t('employee.lastName')}</label>
            <input type="text" value={formData.lastName} onChange={(e) => setFormData({ ...formData, lastName: e.target.value })} required className={inputClass} />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">{t('auth.email')}</label>
            <input type="email" value={formData.email} onChange={(e) => setFormData({ ...formData, email: e.target.value })} placeholder={t('employee.optional')} autoComplete="new-email" className={inputClass} />
          </div>
          <div className="flex items-center">
            <input type="checkbox" id="canSubstitute" checked={formData.canSubstitute} onChange={(e) => setFormData({ ...formData, canSubstitute: e.target.checked })} className="h-4 w-4 text-blue-600 border-gray-300 rounded" />
            <label htmlFor="canSubstitute" className="ml-2 text-sm font-medium text-gray-700">{t('employee.canSubstitute')}</label>
          </div>
          <div className="md:col-span-2 flex items-center gap-3 justify-end">
            {saved && <span className="text-sm text-green-600">{t('common.success')}</span>}
            <button type="submit" disabled={updateMutation.isPending} className="bg-blue-600 text-white px-4 py-2 rounded-md text-sm font-medium hover:bg-blue-700 disabled:opacity-50">{t('common.save')}</button>
          </div>
        </form>
      </div>

      {/* Linked User */}
      <div className="bg-white rounded-lg border border-gray-200 p-6">
        <h3 className="text-sm font-semibold text-gray-700 mb-3">{t('employee.linkedUser')}</h3>
        {employee.user ? (
          <div className="flex items-center gap-3 text-sm">
            <span>{employee.user.firstName} {employee.user.lastName} ({employee.user.email})</span>
            <button onClick={() => unlinkUserMutation.mutate()} className="text-red-400 hover:text-red-600 p-1" title={t('employee.unlinkUser')}>
              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clipRule="evenodd" />
              </svg>
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <select value={linkUserId} onChange={(e) => setLinkUserId(e.target.value)} className={inputClass + ' max-w-sm'}>
              <option value="">--</option>
              {availableUsers.filter((u) => u.id !== employee.userId).map((u) => (
                <option key={u.id} value={u.id}>{u.firstName} {u.lastName} ({u.email})</option>
              ))}
            </select>
            <button onClick={() => { if (linkUserId) linkUserMutation.mutate(linkUserId); }} disabled={!linkUserId} className="bg-blue-600 text-white px-3 py-2 rounded-md text-sm hover:bg-blue-700 disabled:opacity-50">{t('employee.linkUser')}</button>
          </div>
        )}
      </div>

      {/* Location Assignments */}
      <div className="bg-white rounded-lg border border-gray-200 p-6">
        <h3 className="text-sm font-semibold text-gray-700 mb-3">{t('employee.assignedLocations')}</h3>
        <div className="space-y-1 mb-3">
          {employee.locationAssignments.map((a) => (
            <div key={a.id} className="flex items-center justify-between text-sm bg-gray-50 px-3 py-1.5 rounded gap-2">
              <span className="flex-1">{a.location.business.name} / {a.location.name}</span>
              <div className="flex items-center gap-1.5">
                <label className="text-xs text-gray-500 whitespace-nowrap">{t('employee.maxHours')}:</label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  placeholder="-"
                  defaultValue={a.maxDeployableHours?.toString() || ''}
                  onBlur={(e) => {
                    const val = e.target.value ? parseFloat(e.target.value) : null;
                    const current = a.maxDeployableHours;
                    if (val !== current) {
                      updateAssignmentHoursMutation.mutate({ locationId: a.location.id, maxDeployableHours: val });
                    }
                  }}
                  className="w-16 rounded border border-gray-300 px-1.5 py-0.5 text-xs text-center focus:border-blue-500 focus:outline-none"
                />
              </div>
              <button onClick={() => removeLocationMutation.mutate(a.location.id)} className="text-red-400 hover:text-red-600 p-1" title={t('common.delete')}>
                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clipRule="evenodd" />
                </svg>
              </button>
            </div>
          ))}
          {employee.locationAssignments.length === 0 && <p className="text-sm text-gray-400">{t('common.noData')}</p>}
        </div>
        {availableLocations.length > 0 && (
          <div className="flex gap-2">
            <select value={assignLocationId} onChange={(e) => setAssignLocationId(e.target.value)} className={inputClass + ' max-w-sm'}>
              <option value="">--</option>
              {availableLocations.map((loc) => (
                <option key={loc.id} value={loc.id}>{loc.businessName} / {loc.name}</option>
              ))}
            </select>
            <button onClick={() => { if (assignLocationId) assignLocationMutation.mutate(assignLocationId); }} disabled={!assignLocationId} className="bg-blue-600 text-white px-3 py-2 rounded-md text-sm hover:bg-blue-700 disabled:opacity-50">{t('employee.assign')}</button>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Availability Tab ──────────────────────────────────────────

function AvailabilityTab({ employee }: { employee: Employee }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [avForm, setAvForm] = useState({ dayOfWeek: '1', startTime: '08:00', endTime: '17:00' });
  const [avError, setAvError] = useState('');

  const dayNames = [
    t('employee.sunday'), t('employee.monday'), t('employee.tuesday'),
    t('employee.wednesday'), t('employee.thursday'), t('employee.friday'), t('employee.saturday'),
  ];

  const addMutation = useMutation({
    mutationFn: (data: { dayOfWeek: number; startTime: string; endTime: string }) =>
      employeesApi.addAvailability(employee.id, data),
    onSuccess: () => {
      setAvError('');
      queryClient.invalidateQueries({ queryKey: ['employee', employee.id] });
      queryClient.invalidateQueries({ queryKey: ['employees'] });
    },
    onError: (err: any) => {
      setAvError(err?.response?.data?.message || err?.message || t('common.error'));
    },
  });

  const removeMutation = useMutation({
    mutationFn: (availabilityId: string) => employeesApi.removeAvailability(availabilityId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['employee', employee.id] });
      queryClient.invalidateQueries({ queryKey: ['employees'] });
    },
  });

  const inputClass = 'rounded-md border border-gray-300 px-2 py-1 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500';

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-6">
      <div className="space-y-1 mb-4">
        {employee.availabilities?.map((av) => (
          <div key={av.id} className="flex items-center justify-between text-sm bg-gray-50 px-3 py-1.5 rounded">
            <span>{dayNames[av.dayOfWeek]} {av.startTime} - {av.endTime}</span>
            <button onClick={() => removeMutation.mutate(av.id)} className="text-red-400 hover:text-red-600 p-1" title={t('common.delete')}>
              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clipRule="evenodd" />
              </svg>
            </button>
          </div>
        ))}
        {(!employee.availabilities || employee.availabilities.length === 0) && (
          <p className="text-sm text-gray-400">{t('common.noData')}</p>
        )}
      </div>

      <div className="flex gap-2 items-end">
        <div>
          <label className="block text-xs text-gray-500 mb-0.5">{t('employee.day')}</label>
          <select value={avForm.dayOfWeek} onChange={(e) => setAvForm({ ...avForm, dayOfWeek: e.target.value })} className={inputClass}>
            {dayNames.map((name, i) => <option key={i} value={i}>{name}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs text-gray-500 mb-0.5">{t('employee.start')}</label>
          <HourPicker value={avForm.startTime} onChange={(v) => setAvForm({ ...avForm, startTime: v })} className={inputClass} />
        </div>
        <div>
          <label className="block text-xs text-gray-500 mb-0.5">{t('employee.end')}</label>
          <HourPicker value={avForm.endTime} onChange={(v) => setAvForm({ ...avForm, endTime: v })} className={inputClass} />
        </div>
        <button
          onClick={() => addMutation.mutate({ dayOfWeek: parseInt(avForm.dayOfWeek, 10), startTime: avForm.startTime, endTime: avForm.endTime })}
          className="bg-blue-600 text-white px-3 py-1.5 rounded-md text-sm hover:bg-blue-700"
        >
          {t('employee.addAvailability')}
        </button>
      </div>
      {avError && <p className="text-red-600 text-sm mt-2">{avError}</p>}
    </div>
  );
}

// ─── Absences & Vacations Tab ──────────────────────────────────

function AbsencesTab({ employeeId }: { employeeId: string }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  const { data: absences } = useQuery({
    queryKey: ['absences', employeeId],
    queryFn: () => absencesApi.listByEmployee(employeeId),
  });

  const { data: vacations } = useQuery({
    queryKey: ['vacations', employeeId],
    queryFn: () => absencesApi.listVacationsByEmployee(employeeId),
  });

  const { data: absenceTypes } = useQuery({
    queryKey: ['absence-types', employeeId],
    queryFn: async () => {
      const emp = await employeesApi.get(employeeId);
      if (!emp.locationAssignments.length) return [];
      const typesArrays = await Promise.all(
        emp.locationAssignments.map((a) => absencesApi.getTypes(a.location.id)),
      );
      const seen = new Set<string>();
      const result: AbsenceType[] = [];
      for (const types of typesArrays) {
        for (const type of types) {
          if (!seen.has(type.id)) { seen.add(type.id); result.push(type); }
        }
      }
      return result;
    },
  });

  const [showAbsenceForm, setShowAbsenceForm] = useState(false);
  const [absForm, setAbsForm] = useState({ absenceTypeId: '', startDate: '', endDate: '', startTime: '', endTime: '', isHalfDay: false, note: '' });
  const [absError, setAbsError] = useState('');

  const [showVacationForm, setShowVacationForm] = useState(false);
  const [vacForm, setVacForm] = useState({ startDate: '', endDate: '', isHalfDayStart: false, isHalfDayEnd: false, note: '' });
  const [vacError, setVacError] = useState('');

  // Conflict warning state
  const [conflictWarning, setConflictWarning] = useState<{
    type: 'absence' | 'vacation';
    conflicts: { slotId: string; date: string; startTime: string; endTime: string; locationName: string }[];
    pendingData: any;
  } | null>(null);

  const createAbsenceMutation = useMutation({
    mutationFn: (data: Parameters<typeof absencesApi.create>[0]) => absencesApi.create(data),
    onSuccess: () => {
      setAbsError('');
      queryClient.invalidateQueries({ queryKey: ['absences', employeeId] });
      setShowAbsenceForm(false);
      setAbsForm({ absenceTypeId: '', startDate: '', endDate: '', startTime: '', endTime: '', isHalfDay: false, note: '' });
    },
    onError: (err: any) => { setAbsError(err?.response?.data?.message || t('common.error')); },
  });

  const deleteAbsenceMutation = useMutation({
    mutationFn: (id: string) => absencesApi.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['absences', employeeId] }),
  });

  const createVacationMutation = useMutation({
    mutationFn: (data: Parameters<typeof absencesApi.createVacation>[0]) => absencesApi.createVacation(data),
    onSuccess: () => {
      setVacError('');
      queryClient.invalidateQueries({ queryKey: ['vacations', employeeId] });
      setShowVacationForm(false);
      setVacForm({ startDate: '', endDate: '', isHalfDayStart: false, isHalfDayEnd: false, note: '' });
    },
    onError: (err: any) => { setVacError(err?.response?.data?.message || t('common.error')); },
  });

  const deleteVacationMutation = useMutation({
    mutationFn: (id: string) => absencesApi.deleteVacation(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['vacations', employeeId] }),
  });

  const trashIcon = (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
      <path fillRule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clipRule="evenodd" />
    </svg>
  );

  return (
    <div className="space-y-6">
      {/* Absences */}
      <div className="bg-white rounded-lg border border-gray-200">
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-gray-700">{t('absence.absences')}</h3>
          <button onClick={() => setShowAbsenceForm(!showAbsenceForm)} className="bg-blue-600 text-white px-3 py-1.5 rounded-md text-sm font-medium hover:bg-blue-700">
            {showAbsenceForm ? t('common.cancel') : t('common.create')}
          </button>
        </div>

        {showAbsenceForm && (
          <div className="px-6 py-4 border-b border-gray-200 bg-gray-50 space-y-2">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
              <div>
                <label className="block text-xs text-gray-500 mb-0.5">{t('absence.type')}</label>
                <select value={absForm.absenceTypeId} onChange={(e) => setAbsForm({ ...absForm, absenceTypeId: e.target.value })} className="w-full rounded-md border border-gray-300 px-2 py-1 text-sm">
                  <option value="">--</option>
                  {absenceTypes?.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-0.5">{t('absence.startDate')}</label>
                <input type="date" value={absForm.startDate} onChange={(e) => setAbsForm({ ...absForm, startDate: e.target.value })} className="w-full rounded-md border border-gray-300 px-2 py-1 text-sm" />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-0.5">{t('absence.endDate')}</label>
                <input type="date" value={absForm.endDate} onChange={(e) => setAbsForm({ ...absForm, endDate: e.target.value })} className="w-full rounded-md border border-gray-300 px-2 py-1 text-sm" />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-0.5">{t('absence.note')}</label>
                <input type="text" value={absForm.note} onChange={(e) => setAbsForm({ ...absForm, note: e.target.value })} className="w-full rounded-md border border-gray-300 px-2 py-1 text-sm" />
              </div>
            </div>
            <div className="flex gap-2 items-center">
              <HourPicker value={absForm.startTime} onChange={(v) => setAbsForm({ ...absForm, startTime: v })} className="rounded-md border border-gray-300 px-2 py-1 text-sm" />
              <span className="text-gray-400">-</span>
              <HourPicker value={absForm.endTime} onChange={(v) => setAbsForm({ ...absForm, endTime: v })} className="rounded-md border border-gray-300 px-2 py-1 text-sm" />
              <label className="flex items-center text-sm text-gray-600 gap-1">
                <input type="checkbox" checked={absForm.isHalfDay} onChange={(e) => setAbsForm({ ...absForm, isHalfDay: e.target.checked })} className="h-3 w-3" />
                {t('absence.halfDay')}
              </label>
              <button
                onClick={async () => {
                  if (absForm.absenceTypeId && absForm.startDate && absForm.endDate) {
                    const data = {
                      employeeId, absenceTypeId: absForm.absenceTypeId,
                      startDate: absForm.startDate, endDate: absForm.endDate,
                      startTime: absForm.startTime || undefined, endTime: absForm.endTime || undefined,
                      isHalfDay: absForm.isHalfDay, note: absForm.note || undefined,
                    };
                    try {
                      const conflicts = await schedulingApi.checkAbsenceConflicts({
                        employeeId,
                        startDate: absForm.startDate,
                        endDate: absForm.endDate,
                        startTime: absForm.startTime || undefined,
                        endTime: absForm.endTime || undefined,
                      });
                      if (conflicts.length > 0) {
                        setConflictWarning({ type: 'absence', conflicts, pendingData: data });
                        return;
                      }
                    } catch { /* proceed on error */ }
                    createAbsenceMutation.mutate(data);
                  }
                }}
                className="bg-blue-600 text-white px-3 py-1 rounded-md text-sm hover:bg-blue-700"
              >{t('common.save')}</button>
            </div>
            {absError && <p className="text-red-600 text-sm">{absError}</p>}
            {(!absenceTypes || absenceTypes.length === 0) && <p className="text-amber-600 text-sm">{t('absence.noTypesConfigured')}</p>}
          </div>
        )}

        <div className="divide-y divide-gray-100">
          {absences?.map((abs) => (
            <div key={abs.id} className="px-6 py-3 flex items-center justify-between text-sm">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full inline-block" style={{ backgroundColor: abs.absenceType?.color || '#6B7280' }} />
                <span className="font-medium">{abs.absenceType?.name}</span>
                <span className="text-gray-500">{abs.startDate.slice(0, 10)} - {abs.endDate.slice(0, 10)}</span>
                {abs.note && <span className="text-gray-400 text-xs">({abs.note})</span>}
              </div>
              <button onClick={() => deleteAbsenceMutation.mutate(abs.id)} className="text-red-400 hover:text-red-600 p-1" title={t('common.delete')}>{trashIcon}</button>
            </div>
          ))}
          {(!absences || absences.length === 0) && !showAbsenceForm && (
            <div className="px-6 py-8 text-center text-gray-500">{t('common.noData')}</div>
          )}
        </div>
      </div>

      {/* Vacations */}
      <div className="bg-white rounded-lg border border-gray-200">
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-gray-700">{t('absence.vacations')}</h3>
          <button onClick={() => setShowVacationForm(!showVacationForm)} className="bg-blue-600 text-white px-3 py-1.5 rounded-md text-sm font-medium hover:bg-blue-700">
            {showVacationForm ? t('common.cancel') : t('common.create')}
          </button>
        </div>

        {showVacationForm && (
          <div className="px-6 py-4 border-b border-gray-200 bg-gray-50">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-2">
              <div>
                <label className="block text-xs text-gray-500 mb-0.5">{t('absence.startDate')}</label>
                <input type="date" value={vacForm.startDate} onChange={(e) => setVacForm({ ...vacForm, startDate: e.target.value })} className="w-full rounded-md border border-gray-300 px-2 py-1 text-sm" />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-0.5">{t('absence.endDate')}</label>
                <input type="date" value={vacForm.endDate} onChange={(e) => setVacForm({ ...vacForm, endDate: e.target.value })} className="w-full rounded-md border border-gray-300 px-2 py-1 text-sm" />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-0.5">{t('absence.note')}</label>
                <input type="text" value={vacForm.note} onChange={(e) => setVacForm({ ...vacForm, note: e.target.value })} className="w-full rounded-md border border-gray-300 px-2 py-1 text-sm" />
              </div>
              <div className="flex flex-col justify-end gap-1">
                <label className="flex items-center text-xs text-gray-600 gap-1">
                  <input type="checkbox" checked={vacForm.isHalfDayStart} onChange={(e) => setVacForm({ ...vacForm, isHalfDayStart: e.target.checked })} className="h-3 w-3" />
                  {t('absence.halfDayStart')}
                </label>
                <label className="flex items-center text-xs text-gray-600 gap-1">
                  <input type="checkbox" checked={vacForm.isHalfDayEnd} onChange={(e) => setVacForm({ ...vacForm, isHalfDayEnd: e.target.checked })} className="h-3 w-3" />
                  {t('absence.halfDayEnd')}
                </label>
              </div>
            </div>
            <button
              onClick={async () => {
                if (vacForm.startDate && vacForm.endDate) {
                  const data = {
                    employeeId, startDate: vacForm.startDate, endDate: vacForm.endDate,
                    isHalfDayStart: vacForm.isHalfDayStart, isHalfDayEnd: vacForm.isHalfDayEnd,
                    note: vacForm.note || undefined,
                  };
                  try {
                    const conflicts = await schedulingApi.checkAbsenceConflicts({
                      employeeId,
                      startDate: vacForm.startDate,
                      endDate: vacForm.endDate,
                    });
                    if (conflicts.length > 0) {
                      setConflictWarning({ type: 'vacation', conflicts, pendingData: data });
                      return;
                    }
                  } catch { /* proceed on error */ }
                  createVacationMutation.mutate(data);
                }
              }}
              className="bg-blue-600 text-white px-3 py-1 rounded-md text-sm hover:bg-blue-700"
            >{t('common.save')}</button>
            {vacError && <p className="text-red-600 text-sm mt-1">{vacError}</p>}
          </div>
        )}

        <div className="divide-y divide-gray-100">
          {vacations?.map((vac) => (
            <div key={vac.id} className="px-6 py-3 flex items-center justify-between text-sm">
              <div className="flex items-center gap-2">
                <span className="font-medium">{t('absence.vacations')}</span>
                <span className="text-gray-500">{vac.startDate.slice(0, 10)} - {vac.endDate.slice(0, 10)}</span>
                {vac.isHalfDayStart && <span className="text-xs text-orange-600">({t('absence.halfDayStart')})</span>}
                {vac.isHalfDayEnd && <span className="text-xs text-orange-600">({t('absence.halfDayEnd')})</span>}
                {vac.note && <span className="text-gray-400 text-xs">({vac.note})</span>}
              </div>
              <button onClick={() => deleteVacationMutation.mutate(vac.id)} className="text-red-400 hover:text-red-600 p-1" title={t('common.delete')}>{trashIcon}</button>
            </div>
          ))}
          {(!vacations || vacations.length === 0) && !showVacationForm && (
            <div className="px-6 py-8 text-center text-gray-500">{t('common.noData')}</div>
          )}
        </div>
      </div>

      {/* ─── Conflict Warning Dialog ─────────────────────── */}
      {conflictWarning && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-[60]">
          <div className="bg-white rounded-xl shadow-2xl p-6 w-full max-w-lg">
            <div className="flex items-center gap-3 mb-4">
              <div className="flex-shrink-0 w-10 h-10 rounded-full bg-amber-100 flex items-center justify-center">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 text-amber-600" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                </svg>
              </div>
              <h3 className="text-lg font-semibold text-gray-900">{t('conflict.title')}</h3>
            </div>
            <p className="text-sm text-gray-600 mb-3">{t('conflict.description')}</p>
            <div className="max-h-48 overflow-y-auto border border-gray-200 rounded-lg divide-y divide-gray-100">
              {conflictWarning.conflicts.map((c, i) => (
                <div key={i} className="px-3 py-2 text-sm flex items-center justify-between">
                  <div>
                    <span className="font-medium text-gray-800">{c.date}</span>
                    <span className="text-gray-500 ml-2">{c.startTime} - {c.endTime}</span>
                  </div>
                  <span className="text-xs bg-blue-50 text-blue-700 px-2 py-0.5 rounded">{c.locationName}</span>
                </div>
              ))}
            </div>
            <button
              onClick={async () => {
                const slotIds = conflictWarning.conflicts.map((c) => c.slotId);
                const pendingData = conflictWarning.pendingData;
                const type = conflictWarning.type;
                setConflictWarning(null);
                if (type === 'absence') {
                  createAbsenceMutation.mutate(pendingData);
                } else {
                  createVacationMutation.mutate(pendingData);
                }
                await Promise.all(slotIds.map((id) => schedulingApi.requestSubstitute(id).catch(() => {})));
              }}
              className="w-full px-4 py-2 text-sm text-white bg-orange-500 hover:bg-orange-600 rounded-md font-medium mt-5"
            >
              {t('conflict.proceedAndSubstitute')}
            </button>
            <div className="flex justify-end gap-2 mt-2">
              <button
                onClick={() => setConflictWarning(null)}
                className="px-4 py-2 text-sm text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-md"
              >
                {t('common.cancel')}
              </button>
              <button
                onClick={() => {
                  if (conflictWarning.type === 'absence') {
                    createAbsenceMutation.mutate(conflictWarning.pendingData);
                  } else {
                    createVacationMutation.mutate(conflictWarning.pendingData);
                  }
                  setConflictWarning(null);
                }}
                className="px-4 py-2 text-sm text-white bg-amber-600 hover:bg-amber-700 rounded-md"
              >
                {t('conflict.proceedAnyway')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
