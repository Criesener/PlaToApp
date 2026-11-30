import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../hooks/useAuth';
import { schedulingApi } from '../services/scheduling';
import * as internalApi from '../services/internalSchedule';
import { HourPicker } from '../components/HourPicker';

function groupByDate(slots: internalApi.InternalSlot[]) {
  const map = new Map<string, internalApi.InternalSlot[]>();
  for (const s of slots) {
    const key = s.date.slice(0, 10);
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(s);
  }
  return map;
}

function formatDate(dateStr: string, t: (key: string) => string) {
  const d = new Date(dateStr);
  const days = [
    t('employee.sunday'),
    t('employee.monday'),
    t('employee.tuesday'),
    t('employee.wednesday'),
    t('employee.thursday'),
    t('employee.friday'),
    t('employee.saturday'),
  ];
  return `${days[d.getUTCDay()]}, ${d.toLocaleDateString('de-DE')}`;
}

const STATUS_COLORS: Record<string, string> = {
  ASSIGNED: 'bg-green-50 border-green-300 text-green-800',
  AUTO_SUGGESTED: 'bg-blue-50 border-blue-300 text-blue-800',
  SELF_SUGGESTED: 'bg-yellow-50 border-yellow-300 text-yellow-800',
  CONFLICT: 'bg-red-50 border-red-300 text-red-800',
  UNASSIGNED: 'bg-gray-50 border-gray-300 text-gray-500',
};

export function EmployeeSchedulePage() {
  const { t } = useTranslation();
  const { user } = useAuth();

  const [searchParams, setSearchParams] = useSearchParams();
  const selectedLocationId = searchParams.get('locationId') || '';
  const selectedWeek = searchParams.get('week') || '';
  const setSelectedLocationId = (id: string) => {
    if (id) localStorage.setItem('plato-myplan-locationId', id);
    setSearchParams((prev) => {
      if (id) { prev.set('locationId', id); } else { prev.delete('locationId'); }
      prev.delete('week');
      return prev;
    }, { replace: true });
  };
  const setSelectedWeek = (week: string) => {
    setSearchParams((prev) => {
      if (week) { prev.set('week', week); } else { prev.delete('week'); }
      return prev;
    }, { replace: true });
  };

  // Restore last selected location from localStorage on mount
  useEffect(() => {
    if (!selectedLocationId) {
      const saved = localStorage.getItem('plato-myplan-locationId');
      if (saved) setSelectedLocationId(saved);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Validate restored locationId against user's actual location roles —
  // clear selection if stored ID is not in the user's assigned locations.
  // Only run once user is loaded (not null) to avoid premature clearing.
  useEffect(() => {
    if (!user || !selectedLocationId) return;
    const roles = user.locationRoles ?? [];
    const exists = roles.some((loc) => loc.locationId === selectedLocationId);
    if (!exists) {
      localStorage.removeItem('plato-myplan-locationId');
      setSearchParams((prev) => {
        prev.delete('locationId');
        prev.delete('week');
        return prev;
      }, { replace: true });
    }
  }, [user, selectedLocationId]); // eslint-disable-line react-hooks/exhaustive-deps

  const [weeks, setWeeks] = useState<internalApi.ReleasedWeek[]>([]);
  const [schedule, setSchedule] = useState<internalApi.InternalSchedule | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [suggestingSlot, setSuggestingSlot] = useState<string | null>(null);
  const [requestingSlot, setRequestingSlot] = useState<string | null>(null);

  // Substitute modal state
  const [substituteModal, setSubstituteModal] = useState<{
    slotId: string;
    date: string;
    startTime: string;
    endTime: string;
  } | null>(null);
  const [absenceTypes, setAbsenceTypes] = useState<{ id: string; name: string; color: string; isDefault: boolean }[]>([]);
  const [absenceForm, setAbsenceForm] = useState({
    absenceTypeId: '',
    startDate: '',
    endDate: '',
    startTime: '',
    endTime: '',
    note: '',
  });
  const [submittingModal, setSubmittingModal] = useState(false);

  const employeeLocations = user?.locationRoles ?? [];

  // Find current user's employee ID (for self-suggestion tracking)
  const currentEmployeeLocations = employeeLocations.filter(
    (r) => r.role === 'EMPLOYEE',
  );

  // Load weeks when a location is selected
  useEffect(() => {
    if (!selectedLocationId) {
      setWeeks([]);
      setSchedule(null);
      return;
    }
    internalApi
      .listReleasedWeeks(selectedLocationId)
      .then((w) => {
        setWeeks(w);
        // Keep URL week if it matches a loaded week, otherwise auto-select current week
        const urlWeek = searchParams.get('week');
        const match = urlWeek && w.some((wk) => wk.weekStartDate === urlWeek);
        if (!match) {
          if (w.length > 0) {
            // Find the week that contains today, or the closest future week, or the latest past week
            const today = new Date().toISOString().slice(0, 10);
            const currentWeek = w.find((wk) => {
              const start = wk.weekStartDate.slice(0, 10);
              const end = new Date(start);
              end.setDate(end.getDate() + 6);
              return start <= today && end.toISOString().slice(0, 10) >= today;
            });
            if (currentWeek) {
              setSelectedWeek(currentWeek.weekStartDate);
            } else {
              // Pick the closest week to today
              const sorted = [...w].sort((a, b) => {
                const da = Math.abs(new Date(a.weekStartDate).getTime() - Date.now());
                const db = Math.abs(new Date(b.weekStartDate).getTime() - Date.now());
                return da - db;
              });
              setSelectedWeek(sorted[0].weekStartDate);
            }
          } else {
            setSelectedWeek('');
          }
        }
      })
      .catch(() => setWeeks([]));
  }, [selectedLocationId]);

  // Load schedule when week is selected
  useEffect(() => {
    if (!selectedLocationId || !selectedWeek) {
      setSchedule(null);
      return;
    }
    setLoading(true);
    setError('');
    internalApi
      .getInternalSchedule(selectedLocationId, selectedWeek)
      .then(setSchedule)
      .catch(() => {
        setError(t('employeeSchedule.noSchedule'));
        setSchedule(null);
      })
      .finally(() => setLoading(false));
  }, [selectedLocationId, selectedWeek, t]);

  const reloadSchedule = async () => {
    if (selectedLocationId && selectedWeek) {
      const updated = await internalApi.getInternalSchedule(selectedLocationId, selectedWeek);
      setSchedule(updated);
    }
  };

  const handleSuggestSelf = async (slotId: string) => {
    setSuggestingSlot(slotId);
    try {
      await schedulingApi.suggestSelf(slotId);
      await reloadSchedule();
    } catch {
      // Ignore errors
    } finally {
      setSuggestingSlot(null);
    }
  };

  const handleRequestSubstitute = async (slotId: string) => {
    setRequestingSlot(slotId);
    try {
      await schedulingApi.requestSubstitute(slotId);
      await reloadSchedule();
    } catch {
      // Ignore errors
    } finally {
      setRequestingSlot(null);
    }
  };

  const openSubstituteModal = async (slot: { id: string; date: string; startTime: string; endTime: string }) => {
    const dateStr = slot.date.slice(0, 10);
    setSubstituteModal({ slotId: slot.id, date: dateStr, startTime: slot.startTime, endTime: slot.endTime });
    setAbsenceForm({
      absenceTypeId: '',
      startDate: dateStr,
      endDate: dateStr,
      startTime: slot.startTime,
      endTime: slot.endTime,
      note: '',
    });
    try {
      const types = await schedulingApi.getAbsenceTypes(selectedLocationId);
      setAbsenceTypes(types);
      const defaultType = types.find((t) => t.isDefault) || types[0];
      if (defaultType) setAbsenceForm((f) => ({ ...f, absenceTypeId: defaultType.id }));
    } catch {
      setAbsenceTypes([]);
    }
  };

  const handleSubstituteOnly = async () => {
    if (!substituteModal) return;
    setSubmittingModal(true);
    try {
      await schedulingApi.requestSubstitute(substituteModal.slotId);
      await reloadSchedule();
      setSubstituteModal(null);
    } catch {
      // Ignore
    } finally {
      setSubmittingModal(false);
    }
  };

  const handleSubstituteWithAbsence = async () => {
    if (!substituteModal) return;
    setSubmittingModal(true);
    try {
      await schedulingApi.requestSubstitute(substituteModal.slotId);
      if (absenceForm.absenceTypeId) {
        await schedulingApi.createSelfAbsence({
          absenceTypeId: absenceForm.absenceTypeId,
          startDate: absenceForm.startDate,
          endDate: absenceForm.endDate,
          startTime: absenceForm.startTime || undefined,
          endTime: absenceForm.endTime || undefined,
          note: absenceForm.note || undefined,
        });
      }
      await reloadSchedule();
      setSubstituteModal(null);
    } catch {
      // Ignore
    } finally {
      setSubmittingModal(false);
    }
  };

  const grouped = schedule ? groupByDate(schedule.slots) : new Map();

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">{t('employeeSchedule.title')}</h1>

      {/* Location + Week selector */}
      <div className="flex flex-wrap gap-4">
        <div className="flex-1 min-w-[200px]">
          <label className="block text-sm font-medium text-gray-700 mb-1">
            {t('nav.locations')}
          </label>
          <select
            value={selectedLocationId}
            onChange={(e) => setSelectedLocationId(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-md"
          >
            <option value="">-- {t('employeeSchedule.selectLocation')} --</option>
            {employeeLocations.map((loc) => (
              <option key={loc.id} value={loc.locationId}>
                {loc.locationName} ({loc.role})
              </option>
            ))}
          </select>
        </div>

        {weeks.length > 0 && (
          <div className="flex-1 min-w-[200px]">
            <label className="block text-sm font-medium text-gray-700 mb-1">
              {t('schedule.weekPlan')}
            </label>
            <select
              value={selectedWeek}
              onChange={(e) => setSelectedWeek(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md"
            >
              {weeks.map((w) => (
                <option key={w.id} value={w.weekStartDate}>
                  {new Date(w.weekStartDate).toLocaleDateString('de-DE')}
                  {w.isReleased ? ` (${t('schedule.released')})` : ' (Draft)'}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Loading */}
      {loading && (
        <div className="text-center py-12 text-gray-500">{t('common.loading')}</div>
      )}

      {/* Error */}
      {error && !loading && (
        <div className="text-center py-12 text-gray-500">{error}</div>
      )}

      {/* Schedule */}
      {schedule && !loading && (
        <div className="space-y-4">
          {/* Status badge */}
          <div className="flex items-center gap-3">
            {schedule.isReleased ? (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded text-xs font-medium bg-green-100 text-green-800">
                {t('schedule.released')}
              </span>
            ) : (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded text-xs font-medium bg-amber-100 text-amber-800">
                Draft
              </span>
            )}
          </div>

          {/* Day cards */}
          {Array.from(grouped.entries()).map(([date, slots]) => (
            <div
              key={date}
              className="bg-white rounded-lg border border-gray-200 overflow-hidden"
            >
              <div className="px-4 py-3 bg-gray-50 border-b border-gray-200">
                <h3 className="font-medium text-gray-900">{formatDate(date, t)}</h3>
              </div>
              <div className="p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2">
                {slots.map((slot) => {
                  const isMySlot = schedule.currentEmployeeId &&
                    slot.assignedEmployee?.id === schedule.currentEmployeeId;
                  const hasSelfSuggested = slot.suggestions?.some(
                    (s) => s.suggestedBy === 'EMPLOYEE',
                  );
                  const canVolunteer = !slot.assignedEmployee || slot.needsSubstitute;

                  return (
                    <div
                      key={slot.id}
                      className={`border rounded-md p-2 text-xs ${
                        slot.needsSubstitute
                          ? 'bg-orange-50 border-orange-300 text-orange-800'
                          : isMySlot
                            ? 'bg-indigo-50 border-indigo-400 text-indigo-900 ring-2 ring-indigo-300'
                            : (STATUS_COLORS[slot.status] || STATUS_COLORS.UNASSIGNED)
                      } ${!slot.assignedEmployee ? 'border-dashed' : ''}`}
                    >
                      <div className="flex justify-between items-start mb-1">
                        <span className="font-medium">{slot.startTime} - {slot.endTime}</span>
                        <div className="flex items-center gap-1">
                          {slot.needsSubstitute && (
                            <span className="text-[10px] uppercase font-semibold text-orange-600">
                              {t('schedule.substituteNeeded')}
                            </span>
                          )}
                          {!slot.needsSubstitute && (
                            <span className="text-[10px] uppercase font-semibold opacity-75">
                              {slot.status === 'ASSIGNED'
                                ? t('schedule.statusAssigned')
                                : slot.status === 'AUTO_SUGGESTED'
                                  ? t('schedule.statusAutoSuggested')
                                  : slot.status === 'SELF_SUGGESTED'
                                    ? t('schedule.statusSelfSuggested')
                                    : slot.status === 'CONFLICT'
                                      ? t('schedule.statusConflict')
                                      : t('schedule.statusUnassigned')}
                            </span>
                          )}
                        </div>
                      </div>

                      {slot.assignedEmployee ? (
                        <div>
                          <div className="text-sm">
                            {slot.assignedEmployee.firstName} {slot.assignedEmployee.lastName}
                          </div>
                          {/* "Request Substitute" button — only on the employee's own slot */}
                          {isMySlot && !slot.needsSubstitute && (
                            <button
                              onClick={() => openSubstituteModal(slot)}
                              className="mt-1 px-2 py-0.5 rounded text-[10px] font-medium bg-orange-500 text-white hover:bg-orange-600"
                            >
                              {t('schedule.requestSubstitute')}
                            </button>
                          )}
                          {isMySlot && slot.needsSubstitute && (
                            <button
                              onClick={() => handleRequestSubstitute(slot.id)}
                              disabled={requestingSlot === slot.id}
                              className="mt-1 px-2 py-0.5 rounded text-[10px] font-medium disabled:opacity-50 bg-gray-200 text-gray-700 hover:bg-gray-300"
                            >
                              {requestingSlot === slot.id ? '...' : t('schedule.cancelSubstitute')}
                            </button>
                          )}
                          {/* Other employees can volunteer for slots needing a substitute */}
                          {slot.needsSubstitute && !isMySlot && !hasSelfSuggested && (
                            <button
                              onClick={() => handleSuggestSelf(slot.id)}
                              disabled={suggestingSlot === slot.id}
                              className="mt-1 bg-yellow-500 text-white px-2 py-0.5 rounded text-[10px] font-medium hover:bg-yellow-600 disabled:opacity-50"
                            >
                              {suggestingSlot === slot.id ? '...' : t('schedule.suggestSelf')}
                            </button>
                          )}
                          {slot.needsSubstitute && !isMySlot && hasSelfSuggested && (
                            <span className="mt-1 block text-[10px] text-yellow-700 font-medium">
                              {t('schedule.selfSuggested')}
                            </span>
                          )}
                        </div>
                      ) : (
                        <div>
                          <div className="text-gray-400 italic mb-1">{t('schedule.unassignedSlot')}</div>
                          {!hasSelfSuggested && (
                            <button
                              onClick={() => handleSuggestSelf(slot.id)}
                              disabled={suggestingSlot === slot.id}
                              className="bg-yellow-500 text-white px-2 py-0.5 rounded text-[10px] font-medium hover:bg-yellow-600 disabled:opacity-50"
                            >
                              {suggestingSlot === slot.id ? '...' : t('schedule.suggestSelf')}
                            </button>
                          )}
                          {hasSelfSuggested && (
                            <span className="text-[10px] text-yellow-700 font-medium">
                              {t('schedule.selfSuggested')}
                            </span>
                          )}
                        </div>
                      )}

                      {/* Show pending suggestions */}
                      {slot.suggestions && slot.suggestions.length > 0 && (
                        <div className="mt-1 border-t border-gray-200 pt-1 space-y-0.5">
                          {slot.suggestions.map((s) => (
                            <div key={s.id} className="text-[10px] flex items-center gap-1">
                              <span>{s.employee.firstName} {s.employee.lastName}</span>
                              {s.isApproved === true && <span className="text-green-600 font-bold">✓</span>}
                              {s.isApproved === false && <span className="text-red-600 font-bold">✗</span>}
                              {s.isApproved === null && <span className="text-gray-400">(pending)</span>}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}

          {grouped.size === 0 && (
            <div className="text-center py-12 text-gray-500">
              {t('schedule.noSlots')}
            </div>
          )}
        </div>
      )}

      {/* No weeks available for selected location */}
      {selectedLocationId && !loading && weeks.length === 0 && !schedule && !error && (
        <div className="text-center py-12 text-gray-500">
          {t('employeeSchedule.noSchedule')}
        </div>
      )}

      {/* No location selected */}
      {!selectedLocationId && !loading && (
        <div className="text-center py-12 text-gray-500">
          {t('employeeSchedule.selectLocation')}
        </div>
      )}

      {/* Substitute Request Modal */}
      {substituteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md mx-4 p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-1">
              {t('schedule.requestSubstitute')}
            </h3>
            <p className="text-sm text-gray-500 mb-4">
              {formatDate(substituteModal.date, t)}, {substituteModal.startTime} - {substituteModal.endTime}
            </p>

            <div className="border-t border-gray-200 pt-4 space-y-3">
              <p className="text-xs font-medium text-gray-600 uppercase tracking-wide">
                {t('schedule.createAbsenceHint')}
              </p>

              {/* Absence Type */}
              {absenceTypes.length > 0 && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    {t('absence.type')}
                  </label>
                  <select
                    value={absenceForm.absenceTypeId}
                    onChange={(e) => setAbsenceForm((f) => ({ ...f, absenceTypeId: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm"
                  >
                    <option value="">--</option>
                    {absenceTypes.map((at) => (
                      <option key={at.id} value={at.id}>{at.name}</option>
                    ))}
                  </select>
                </div>
              )}

              {absenceTypes.length === 0 && (
                <p className="text-xs text-amber-600">{t('absence.noTypesConfigured')}</p>
              )}

              {/* Date range */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    {t('absence.startDate')}
                  </label>
                  <input
                    type="date"
                    value={absenceForm.startDate}
                    onChange={(e) => setAbsenceForm((f) => ({ ...f, startDate: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    {t('absence.endDate')}
                  </label>
                  <input
                    type="date"
                    value={absenceForm.endDate}
                    onChange={(e) => setAbsenceForm((f) => ({ ...f, endDate: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm"
                  />
                </div>
              </div>

              {/* Time range */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    {t('absence.startTime')}
                  </label>
                  <HourPicker
                    value={absenceForm.startTime}
                    onChange={(v) => setAbsenceForm((f) => ({ ...f, startTime: v }))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    {t('absence.endTime')}
                  </label>
                  <HourPicker
                    value={absenceForm.endTime}
                    onChange={(v) => setAbsenceForm((f) => ({ ...f, endTime: v }))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm"
                  />
                </div>
              </div>

              {/* Note */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  {t('absence.note')}
                </label>
                <input
                  type="text"
                  value={absenceForm.note}
                  onChange={(e) => setAbsenceForm((f) => ({ ...f, note: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm"
                  placeholder={t('employee.optional')}
                />
              </div>
            </div>

            {/* Action buttons */}
            <div className="mt-6 flex flex-col gap-2">
              {absenceForm.absenceTypeId && (
                <button
                  onClick={handleSubstituteWithAbsence}
                  disabled={submittingModal}
                  className="w-full px-4 py-2 bg-orange-500 text-white rounded-md text-sm font-medium hover:bg-orange-600 disabled:opacity-50"
                >
                  {submittingModal ? '...' : t('schedule.submitWithAbsence')}
                </button>
              )}
              <button
                onClick={handleSubstituteOnly}
                disabled={submittingModal}
                className="w-full px-4 py-2 bg-gray-100 text-gray-700 rounded-md text-sm font-medium hover:bg-gray-200 disabled:opacity-50"
              >
                {submittingModal ? '...' : t('schedule.substituteOnly')}
              </button>
              <button
                onClick={() => setSubstituteModal(null)}
                disabled={submittingModal}
                className="w-full px-4 py-2 text-gray-500 text-sm hover:text-gray-700 disabled:opacity-50"
              >
                {t('common.cancel')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
