import { useState, useEffect, useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { schedulingApi, type WeekPlanSlot, type ConflictInfo, type WeekPlanActivityEntry, type RecurringMeeting, type CrossLocationSlot } from '../services/scheduling';
import { locationsApi } from '../services/locations';
import { absencesApi, type Absence, type Vacation } from '../services/absences';
import api from '../services/api';
import { CalendarDays, Plus, Wand2, AlertTriangle, Send, Lock, Trash2, CalendarCheck, Copy, Download, FileText, FileSpreadsheet, BookTemplate, Layers, Clock } from 'lucide-react';

const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

function translateConflictDetail(c: ConflictInfo, t: (key: string, opts?: Record<string, unknown>) => string): string {
  switch (c.reason) {
    case 'ABSENCE':
      return c.absenceTime
        ? t('conflict.reasonAbsencePartial', { name: c.employeeName, type: c.absenceTypeName, time: c.absenceTime, date: c.date })
        : t('conflict.reasonAbsence', { name: c.employeeName, type: c.absenceTypeName, date: c.date });
    case 'VACATION':
      return t('conflict.reasonVacation', { name: c.employeeName, from: c.vacationStart, to: c.vacationEnd });
    case 'UNAVAILABLE':
      return t('conflict.reasonUnavailable', { name: c.employeeName, time: `${c.startTime}-${c.endTime}` });
    case 'MAX_DEPLOYMENTS':
      return t('conflict.reasonMaxDeployments', { name: c.employeeName, count: c.count, max: c.max, date: c.date });
    case 'MAX_HOURS':
      return t('conflict.reasonMaxHours', { name: c.employeeName, total: c.totalHours, max: c.maxHours });
    case 'MEETING':
      return t('conflict.reasonMeeting', { name: c.employeeName, meeting: c.meetingName });
    case 'CROSS_LOCATION':
      return t('conflict.reasonCrossLocation', { name: c.employeeName, location: c.otherLocationName, time: c.otherTime });
    default:
      return c.detail;
  }
}
function translateActivity(entry: WeekPlanActivityEntry, t: (key: string, opts?: Record<string, unknown>) => string): string {
  const d = entry.details || {};
  const time = d.startTime && d.endTime ? `${d.startTime}-${d.endTime}` : '';
  const key = `activity.${entry.action}`;
  const result = t(key, { employee: d.employeeName, date: d.date, time, assigned: d.assigned, unassigned: d.unassigned, count: d.count, weekStart: d.weekStart });
  // If translation key not found, return action as-is
  return result === key ? entry.action : result;
}

const ACTIVITY_COLORS: Record<string, string> = {
  SLOT_ASSIGNED: 'text-green-600',
  SLOT_UNASSIGNED: 'text-gray-500',
  AUTO_ASSIGN: 'text-green-600',
  APPROVE_DAY: 'text-green-600',
  SUGGEST_SELF: 'text-blue-600',
  SUGGESTION_APPROVED: 'text-blue-600',
  SUGGESTION_REJECTED: 'text-red-500',
  REQUEST_SUBSTITUTE: 'text-orange-500',
  CANCEL_SUBSTITUTE: 'text-orange-500',
  RELEASED: 'text-indigo-600',
  UNRELEASED: 'text-gray-500',
  PLAN_CREATED: 'text-gray-600',
  PLAN_DELETED: 'text-red-600',
  SLOTS_REGENERATED: 'text-gray-600',
};

const ACTIVITY_ICONS: Record<string, string> = {
  SLOT_ASSIGNED: '+',
  SLOT_UNASSIGNED: '-',
  AUTO_ASSIGN: 'A',
  APPROVE_DAY: 'D',
  SUGGEST_SELF: 'V',
  SUGGESTION_APPROVED: 'Y',
  SUGGESTION_REJECTED: 'N',
  REQUEST_SUBSTITUTE: 'S',
  CANCEL_SUBSTITUTE: 'X',
  RELEASED: 'R',
  UNRELEASED: 'U',
  PLAN_CREATED: 'C',
  PLAN_DELETED: 'D',
  SLOTS_REGENERATED: 'G',
};

const DAY_LABELS_SHORT: Record<number, string> = { 0: 'So', 1: 'Mo', 2: 'Di', 3: 'Mi', 4: 'Do', 5: 'Fr', 6: 'Sa' };

/** Check whether a recurring meeting occurs on a specific date (mirrors backend logic). */
function meetingOccursOnDate(
  meeting: { dayOfWeek: number; recurrenceWeeks: number; anchorDate: string },
  slotDate: string,
): boolean {
  const d = new Date(slotDate + 'T00:00:00');
  if (d.getDay() !== meeting.dayOfWeek) return false;
  if (meeting.recurrenceWeeks === 1) return true;
  const msPerDay = 24 * 60 * 60 * 1000;
  const anchor = new Date(meeting.anchorDate.slice(0, 10) + 'T00:00:00');
  const diffDays = Math.round((d.getTime() - anchor.getTime()) / msPerDay);
  const diffWeeks = diffDays / 7;
  return Number.isInteger(diffWeeks) && ((diffWeeks % meeting.recurrenceWeeks) + meeting.recurrenceWeeks) % meeting.recurrenceWeeks === 0;
}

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
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedLocationId = searchParams.get('locationId') || '';
  const selectedPlanId = searchParams.get('planId') || '';
  const setSelectedLocationId = (id: string) => {
    if (id) localStorage.setItem('plato-scheduling-locationId', id);
    setSearchParams((prev) => {
      if (id) { prev.set('locationId', id); } else { prev.delete('locationId'); }
      prev.delete('planId');
      return prev;
    }, { replace: true });
  };
  const setSelectedPlanId = (id: string) => {
    setSearchParams((prev) => {
      if (id) { prev.set('planId', id); } else { prev.delete('planId'); }
      return prev;
    }, { replace: true });
  };
  const [newWeekDate, setNewWeekDate] = useState('');
  const [showWeekPicker, setShowWeekPicker] = useState(false);
  const [weekFilter, setWeekFilter] = useState('');

  // Restore last selected location from localStorage on mount
  useEffect(() => {
    if (!selectedLocationId) {
      const saved = localStorage.getItem('plato-scheduling-locationId');
      if (saved) setSelectedLocationId(saved);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

const [activeTab, setActiveTab] = useState<'schedule' | 'activity'>('schedule');
  const [conflicts, setConflicts] = useState<ConflictInfo[]>([]);
  const [dragEmployee, setDragEmployee] = useState<{ id: string; name: string } | null>(null);
  const [dragSourceSlot, setDragSourceSlot] = useState<{ slotId: string; employeeId: string } | null>(null);
  const [hoveredEmployeeId, setHoveredEmployeeId] = useState<string | null>(null);
  const [hoveredSlot, setHoveredSlot] = useState<{ date: string; startTime: string; endTime: string } | null>(null);
  const [showCopyPicker, setShowCopyPicker] = useState(false);
  const [copyWeekFilter, setCopyWeekFilter] = useState('');
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [showTemplateSave, setShowTemplateSave] = useState(false);
  const [templateName, setTemplateName] = useState('');
  const [showTemplateApply, setShowTemplateApply] = useState(false);

  // Fetch locations (backend scopes by user role)
  const { data: allLocations } = useQuery({
    queryKey: ['all-locations'],
    queryFn: () => locationsApi.list(),
  });

  // Fetch week plans for selected location
  const { data: weekPlans } = useQuery({
    queryKey: ['week-plans', selectedLocationId],
    queryFn: () => schedulingApi.listByLocation(selectedLocationId),
    enabled: !!selectedLocationId,
  });

  // Auto-select the current week plan when plans load and none is selected
  useEffect(() => {
    if (weekPlans && weekPlans.length > 0 && !selectedPlanId) {
      const today = new Date().toISOString().slice(0, 10);
      // Find the week plan that contains today
      const currentPlan = weekPlans.find((wp) => {
        const start = wp.weekStartDate.slice(0, 10);
        const end = new Date(start);
        end.setDate(end.getDate() + 6);
        return start <= today && end.toISOString().slice(0, 10) >= today;
      });
      if (currentPlan) {
        setSelectedPlanId(currentPlan.id);
      } else {
        // Pick the closest week to today
        const sorted = [...weekPlans].sort((a, b) => {
          const da = Math.abs(new Date(a.weekStartDate).getTime() - Date.now());
          const db = Math.abs(new Date(b.weekStartDate).getTime() - Date.now());
          return da - db;
        });
        setSelectedPlanId(sorted[0].id);
      }
    }
  }, [weekPlans, selectedPlanId]);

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

  // Fetch recurring meetings (for availability check & hover popup)
  const { data: allMeetings } = useQuery({
    queryKey: ['meetings'],
    queryFn: () => schedulingApi.listMeetings(),
  });

  // Fetch cross-location slots for employees in the sidebar
  const { data: crossLocationSlots } = useQuery({
    queryKey: ['cross-location-slots', selectedLocationId, plan?.weekStartDate, locationEmployees?.map((e) => e.id).join(',')],
    queryFn: () => {
      if (!locationEmployees || !plan?.weekStartDate || !selectedLocationId) return [];
      const empIds = locationEmployees.map((e) => e.id);
      return schedulingApi.getCrossLocationSlots(empIds, plan.weekStartDate.slice(0, 10), selectedLocationId);
    },
    enabled: !!selectedLocationId && !!plan?.weekStartDate && !!locationEmployees && locationEmployees.length > 0,
  });

  // Fetch activity log for selected plan
  const { data: activities, isLoading: activitiesLoading } = useQuery({
    queryKey: ['week-plan-activities', selectedPlanId],
    queryFn: () => schedulingApi.getWeekPlanActivities(selectedPlanId),
    enabled: !!selectedPlanId && activeTab === 'activity',
  });

  // Compute selected week date range for filtering
  const weekStart = plan?.weekStartDate ? plan.weekStartDate.slice(0, 10) : null;
  const weekEnd = weekStart
    ? (() => {
        const d = new Date(weekStart);
        d.setDate(d.getDate() + 6);
        return d.toISOString().slice(0, 10);
      })()
    : null;

  // Helper: check if a date range overlaps with the selected week
  const overlapsWeek = (start: string, end: string) => {
    if (!weekStart || !weekEnd) return true;
    const s = start.slice(0, 10);
    const e = end.slice(0, 10);
    return s <= weekEnd && e >= weekStart;
  };

  // Group absences and vacations by employee — filtered to selected week
  const absencesByEmployee = (locationAbsences || []).reduce((acc, abs) => {
    if (!overlapsWeek(abs.startDate, abs.endDate)) return acc;
    if (!acc[abs.employeeId]) acc[abs.employeeId] = [];
    acc[abs.employeeId].push(abs);
    return acc;
  }, {} as Record<string, Absence[]>);

  const vacationsByEmployee = (locationVacations || []).reduce((acc, vac) => {
    if (!overlapsWeek(vac.startDate, vac.endDate)) return acc;
    if (!acc[vac.employeeId]) acc[vac.employeeId] = [];
    acc[vac.employeeId].push(vac);
    return acc;
  }, {} as Record<string, Vacation[]>);

  // Group active meetings by employee (only active ones)
  const meetingsByEmployee = (() => {
    const map: Record<string, RecurringMeeting[]> = {};
    if (!allMeetings) return map;
    for (const meeting of allMeetings) {
      if (!meeting.isActive) continue;
      for (const p of meeting.participants) {
        if (!map[p.employeeId]) map[p.employeeId] = [];
        map[p.employeeId].push(meeting);
      }
    }
    return map;
  })();

  // Group cross-location slots by employee
  const crossSlotsByEmployee = (crossLocationSlots || []).reduce((acc, slot) => {
    if (!slot.assignedEmployeeId) return acc;
    if (!acc[slot.assignedEmployeeId]) acc[slot.assignedEmployeeId] = [];
    acc[slot.assignedEmployeeId].push(slot);
    return acc;
  }, {} as Record<string, CrossLocationSlot[]>);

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

  const approveDayMutation = useMutation({
    mutationFn: ({ weekPlanId, date }: { weekPlanId: string; date: string }) =>
      schedulingApi.approveDay(weekPlanId, date),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['week-plan', selectedPlanId] });
    },
  });

  const acknowledgeConflictMutation = useMutation({
    mutationFn: ({ slotId, acknowledge }: { slotId: string; acknowledge: boolean }) =>
      schedulingApi.acknowledgeConflict(slotId, acknowledge),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['week-plan', selectedPlanId] });
    },
  });

  const copyPlanMutation = useMutation({
    mutationFn: (targetWeekStartDate: string) =>
      schedulingApi.copyWeekPlan(selectedPlanId, targetWeekStartDate),
    onSuccess: (newPlan) => {
      queryClient.invalidateQueries({ queryKey: ['week-plans', selectedLocationId] });
      setSelectedPlanId(newPlan.id);
      setShowCopyPicker(false);
    },
  });

  // Fetch templates for location
  const { data: templates } = useQuery({
    queryKey: ['templates', selectedLocationId],
    queryFn: () => schedulingApi.listTemplates(selectedLocationId),
    enabled: !!selectedLocationId,
  });

  const saveTemplateMutation = useMutation({
    mutationFn: (name: string) => schedulingApi.createTemplate(selectedPlanId, name),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['templates', selectedLocationId] });
      setShowTemplateSave(false);
      setTemplateName('');
    },
  });

  const applyTemplateMutation = useMutation({
    mutationFn: (templateId: string) => schedulingApi.applyTemplate(selectedPlanId, templateId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['week-plan', selectedPlanId] });
      setShowTemplateApply(false);
    },
  });

  const deleteTemplateMutation = useMutation({
    mutationFn: (templateId: string) => schedulingApi.deleteTemplate(templateId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['templates', selectedLocationId] });
    },
  });

  // Drag-and-drop handlers
  const handleDragStart = useCallback((employee: { id: string; firstName: string; lastName: string }) => {
    setDragEmployee({ id: employee.id, name: `${employee.firstName} ${employee.lastName}` });
  }, []);

  const handleDrop = useCallback(
    (targetSlotId: string, targetEmployeeId: string | null) => {
      if (dragEmployee) {
        // Sidebar employee → slot
        assignSlotMutation.mutate({ slotId: targetSlotId, employeeId: dragEmployee.id });
        setDragEmployee(null);
      } else if (dragSourceSlot) {
        if (dragSourceSlot.slotId === targetSlotId) return; // dropped on itself
        if (targetEmployeeId) {
          // Swap: assign source slot the target's employee, assign target slot the source's employee
          assignSlotMutation.mutate({ slotId: dragSourceSlot.slotId, employeeId: targetEmployeeId });
          assignSlotMutation.mutate({ slotId: targetSlotId, employeeId: dragSourceSlot.employeeId });
        } else {
          // Move: assign target the source's employee, clear source
          assignSlotMutation.mutate({ slotId: targetSlotId, employeeId: dragSourceSlot.employeeId });
          assignSlotMutation.mutate({ slotId: dragSourceSlot.slotId, employeeId: null });
        }
        setDragSourceSlot(null);
      }
    },
    [dragEmployee, dragSourceSlot, assignSlotMutation],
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

  // Calculate total and assigned hours for the plan header
  const planHours = plan?.slots.reduce((acc, slot) => {
    const [sh, sm] = slot.startTime.split(':').map(Number);
    const [eh, em] = slot.endTime.split(':').map(Number);
    const hours = (eh * 60 + em - (sh * 60 + sm)) / 60;
    acc.total += hours;
    if (slot.assignedEmployeeId) acc.assigned += hours;
    return acc;
  }, { total: 0, assigned: 0 }) || { total: 0, assigned: 0 };

  const conflictMap = conflicts.reduce((acc, c) => {
    if (!acc[c.slotId]) acc[c.slotId] = [];
    acc[c.slotId].push(c);
    return acc;
  }, {} as Record<string, ConflictInfo[]>);

  const formatDate = (dateStr: string) => {
    const d = new Date(dateStr);
    return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  };

  // Generate weeks for the next 12 months (ISO weeks, starting Monday)
  const generateWeeks = useCallback(() => {
    const weeks: Array<{ weekNum: number; year: number; monday: string; sunday: string; label: string }> = [];
    // Start from the Monday of the current week
    const now = new Date();
    const dayOfWeek = now.getDay();
    const monday = new Date(now);
    monday.setDate(now.getDate() - ((dayOfWeek + 6) % 7)); // go back to Monday
    monday.setHours(0, 0, 0, 0);

    for (let i = 0; i < 52; i++) {
      const weekMonday = new Date(monday);
      weekMonday.setDate(monday.getDate() + i * 7);
      const weekSunday = new Date(weekMonday);
      weekSunday.setDate(weekMonday.getDate() + 6);

      // ISO week number
      const jan4 = new Date(weekMonday.getFullYear(), 0, 4);
      const startOfISOYear = new Date(jan4);
      startOfISOYear.setDate(jan4.getDate() - ((jan4.getDay() + 6) % 7));
      const weekNum = Math.ceil(((weekMonday.getTime() - startOfISOYear.getTime()) / 86400000 + 1) / 7);

      const fmt = (d: Date) => `${d.getDate().toString().padStart(2, '0')}.${(d.getMonth() + 1).toString().padStart(2, '0')}.`;
      const mondayStr = weekMonday.toISOString().slice(0, 10);
      const year = weekMonday.getMonth() === 11 && weekNum === 1 ? weekMonday.getFullYear() + 1 : weekMonday.getFullYear();

      weeks.push({
        weekNum,
        year,
        monday: mondayStr,
        sunday: weekSunday.toISOString().slice(0, 10),
        label: `KW ${weekNum} — ${fmt(weekMonday)} - ${fmt(weekSunday)}${weekSunday.getFullYear()}`,
      });
    }
    return weeks;
  }, []);

  // Compute which employees are available for the hovered slot
  const availableForSlot = (() => {
    if (!hoveredSlot || !locationEmployees) return null;
    const slotDate = hoveredSlot.date;
    const slotDow = new Date(slotDate + 'T00:00:00').getDay();
    const slotStart = hoveredSlot.startTime;
    const slotEnd = hoveredSlot.endTime;

    const available = new Set<string>();
    for (const emp of locationEmployees) {
      // 1. Check availability covers the slot time on this day of week
      const hasAvailability = emp.availabilities.some(
        (av) => av.dayOfWeek === slotDow && av.startTime <= slotStart && av.endTime >= slotEnd,
      );
      if (!hasAvailability) continue;

      // 2. Check no absence overlaps
      const empAbs = absencesByEmployee[emp.id] || [];
      const hasAbsenceConflict = empAbs.some((abs) => {
        const absStart = abs.startDate.slice(0, 10);
        const absEnd = abs.endDate.slice(0, 10);
        if (slotDate < absStart || slotDate > absEnd) return false;
        // If absence has specific times, check time overlap
        if (abs.startTime && abs.endTime) {
          return abs.startTime < slotEnd && abs.endTime > slotStart;
        }
        // Full-day absence
        return true;
      });
      if (hasAbsenceConflict) continue;

      // 3. Check no vacation overlaps
      const empVacs = vacationsByEmployee[emp.id] || [];
      const hasVacationConflict = empVacs.some((vac) => {
        const vacStart = vac.startDate.slice(0, 10);
        const vacEnd = vac.endDate.slice(0, 10);
        return slotDate >= vacStart && slotDate <= vacEnd;
      });
      if (hasVacationConflict) continue;

      // 4. Check no meeting overlaps (recurring meetings on this date)
      const empMeetings = meetingsByEmployee[emp.id] || [];
      const hasMeetingConflict = empMeetings.some(
        (m) => meetingOccursOnDate(m, slotDate) && slotStart < m.endTime && slotEnd > m.startTime,
      );
      if (hasMeetingConflict) continue;

      available.add(emp.id);
    }
    return available;
  })();

  return (
    <div>
      <div className="flex items-center gap-3 mb-6">
        <div className="w-10 h-10 rounded-lg bg-blue-100 flex items-center justify-center">
          <CalendarDays className="w-5 h-5 text-blue-600" />
        </div>
        <h1 className="text-2xl font-bold text-gray-900">{t('nav.scheduling')}</h1>
      </div>

      {/* Location & Week selector */}
      <div className="bg-white rounded-lg shadow p-4 mb-6 flex flex-wrap gap-4 items-end">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">{t('nav.locations')}</label>
          <select
            value={selectedLocationId}
            onChange={(e) => {
              setSelectedLocationId(e.target.value);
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
          <div className="relative ml-auto">
            <button
              onClick={() => { setShowWeekPicker(!showWeekPicker); setWeekFilter(''); }}
              disabled={createPlanMutation.isPending}
              className="flex items-center gap-1.5 bg-blue-600 text-white px-4 py-2 rounded-md text-sm font-medium hover:bg-blue-700 disabled:opacity-50 shadow-sm"
            >
              <Plus className="w-4 h-4" />
              {t('schedule.createPlan')}
            </button>
            {showWeekPicker && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setShowWeekPicker(false)} />
                <div className="absolute right-0 top-full mt-1 w-80 bg-white border border-gray-200 rounded-lg shadow-xl z-50 p-2">
                  <input
                    type="text"
                    autoFocus
                    placeholder={t('schedule.searchWeek')}
                    value={weekFilter}
                    onChange={(e) => setWeekFilter(e.target.value)}
                    className="w-full rounded-md border border-gray-300 px-3 py-1.5 text-sm focus:border-blue-500 focus:outline-none mb-2"
                  />
                  <div className="max-h-64 overflow-y-auto space-y-0.5">
                    {generateWeeks()
                      .filter((w) => !weekFilter || w.label.toLowerCase().includes(weekFilter.toLowerCase()))
                      .map((w) => {
                        const exists = weekPlans?.some((wp) => wp.weekStartDate.slice(0, 10) === w.monday);
                        return (
                          <button
                            key={w.monday}
                            disabled={exists}
                            onClick={() => {
                              setNewWeekDate(w.monday);
                              createPlanMutation.mutate(
                                { locationId: selectedLocationId, weekStartDate: w.monday },
                                { onSuccess: () => setShowWeekPicker(false) },
                              );
                            }}
                            className={`w-full text-left px-3 py-1.5 rounded text-sm transition-colors ${
                              exists
                                ? 'text-gray-400 bg-gray-50 cursor-not-allowed'
                                : 'text-gray-700 hover:bg-blue-50 hover:text-blue-700'
                            }`}
                          >
                            {w.label}
                            {exists && <span className="ml-1 text-xs text-gray-400">({t('schedule.exists')})</span>}
                          </button>
                        );
                      })}
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Week Plan Detail */}
      {plan && (
        <div className="flex gap-6">
          {/* Main Schedule Grid */}
          <div className="flex-1">
            {/* Toolbar */}
            <div className="bg-white rounded-lg shadow p-3 mb-4 space-y-2">
              {/* Row 1: Info + primary actions */}
              <div className="flex items-center justify-between gap-3">
                <div className="flex gap-2 items-center min-w-0">
                  <span className="text-sm font-medium text-gray-700 truncate">
                    {plan.location.name} — {formatDate(plan.weekStartDate)}
                  </span>
                  <span className={`text-xs font-medium px-2 py-0.5 rounded whitespace-nowrap ${
                    planHours.assigned === planHours.total
                      ? 'bg-green-100 text-green-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}>
                    {parseFloat(planHours.assigned.toFixed(1))}/{parseFloat(planHours.total.toFixed(1))}h
                  </span>
                  {plan.isReleased && (
                    <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-green-100 text-green-800 whitespace-nowrap">
                      {t('schedule.released')}
                    </span>
                  )}
                </div>
                <div className="flex gap-1.5 items-center">
                  <button
                    onClick={() => autoAssignMutation.mutate(plan.id)}
                    disabled={autoAssignMutation.isPending}
                    className="flex items-center gap-1 bg-indigo-600 text-white px-2.5 py-1 rounded text-xs font-medium hover:bg-indigo-700 disabled:opacity-50 whitespace-nowrap"
                  >
                    <Wand2 className="w-3.5 h-3.5" />
                    {autoAssignMutation.isPending ? '...' : t('schedule.autoAssign')}
                  </button>
                  <button
                    onClick={() => conflictMutation.mutate(plan.id)}
                    disabled={conflictMutation.isPending}
                    className="flex items-center gap-1 bg-orange-500 text-white px-2.5 py-1 rounded text-xs font-medium hover:bg-orange-600 disabled:opacity-50 whitespace-nowrap"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    {t('schedule.checkConflicts')}
                  </button>
                  <button
                    onClick={() =>
                      updatePlanMutation.mutate({
                        id: plan.id,
                        data: { isReleased: !plan.isReleased },
                      })
                    }
                    className={`flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium whitespace-nowrap ${
                      plan.isReleased
                        ? 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                        : 'bg-green-600 text-white hover:bg-green-700'
                    }`}
                  >
                    {plan.isReleased ? <Lock className="w-3.5 h-3.5" /> : <Send className="w-3.5 h-3.5" />}
                    {plan.isReleased ? t('schedule.unrelease') : t('schedule.release')}
                  </button>
                </div>
              </div>
              {/* Row 2: Secondary actions */}
              <div className="flex items-center gap-1.5 border-t border-gray-100 pt-2">
                {/* Copy Plan */}
                <div className="relative">
                  <button
                    onClick={() => { setShowCopyPicker(!showCopyPicker); setCopyWeekFilter(''); }}
                    disabled={copyPlanMutation.isPending}
                    className="flex items-center gap-1 bg-cyan-600 text-white px-2.5 py-1 rounded text-xs font-medium hover:bg-cyan-700 disabled:opacity-50 whitespace-nowrap"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {copyPlanMutation.isPending ? '...' : t('schedule.copyPlan')}
                  </button>
                  {showCopyPicker && (
                    <>
                      <div className="fixed inset-0 z-40" onClick={() => setShowCopyPicker(false)} />
                      <div className="absolute left-0 top-full mt-1 w-80 bg-white border border-gray-200 rounded-lg shadow-xl z-50 p-2">
                        <input
                          type="text"
                          autoFocus
                          placeholder={t('schedule.copyTarget')}
                          value={copyWeekFilter}
                          onChange={(e) => setCopyWeekFilter(e.target.value)}
                          className="w-full rounded-md border border-gray-300 px-3 py-1.5 text-sm focus:border-blue-500 focus:outline-none mb-2"
                        />
                        <div className="max-h-64 overflow-y-auto space-y-0.5">
                          {generateWeeks()
                            .filter((w) => !copyWeekFilter || w.label.toLowerCase().includes(copyWeekFilter.toLowerCase()))
                            .map((w) => {
                              const exists = weekPlans?.some((wp) => wp.weekStartDate.slice(0, 10) === w.monday);
                              return (
                                <button
                                  key={w.monday}
                                  disabled={exists}
                                  onClick={() => copyPlanMutation.mutate(w.monday)}
                                  className={`w-full text-left px-3 py-1.5 rounded text-sm transition-colors ${
                                    exists
                                      ? 'text-gray-400 bg-gray-50 cursor-not-allowed'
                                      : 'text-gray-700 hover:bg-cyan-50 hover:text-cyan-700'
                                  }`}
                                >
                                  {w.label}
                                  {exists && <span className="ml-1 text-xs text-gray-400">({t('schedule.exists')})</span>}
                                </button>
                              );
                            })}
                        </div>
                      </div>
                    </>
                  )}
                </div>

                {/* Save as Template */}
                <div className="relative">
                  <button
                    onClick={() => { setShowTemplateSave(!showTemplateSave); setTemplateName(''); }}
                    className="flex items-center gap-1 bg-purple-600 text-white px-2.5 py-1 rounded text-xs font-medium hover:bg-purple-700 whitespace-nowrap"
                  >
                    <BookTemplate className="w-3.5 h-3.5" />
                    {t('schedule.saveTemplate')}
                  </button>
                  {showTemplateSave && (
                    <>
                      <div className="fixed inset-0 z-40" onClick={() => setShowTemplateSave(false)} />
                      <div className="absolute left-0 top-full mt-1 w-64 bg-white border border-gray-200 rounded-lg shadow-xl z-50 p-3">
                        <label className="block text-sm font-medium text-gray-700 mb-1">{t('schedule.templateName')}</label>
                        <input
                          type="text"
                          autoFocus
                          value={templateName}
                          onChange={(e) => setTemplateName(e.target.value)}
                          placeholder={t('schedule.templateName')}
                          className="w-full rounded-md border border-gray-300 px-3 py-1.5 text-sm focus:border-purple-500 focus:outline-none mb-2"
                        />
                        <button
                          onClick={() => templateName.trim() && saveTemplateMutation.mutate(templateName.trim())}
                          disabled={!templateName.trim() || saveTemplateMutation.isPending}
                          className="w-full bg-purple-600 text-white px-3 py-1.5 rounded text-sm font-medium hover:bg-purple-700 disabled:opacity-50"
                        >
                          {saveTemplateMutation.isPending ? '...' : t('common.save')}
                        </button>
                      </div>
                    </>
                  )}
                </div>

                {/* Apply Template */}
                <div className="relative">
                  <button
                    onClick={() => setShowTemplateApply(!showTemplateApply)}
                    className="flex items-center gap-1 bg-violet-600 text-white px-2.5 py-1 rounded text-xs font-medium hover:bg-violet-700 whitespace-nowrap"
                  >
                    <Layers className="w-3.5 h-3.5" />
                    {t('schedule.applyTemplate')}
                  </button>
                  {showTemplateApply && (
                    <>
                      <div className="fixed inset-0 z-40" onClick={() => setShowTemplateApply(false)} />
                      <div className="absolute left-0 top-full mt-1 w-72 bg-white border border-gray-200 rounded-lg shadow-xl z-50 p-2">
                        {templates && templates.length > 0 ? (
                          <div className="max-h-64 overflow-y-auto space-y-1">
                            {templates.map((tmpl) => (
                              <div key={tmpl.id} className="flex items-center justify-between px-3 py-2 rounded hover:bg-violet-50 group">
                                <button
                                  onClick={() => applyTemplateMutation.mutate(tmpl.id)}
                                  disabled={applyTemplateMutation.isPending}
                                  className="text-left flex-1 text-sm text-gray-700"
                                >
                                  <div className="font-medium">{tmpl.name}</div>
                                  <div className="text-xs text-gray-400">{tmpl._count.slots} {t('schedule.slots')}</div>
                                </button>
                                <button
                                  onClick={(e) => { e.stopPropagation(); deleteTemplateMutation.mutate(tmpl.id); }}
                                  className="text-red-400 hover:text-red-600 opacity-0 group-hover:opacity-100 ml-2"
                                  title={t('common.delete')}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="px-3 py-4 text-sm text-gray-400 text-center">{t('schedule.noTemplates')}</div>
                        )}
                      </div>
                    </>
                  )}
                </div>

                {/* Export dropdown */}
                <div className="relative">
                  <button
                    onClick={() => setShowExportMenu(!showExportMenu)}
                    className="flex items-center gap-1 bg-gray-600 text-white px-2.5 py-1 rounded text-xs font-medium hover:bg-gray-700 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {t('schedule.export')}
                  </button>
                  {showExportMenu && (
                    <>
                      <div className="fixed inset-0 z-40" onClick={() => setShowExportMenu(false)} />
                      <div className="absolute left-0 top-full mt-1 w-64 bg-white border border-gray-200 rounded-lg shadow-xl z-50 py-1">
                        <div className="px-3 py-1.5 text-[10px] font-semibold text-gray-400 uppercase tracking-wider">{t('schedule.exportPlanOnly')}</div>
                        <button
                          onClick={() => { schedulingApi.exportPdf(plan.id, false); setShowExportMenu(false); }}
                          className="w-full text-left px-4 py-1.5 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2"
                        >
                          <FileText className="w-4 h-4 text-red-500" />
                          {t('schedule.exportPdf')}
                        </button>
                        <button
                          onClick={() => { schedulingApi.exportExcel(plan.id, false); setShowExportMenu(false); }}
                          className="w-full text-left px-4 py-1.5 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2"
                        >
                          <FileSpreadsheet className="w-4 h-4 text-green-500" />
                          {t('schedule.exportExcel')}
                        </button>
                        <div className="border-t border-gray-100 my-1" />
                        <div className="px-3 py-1.5 text-[10px] font-semibold text-gray-400 uppercase tracking-wider">{t('schedule.exportWithBlockers')}</div>
                        <button
                          onClick={() => { schedulingApi.exportPdf(plan.id, true); setShowExportMenu(false); }}
                          className="w-full text-left px-4 py-1.5 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2"
                        >
                          <FileText className="w-4 h-4 text-red-500" />
                          {t('schedule.exportPdf')}
                        </button>
                        <button
                          onClick={() => { schedulingApi.exportExcel(plan.id, true); setShowExportMenu(false); }}
                          className="w-full text-left px-4 py-1.5 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2"
                        >
                          <FileSpreadsheet className="w-4 h-4 text-green-500" />
                          {t('schedule.exportExcel')}
                        </button>
                      </div>
                    </>
                  )}
                </div>

                <div className="ml-auto">
                  <button
                    onClick={() => {
                      if (confirm(t('schedule.deleteConfirm'))) deletePlanMutation.mutate(plan.id);
                    }}
                    className="flex items-center gap-1 bg-red-600 text-white px-2.5 py-1 rounded text-xs font-medium hover:bg-red-700 whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {t('common.delete')}
                  </button>
                </div>
              </div>
            </div>

            {/* Tab bar */}
            <div className="flex border-b border-gray-200 mb-4">
              <button
                onClick={() => setActiveTab('schedule')}
                className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
                  activeTab === 'schedule'
                    ? 'border-blue-600 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                {t('schedule.tabSchedule')}
              </button>
              <button
                onClick={() => setActiveTab('activity')}
                className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
                  activeTab === 'activity'
                    ? 'border-blue-600 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                {t('schedule.tabActivity')}
              </button>
            </div>

            {/* Activity Log Tab */}
            {activeTab === 'activity' && (
              <div className="bg-white rounded-lg shadow p-4">
                <h3 className="text-sm font-semibold text-gray-700 mb-4">{t('schedule.activityLog')}</h3>
                {activitiesLoading && (
                  <div className="text-gray-500 text-sm">{t('common.loading')}</div>
                )}
                {!activitiesLoading && (!activities || activities.length === 0) && (
                  <div className="text-gray-400 text-sm">{t('schedule.noActivities')}</div>
                )}
                {!activitiesLoading && activities && activities.length > 0 && (
                  <div className="space-y-2 max-h-[600px] overflow-y-auto">
                    {activities.map((entry) => {
                      const color = ACTIVITY_COLORS[entry.action] || 'text-gray-600';
                      const icon = ACTIVITY_ICONS[entry.action] || '?';
                      const relTime = new Date(entry.createdAt).toLocaleString();
                      return (
                        <div key={entry.id} className="flex items-start gap-3 py-2 border-b border-gray-100 last:border-0">
                          <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 bg-gray-100 ${color}`}>
                            {icon}
                          </span>
                          <div className="flex-1 min-w-0">
                            <div className={`text-sm ${color}`}>
                              {translateActivity(entry, t)}
                            </div>
                            <div className="text-xs text-gray-400 mt-0.5">
                              {entry.user ? `${entry.user.firstName} ${entry.user.lastName}` : 'System'}
                              {' — '}
                              {relTime}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Conflict summary */}
            {activeTab === 'schedule' && (
            <>
            {conflicts.length > 0 && (() => {
              const acknowledgedSlotIds = new Set(
                plan?.slots.filter((s) => s.conflictAcknowledged).map((s) => s.id) || [],
              );
              const activeConflicts = conflicts.filter((c) => !acknowledgedSlotIds.has(c.slotId));
              if (activeConflicts.length === 0) return null;
              return (
                <div className="bg-red-50 border border-red-200 rounded-lg p-3 mb-4">
                  <h3 className="text-sm font-semibold text-red-800 mb-2">
                    {activeConflicts.length} {t('schedule.conflictsFound')}
                  </h3>
                  <ul className="text-xs text-red-700 space-y-1 max-h-32 overflow-y-auto">
                    {activeConflicts.map((c, i) => (
                      <li key={i}>
                        {c.date} {c.startTime}-{c.endTime}: {translateConflictDetail(c, t)}
                        {c.absenceNote && <span className="ml-1 italic">({c.absenceNote})</span>}
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })()}

            {/* Day columns */}
            <div className="space-y-4">
              {Object.entries(slotsByDate)
                .sort(([a], [b]) => a.localeCompare(b))
                .map(([date, slots]) => {
                  const hasApprovable = slots.some((s) => s.status === 'AUTO_SUGGESTED' || s.status === 'SELF_SUGGESTED');
                  return (
                  <div key={date} className="bg-white rounded-lg shadow overflow-hidden">
                    <div className="bg-gray-50 px-4 py-2 border-b border-gray-200 flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-gray-700">{formatDate(date)}</h3>
                      {hasApprovable && (
                        <button
                          onClick={() => approveDayMutation.mutate({ weekPlanId: plan.id, date })}
                          disabled={approveDayMutation.isPending}
                          className="text-xs font-medium text-green-700 bg-green-100 hover:bg-green-200 px-2 py-0.5 rounded disabled:opacity-50"
                        >
                          {t('schedule.approveDay')}
                        </button>
                      )}
                    </div>
                    <div className="p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2">
                      {slots.map((slot) => (
                        <div
                          key={slot.id}
                          draggable={!!slot.assignedEmployeeId}
                          onDragStart={(e) => {
                            if (slot.assignedEmployeeId) {
                              setDragSourceSlot({ slotId: slot.id, employeeId: slot.assignedEmployeeId });
                              setDragEmployee(null);
                              e.dataTransfer.effectAllowed = 'move';
                            }
                          }}
                          onDragEnd={() => setDragSourceSlot(null)}
                          onMouseEnter={() => setHoveredSlot({ date: slot.date.split('T')[0], startTime: slot.startTime, endTime: slot.endTime })}
                          onMouseLeave={() => setHoveredSlot(null)}
                          className={`border rounded-md p-2 text-xs transition-all duration-150 ${
                            slot.needsSubstitute
                              ? 'bg-orange-50 border-orange-300 text-orange-800'
                              : slot.status === 'CONFLICT' && slot.conflictAcknowledged
                                ? 'bg-yellow-50 border-yellow-300 text-yellow-800'
                                : STATUS_COLORS[slot.status]
                          } ${
                            !slot.assignedEmployeeId ? 'border-dashed' : 'cursor-grab'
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
                            handleDrop(slot.id, slot.assignedEmployeeId);
                          }}
                        >
                          <div className="flex justify-between items-start mb-1">
                            <span className="font-medium">{slot.startTime} - {slot.endTime}</span>
                            {slot.needsSubstitute ? (
                              <span className="text-[10px] uppercase font-semibold text-orange-600">
                                {t('schedule.substituteNeeded')}
                              </span>
                            ) : (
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

                          {slot.assignedEmployee ? (
                            <div
                              onMouseEnter={() => setHoveredEmployeeId(slot.assignedEmployeeId)}
                              onMouseLeave={() => setHoveredEmployeeId(null)}
                            >
                              <div className="flex items-center justify-between">
                                <span className="cursor-default">{slot.assignedEmployee.firstName} {slot.assignedEmployee.lastName}</span>
                                <div className="flex items-center gap-1 ml-1">
                                  {(slot.status === 'AUTO_SUGGESTED' || slot.status === 'SELF_SUGGESTED') && (
                                    <button
                                      onClick={() => assignSlotMutation.mutate({ slotId: slot.id, employeeId: slot.assignedEmployeeId })}
                                      className="text-green-600 hover:text-green-800"
                                      title={t('schedule.approve')}
                                    >
                                      ✓
                                    </button>
                                  )}
                                  <button
                                    onClick={() => assignSlotMutation.mutate({ slotId: slot.id, employeeId: null })}
                                    className="text-red-500 hover:text-red-700"
                                    title={t('schedule.unassign')}
                                  >
                                    x
                                  </button>
                                </div>
                              </div>
                            </div>
                          ) : (
                            <div className="text-gray-400 italic">{t('schedule.unassignedSlot')}</div>
                          )}

                          {/* Conflict indicator */}
                          {(slot.status === 'CONFLICT' || conflictMap[slot.id]) && (
                            <div className="relative mt-1 group">
                              <div className="flex items-center gap-1">
                                {!slot.conflictAcknowledged ? (
                                  <button
                                    onClick={() => acknowledgeConflictMutation.mutate({ slotId: slot.id, acknowledge: true })}
                                    className="text-[9px] px-1.5 py-0.5 rounded bg-red-100 text-red-700 hover:bg-red-200 hover:text-red-800 font-medium"
                                    title={t('schedule.acknowledgeConflict')}
                                  >
                                    {t('schedule.acknowledgeConflict')}
                                  </button>
                                ) : (
                                  <button
                                    onClick={() => acknowledgeConflictMutation.mutate({ slotId: slot.id, acknowledge: false })}
                                    className="text-[9px] px-1.5 py-0.5 rounded bg-yellow-100 text-yellow-700 hover:bg-yellow-200 hover:text-yellow-800 font-medium"
                                    title={t('schedule.unacknowledgeConflict')}
                                  >
                                    {t('schedule.unacknowledgeConflict')}
                                  </button>
                                )}
                              </div>
                              {conflictMap[slot.id] && (
                                <div className="absolute left-0 bottom-full mb-1 w-56 bg-red-50 border border-red-300 rounded-md shadow-lg p-2 z-50 hidden group-hover:block text-[11px] text-red-800">
                                  {conflictMap[slot.id].map((c, i) => (
                                    <div key={i} className="mb-1 last:mb-0">
                                      {translateConflictDetail(c, t)}
                                      {c.absenceNote && <div className="italic text-red-600">({c.absenceNote})</div>}
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}

                          {/* Suggestions */}
                          {slot.suggestions.length > 0 && (
                            <div className="mt-1 border-t border-gray-200 pt-1">
                              {slot.suggestions.map((s) => (
                                <div key={s.id} className="flex items-center justify-between text-[10px]">
                                  <span>
                                    {s.employee.firstName} {s.employee.lastName}
                                    {s.suggestedBy === 'EMPLOYEE' ? ` (${t('schedule.suggestionSelf')})` : ` (${t('schedule.suggestionAuto')})`}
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
                  );
                })}
            </div>

            {Object.keys(slotsByDate).length === 0 && (
              <div className="bg-white rounded-lg shadow p-8 text-center text-gray-500">
                {t('schedule.noSlots')}
              </div>
            )}
            </>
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
                  const empCrossSlots = crossSlotsByEmployee[emp.id] || [];
                  const empMeetingsAll = meetingsByEmployee[emp.id] || [];
                  // Filter to meetings that actually occur in the selected week
                  const empMeetings = weekStart
                    ? empMeetingsAll.filter((m) => {
                        for (let i = 0; i < 7; i++) {
                          const d = new Date(weekStart);
                          d.setDate(d.getDate() + i);
                          if (meetingOccursOnDate(m, d.toISOString().slice(0, 10))) return true;
                        }
                        return false;
                      })
                    : empMeetingsAll;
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
                            : availableForSlot
                              ? availableForSlot.has(emp.id)
                                ? 'bg-green-50 border-green-400 ring-1 ring-green-400'
                                : 'bg-gray-50 border-gray-200 opacity-40'
                              : 'bg-gray-50 border-gray-200 hover:bg-gray-100'
                        }`}
                      >
                        <span>{emp.firstName} {emp.lastName}</span>
                        <span className="text-xs text-gray-500">
                          {parseFloat((employeeHours[emp.id] || 0).toFixed(1))}
                          {emp.maxDeployableHours != null ? `/${parseFloat(Number(emp.maxDeployableHours).toFixed(1))}` : ''}h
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
                              <div className="space-y-1">
                                {empAbsences.map((abs) => (
                                  <div key={abs.id} className="text-gray-700">
                                    <div className="flex items-center gap-1.5">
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
                                    {(abs.startTime || abs.endTime) && (
                                      <div className="ml-3.5 text-gray-500">
                                        {abs.startTime && abs.endTime
                                          ? `${abs.startTime} - ${abs.endTime}`
                                          : abs.startTime
                                            ? `${t('absence.startTime')}: ${abs.startTime}`
                                            : `${t('absence.endTime')}: ${abs.endTime}`}
                                      </div>
                                    )}
                                    {abs.note && (
                                      <div className="ml-3.5 text-gray-400 italic">{abs.note}</div>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Vacations */}
                          {empVacations.length > 0 && (
                            <div className="mb-2">
                              <div className="font-semibold text-gray-600 mb-1">{t('absence.vacations')}</div>
                              <div className="space-y-1">
                                {empVacations.map((vac) => (
                                  <div key={vac.id} className="text-gray-700">
                                    <div className="flex items-center gap-1.5">
                                      <span className="w-2 h-2 rounded-full flex-shrink-0 bg-blue-400" />
                                      <span className="text-gray-500">
                                        {vac.startDate.slice(0, 10)} - {vac.endDate.slice(0, 10)}
                                      </span>
                                    </div>
                                    {vac.note && (
                                      <div className="ml-3.5 text-gray-400 italic">{vac.note}</div>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Meetings */}
                          {empMeetings.length > 0 && (
                            <div className="mb-2">
                              <div className="font-semibold text-gray-600 mb-1 flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                {t('meeting.title')}
                              </div>
                              <div className="space-y-1">
                                {empMeetings.map((m) => (
                                  <div key={m.id} className="text-gray-700">
                                    <div className="flex items-center gap-1.5">
                                      <span className="w-2 h-2 rounded-full flex-shrink-0 bg-purple-400" />
                                      <span className="font-medium">{m.name}</span>
                                    </div>
                                    <div className="ml-3.5 text-gray-500">
                                      {t(`employee.${DAY_NAMES[m.dayOfWeek]}`)} {m.startTime} - {m.endTime}
                                      {m.recurrenceWeeks > 1 && (
                                        <span className="ml-1 text-gray-400">
                                          ({m.recurrenceWeeks === 2
                                            ? t('meeting.every2Weeks')
                                            : m.recurrenceWeeks === 3
                                              ? t('meeting.every3Weeks')
                                              : t('meeting.every4Weeks')})
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Cross-Location Assignments */}
                          {empCrossSlots.length > 0 && (
                            <div className="mb-2">
                              <div className="font-semibold text-gray-600 mb-1">{t('schedule.otherLocations')}</div>
                              <div className="space-y-0.5">
                                {empCrossSlots.map((cs) => (
                                  <div key={cs.id} className="flex items-center gap-1.5 text-gray-700">
                                    <span className="w-2 h-2 rounded-full flex-shrink-0 bg-cyan-400" />
                                    <span className="font-medium">{cs.locationName}</span>
                                    <span className="text-gray-500">
                                      {new Date(cs.date).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })} {cs.startTime}-{cs.endTime}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {empAbsences.length === 0 && empVacations.length === 0 && empMeetings.length === 0 && empCrossSlots.length === 0 && (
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
