import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../hooks/useAuth';
import * as internalApi from '../services/internalSchedule';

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
  ASSIGNED: 'bg-green-50 text-green-700',
  AUTO_SUGGESTED: 'bg-blue-50 text-blue-700',
  SELF_SUGGESTED: 'bg-yellow-50 text-yellow-700',
  CONFLICT: 'bg-red-50 text-red-700',
  UNASSIGNED: 'bg-gray-100 text-gray-500',
};

export function EmployeeSchedulePage() {
  const { t } = useTranslation();
  const { user } = useAuth();

  const [selectedLocationId, setSelectedLocationId] = useState('');
  const [weeks, setWeeks] = useState<internalApi.ReleasedWeek[]>([]);
  const [selectedWeek, setSelectedWeek] = useState('');
  const [schedule, setSchedule] = useState<internalApi.InternalSchedule | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Locations the employee has access to (from user roles)
  const employeeLocations = user?.locationRoles ?? [];

  // Load released weeks when a location is selected
  useEffect(() => {
    if (!selectedLocationId) {
      setWeeks([]);
      setSelectedWeek('');
      setSchedule(null);
      return;
    }
    internalApi
      .listReleasedWeeks(selectedLocationId)
      .then((w) => {
        setWeeks(w);
        if (w.length > 0) setSelectedWeek(w[0].weekStartDate);
      })
      .catch(() => setWeeks([]));
  }, [selectedLocationId]);

  // Load schedule when week is selected
  useEffect(() => {
    if (!selectedLocationId || !selectedWeek) return;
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
            <option value="">-- {t('location.selectBusiness')} --</option>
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
          {/* Legend */}
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-green-500" />
              {t('schedule.statusAssigned')}
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
              {t('schedule.statusAutoSuggested')}
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-yellow-500" />
              {t('schedule.statusSelfSuggested')}
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-red-500" />
              {t('schedule.statusConflict')}
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-gray-400" />
              {t('schedule.statusUnassigned')}
            </div>
          </div>

          {Array.from(grouped.entries()).map(([date, slots]) => (
            <div
              key={date}
              className="bg-white rounded-lg border border-gray-200 overflow-hidden"
            >
              <div className="px-4 py-3 bg-gray-50 border-b border-gray-200">
                <h3 className="font-medium text-gray-900">{formatDate(date, t)}</h3>
              </div>
              <div className="divide-y divide-gray-100">
                {slots.map((slot) => (
                  <div
                    key={slot.id}
                    className="px-4 py-3 flex items-center justify-between"
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-medium text-gray-700">
                        {slot.startTime} – {slot.endTime}
                      </span>
                      {slot.assignedEmployee && (
                        <span className="text-sm text-gray-600">
                          {slot.assignedEmployee.firstName}{' '}
                          {slot.assignedEmployee.lastName}
                        </span>
                      )}
                    </div>
                    <span
                      className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                        STATUS_COLORS[slot.status] || STATUS_COLORS.UNASSIGNED
                      }`}
                    >
                      {slot.status === 'UNASSIGNED'
                        ? t('schedule.statusUnassigned')
                        : slot.status === 'ASSIGNED'
                          ? t('schedule.statusAssigned')
                          : slot.status === 'AUTO_SUGGESTED'
                            ? t('schedule.statusAutoSuggested')
                            : slot.status === 'SELF_SUGGESTED'
                              ? t('schedule.statusSelfSuggested')
                              : t('schedule.statusConflict')}
                    </span>
                  </div>
                ))}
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

      {/* No location selected */}
      {!selectedLocationId && !loading && (
        <div className="text-center py-12 text-gray-500">
          {t('employeeSchedule.selectLocation')}
        </div>
      )}
    </div>
  );
}
