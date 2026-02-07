import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { locationsApi, type OperatingInterval, type LocationException } from '../services/locations';

const DAY_KEYS = [
  'employee.monday',
  'employee.tuesday',
  'employee.wednesday',
  'employee.thursday',
  'employee.friday',
  'employee.saturday',
  'employee.sunday',
];

export function LocationDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: location, isLoading } = useQuery({
    queryKey: ['location', id],
    queryFn: () => locationsApi.get(id!),
    enabled: !!id,
  });

  // --- Operating Intervals ---
  const [showIntervalForm, setShowIntervalForm] = useState(false);
  const [intervalForm, setIntervalForm] = useState({
    dayOfWeek: '0',
    startTime: '09:00',
    endTime: '17:00',
    requiredPersonnel: '1',
    isCritical: false,
  });

  const addIntervalMutation = useMutation({
    mutationFn: (data: { dayOfWeek: number; startTime: string; endTime: string; requiredPersonnel: number; isCritical: boolean }) =>
      locationsApi.addInterval(id!, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['location', id] });
      setShowIntervalForm(false);
      setIntervalForm({ dayOfWeek: '0', startTime: '09:00', endTime: '17:00', requiredPersonnel: '1', isCritical: false });
    },
  });

  const removeIntervalMutation = useMutation({
    mutationFn: (intervalId: string) => locationsApi.removeInterval(intervalId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['location', id] }),
  });

  const handleAddInterval = (e: React.FormEvent) => {
    e.preventDefault();
    addIntervalMutation.mutate({
      dayOfWeek: parseInt(intervalForm.dayOfWeek, 10),
      startTime: intervalForm.startTime,
      endTime: intervalForm.endTime,
      requiredPersonnel: parseInt(intervalForm.requiredPersonnel, 10),
      isCritical: intervalForm.isCritical,
    });
  };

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
      locationsApi.addException(id!, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['location', id] });
      setShowExceptionForm(false);
      setExceptionForm({ date: '', isClosed: true, note: '', startTime: '09:00', endTime: '17:00', requiredPersonnel: '1', isCritical: false });
    },
  });

  const removeExceptionMutation = useMutation({
    mutationFn: (exceptionId: string) => locationsApi.removeException(exceptionId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['location', id] }),
  });

  const handleAddException = (e: React.FormEvent) => {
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
  };

  // Group intervals by day
  const intervalsByDay: Record<number, OperatingInterval[]> = {};
  location?.operatingIntervals?.forEach((iv) => {
    if (!intervalsByDay[iv.dayOfWeek]) intervalsByDay[iv.dayOfWeek] = [];
    intervalsByDay[iv.dayOfWeek].push(iv);
  });

  if (isLoading) return <div className="text-gray-500">{t('common.loading')}</div>;
  if (!location) return <div className="text-gray-500">{t('common.noData')}</div>;

  const inputClass = 'w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500';

  return (
    <div className="space-y-8">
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
        <div className="flex gap-2 text-sm">
          <span className="px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 font-medium">
            {t(`location.${location.visibility.toLowerCase()}`)}
          </span>
          <span className="px-2.5 py-1 rounded-full bg-gray-100 text-gray-700">
            {t('location.weekStartDay')}: {t(`location.${location.weekStartDay.toLowerCase()}`)}
          </span>
        </div>
      </div>

      {/* Operating Intervals Section */}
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

        {/* Add Interval Form */}
        {showIntervalForm && (
          <form onSubmit={handleAddInterval} className="px-6 py-4 border-b border-gray-200 bg-gray-50">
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
                <input
                  type="time"
                  value={intervalForm.startTime}
                  onChange={(e) => setIntervalForm({ ...intervalForm, startTime: e.target.value })}
                  required
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">{t('employee.end')}</label>
                <input
                  type="time"
                  value={intervalForm.endTime}
                  onChange={(e) => setIntervalForm({ ...intervalForm, endTime: e.target.value })}
                  required
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">{t('location.requiredPersonnel')}</label>
                <input
                  type="number"
                  min="1"
                  value={intervalForm.requiredPersonnel}
                  onChange={(e) => setIntervalForm({ ...intervalForm, requiredPersonnel: e.target.value })}
                  className={inputClass}
                />
              </div>
              <div className="flex items-center gap-2 pt-4">
                <input
                  type="checkbox"
                  id="interval-critical"
                  checked={intervalForm.isCritical}
                  onChange={(e) => setIntervalForm({ ...intervalForm, isCritical: e.target.checked })}
                  className="rounded border-gray-300"
                />
                <label htmlFor="interval-critical" className="text-sm text-gray-700">{t('location.critical')}</label>
              </div>
              <div className="flex gap-2">
                <button type="submit" className="bg-blue-600 text-white px-3 py-2 rounded-md text-sm font-medium hover:bg-blue-700">
                  {t('common.save')}
                </button>
                <button type="button" onClick={() => setShowIntervalForm(false)} className="text-gray-600 px-3 py-2 rounded-md text-sm hover:bg-gray-100">
                  {t('common.cancel')}
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Intervals Table by Day */}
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
                          <span className="text-gray-500">
                            {iv.requiredPersonnel} {t('location.requiredPersonnel')}
                          </span>
                          {iv.isCritical && (
                            <span className="text-xs px-2 py-0.5 rounded-full bg-red-50 text-red-700 font-medium">
                              {t('location.critical')}
                            </span>
                          )}
                        </div>
                        <button
                          onClick={() => {
                            if (confirm(t('common.delete') + '?')) removeIntervalMutation.mutate(iv.id);
                          }}
                          className="text-red-600 hover:text-red-800 text-sm"
                        >
                          {t('common.delete')}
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

      {/* Exceptions Section */}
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

        {/* Add Exception Form */}
        {showExceptionForm && (
          <form onSubmit={handleAddException} className="px-6 py-4 border-b border-gray-200 bg-gray-50">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 items-end">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">{t('absence.startDate')}</label>
                <input
                  type="date"
                  value={exceptionForm.date}
                  onChange={(e) => setExceptionForm({ ...exceptionForm, date: e.target.value })}
                  required
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">{t('absence.note')}</label>
                <input
                  type="text"
                  value={exceptionForm.note}
                  onChange={(e) => setExceptionForm({ ...exceptionForm, note: e.target.value })}
                  placeholder={t('employee.optional')}
                  className={inputClass}
                />
              </div>
              <div className="flex items-center gap-2 pt-4">
                <input
                  type="checkbox"
                  id="exception-closed"
                  checked={exceptionForm.isClosed}
                  onChange={(e) => setExceptionForm({ ...exceptionForm, isClosed: e.target.checked })}
                  className="rounded border-gray-300"
                />
                <label htmlFor="exception-closed" className="text-sm text-gray-700">{t('location.closed')}</label>
              </div>
            </div>

            {/* Modified hours fields (when not fully closed) */}
            {!exceptionForm.isClosed && (
              <div className="grid grid-cols-2 md:grid-cols-5 gap-3 items-end mt-3">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">{t('employee.start')}</label>
                  <input
                    type="time"
                    value={exceptionForm.startTime}
                    onChange={(e) => setExceptionForm({ ...exceptionForm, startTime: e.target.value })}
                    required
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">{t('employee.end')}</label>
                  <input
                    type="time"
                    value={exceptionForm.endTime}
                    onChange={(e) => setExceptionForm({ ...exceptionForm, endTime: e.target.value })}
                    required
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">{t('location.requiredPersonnel')}</label>
                  <input
                    type="number"
                    min="1"
                    value={exceptionForm.requiredPersonnel}
                    onChange={(e) => setExceptionForm({ ...exceptionForm, requiredPersonnel: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div className="flex items-center gap-2 pt-4">
                  <input
                    type="checkbox"
                    id="exception-critical"
                    checked={exceptionForm.isCritical}
                    onChange={(e) => setExceptionForm({ ...exceptionForm, isCritical: e.target.checked })}
                    className="rounded border-gray-300"
                  />
                  <label htmlFor="exception-critical" className="text-sm text-gray-700">{t('location.critical')}</label>
                </div>
              </div>
            )}

            <div className="flex gap-2 mt-3">
              <button type="submit" className="bg-blue-600 text-white px-3 py-2 rounded-md text-sm font-medium hover:bg-blue-700">
                {t('common.save')}
              </button>
              <button type="button" onClick={() => setShowExceptionForm(false)} className="text-gray-600 px-3 py-2 rounded-md text-sm hover:bg-gray-100">
                {t('common.cancel')}
              </button>
            </div>
          </form>
        )}

        {/* Exceptions List */}
        {(!location.exceptions || location.exceptions.length === 0) ? (
          <div className="px-6 py-8 text-center text-gray-500">{t('common.noData')}</div>
        ) : (
          <div className="divide-y divide-gray-100">
            {location.exceptions.map((exc) => (
              <div key={exc.id} className="px-6 py-3 flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-gray-900">
                      {new Date(exc.date).toLocaleDateString()}
                    </span>
                    {exc.isClosed ? (
                      <span className="text-xs px-2 py-0.5 rounded-full bg-red-50 text-red-700 font-medium">
                        {t('location.closed')}
                      </span>
                    ) : (
                      <span className="text-xs px-2 py-0.5 rounded-full bg-yellow-50 text-yellow-700 font-medium">
                        {t('location.modifiedHours')}
                      </span>
                    )}
                    {exc.note && (
                      <span className="text-sm text-gray-500">{exc.note}</span>
                    )}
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
                  onClick={() => {
                    if (confirm(t('common.delete') + '?')) removeExceptionMutation.mutate(exc.id);
                  }}
                  className="text-red-600 hover:text-red-800 text-sm"
                >
                  {t('common.delete')}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
