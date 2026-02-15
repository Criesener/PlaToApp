import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { schedulingApi, type RecurringMeeting } from '../services/scheduling';
import api from '../services/api';
import { Clock, Plus, Trash2, Edit2, X, Check } from 'lucide-react';

const DAY_NAMES_KEY = ['employee.sunday', 'employee.monday', 'employee.tuesday', 'employee.wednesday', 'employee.thursday', 'employee.friday', 'employee.saturday'];

interface EmployeeOption {
  id: string;
  firstName: string;
  lastName: string;
}

export function MeetingsPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formName, setFormName] = useState('');
  const [formDayOfWeek, setFormDayOfWeek] = useState(1); // Monday
  const [formStartTime, setFormStartTime] = useState('09:00');
  const [formEndTime, setFormEndTime] = useState('10:00');
  const [formRecurrenceWeeks, setFormRecurrenceWeeks] = useState(1);
  const [formAnchorDate, setFormAnchorDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [formParticipantIds, setFormParticipantIds] = useState<string[]>([]);

  const { data: meetings, isLoading } = useQuery({
    queryKey: ['meetings'],
    queryFn: () => schedulingApi.listMeetings(),
  });

  // Load all employees for the participant picker
  const { data: allEmployees } = useQuery({
    queryKey: ['all-employees-for-meetings'],
    queryFn: async () => {
      const res = await api.get('/employees');
      return res.data as EmployeeOption[];
    },
  });

  const createMutation = useMutation({
    mutationFn: () =>
      schedulingApi.createMeeting({
        name: formName,
        dayOfWeek: formDayOfWeek,
        startTime: formStartTime,
        endTime: formEndTime,
        recurrenceWeeks: formRecurrenceWeeks,
        anchorDate: formAnchorDate,
        participantIds: formParticipantIds,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['meetings'] });
      resetForm();
    },
  });

  const updateMutation = useMutation({
    mutationFn: () =>
      schedulingApi.updateMeeting(editingId!, {
        name: formName,
        dayOfWeek: formDayOfWeek,
        startTime: formStartTime,
        endTime: formEndTime,
        recurrenceWeeks: formRecurrenceWeeks,
        anchorDate: formAnchorDate,
        participantIds: formParticipantIds,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['meetings'] });
      resetForm();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => schedulingApi.deleteMeeting(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['meetings'] });
    },
  });

  const toggleActiveMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      schedulingApi.updateMeeting(id, { isActive }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['meetings'] });
    },
  });

  const resetForm = () => {
    setShowForm(false);
    setEditingId(null);
    setFormName('');
    setFormDayOfWeek(1);
    setFormStartTime('09:00');
    setFormEndTime('10:00');
    setFormRecurrenceWeeks(1);
    setFormAnchorDate(new Date().toISOString().slice(0, 10));
    setFormParticipantIds([]);
  };

  const startEdit = (meeting: RecurringMeeting) => {
    setEditingId(meeting.id);
    setFormName(meeting.name);
    setFormDayOfWeek(meeting.dayOfWeek);
    setFormStartTime(meeting.startTime);
    setFormEndTime(meeting.endTime);
    setFormRecurrenceWeeks(meeting.recurrenceWeeks);
    setFormAnchorDate(meeting.anchorDate.slice(0, 10));
    setFormParticipantIds(meeting.participants.map((p) => p.employeeId));
    setShowForm(true);
  };

  const toggleParticipant = (empId: string) => {
    setFormParticipantIds((prev) =>
      prev.includes(empId) ? prev.filter((id) => id !== empId) : [...prev, empId],
    );
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-purple-100 flex items-center justify-center">
            <Clock className="w-5 h-5 text-purple-600" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900">{t('meeting.title')}</h1>
        </div>
        <button
          onClick={() => { resetForm(); setShowForm(true); }}
          className="flex items-center gap-1.5 bg-purple-600 text-white px-4 py-2 rounded-md text-sm font-medium hover:bg-purple-700 shadow-sm"
        >
          <Plus className="w-4 h-4" />
          {t('meeting.create')}
        </button>
      </div>

      {/* Create/Edit Form */}
      {showForm && (
        <div className="bg-white rounded-lg shadow p-6 mb-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-gray-900">
              {editingId ? t('meeting.edit') : t('meeting.create')}
            </h2>
            <button onClick={resetForm} className="text-gray-400 hover:text-gray-600">
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">{t('meeting.name')}</label>
              <input
                type="text"
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-purple-500 focus:outline-none"
                placeholder={t('meeting.name')}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">{t('meeting.dayOfWeek')}</label>
              <select
                value={formDayOfWeek}
                onChange={(e) => setFormDayOfWeek(Number(e.target.value))}
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-purple-500 focus:outline-none"
              >
                {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                  <option key={d} value={d}>{t(DAY_NAMES_KEY[d])}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">{t('meeting.recurrence')}</label>
              <select
                value={formRecurrenceWeeks}
                onChange={(e) => setFormRecurrenceWeeks(Number(e.target.value))}
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-purple-500 focus:outline-none"
              >
                <option value={1}>{t('meeting.everyWeek')}</option>
                <option value={2}>{t('meeting.every2Weeks')}</option>
                <option value={3}>{t('meeting.every3Weeks')}</option>
                <option value={4}>{t('meeting.every4Weeks')}</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">{t('meeting.startTime')}</label>
              <input
                type="time"
                value={formStartTime}
                onChange={(e) => setFormStartTime(e.target.value)}
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-purple-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">{t('meeting.endTime')}</label>
              <input
                type="time"
                value={formEndTime}
                onChange={(e) => setFormEndTime(e.target.value)}
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-purple-500 focus:outline-none"
              />
            </div>
            {formRecurrenceWeeks > 1 && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">{t('meeting.startFrom')}</label>
                <input
                  type="date"
                  value={formAnchorDate}
                  onChange={(e) => setFormAnchorDate(e.target.value)}
                  className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-purple-500 focus:outline-none"
                />
              </div>
            )}
          </div>

          {/* Participant Picker */}
          <div className="mb-4">
            <label className="block text-sm font-medium text-gray-700 mb-2">{t('meeting.participants')}</label>
            <div className="flex flex-wrap gap-2 max-h-40 overflow-y-auto p-2 border border-gray-200 rounded-md">
              {allEmployees?.map((emp) => {
                const isSelected = formParticipantIds.includes(emp.id);
                return (
                  <button
                    key={emp.id}
                    type="button"
                    onClick={() => toggleParticipant(emp.id)}
                    className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                      isSelected
                        ? 'bg-purple-100 text-purple-800 ring-1 ring-purple-300'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}
                  >
                    {emp.firstName} {emp.lastName}
                    {isSelected && <span className="ml-1">x</span>}
                  </button>
                );
              })}
              {(!allEmployees || allEmployees.length === 0) && (
                <div className="text-sm text-gray-400">{t('common.noData')}</div>
              )}
            </div>
            <div className="text-xs text-gray-500 mt-1">
              {formParticipantIds.length} {t('meeting.selected')}
            </div>
          </div>

          <div className="flex gap-2">
            <button
              onClick={() => editingId ? updateMutation.mutate() : createMutation.mutate()}
              disabled={!formName.trim() || createMutation.isPending || updateMutation.isPending}
              className="bg-purple-600 text-white px-4 py-2 rounded-md text-sm font-medium hover:bg-purple-700 disabled:opacity-50"
            >
              {(createMutation.isPending || updateMutation.isPending) ? '...' : editingId ? t('common.save') : t('common.create')}
            </button>
            <button
              onClick={resetForm}
              className="bg-gray-200 text-gray-700 px-4 py-2 rounded-md text-sm font-medium hover:bg-gray-300"
            >
              {t('common.cancel')}
            </button>
          </div>
        </div>
      )}

      {/* Meetings Table */}
      {isLoading && <div className="text-gray-500">{t('common.loading')}</div>}

      {!isLoading && meetings && meetings.length === 0 && (
        <div className="bg-white rounded-lg shadow p-8 text-center text-gray-500">
          {t('meeting.noMeetings')}
        </div>
      )}

      {!isLoading && meetings && meetings.length > 0 && (
        <div className="bg-white rounded-lg shadow overflow-hidden">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">{t('meeting.name')}</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">{t('meeting.dayOfWeek')}</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">{t('meeting.time')}</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">{t('meeting.recurrence')}</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">{t('meeting.participants')}</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">{t('users.status')}</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">{t('common.actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {meetings.map((meeting) => (
                <tr key={meeting.id} className={!meeting.isActive ? 'opacity-50' : ''}>
                  <td className="px-4 py-3 text-sm font-medium text-gray-900">{meeting.name}</td>
                  <td className="px-4 py-3 text-sm text-gray-600">{t(DAY_NAMES_KEY[meeting.dayOfWeek])}</td>
                  <td className="px-4 py-3 text-sm text-gray-600">{meeting.startTime} - {meeting.endTime}</td>
                  <td className="px-4 py-3 text-sm text-gray-600">
                    <span className={`inline-flex px-2 py-0.5 rounded text-xs font-medium ${
                      meeting.recurrenceWeeks === 1 ? 'bg-blue-50 text-blue-700' : 'bg-amber-50 text-amber-700'
                    }`}>
                      {meeting.recurrenceWeeks === 1
                        ? t('meeting.everyWeek')
                        : meeting.recurrenceWeeks === 2
                          ? t('meeting.every2Weeks')
                          : meeting.recurrenceWeeks === 3
                            ? t('meeting.every3Weeks')
                            : t('meeting.every4Weeks')}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-600">
                    <div className="flex flex-wrap gap-1">
                      {meeting.participants.map((p) => (
                        <span key={p.id} className="inline-flex px-2 py-0.5 rounded-full text-xs bg-purple-50 text-purple-700">
                          {p.employee.firstName} {p.employee.lastName}
                        </span>
                      ))}
                      {meeting.participants.length === 0 && (
                        <span className="text-gray-400 italic">{t('common.noData')}</span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <button
                      onClick={() => toggleActiveMutation.mutate({ id: meeting.id, isActive: !meeting.isActive })}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium ${
                        meeting.isActive
                          ? 'bg-green-100 text-green-800'
                          : 'bg-gray-100 text-gray-500'
                      }`}
                    >
                      {meeting.isActive ? t('users.active') : t('users.inactive')}
                    </button>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex gap-1 justify-end">
                      <button
                        onClick={() => startEdit(meeting)}
                        className="p-1 text-gray-400 hover:text-blue-600"
                        title={t('common.edit')}
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => {
                          if (confirm(t('meeting.deleteConfirm'))) deleteMutation.mutate(meeting.id);
                        }}
                        className="p-1 text-gray-400 hover:text-red-600"
                        title={t('common.delete')}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
