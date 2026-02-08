import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { employeesApi, type Employee } from '../services/employees';
import { absencesApi, type Absence, type Vacation, type AbsenceType } from '../services/absences';
import { locationsApi } from '../services/locations';
import { businessesApi } from '../services/businesses';

export function EmployeesPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);
  const [editEmployee, setEditEmployee] = useState<Employee | null>(null);
  const [detailEmployee, setDetailEmployee] = useState<Employee | null>(null);
  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    maxDeployableHours: '',
    canSubstitute: false,
    locationIds: [] as string[],
  });

  const { data: employees, isLoading } = useQuery({
    queryKey: ['employees'],
    queryFn: () => employeesApi.list(),
  });

  const { data: businesses } = useQuery({
    queryKey: ['businesses'],
    queryFn: businessesApi.list,
  });

  // Fetch all locations for the location assignment dropdown
  const { data: allLocations } = useQuery({
    queryKey: ['all-locations-flat'],
    queryFn: async () => {
      if (!businesses || businesses.length === 0) return [];
      const arrays = await Promise.all(
        businesses.map((biz) => locationsApi.listByBusiness(biz.id)),
      );
      return arrays.flat().map((loc) => ({
        ...loc,
        businessName: businesses.find((b) => b.id === loc.businessId)?.name || '',
      }));
    },
    enabled: !!businesses && businesses.length > 0,
  });

  const createMutation = useMutation({
    mutationFn: (data: Parameters<typeof employeesApi.create>[0]) => employeesApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      setShowCreate(false);
      resetForm();
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Parameters<typeof employeesApi.update>[1] }) =>
      employeesApi.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      setEditEmployee(null);
      resetForm();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => employeesApi.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['employees'] }),
  });

  const assignLocationMutation = useMutation({
    mutationFn: ({ employeeId, locationId }: { employeeId: string; locationId: string }) =>
      employeesApi.assignLocation(employeeId, locationId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      if (detailEmployee) {
        employeesApi.get(detailEmployee.id).then(setDetailEmployee);
      }
    },
  });

  const removeLocationMutation = useMutation({
    mutationFn: ({ employeeId, locationId }: { employeeId: string; locationId: string }) =>
      employeesApi.removeLocation(employeeId, locationId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      if (detailEmployee) {
        employeesApi.get(detailEmployee.id).then(setDetailEmployee);
      }
    },
  });

  const resetForm = () => {
    setFormData({
      firstName: '',
      lastName: '',
      email: '',
      maxDeployableHours: '',
      canSubstitute: false,
      locationIds: [],
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (editEmployee) {
      updateMutation.mutate({
        id: editEmployee.id,
        data: {
          firstName: formData.firstName,
          lastName: formData.lastName,
          email: formData.email || null,
          maxDeployableHours: formData.maxDeployableHours
            ? parseFloat(formData.maxDeployableHours)
            : null,
          canSubstitute: formData.canSubstitute,
        },
      });
    } else {
      createMutation.mutate({
        firstName: formData.firstName,
        lastName: formData.lastName,
        email: formData.email || undefined,
        maxDeployableHours: formData.maxDeployableHours
          ? parseFloat(formData.maxDeployableHours)
          : undefined,
        canSubstitute: formData.canSubstitute,
        locationIds: formData.locationIds.length > 0 ? formData.locationIds : undefined,
      });
    }
  };

  const handleEdit = (emp: Employee) => {
    setEditEmployee(emp);
    setDetailEmployee(null);
    setFormData({
      firstName: emp.firstName,
      lastName: emp.lastName,
      email: emp.email || '',
      maxDeployableHours: emp.maxDeployableHours?.toString() || '',
      canSubstitute: emp.canSubstitute,
      locationIds: emp.locationAssignments.map((a) => a.location.id),
    });
  };

  const handleDetail = (emp: Employee) => {
    setDetailEmployee(emp);
    setEditEmployee(null);
    setShowCreate(false);
    // Fetch full detail with availabilities
    employeesApi.get(emp.id).then(setDetailEmployee);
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
        <h1 className="text-2xl font-bold text-gray-900">{t('nav.employees')}</h1>
        <button
          onClick={() => { setShowCreate(true); setEditEmployee(null); setDetailEmployee(null); resetForm(); }}
          className="bg-blue-600 text-white px-4 py-2 rounded-md text-sm font-medium hover:bg-blue-700"
        >
          {t('common.create')}
        </button>
      </div>

      {/* Create/Edit form */}
      {(showCreate || editEmployee) && (
        <div className="bg-white rounded-lg shadow p-6 mb-6">
          <h2 className="text-lg font-semibold mb-4">
            {editEmployee ? t('common.edit') : t('common.create')} {t('nav.employees')}
          </h2>
          <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                {t('employee.firstName')}
              </label>
              <input
                type="text"
                value={formData.firstName}
                onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
                required
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                {t('employee.lastName')}
              </label>
              <input
                type="text"
                value={formData.lastName}
                onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
                required
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                {t('auth.email')}
              </label>
              <input
                type="email"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                placeholder={t('employee.optional')}
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                {t('employee.maxHours')}
              </label>
              <input
                type="number"
                step="0.5"
                value={formData.maxDeployableHours}
                onChange={(e) => setFormData({ ...formData, maxDeployableHours: e.target.value })}
                placeholder={t('employee.optional')}
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>

            <div className="flex items-center">
              <input
                type="checkbox"
                id="canSubstitute"
                checked={formData.canSubstitute}
                onChange={(e) => setFormData({ ...formData, canSubstitute: e.target.checked })}
                className="h-4 w-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
              />
              <label htmlFor="canSubstitute" className="ml-2 text-sm font-medium text-gray-700">
                {t('employee.canSubstitute')}
              </label>
            </div>

            {/* Location assignment */}
            {allLocations && allLocations.length > 0 && (
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  {t('employee.assignLocations')}
                </label>
                <div className="flex flex-wrap gap-2">
                  {allLocations.map((loc) => (
                    <button
                      key={loc.id}
                      type="button"
                      onClick={() => {
                        if (editEmployee) {
                          // In edit mode, immediately assign/remove via API
                          if (formData.locationIds.includes(loc.id)) {
                            removeLocationMutation.mutate(
                              { employeeId: editEmployee.id, locationId: loc.id },
                              { onSuccess: () => toggleLocationId(loc.id) },
                            );
                          } else {
                            assignLocationMutation.mutate(
                              { employeeId: editEmployee.id, locationId: loc.id },
                              { onSuccess: () => toggleLocationId(loc.id) },
                            );
                          }
                        } else {
                          toggleLocationId(loc.id);
                        }
                      }}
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
              <button
                type="button"
                onClick={() => { setShowCreate(false); setEditEmployee(null); resetForm(); }}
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

      {/* Employee detail panel */}
      {detailEmployee && (
        <EmployeeDetailPanel
          employee={detailEmployee}
          allLocations={allLocations || []}
          onClose={() => setDetailEmployee(null)}
          onAssignLocation={(locationId) =>
            assignLocationMutation.mutate({ employeeId: detailEmployee.id, locationId })
          }
          onRemoveLocation={(locationId) =>
            removeLocationMutation.mutate({ employeeId: detailEmployee.id, locationId })
          }
          onRefresh={() => employeesApi.get(detailEmployee.id).then(setDetailEmployee)}
        />
      )}

      {/* Employee list */}
      <div className="bg-white rounded-lg shadow overflow-hidden">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                {t('employee.name')}
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                {t('auth.email')}
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                {t('nav.locations')}
              </th>
              <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase">
                {t('employee.canSubstitute')}
              </th>
              <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">
                {t('common.actions')}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {employees?.map((emp) => (
              <tr key={emp.id} className="hover:bg-gray-50">
                <td className="px-6 py-4 text-sm font-medium text-gray-900">
                  <button
                    onClick={() => handleDetail(emp)}
                    className="text-blue-600 hover:text-blue-800 hover:underline"
                  >
                    {emp.lastName}, {emp.firstName}
                  </button>
                </td>
                <td className="px-6 py-4 text-sm text-gray-500">
                  {emp.email || '-'}
                </td>
                <td className="px-6 py-4 text-sm text-gray-500">
                  <div className="flex flex-wrap gap-1">
                    {emp.locationAssignments.map((a) => (
                      <span
                        key={a.id}
                        className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-50 text-blue-700"
                      >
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
                <td className="px-6 py-4 text-right space-x-2">
                  <button
                    onClick={() => handleDetail(emp)}
                    className="text-green-600 hover:text-green-800 text-sm"
                  >
                    {t('employee.details')}
                  </button>
                  <button
                    onClick={() => handleEdit(emp)}
                    className="text-blue-600 hover:text-blue-800 text-sm"
                  >
                    {t('common.edit')}
                  </button>
                  <button
                    onClick={() => { if (confirm('Delete?')) deleteMutation.mutate(emp.id); }}
                    className="text-red-600 hover:text-red-800 text-sm"
                  >
                    {t('common.delete')}
                  </button>
                </td>
              </tr>
            ))}
            {employees?.length === 0 && (
              <tr>
                <td colSpan={5} className="px-6 py-8 text-center text-gray-500">
                  {t('common.noData')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ─── Employee Detail Panel ──────────────────────────────────────

function EmployeeDetailPanel({
  employee,
  allLocations,
  onClose,
  onAssignLocation,
  onRemoveLocation,
  onRefresh,
}: {
  employee: Employee;
  allLocations: Array<{ id: string; name: string; businessName: string }>;
  onClose: () => void;
  onAssignLocation: (locationId: string) => void;
  onRemoveLocation: (locationId: string) => void;
  onRefresh: () => void;
}) {
  const { t } = useTranslation();
  const [assignLocationId, setAssignLocationId] = useState('');
  const queryClient = useQueryClient();

  const [avForm, setAvForm] = useState({ dayOfWeek: '1', startTime: '08:00', endTime: '17:00' });
  const [avError, setAvError] = useState('');

  const addAvailabilityMutation = useMutation({
    mutationFn: (data: { dayOfWeek: number; startTime: string; endTime: string }) =>
      employeesApi.addAvailability(employee.id, data),
    onSuccess: () => {
      setAvError('');
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      onRefresh();
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message || err?.message || t('common.error');
      setAvError(msg);
    },
  });

  const removeAvailabilityMutation = useMutation({
    mutationFn: (availabilityId: string) => employeesApi.removeAvailability(availabilityId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['employees'] });
      onRefresh();
    },
  });

  const assignedLocationIds = employee.locationAssignments.map((a) => a.location.id);
  const availableLocations = allLocations.filter((loc) => !assignedLocationIds.includes(loc.id));

  const dayNames = [
    t('employee.sunday'),
    t('employee.monday'),
    t('employee.tuesday'),
    t('employee.wednesday'),
    t('employee.thursday'),
    t('employee.friday'),
    t('employee.saturday'),
  ];

  return (
    <div className="bg-white rounded-lg shadow p-6 mb-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold">
          {employee.firstName} {employee.lastName}
        </h2>
        <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-lg">
          &times;
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Info */}
        <div>
          <h3 className="text-sm font-semibold text-gray-700 mb-2">{t('employee.details')}</h3>
          <dl className="space-y-1 text-sm">
            <div className="flex">
              <dt className="w-36 text-gray-500">{t('auth.email')}:</dt>
              <dd>{employee.email || '-'}</dd>
            </div>
            <div className="flex">
              <dt className="w-36 text-gray-500">{t('employee.maxHours')}:</dt>
              <dd>{employee.maxDeployableHours ?? '-'}</dd>
            </div>
            <div className="flex">
              <dt className="w-36 text-gray-500">{t('employee.canSubstitute')}:</dt>
              <dd>{employee.canSubstitute ? t('common.yes') : t('common.no')}</dd>
            </div>
            <div className="flex">
              <dt className="w-36 text-gray-500">{t('employee.linkedUser')}:</dt>
              <dd>
                {employee.user
                  ? `${employee.user.firstName} ${employee.user.lastName} (${employee.user.email})`
                  : '-'}
              </dd>
            </div>
          </dl>
        </div>

        {/* Location Assignments */}
        <div>
          <h3 className="text-sm font-semibold text-gray-700 mb-2">{t('employee.assignedLocations')}</h3>
          <div className="space-y-1 mb-3">
            {employee.locationAssignments.map((a) => (
              <div key={a.id} className="flex items-center justify-between text-sm bg-gray-50 px-3 py-1.5 rounded">
                <span>{a.location.business.name} / {a.location.name}</span>
                <button
                  onClick={() => onRemoveLocation(a.location.id)}
                  className="text-red-500 hover:text-red-700 text-xs"
                >
                  {t('common.delete')}
                </button>
              </div>
            ))}
            {employee.locationAssignments.length === 0 && (
              <p className="text-sm text-gray-400">{t('common.noData')}</p>
            )}
          </div>
          {availableLocations.length > 0 && (
            <div className="flex gap-2">
              <select
                value={assignLocationId}
                onChange={(e) => setAssignLocationId(e.target.value)}
                className="flex-1 rounded-md border border-gray-300 px-2 py-1 text-sm"
              >
                <option value="">--</option>
                {availableLocations.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.businessName} / {loc.name}
                  </option>
                ))}
              </select>
              <button
                onClick={() => {
                  if (assignLocationId) {
                    onAssignLocation(assignLocationId);
                    setAssignLocationId('');
                  }
                }}
                disabled={!assignLocationId}
                className="bg-blue-600 text-white px-3 py-1 rounded-md text-sm hover:bg-blue-700 disabled:opacity-50"
              >
                {t('employee.assign')}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Availability Intervals */}
      <div className="mt-6">
        <h3 className="text-sm font-semibold text-gray-700 mb-2">{t('employee.availability')}</h3>
        <div className="space-y-1 mb-3">
          {employee.availabilities?.map((av) => (
            <div key={av.id} className="flex items-center justify-between text-sm bg-gray-50 px-3 py-1.5 rounded">
              <span>
                {dayNames[av.dayOfWeek]} {av.startTime} - {av.endTime}
              </span>
              <button
                onClick={() => removeAvailabilityMutation.mutate(av.id)}
                className="text-red-500 hover:text-red-700 text-xs"
              >
                {t('common.delete')}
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
            <select
              value={avForm.dayOfWeek}
              onChange={(e) => setAvForm({ ...avForm, dayOfWeek: e.target.value })}
              className="rounded-md border border-gray-300 px-2 py-1 text-sm"
            >
              {dayNames.map((name, i) => (
                <option key={i} value={i}>{name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-0.5">{t('employee.start')}</label>
            <input
              type="time"
              value={avForm.startTime}
              onChange={(e) => setAvForm({ ...avForm, startTime: e.target.value })}
              className="rounded-md border border-gray-300 px-2 py-1 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-0.5">{t('employee.end')}</label>
            <input
              type="time"
              value={avForm.endTime}
              onChange={(e) => setAvForm({ ...avForm, endTime: e.target.value })}
              className="rounded-md border border-gray-300 px-2 py-1 text-sm"
            />
          </div>
          <button
            onClick={() =>
              addAvailabilityMutation.mutate({
                dayOfWeek: parseInt(avForm.dayOfWeek, 10),
                startTime: avForm.startTime,
                endTime: avForm.endTime,
              })
            }
            className="bg-blue-600 text-white px-3 py-1 rounded-md text-sm hover:bg-blue-700"
          >
            {t('employee.addAvailability')}
          </button>
        </div>
        {avError && (
          <p className="text-red-600 text-sm mt-1">{avError}</p>
        )}
      </div>

      {/* Absences & Vacations */}
      <EmployeeAbsenceSection employeeId={employee.id} />
    </div>
  );
}

// ─── Absence/Vacation Sub-section ─────────────────────────────

function EmployeeAbsenceSection({ employeeId }: { employeeId: string }) {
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

  const [showAbsenceForm, setShowAbsenceForm] = useState(false);
  const [absForm, setAbsForm] = useState({
    absenceTypeId: '',
    startDate: '',
    endDate: '',
    startTime: '',
    endTime: '',
    isHalfDay: false,
    note: '',
  });

  const [showVacationForm, setShowVacationForm] = useState(false);
  const [vacForm, setVacForm] = useState({
    startDate: '',
    endDate: '',
    isHalfDayStart: false,
    isHalfDayEnd: false,
    note: '',
  });

  const [absError, setAbsError] = useState('');
  const [vacError, setVacError] = useState('');

  // We need absence types — use the first assigned location's types as a starting point
  const { data: absenceTypes } = useQuery({
    queryKey: ['absence-types', employeeId],
    queryFn: async () => {
      // Get employee detail to find their locations
      const emp = await employeesApi.get(employeeId);
      if (!emp.locationAssignments.length) return [];
      const typesArrays = await Promise.all(
        emp.locationAssignments.map((a) => absencesApi.getTypes(a.location.id)),
      );
      // Deduplicate by name
      const seen = new Set<string>();
      const result: AbsenceType[] = [];
      for (const types of typesArrays) {
        for (const type of types) {
          if (!seen.has(type.id)) {
            seen.add(type.id);
            result.push(type);
          }
        }
      }
      return result;
    },
  });

  const createAbsenceMutation = useMutation({
    mutationFn: (data: Parameters<typeof absencesApi.create>[0]) => absencesApi.create(data),
    onSuccess: () => {
      setAbsError('');
      queryClient.invalidateQueries({ queryKey: ['absences', employeeId] });
      setShowAbsenceForm(false);
      setAbsForm({ absenceTypeId: '', startDate: '', endDate: '', startTime: '', endTime: '', isHalfDay: false, note: '' });
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message || err?.message || t('common.error');
      setAbsError(msg);
    },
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
    onError: (err: any) => {
      const msg = err?.response?.data?.message || err?.message || t('common.error');
      setVacError(msg);
    },
  });

  const deleteVacationMutation = useMutation({
    mutationFn: (id: string) => absencesApi.deleteVacation(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['vacations', employeeId] }),
  });

  return (
    <>
      {/* Absences */}
      <div className="mt-6">
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-sm font-semibold text-gray-700">{t('absence.absences')}</h3>
          <button
            onClick={() => setShowAbsenceForm(!showAbsenceForm)}
            className="text-blue-600 hover:text-blue-800 text-xs"
          >
            {showAbsenceForm ? t('common.cancel') : t('absence.addAbsence')}
          </button>
        </div>

        {showAbsenceForm && (
          <div className="bg-gray-50 rounded p-3 mb-3 space-y-2">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
              <div>
                <label className="block text-xs text-gray-500 mb-0.5">{t('absence.type')}</label>
                <select
                  value={absForm.absenceTypeId}
                  onChange={(e) => setAbsForm({ ...absForm, absenceTypeId: e.target.value })}
                  className="w-full rounded-md border border-gray-300 px-2 py-1 text-sm"
                >
                  <option value="">--</option>
                  {absenceTypes?.map((type) => (
                    <option key={type.id} value={type.id}>{type.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-0.5">{t('absence.startDate')}</label>
                <input
                  type="date"
                  value={absForm.startDate}
                  onChange={(e) => setAbsForm({ ...absForm, startDate: e.target.value })}
                  className="w-full rounded-md border border-gray-300 px-2 py-1 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-0.5">{t('absence.endDate')}</label>
                <input
                  type="date"
                  value={absForm.endDate}
                  onChange={(e) => setAbsForm({ ...absForm, endDate: e.target.value })}
                  className="w-full rounded-md border border-gray-300 px-2 py-1 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-0.5">{t('absence.note')}</label>
                <input
                  type="text"
                  value={absForm.note}
                  onChange={(e) => setAbsForm({ ...absForm, note: e.target.value })}
                  className="w-full rounded-md border border-gray-300 px-2 py-1 text-sm"
                />
              </div>
            </div>
            <div className="flex gap-2 items-center">
              <input
                type="time"
                value={absForm.startTime}
                onChange={(e) => setAbsForm({ ...absForm, startTime: e.target.value })}
                placeholder={t('absence.startTime')}
                className="rounded-md border border-gray-300 px-2 py-1 text-sm"
              />
              <span className="text-gray-400">-</span>
              <input
                type="time"
                value={absForm.endTime}
                onChange={(e) => setAbsForm({ ...absForm, endTime: e.target.value })}
                placeholder={t('absence.endTime')}
                className="rounded-md border border-gray-300 px-2 py-1 text-sm"
              />
              <label className="flex items-center text-sm text-gray-600 gap-1">
                <input
                  type="checkbox"
                  checked={absForm.isHalfDay}
                  onChange={(e) => setAbsForm({ ...absForm, isHalfDay: e.target.checked })}
                  className="h-3 w-3"
                />
                {t('absence.halfDay')}
              </label>
              <button
                onClick={() => {
                  if (absForm.absenceTypeId && absForm.startDate && absForm.endDate) {
                    createAbsenceMutation.mutate({
                      employeeId,
                      absenceTypeId: absForm.absenceTypeId,
                      startDate: absForm.startDate,
                      endDate: absForm.endDate,
                      startTime: absForm.startTime || undefined,
                      endTime: absForm.endTime || undefined,
                      isHalfDay: absForm.isHalfDay,
                      note: absForm.note || undefined,
                    });
                  }
                }}
                className="bg-blue-600 text-white px-3 py-1 rounded-md text-sm hover:bg-blue-700"
              >
                {t('common.save')}
              </button>
            </div>
            {absError && <p className="text-red-600 text-sm mt-1">{absError}</p>}
            {(!absenceTypes || absenceTypes.length === 0) && (
              <p className="text-amber-600 text-sm mt-1">{t('absence.noTypesConfigured')}</p>
            )}
          </div>
        )}

        <div className="space-y-1">
          {absences?.map((abs) => (
            <div key={abs.id} className="flex items-center justify-between text-sm bg-gray-50 px-3 py-1.5 rounded">
              <div className="flex items-center gap-2">
                <span
                  className="w-3 h-3 rounded-full inline-block"
                  style={{ backgroundColor: abs.absenceType?.color || '#6B7280' }}
                />
                <span className="font-medium">{abs.absenceType?.name}</span>
                <span className="text-gray-500">
                  {abs.startDate.slice(0, 10)} - {abs.endDate.slice(0, 10)}
                </span>
                {abs.note && <span className="text-gray-400 text-xs">({abs.note})</span>}
              </div>
              <button
                onClick={() => deleteAbsenceMutation.mutate(abs.id)}
                className="text-red-500 hover:text-red-700 text-xs"
              >
                {t('common.delete')}
              </button>
            </div>
          ))}
          {(!absences || absences.length === 0) && !showAbsenceForm && (
            <p className="text-sm text-gray-400">{t('common.noData')}</p>
          )}
        </div>
      </div>

      {/* Vacations */}
      <div className="mt-6">
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-sm font-semibold text-gray-700">{t('absence.vacations')}</h3>
          <button
            onClick={() => setShowVacationForm(!showVacationForm)}
            className="text-blue-600 hover:text-blue-800 text-xs"
          >
            {showVacationForm ? t('common.cancel') : t('absence.addVacation')}
          </button>
        </div>

        {showVacationForm && (
          <div className="bg-gray-50 rounded p-3 mb-3">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-2">
              <div>
                <label className="block text-xs text-gray-500 mb-0.5">{t('absence.startDate')}</label>
                <input
                  type="date"
                  value={vacForm.startDate}
                  onChange={(e) => setVacForm({ ...vacForm, startDate: e.target.value })}
                  className="w-full rounded-md border border-gray-300 px-2 py-1 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-0.5">{t('absence.endDate')}</label>
                <input
                  type="date"
                  value={vacForm.endDate}
                  onChange={(e) => setVacForm({ ...vacForm, endDate: e.target.value })}
                  className="w-full rounded-md border border-gray-300 px-2 py-1 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-0.5">{t('absence.note')}</label>
                <input
                  type="text"
                  value={vacForm.note}
                  onChange={(e) => setVacForm({ ...vacForm, note: e.target.value })}
                  className="w-full rounded-md border border-gray-300 px-2 py-1 text-sm"
                />
              </div>
              <div className="flex flex-col justify-end gap-1">
                <label className="flex items-center text-xs text-gray-600 gap-1">
                  <input
                    type="checkbox"
                    checked={vacForm.isHalfDayStart}
                    onChange={(e) => setVacForm({ ...vacForm, isHalfDayStart: e.target.checked })}
                    className="h-3 w-3"
                  />
                  {t('absence.halfDayStart')}
                </label>
                <label className="flex items-center text-xs text-gray-600 gap-1">
                  <input
                    type="checkbox"
                    checked={vacForm.isHalfDayEnd}
                    onChange={(e) => setVacForm({ ...vacForm, isHalfDayEnd: e.target.checked })}
                    className="h-3 w-3"
                  />
                  {t('absence.halfDayEnd')}
                </label>
              </div>
            </div>
            <button
              onClick={() => {
                if (vacForm.startDate && vacForm.endDate) {
                  createVacationMutation.mutate({
                    employeeId,
                    startDate: vacForm.startDate,
                    endDate: vacForm.endDate,
                    isHalfDayStart: vacForm.isHalfDayStart,
                    isHalfDayEnd: vacForm.isHalfDayEnd,
                    note: vacForm.note || undefined,
                  });
                }
              }}
              className="bg-blue-600 text-white px-3 py-1 rounded-md text-sm hover:bg-blue-700"
            >
              {t('common.save')}
            </button>
            {vacError && <p className="text-red-600 text-sm mt-1">{vacError}</p>}
          </div>
        )}

        <div className="space-y-1">
          {vacations?.map((vac) => (
            <div key={vac.id} className="flex items-center justify-between text-sm bg-gray-50 px-3 py-1.5 rounded">
              <div className="flex items-center gap-2">
                <span className="font-medium">{t('absence.vacations')}</span>
                <span className="text-gray-500">
                  {vac.startDate.slice(0, 10)} - {vac.endDate.slice(0, 10)}
                </span>
                {vac.isHalfDayStart && <span className="text-xs text-orange-600">({t('absence.halfDayStart')})</span>}
                {vac.isHalfDayEnd && <span className="text-xs text-orange-600">({t('absence.halfDayEnd')})</span>}
                {vac.note && <span className="text-gray-400 text-xs">({vac.note})</span>}
              </div>
              <button
                onClick={() => deleteVacationMutation.mutate(vac.id)}
                className="text-red-500 hover:text-red-700 text-xs"
              >
                {t('common.delete')}
              </button>
            </div>
          ))}
          {(!vacations || vacations.length === 0) && !showVacationForm && (
            <p className="text-sm text-gray-400">{t('common.noData')}</p>
          )}
        </div>
      </div>
    </>
  );
}
