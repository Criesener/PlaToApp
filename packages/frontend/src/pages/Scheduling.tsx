import { useState, useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { schedulingApi, type WeekPlanSlot, type ConflictInfo } from '../services/scheduling';
import { locationsApi } from '../services/locations';
import { businessesApi } from '../services/businesses';
import { absencesApi, type Absence, type Vacation } from '../services/absences';
import api from '../services/api';

const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const DAY_LABELS_SHORT: Record<number, string> = { 0: 'So', 1: 'Mo', 2: 'Di', 3: 'Mi', 4: 'Do', 5: 'Fr', 6: 'Sa' };

interface SidebarEmployee {
  id: string;
  firstName: string;
  lastName: string;
  maxDeployableHours: number | null;
  availabilities: Array<{ dayOfWeek: number; startTime: string; endTime: string }>;
}

const STATUS_COLORS: Record<string, string> = {
  UNASSIGNED: 'bg-gray-100 border-gray-300 text-gray-500',
  ASSIGNED: 'bg-green-50 border-green-300 text-green-800',
  AUTO_SUGGESTED: 'bg-blue-50 border-blue-300 text-blue-800',
  SELF_SUGGESTED: 'bg-yellow-50 border-yellow-300 text-yellow-800',
  CONFLICT: 'bg-red-50 border-red-300 text-red-800',
};

export function SchedulingPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [selectedLocationId, setSelectedLocationId] = useState<string>('');
  const [selectedPlanId, setSelectedPlanId] = useState<string>('');
  const [newWeekDate, setNewWeekDate] = useState('');
  const [conflicts, setConflicts] = useState<ConflictInfo[]>([]);
  const [dragEmployee, setDragEmployee] = useState<{ id: string; name: string } | null>(null);
  const [hoveredEmployeeId, setHoveredEmployeeId] = useState<string | null>(null);

  // Fetch businesses and locations
  const { data: businesses } = useQuery({
    queryKey: ['businesses'],
    queryFn: businessesApi.list,
  });

  const { data: allLocations } = useQuery({
    queryKey: ['all-locations'],
    queryFn: async () => {
      if (!businesses || businesses.length === 0) return [];
      const results = await Promise.all(businesses.map((b) => locationsApi.listByBusiness(b.id)));
      return results.flat();
    },
    enabled: !!businesses && businesses.length > 0,
  });

  // Fetch week plans for selected location
  const { data: weekPlans } = useQuery({
    queryKey: ['week-plans', selectedLocationId],
    queryFn: () => schedulingApi.listByLocation(selectedLocationId),
    enabled: !!selectedLocationId,
  });

  // Fetch selected week plan detail
  const { data: plan, isLoading: planLoading } = useQuery({
    queryKey: ['week-plan', selectedPlanId],
    queryFn: () => schedulingApi.get(selectedPlanId),
    enabled: !!selectedPlanId,
  });

  // Fetch location employees for sidebar (includes availabilities)
  const { data: locationEmployees } = useQuery({
    queryKey: ['location-employees', selectedLocationId],
    queryFn: async () => {
      const response = await api.get(`/employees?locationId=${selectedLocationId}`);
      return response.data as SidebarEmployee[];
    },
    enabled: !!selectedLocationId,
  });

  // Fetch absences and vacations for all employees at this location
  const { data: locationAbsences } = useQuery({
    queryKey: ['location-absences', selectedLocationId],
    queryFn: () => absencesApi.listByLocation(selectedLocationId),
    enabled: !!selectedLocationId,
  });

  const { data: locationVacations } = useQuery({
    queryKey: ['location-vacations', selectedLocationId],
    queryFn: async () => {
      if (!locationEmployees) return [];
      const results = await Promise.all(
        locationEmployees.map((emp) => absencesApi.listVacationsByEmployee(emp.id)),
      );
      return results.flat();
    },
    enabled: !!selectedLocationId && !!locationEmployees && locationEmployees.length > 0,
  });

  // Group absences and vacations by employee
  const absencesByEmployee = (locationAbsences || []).reduce((acc, abs) => {
    if (!acc[abs.employeeId]) acc[abs.employeeId] = [];
    acc[abs.employeeId].push(abs);
    return acc;
  }, {} as Record<string, Absence[]>);

  const vacationsByEmployee = (locationVacations || []).reduce((acc, vac) => {
    if (!acc[vac.employeeId]) acc[vac.employeeId] = [];
    acc[vac.employeeId].push(vac);
    return acc;
  }, {} as Record<string, Vacation[]>);

  // Mutations
  const createPlanMutation = useMutation({
    mutationFn: (data: { locationId: string; weekStartDate: string }) =>
      schedulingApi.create(data),
    onSuccess: (plan) => {
      queryClient.invalidateQueries({ queryKey: ['week-plans', selectedLocationId] });
      setSelectedPlanId(plan.id);
      setNewWeekDate('');
    },
  });

  const updatePlanMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: { isReleased?: boolean; isPubliclyShared?: boolean } }) =>
      schedulingApi.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['week-plan', selectedPlanId] });
      queryClient.invalidateQueries({ queryKey: ['week-plans', selectedLocationId] });
    },
  });

  const deletePlanMutation = useMutation({
    mutationFn: (id: string) => schedulingApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['week-plans', selectedLocationId] });
      setSelectedPlanId('');
    },
  });

  const assignSlotMutation = useMutation({
    mutationFn: ({ slotId, employeeId }: { slotId: string; employeeId: string | null }) =>
      schedulingApi.assignSlot(slotId, employeeId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['week-plan', selectedPlanId] });
    },
  });

  const autoAssignMutation = useMutation({
    mutationFn: (weekPlanId: string) => schedulingApi.autoAssign(weekPlanId),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['week-plan', selectedPlanId] });
      alert(`${t('schedule.autoAssignResult')}: ${result.assigned} ${t('schedule.assigned')}, ${result.unassigned} ${t('schedule.unassigned')}`);
    },
  });

  const conflictMutation = useMutation({
    mutationFn: (weekPlanId: string) => schedulingApi.detectConflicts(weekPlanId),
    onSuccess: (data) => {
      setConflicts(data);
      queryClient.invalidateQueries({ queryKey: ['week-plan', selectedPlanId] });
    },
  });

  const suggestMutation = useMutation({
    mutationFn: (slotId: string) => schedulingApi.suggestSelf(slotId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['week-plan', selectedPlanId] });
    },
  });

  const approveMutation = useMutation({
    mutationFn: ({ id, approved }: { id: string; approved: boolean }) =>
      schedulingApi.approveSuggestion(id, approved),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['week-plan', selectedPlanId] });
    },
  });

  // Drag-and-drop handlers
  const handleDragStart = useCallback((employee: { id: string; firstName: string; lastName: string }) => {
    setDragEmployee({ id: employee.id, name: `${employee.firstName} ${employee.lastName}` });
  }, []);

  const handleDrop = useCallback(
    (slotId: string) => {
      if (dragEmployee) {
        assignSlotMutation.mutate({ slotId, employeeId: dragEmployee.id });
        setDragEmployee(null);
      }
    },
    [dragEmployee, assignSlotMutation],
  );

  // Group slots by date
  const slotsByDate = plan?.slots.reduce((acc, slot) => {
    const date = slot.date.split('T')[0];
    if (!acc[date]) acc[date] = [];
    acc[date].push(slot);
    return acc;
  }, {} as Record<string, WeekPlanSlot[]>) || {};

  // Calculate employee hours for sidebar
  const employeeHours = plan?.slots.reduce((acc, slot) => {
    if (slot.assignedEmployeeId) {
      const [sh, sm] = slot.startTime.split(':').map(Number);
      const [eh, em] = slot.endTime.split(':').map(Number);
      const hours = (eh * 60 + em - (sh * 60 + sm)) / 60;
      acc[slot.assignedEmployeeId] = (acc[slot.assignedEmployeeId] || 0) + hours;
    }
    return acc;
  }, {} as Record<string, number>) || {};

  const conflictMap = conflicts.reduce((acc, c) => {
    if (!acc[c.slotId]) acc[c.slotId] = [];
    acc[c.slotId].push(c);
    return acc;
  }, {} as Record<string, ConflictInfo[]>);

  const formatDate = (dateStr: string) => {
    const d = new Date(dateStr);
    return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  };

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-6">{t('nav.scheduling')}</h1>

      {/* Location & Week selector */}
      <div className="bg-white rounded-lg shadow p-4 mb-6 flex flex-wrap gap-4 items-end">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">{t('nav.locations')}</label>
          <select
            value={selectedLocationId}
            onChange={(e) => {
              setSelectedLocationId(e.target.value);
              setSelectedPlanId('');
              setConflicts([]);
            }}
            className="rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
          >
            <option value="">--</option>
            {allLocations?.map((loc) => (
              <option key={loc.id} value={loc.id}>{loc.name}</option>
            ))}
          </select>
        </div>

        {selectedLocationId && (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">{t('schedule.weekPlan')}</label>
            <select
              value={selectedPlanId}
              onChange={(e) => {
                setSelectedPlanId(e.target.value);
                setConflicts([]);
              }}
              className="rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            >
              <option value="">--</option>
              {weekPlans?.map((wp) => (
                <option key={wp.id} value={wp.id}>
                  {formatDate(wp.weekStartDate)} {wp.isReleased ? '(Released)' : '(Draft)'}
                </option>
              ))}
            </select>
          </div>
        )}

        {selectedLocationId && (
          <div className="flex gap-2 items-end">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">{t('schedule.newWeek')}</label>
              <input
                type="date"
                value={newWeekDate}
                onChange={(e) => setNewWeekDate(e.target.value)}
                className="rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
            <button
              onClick={() => {
                if (newWeekDate && selectedLocationId) {
                  createPlanMutation.mutate({ locationId: selectedLocationId, weekStartDate: newWeekDate });
                }
              }}
              disabled={!newWeekDate || createPlanMutation.isPending}
              className="bg-blue-600 text-white px-4 py-2 rounded-md text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
            >
              {t('schedule.createPlan')}
            </button>
          </div>
        )}
      </div>

      {/* Week Plan Detail */}
      {plan && (
        <div className="flex gap-6">
          {/* Main Schedule Grid */}
          <div className="flex-1">
            {/* Toolbar */}
            <div className="bg-white rounded-lg shadow p-4 mb-4 flex flex-wrap gap-2 items-center justify-between">
              <div className="flex gap-2 items-center">
                <span className="text-sm font-medium text-gray-700">
                  {plan.location.name} — {formatDate(plan.weekStartDate)}
                </span>
                {plan.isReleased && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-green-100 text-green-800">
                    {t('schedule.released')}
                  </span>
                )}
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => autoAssignMutation.mutate(plan.id)}
                  disabled={autoAssignMutation.isPending}
                  className="bg-indigo-600 text-white px-3 py-1.5 rounded text-sm font-medium hover:bg-indigo-700 disabled:opacity-50"
                >
                  {autoAssignMutation.isPending ? '...' : t('schedule.autoAssign')}
                </button>
                <button
                  onClick={() => conflictMutation.mutate(plan.id)}
                  disabled={conflictMutation.isPending}
                  className="bg-orange-500 text-white px-3 py-1.5 rounded text-sm font-medium hover:bg-orange-600 disabled:opacity-50"
                >
                  {t('schedule.checkConflicts')}
                </button>
                <button
                  onClick={() =>
                    updatePlanMutation.mutate({
                      id: plan.id,
                      data: { isReleased: !plan.isReleased },
                    })
                  }
                  className={`px-3 py-1.5 rounded text-sm font-medium ${
                    plan.isReleased
                      ? 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                      : 'bg-green-600 text-white hover:bg-green-700'
                  }`}
                >
                  {plan.isReleased ? t('schedule.unrelease') : t('schedule.release')}
                </button>
                <button
                  onClick={() => {
                    if (confirm(t('schedule.deleteConfirm'))) deletePlanMutation.mutate(plan.id);
                  }}
                  className="bg-red-600 text-white px-3 py-1.5 rounded text-sm font-medium hover:bg-red-700"
                >
                  {t('common.delete')}
                </button>
              </div>
            </div>

            {/* Conflict summary */}
            {conflicts.length > 0 && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-3 mb-4">
                <h3 className="text-sm font-semibold text-red-800 mb-2">
                  {conflicts.length} {t('schedule.conflictsFound')}
                </h3>
                <ul className="text-xs text-red-700 space-y-1 max-h-32 overflow-y-auto">
                  {conflicts.map((c, i) => (
                    <li key={i}>
                      {c.date} {c.startTime}-{c.endTime}: {c.detail}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Day columns */}
            <div className="space-y-4">
              {Object.entries(slotsByDate)
                .sort(([a], [b]) => a.localeCompare(b))
                .map(([date, slots]) => (
                  <div key={date} className="bg-white rounded-lg shadow overflow-hidden">
                    <div className="bg-gray-50 px-4 py-2 border-b border-gray-200">
                      <h3 className="text-sm font-semibold text-gray-700">{formatDate(date)}</h3>
                    </div>
                    <div className="p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2">
                      {slots.map((slot) => (
                        <div
                          key={slot.id}
                          className={`border rounded-md p-2 text-xs transition-all duration-150 ${STATUS_COLORS[slot.status]} ${
                            !slot.assignedEmployeeId ? 'border-dashed' : ''
                          } ${
                            hoveredEmployeeId && slot.assignedEmployeeId === hoveredEmployeeId
                              ? 'ring-2 ring-indigo-500 shadow-md scale-[1.02]'
                              : ''
                          } ${
                            hoveredEmployeeId && slot.assignedEmployeeId && slot.assignedEmployeeId !== hoveredEmployeeId
                              ? 'opacity-40'
                              : ''
                          }`}
                          onDragOver={(e) => {
                            e.preventDefault();
                            e.currentTarget.classList.add('ring-2', 'ring-blue-400');
                          }}
                          onDragLeave={(e) => {
                            e.currentTarget.classList.remove('ring-2', 'ring-blue-400');
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            e.currentTarget.classList.remove('ring-2', 'ring-blue-400');
                            handleDrop(slot.id);
                          }}
                        >
                          <div className="flex justify-between items-start mb-1">
                            <span className="font-medium">{slot.startTime} - {slot.endTime}</span>
                            <span className="text-[10px] uppercase font-semibold opacity-75">
                              {slot.status.replace('_', ' ')}
                            </span>
                          </div>

                          {slot.assignedEmployee ? (
                            <div
                              className="flex items-center justify-between"
                              onMouseEnter={() => setHoveredEmployeeId(slot.assignedEmployeeId)}
                              onMouseLeave={() => setHoveredEmployeeId(null)}
                            >
                              <span className="cursor-default">{slot.assignedEmployee.firstName} {slot.assignedEmployee.lastName}</span>
                              <button
                                onClick={() => assignSlotMutation.mutate({ slotId: slot.id, employeeId: null })}
                                className="text-red-500 hover:text-red-700 ml-1"
                                title={t('schedule.unassign')}
                              >
                                x
                              </button>
                            </div>
                          ) : (
                            <div className="text-gray-400 italic">{t('schedule.unassignedSlot')}</div>
                          )}

                          {/* Conflict indicator */}
                          {conflictMap[slot.id] && (
                            <div
                              className="mt-1 text-[10px] text-red-600 font-medium cursor-help"
                              title={conflictMap[slot.id].map((c) => c.detail).join('\n')}
                            >
                              {t('schedule.conflict')}
                            </div>
                          )}

                          {/* Suggestions */}
                          {slot.suggestions.length > 0 && (
                            <div className="mt-1 border-t border-gray-200 pt-1">
                              {slot.suggestions.map((s) => (
                                <div key={s.id} className="flex items-center justify-between text-[10px]">
                                  <span>
                                    {s.employee.firstName} {s.employee.lastName}
                                    {s.suggestedBy === 'EMPLOYEE' ? ' (self)' : ' (auto)'}
                                  </span>
                                  {s.isApproved === null && (
                                    <div className="flex gap-1">
                                      <button
                                        onClick={() => approveMutation.mutate({ id: s.id, approved: true })}
                                        className="text-green-600 hover:text-green-800 font-bold"
                                        title={t('schedule.approve')}
                                      >
                                        ✓
                                      </button>
                                      <button
                                        onClick={() => approveMutation.mutate({ id: s.id, approved: false })}
                                        className="text-red-600 hover:text-red-800 font-bold"
                                        title={t('schedule.reject')}
                                      >
                                        ✗
                                      </button>
                                    </div>
                                  )}
                                  {s.isApproved === true && (
                                    <span className="text-green-600 font-bold">✓</span>
                                  )}
                                  {s.isApproved === false && (
                                    <span className="text-red-600 font-bold">✗</span>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
            </div>

            {Object.keys(slotsByDate).length === 0 && (
              <div className="bg-white rounded-lg shadow p-8 text-center text-gray-500">
                {t('schedule.noSlots')}
              </div>
            )}
          </div>

          {/* Employee Sidebar */}
          <div className="w-64 flex-shrink-0">
            <div className="bg-white rounded-lg shadow p-4 sticky top-4">
              <h3 className="text-sm font-semibold text-gray-700 mb-3">{t('nav.employees')}</h3>
              <div className="space-y-2">
                {locationEmployees?.map((emp) => {
                  const empAbsences = absencesByEmployee[emp.id] || [];
                  const empVacations = vacationsByEmployee[emp.id] || [];
                  return (
                    <div
                      key={emp.id}
                      className="relative"
                      onMouseEnter={() => setHoveredEmployeeId(emp.id)}
                      onMouseLeave={() => setHoveredEmployeeId(null)}
                    >
                      <div
                        draggable
                        onDragStart={() => handleDragStart(emp)}
                        onDragEnd={() => setDragEmployee(null)}
                        className={`flex items-center justify-between p-2 rounded border cursor-grab text-sm transition-all duration-150 ${
                          hoveredEmployeeId === emp.id
                            ? 'bg-indigo-50 border-indigo-400 ring-2 ring-indigo-400'
                            : 'bg-gray-50 border-gray-200 hover:bg-gray-100'
                        }`}
                      >
                        <span>{emp.firstName} {emp.lastName}</span>
                        <span className="text-xs text-gray-500">
                          {(employeeHours[emp.id] || 0).toFixed(1)}h
                        </span>
                      </div>

                      {/* Hover Popup */}
                      {hoveredEmployeeId === emp.id && (
                        <div className="absolute left-full top-0 ml-2 w-72 bg-white border border-gray-200 rounded-lg shadow-xl p-3 z-50 text-xs pointer-events-none">
                          <div className="font-semibold text-sm text-gray-900 mb-2">
                            {emp.firstName} {emp.lastName}
                            {emp.maxDeployableHours != null && (
                              <span className="text-gray-500 font-normal ml-1">(max {emp.maxDeployableHours}h)</span>
                            )}
                          </div>

                          {/* Availabilities */}
                          <div className="mb-2">
                            <div className="font-semibold text-gray-600 mb-1">{t('employee.availability')}</div>
                            {emp.availabilities.length > 0 ? (
                              <div className="space-y-0.5">
                                {emp.availabilities.map((av, i) => (
                                  <div key={i} className="flex items-center gap-1.5 text-gray-700">
                                    <span className="w-5 font-medium text-gray-500">{DAY_LABELS_SHORT[av.dayOfWeek]}</span>
                                    <span>{av.startTime} - {av.endTime}</span>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <div className="text-gray-400 italic">{t('common.noData')}</div>
                            )}
                          </div>

                          {/* Absences */}
                          {empAbsences.length > 0 && (
                            <div className="mb-2">
                              <div className="font-semibold text-gray-600 mb-1">{t('absence.absences')}</div>
                              <div className="space-y-0.5">
                                {empAbsences.map((abs) => (
                                  <div key={abs.id} className="flex items-center gap-1.5 text-gray-700">
                                    <span
                                      className="w-2 h-2 rounded-full flex-shrink-0"
                                      style={{ backgroundColor: abs.absenceType?.color || '#6B7280' }}
                                    />
                                    <span className="font-medium">{abs.absenceType?.name}</span>
                                    <span className="text-gray-500">
                                      {abs.startDate.slice(0, 10)}
                                      {abs.startDate.slice(0, 10) !== abs.endDate.slice(0, 10) && ` - ${abs.endDate.slice(0, 10)}`}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Vacations */}
                          {empVacations.length > 0 && (
                            <div>
                              <div className="font-semibold text-gray-600 mb-1">{t('absence.vacations')}</div>
                              <div className="space-y-0.5">
                                {empVacations.map((vac) => (
                                  <div key={vac.id} className="flex items-center gap-1.5 text-gray-700">
                                    <span className="w-2 h-2 rounded-full flex-shrink-0 bg-blue-400" />
                                    <span className="text-gray-500">
                                      {vac.startDate.slice(0, 10)} - {vac.endDate.slice(0, 10)}
                                    </span>
                                    {vac.note && <span className="text-gray-400">({vac.note})</span>}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {empAbsences.length === 0 && empVacations.length === 0 && (
                            <div className="text-gray-400 italic text-[11px]">{t('schedule.noAbsencesOrVacations')}</div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
                {(!locationEmployees || locationEmployees.length === 0) && (
                  <div className="text-xs text-gray-400">{t('common.noData')}</div>
                )}
              </div>

              {/* Legend */}
              <div className="mt-4 border-t border-gray-200 pt-3">
                <h4 className="text-xs font-semibold text-gray-500 mb-2">{t('schedule.legend')}</h4>
                <div className="space-y-1 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded bg-gray-200 border border-gray-300"></span>
                    {t('schedule.statusUnassigned')}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded bg-green-100 border border-green-300"></span>
                    {t('schedule.statusAssigned')}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded bg-blue-100 border border-blue-300"></span>
                    {t('schedule.statusAutoSuggested')}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded bg-yellow-100 border border-yellow-300"></span>
                    {t('schedule.statusSelfSuggested')}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded bg-red-100 border border-red-300"></span>
                    {t('schedule.statusConflict')}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {planLoading && <div className="text-gray-500">{t('common.loading')}</div>}

      {!selectedPlanId && selectedLocationId && !planLoading && (
        <div className="bg-white rounded-lg shadow p-8 text-center text-gray-500">
          {t('schedule.selectOrCreate')}
        </div>
      )}
    </div>
  );
}
