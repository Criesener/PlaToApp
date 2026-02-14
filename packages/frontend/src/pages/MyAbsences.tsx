import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { schedulingApi } from '../services/scheduling';

type AbsenceFormData = {
  absenceTypeId: string;
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  note: string;
};

type VacationFormData = {
  startDate: string;
  endDate: string;
  isHalfDayStart: boolean;
  isHalfDayEnd: boolean;
  note: string;
};

const emptyAbsence: AbsenceFormData = {
  absenceTypeId: '',
  startDate: '',
  endDate: '',
  startTime: '08:00',
  endTime: '17:00',
  note: '',
};

const emptyVacation: VacationFormData = {
  startDate: '',
  endDate: '',
  isHalfDayStart: false,
  isHalfDayEnd: false,
  note: '',
};

export function MyAbsencesPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  // Modal state
  const [absenceModal, setAbsenceModal] = useState<{ mode: 'create' | 'edit'; id?: string; locationId: string } | null>(null);
  const [vacationModal, setVacationModal] = useState<{ mode: 'create' | 'edit'; id?: string } | null>(null);
  const [absenceForm, setAbsenceForm] = useState<AbsenceFormData>(emptyAbsence);
  const [vacationForm, setVacationForm] = useState<VacationFormData>(emptyVacation);
  const [selectedLocationFilter, setSelectedLocationFilter] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Conflict warning state
  const [conflictWarning, setConflictWarning] = useState<{
    type: 'absence' | 'vacation';
    conflicts: { slotId: string; date: string; startTime: string; endTime: string; locationName: string }[];
  } | null>(null);

  // Fetch employee data with assigned locations
  const { data: myEmployee, isLoading: empLoading, error: empError } = useQuery({
    queryKey: ['my-employee'],
    queryFn: () => schedulingApi.getMyEmployee(),
  });

  // Fetch absences and vacations
  const { data: myAbsences, isLoading: absLoading } = useQuery({
    queryKey: ['my-absences'],
    queryFn: () => schedulingApi.getMyAbsences(),
    enabled: !!myEmployee,
  });

  const { data: myVacations, isLoading: vacLoading } = useQuery({
    queryKey: ['my-vacations'],
    queryFn: () => schedulingApi.getMyVacations(),
    enabled: !!myEmployee,
  });

  // Fetch absence types for the selected location (for the form)
  const { data: absenceTypes } = useQuery({
    queryKey: ['absence-types', absenceModal?.locationId],
    queryFn: () => schedulingApi.getAbsenceTypes(absenceModal!.locationId),
    enabled: !!absenceModal?.locationId,
  });

  const locations = myEmployee?.locationAssignments.map((a) => a.location) || [];

  // Mutations
  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['my-absences'] });
    queryClient.invalidateQueries({ queryKey: ['my-vacations'] });
  };

  const deleteAbsence = useMutation({
    mutationFn: (id: string) => schedulingApi.deleteSelfAbsence(id),
    onSuccess: invalidateAll,
  });

  const deleteVacation = useMutation({
    mutationFn: (id: string) => schedulingApi.deleteSelfVacation(id),
    onSuccess: invalidateAll,
  });

  // Handlers
  const openCreateAbsence = () => {
    const locId = selectedLocationFilter || locations[0]?.id || '';
    setAbsenceForm({ ...emptyAbsence });
    setAbsenceModal({ mode: 'create', locationId: locId });
  };

  const openEditAbsence = (abs: NonNullable<typeof myAbsences>[number]) => {
    // Find which location this absence type belongs to
    const locId = selectedLocationFilter || locations[0]?.id || '';
    setAbsenceForm({
      absenceTypeId: abs.absenceTypeId,
      startDate: abs.startDate.slice(0, 10),
      endDate: abs.endDate.slice(0, 10),
      startTime: abs.startTime || '',
      endTime: abs.endTime || '',
      note: abs.note || '',
    });
    setAbsenceModal({ mode: 'edit', id: abs.id, locationId: locId });
  };

  const doSubmitAbsence = async () => {
    if (!absenceForm.absenceTypeId || !absenceForm.startDate || !absenceForm.endDate) return;
    setSubmitting(true);
    try {
      const data = {
        absenceTypeId: absenceForm.absenceTypeId,
        startDate: absenceForm.startDate,
        endDate: absenceForm.endDate,
        startTime: absenceForm.startTime || undefined,
        endTime: absenceForm.endTime || undefined,
        note: absenceForm.note || undefined,
      };
      if (absenceModal?.mode === 'edit' && absenceModal.id) {
        await schedulingApi.updateSelfAbsence(absenceModal.id, data);
      } else {
        await schedulingApi.createSelfAbsence(data);
      }
      invalidateAll();
      setAbsenceModal(null);
    } catch {
      // stay open on error
    } finally {
      setSubmitting(false);
    }
  };

  const submitAbsence = async () => {
    if (!absenceForm.absenceTypeId || !absenceForm.startDate || !absenceForm.endDate || !myEmployee) return;
    setSubmitting(true);
    try {
      const conflicts = await schedulingApi.checkAbsenceConflicts({
        employeeId: myEmployee.id,
        startDate: absenceForm.startDate,
        endDate: absenceForm.endDate,
        startTime: absenceForm.startTime || undefined,
        endTime: absenceForm.endTime || undefined,
      });
      if (conflicts.length > 0) {
        setConflictWarning({ type: 'absence', conflicts });
        setSubmitting(false);
        return;
      }
    } catch {
      // If conflict check fails, proceed anyway
    }
    await doSubmitAbsence();
  };

  const openCreateVacation = () => {
    setVacationForm({ ...emptyVacation });
    setVacationModal({ mode: 'create' });
  };

  const openEditVacation = (vac: NonNullable<typeof myVacations>[number]) => {
    setVacationForm({
      startDate: vac.startDate.slice(0, 10),
      endDate: vac.endDate.slice(0, 10),
      isHalfDayStart: vac.isHalfDayStart,
      isHalfDayEnd: vac.isHalfDayEnd,
      note: vac.note || '',
    });
    setVacationModal({ mode: 'edit', id: vac.id });
  };

  const doSubmitVacation = async () => {
    if (!vacationForm.startDate || !vacationForm.endDate) return;
    setSubmitting(true);
    try {
      const data = {
        startDate: vacationForm.startDate,
        endDate: vacationForm.endDate,
        isHalfDayStart: vacationForm.isHalfDayStart,
        isHalfDayEnd: vacationForm.isHalfDayEnd,
        note: vacationForm.note || undefined,
      };
      if (vacationModal?.mode === 'edit' && vacationModal.id) {
        await schedulingApi.updateSelfVacation(vacationModal.id, data);
      } else {
        await schedulingApi.createSelfVacation(data);
      }
      invalidateAll();
      setVacationModal(null);
    } catch {
      // stay open on error
    } finally {
      setSubmitting(false);
    }
  };

  const submitVacation = async () => {
    if (!vacationForm.startDate || !vacationForm.endDate || !myEmployee) return;
    setSubmitting(true);
    try {
      const conflicts = await schedulingApi.checkAbsenceConflicts({
        employeeId: myEmployee.id,
        startDate: vacationForm.startDate,
        endDate: vacationForm.endDate,
      });
      if (conflicts.length > 0) {
        setConflictWarning({ type: 'vacation', conflicts });
        setSubmitting(false);
        return;
      }
    } catch {
      // If conflict check fails, proceed anyway
    }
    await doSubmitVacation();
  };

  // Loading / error states
  if (empLoading) return <div className="p-8 text-center text-gray-500">{t('common.loading')}</div>;
  if (empError) return <div className="p-8 text-center text-red-500">{t('myAbsences.noEmployee')}</div>;

  // Filter absences by location if a filter is selected
  // We need to know which absence types belong to which location — use the absenceType on each absence
  const filteredAbsences = myAbsences || [];
  const filteredVacations = myVacations || [];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">{t('myAbsences.title')}</h1>
      </div>

      {/* ─── Absences Section ─────────────────────────────── */}
      <div className="bg-white rounded-lg shadow">
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-gray-800">{t('myAbsences.absences')}</h2>
          <div className="flex items-center gap-3">
            {locations.length > 1 && (
              <select
                value={selectedLocationFilter}
                onChange={(e) => setSelectedLocationFilter(e.target.value)}
                className="text-sm border border-gray-300 rounded-md px-2 py-1"
              >
                <option value="">{t('myAbsences.allLocations')}</option>
                {locations.map((loc) => (
                  <option key={loc.id} value={loc.id}>{loc.name}</option>
                ))}
              </select>
            )}
            <button
              onClick={openCreateAbsence}
              disabled={locations.length === 0}
              className="bg-blue-600 text-white px-3 py-1.5 rounded-md text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
            >
              + {t('myAbsences.addAbsence')}
            </button>
          </div>
        </div>
        <div className="p-6">
          {absLoading ? (
            <div className="text-gray-500 text-sm">{t('common.loading')}</div>
          ) : filteredAbsences.length === 0 ? (
            <div className="text-gray-400 text-sm italic">{t('myAbsences.noAbsences')}</div>
          ) : (
            <div className="space-y-2">
              {filteredAbsences.map((abs) => (
                <div
                  key={abs.id}
                  className="flex items-center justify-between p-3 rounded-lg border border-gray-200 hover:bg-gray-50"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className="w-3 h-3 rounded-full flex-shrink-0"
                      style={{ backgroundColor: abs.absenceType?.color || '#6B7280' }}
                    />
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-gray-900">{abs.absenceType?.name}</span>
                        <span className="text-sm text-gray-500">
                          {abs.startDate.slice(0, 10)}
                          {abs.startDate.slice(0, 10) !== abs.endDate.slice(0, 10) && ` - ${abs.endDate.slice(0, 10)}`}
                        </span>
                        {(abs.startTime || abs.endTime) && (
                          <span className="text-sm text-gray-400">
                            {abs.startTime && abs.endTime
                              ? `${abs.startTime} - ${abs.endTime}`
                              : abs.startTime || abs.endTime}
                          </span>
                        )}
                      </div>
                      {abs.note && (
                        <div className="text-xs text-gray-400 mt-0.5">{abs.note}</div>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => openEditAbsence(abs)}
                      className="text-sm text-blue-600 hover:text-blue-800"
                    >
                      {t('common.edit')}
                    </button>
                    <button
                      onClick={() => {
                        if (confirm(t('myAbsences.deleteAbsenceConfirm'))) {
                          deleteAbsence.mutate(abs.id);
                        }
                      }}
                      className="text-sm text-red-500 hover:text-red-700"
                    >
                      {t('common.delete')}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ─── Vacations Section ────────────────────────────── */}
      <div className="bg-white rounded-lg shadow">
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-gray-800">{t('myAbsences.vacations')}</h2>
          <button
            onClick={openCreateVacation}
            className="bg-blue-600 text-white px-3 py-1.5 rounded-md text-sm font-medium hover:bg-blue-700"
          >
            + {t('myAbsences.addVacation')}
          </button>
        </div>
        <div className="p-6">
          {vacLoading ? (
            <div className="text-gray-500 text-sm">{t('common.loading')}</div>
          ) : filteredVacations.length === 0 ? (
            <div className="text-gray-400 text-sm italic">{t('myAbsences.noVacations')}</div>
          ) : (
            <div className="space-y-2">
              {filteredVacations.map((vac) => (
                <div
                  key={vac.id}
                  className="flex items-center justify-between p-3 rounded-lg border border-gray-200 hover:bg-gray-50"
                >
                  <div className="flex items-center gap-3">
                    <span className="w-3 h-3 rounded-full flex-shrink-0 bg-blue-400" />
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm text-gray-700">
                          {vac.startDate.slice(0, 10)} - {vac.endDate.slice(0, 10)}
                        </span>
                        {vac.isHalfDayStart && (
                          <span className="text-xs bg-yellow-100 text-yellow-700 px-1.5 py-0.5 rounded">
                            {t('myAbsences.halfDayStart')}
                          </span>
                        )}
                        {vac.isHalfDayEnd && (
                          <span className="text-xs bg-yellow-100 text-yellow-700 px-1.5 py-0.5 rounded">
                            {t('myAbsences.halfDayEnd')}
                          </span>
                        )}
                      </div>
                      {vac.note && (
                        <div className="text-xs text-gray-400 mt-0.5">{vac.note}</div>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => openEditVacation(vac)}
                      className="text-sm text-blue-600 hover:text-blue-800"
                    >
                      {t('common.edit')}
                    </button>
                    <button
                      onClick={() => {
                        if (confirm(t('myAbsences.deleteVacationConfirm'))) {
                          deleteVacation.mutate(vac.id);
                        }
                      }}
                      className="text-sm text-red-500 hover:text-red-700"
                    >
                      {t('common.delete')}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ─── Absence Modal ────────────────────────────────── */}
      {absenceModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl shadow-2xl p-6 w-full max-w-md">
            <h3 className="text-lg font-semibold mb-4">
              {absenceModal.mode === 'edit' ? t('myAbsences.editAbsence') : t('myAbsences.addAbsence')}
            </h3>

            {/* Location selector for absence types */}
            <div className="space-y-3">
              {locations.length > 1 && (
                <div>
                  <label className="text-sm font-medium text-gray-700">{t('myAbsences.selectLocation')}</label>
                  <select
                    value={absenceModal.locationId}
                    onChange={(e) => {
                      setAbsenceModal({ ...absenceModal, locationId: e.target.value });
                      setAbsenceForm((f) => ({ ...f, absenceTypeId: '' }));
                    }}
                    className="mt-1 w-full border border-gray-300 rounded-md px-3 py-2 text-sm"
                  >
                    {locations.map((loc) => (
                      <option key={loc.id} value={loc.id}>{loc.name}</option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="text-sm font-medium text-gray-700">{t('absence.type')}</label>
                <select
                  value={absenceForm.absenceTypeId}
                  onChange={(e) => setAbsenceForm((f) => ({ ...f, absenceTypeId: e.target.value }))}
                  className="mt-1 w-full border border-gray-300 rounded-md px-3 py-2 text-sm"
                >
                  <option value="">--</option>
                  {(absenceTypes || []).map((at) => (
                    <option key={at.id} value={at.id}>{at.name}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-sm font-medium text-gray-700">{t('absence.startDate')}</label>
                  <input
                    type="date"
                    value={absenceForm.startDate}
                    onChange={(e) => setAbsenceForm((f) => ({ ...f, startDate: e.target.value, endDate: f.endDate || e.target.value }))}
                    className="mt-1 w-full border border-gray-300 rounded-md px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="text-sm font-medium text-gray-700">{t('absence.endDate')}</label>
                  <input
                    type="date"
                    value={absenceForm.endDate}
                    onChange={(e) => setAbsenceForm((f) => ({ ...f, endDate: e.target.value }))}
                    className="mt-1 w-full border border-gray-300 rounded-md px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-sm font-medium text-gray-700">{t('absence.startTime')}</label>
                  <input
                    type="time"
                    value={absenceForm.startTime}
                    onChange={(e) => setAbsenceForm((f) => ({ ...f, startTime: e.target.value }))}
                    className="mt-1 w-full border border-gray-300 rounded-md px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="text-sm font-medium text-gray-700">{t('absence.endTime')}</label>
                  <input
                    type="time"
                    value={absenceForm.endTime}
                    onChange={(e) => setAbsenceForm((f) => ({ ...f, endTime: e.target.value }))}
                    className="mt-1 w-full border border-gray-300 rounded-md px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="text-sm font-medium text-gray-700">{t('absence.note')}</label>
                <input
                  type="text"
                  value={absenceForm.note}
                  onChange={(e) => setAbsenceForm((f) => ({ ...f, note: e.target.value }))}
                  className="mt-1 w-full border border-gray-300 rounded-md px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 mt-5">
              <button
                onClick={() => setAbsenceModal(null)}
                className="px-4 py-2 text-sm text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-md"
              >
                {t('common.cancel')}
              </button>
              <button
                onClick={submitAbsence}
                disabled={submitting || !absenceForm.absenceTypeId || !absenceForm.startDate || !absenceForm.endDate}
                className="px-4 py-2 text-sm text-white bg-blue-600 hover:bg-blue-700 rounded-md disabled:opacity-50"
              >
                {t('common.save')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── Vacation Modal ───────────────────────────────── */}
      {vacationModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl shadow-2xl p-6 w-full max-w-md">
            <h3 className="text-lg font-semibold mb-4">
              {vacationModal.mode === 'edit' ? t('myAbsences.editVacation') : t('myAbsences.addVacation')}
            </h3>

            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-sm font-medium text-gray-700">{t('absence.startDate')}</label>
                  <input
                    type="date"
                    value={vacationForm.startDate}
                    onChange={(e) => setVacationForm((f) => ({ ...f, startDate: e.target.value, endDate: f.endDate || e.target.value }))}
                    className="mt-1 w-full border border-gray-300 rounded-md px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="text-sm font-medium text-gray-700">{t('absence.endDate')}</label>
                  <input
                    type="date"
                    value={vacationForm.endDate}
                    onChange={(e) => setVacationForm((f) => ({ ...f, endDate: e.target.value }))}
                    className="mt-1 w-full border border-gray-300 rounded-md px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="flex items-center gap-4">
                <label className="flex items-center gap-2 text-sm text-gray-700">
                  <input
                    type="checkbox"
                    checked={vacationForm.isHalfDayStart}
                    onChange={(e) => setVacationForm((f) => ({ ...f, isHalfDayStart: e.target.checked }))}
                    className="rounded"
                  />
                  {t('myAbsences.halfDayStart')}
                </label>
                <label className="flex items-center gap-2 text-sm text-gray-700">
                  <input
                    type="checkbox"
                    checked={vacationForm.isHalfDayEnd}
                    onChange={(e) => setVacationForm((f) => ({ ...f, isHalfDayEnd: e.target.checked }))}
                    className="rounded"
                  />
                  {t('myAbsences.halfDayEnd')}
                </label>
              </div>

              <div>
                <label className="text-sm font-medium text-gray-700">{t('absence.note')}</label>
                <input
                  type="text"
                  value={vacationForm.note}
                  onChange={(e) => setVacationForm((f) => ({ ...f, note: e.target.value }))}
                  className="mt-1 w-full border border-gray-300 rounded-md px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 mt-5">
              <button
                onClick={() => setVacationModal(null)}
                className="px-4 py-2 text-sm text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-md"
              >
                {t('common.cancel')}
              </button>
              <button
                onClick={submitVacation}
                disabled={submitting || !vacationForm.startDate || !vacationForm.endDate}
                className="px-4 py-2 text-sm text-white bg-blue-600 hover:bg-blue-700 rounded-md disabled:opacity-50"
              >
                {t('common.save')}
              </button>
            </div>
          </div>
        </div>
      )}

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
            <div className="flex flex-col gap-2 mt-5">
              <button
                onClick={async () => {
                  const slotIds = conflictWarning.conflicts.map((c) => c.slotId);
                  setConflictWarning(null);
                  if (conflictWarning.type === 'absence') {
                    await doSubmitAbsence();
                  } else {
                    await doSubmitVacation();
                  }
                  await Promise.all(slotIds.map((id) => schedulingApi.requestSubstitute(id).catch(() => {})));
                }}
                className="w-full px-4 py-2 text-sm text-white bg-orange-500 hover:bg-orange-600 rounded-md font-medium"
              >
                {t('conflict.proceedAndSubstitute')}
              </button>
              <div className="flex justify-end gap-2">
                <button
                  onClick={() => setConflictWarning(null)}
                  className="px-4 py-2 text-sm text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-md"
                >
                  {t('common.cancel')}
                </button>
                <button
                  onClick={async () => {
                    setConflictWarning(null);
                    if (conflictWarning.type === 'absence') {
                      await doSubmitAbsence();
                    } else {
                      await doSubmitVacation();
                    }
                  }}
                  className="px-4 py-2 text-sm text-white bg-amber-600 hover:bg-amber-700 rounded-md"
                >
                  {t('conflict.proceedAnyway')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
