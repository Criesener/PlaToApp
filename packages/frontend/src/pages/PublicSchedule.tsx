import { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import * as publicApi from '../services/publicSchedule';

function groupByDate(slots: publicApi.PublicSlot[]) {
  const map = new Map<string, publicApi.PublicSlot[]>();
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

export function PublicSchedulePage() {
  const { t } = useTranslation();
  const { locationId } = useParams<{ locationId: string }>();

  const [locations, setLocations] = useState<publicApi.PublicLocation[]>([]);
  const [schedule, setSchedule] = useState<publicApi.PublicSchedule | null>(null);
  const [selectedLocation, setSelectedLocation] = useState(locationId || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Load public locations on mount
  useEffect(() => {
    publicApi.listPublicLocations().then(setLocations).catch(() => {});
  }, []);

  // Load schedule when location is selected
  useEffect(() => {
    if (!selectedLocation) return;
    setLoading(true);
    setError('');
    publicApi
      .getPublicSchedule(selectedLocation)
      .then(setSchedule)
      .catch(() => setError(t('publicSchedule.notAvailable')))
      .finally(() => setLoading(false));
  }, [selectedLocation, t]);

  // Pre-select from URL param
  useEffect(() => {
    if (locationId) setSelectedLocation(locationId);
  }, [locationId]);

  const grouped = schedule ? groupByDate(schedule.slots) : new Map<string, publicApi.PublicSlot[]>();

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200">
        <div className="max-w-4xl mx-auto px-4 py-6">
          <h1 className="text-2xl font-bold text-gray-900">
            {schedule ? schedule.locationName : t('publicSchedule.title')}
          </h1>
          <p className="mt-1 text-sm text-gray-500">{t('publicSchedule.subtitle')}</p>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 py-6">
        {/* Location selector (if no URL param) */}
        {!locationId && locations.length > 0 && (
          <div className="mb-6">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              {t('publicSchedule.selectLocation')}
            </label>
            <select
              value={selectedLocation}
              onChange={(e) => setSelectedLocation(e.target.value)}
              className="w-full max-w-md px-3 py-2 border border-gray-300 rounded-md"
            >
              <option value="">-- {t('publicSchedule.selectLocation')} --</option>
              {locations.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Loading */}
        {loading && (
          <div className="text-center py-12 text-gray-500">{t('common.loading')}</div>
        )}

        {/* Error */}
        {error && (
          <div className="text-center py-12 text-gray-500">{error}</div>
        )}

        {/* Schedule Grid */}
        {schedule && !loading && (
          <div className="space-y-4">
            {/* Legend */}
            <div className="flex items-center gap-4 text-sm text-gray-600 mb-2">
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-green-500" />
                {t('publicSchedule.staffed')}
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-gray-300" />
                {t('publicSchedule.unstaffed')}
              </div>
            </div>

            {Array.from(grouped.entries()).map(([date, slots]) => (
              <div key={date} className="bg-white rounded-lg border border-gray-200 overflow-hidden">
                <div className="px-4 py-3 bg-gray-50 border-b border-gray-200">
                  <h3 className="font-medium text-gray-900">{formatDate(date, t)}</h3>
                </div>
                <div className="divide-y divide-gray-100">
                  {slots.map((slot) => (
                    <div
                      key={slot.id}
                      className="px-4 py-3 flex items-center justify-between"
                    >
                      <span className="text-sm text-gray-700">
                        {slot.startTime} – {slot.endTime}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full ${
                          slot.isStaffed
                            ? 'bg-green-50 text-green-700'
                            : 'bg-gray-100 text-gray-500'
                        }`}
                      >
                        <span
                          className={`w-2 h-2 rounded-full ${
                            slot.isStaffed ? 'bg-green-500' : 'bg-gray-400'
                          }`}
                        />
                        {slot.isStaffed
                          ? t('publicSchedule.staffed')
                          : t('publicSchedule.unstaffed')}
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
      </div>
    </div>
  );
}
