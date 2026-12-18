import React, { useEffect, useMemo, useState } from 'react';
import { User } from '../../lib/authTypes';
import { formatClassSection } from '../../lib/studentDisplay';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CalendarCheck2,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  Filter,
  Lock,
  LogIn,
  LogOut,
  Printer,
  RotateCcw,
  Save,
  Search,
  UserCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  createNotification,
  createSchoolRecord,
  listSchoolSubcollection,
  updateSchoolRecord,
} from '../../lib/erpDb';
import { getClassSortOrder, normalizeGradeKey } from '../../lib/academicCatalog';
import { formatDateIN } from '../../lib/dateFormat';
import { downloadCsv, downloadXlsx, generateAttendanceRegisterPdf } from '../../lib/exports';
import {
  calculateDetailedAttendanceMetrics,
  DEFAULT_ATTENDANCE_POLICY,
  EmployeeAttendanceStatus,
  extractCalendarDataFromEvents,
  isAttendanceMetaRecord,
  resolveCalendarDay,
} from '../../lib/attendanceEngine';
import { useSchoolModules } from '../../lib/ModuleAccessContext';
import { AttachmentItem, hasModulePermission, isHrRoleSession, PortalSession, SchoolEntityDoc } from '../../lib/types';
import {
  ConfirmDialog,
  ExportMenu,
  IndianDateInput,
  KebabActionMenu,
  Modal,
  SearchableSelect,
  StatusBadge,
} from '../../components/UiPrimitives';

type AttendanceStatus = 'present' | 'absent' | 'late' | 'half_day' | 'leave';
type DraftAttendanceStatus = AttendanceStatus | 'not_marked';

interface RosterDraftEntry {
  status: DraftAttendanceStatus;
  inTime: string;
  outTime: string;
  lateMinutes: number;
  earlyDepartureMinutes: number;
  workingHours: number;
  isLate: boolean;
  missingCheckout: boolean;
  remarks: string;
  overtimeHours?: string;
}

type PendingBulkAction =
  | { kind: 'mark_all_present' }
  | { kind: 'mark_selected_present' }
  | { kind: 'mark_all_absent' }
  | { kind: 'mark_selected_absent' }
  | { kind: 'bulk_status' }
  | { kind: 'bulk_remarks' };

const STATUS_SELECT_OPTIONS: Array<{ value: AttendanceStatus; label: string }> = [
  { value: 'present', label: 'Present' },
  { value: 'absent', label: 'Absent' },
  { value: 'half_day', label: 'Half Day' },
  { value: 'leave', label: 'Leave' },
  { value: 'late', label: 'Late' },
];

function isWorkedStatus(status: DraftAttendanceStatus): boolean {
  return status === 'present' || status === 'half_day' || status === 'late';
}

function toEngineStatus(status: DraftAttendanceStatus): EmployeeAttendanceStatus | 'not_marked' {
  if (status === 'leave') return 'paid_leave';
  return status;
}

function getInitials(name?: string): string {
  const parts = String(name || 'U').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatTime12h(hhmm?: string): string {
  const clean = String(hhmm || '').trim();
  const match = /^(\d{1,2}):(\d{2})$/.exec(clean);
  if (!match) return '--:--';
  const h24 = Number(match[1]);
  const mins = match[2];
  if (Number.isNaN(h24) || h24 < 0 || h24 > 23) return '--:--';
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${mins} ${period}`;
}

function getCurrentHhMm(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

function addHoursToHhMm(hhmm: string, hoursToAdd: number): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || '').trim());
  if (!m) return '13:00';
  const total = (Number(m[1]) * 60 + Number(m[2]) + Math.round(hoursToAdd * 60)) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

function statusPillClasses(status: DraftAttendanceStatus): string {
  switch (status) {
    case 'present':
      return 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/45';
    case 'absent':
      return 'bg-rose-500/20 text-rose-200 border border-rose-400/45';
    case 'half_day':
    case 'late':
      return 'bg-amber-500/20 text-amber-200 border border-amber-400/45';
    case 'leave':
      return 'bg-violet-500/20 text-violet-200 border border-violet-400/45';
    default:
      return 'bg-slate-600/30 text-slate-300 border border-slate-400/35';
  }
}

function statusSelectClasses(status: DraftAttendanceStatus): string {
  if (status === 'present') return 'border-emerald-500/60 text-emerald-200';
  if (status === 'absent') return 'border-rose-500/60 text-rose-200';
  if (status === 'half_day' || status === 'late') return 'border-amber-500/60 text-amber-200';
  if (status === 'leave') return 'border-violet-500/60 text-violet-200';
  return 'border-slate-500/45 text-slate-300';
}

function formatStatusLabel(status: DraftAttendanceStatus): string {
  switch (status) {
    case 'not_marked':
      return 'Not Marked';
    case 'half_day':
      return 'Half Day';
    default:
      return status.charAt(0).toUpperCase() + status.slice(1);
  }
}

export function AttendanceView({
  session,
  authUser,
  notify,
  restrictedClassIds,
  currentStaffId,
  staffAttendanceOnly = false,
  studentAttendanceOnly = false,
}: {
  session: PortalSession;
  authUser: User;
  notify: (msg: string, type?: 'success' | 'error') => void;
  restrictedClassIds?: string[];
  currentStaffId?: string;
  staffAttendanceOnly?: boolean;
  studentAttendanceOnly?: boolean;
}) {
  const { isSubcollectionEnabled, isModuleEnabled, enabledModules, hasAccess, actorPermissions } = useSchoolModules();
  const isSchoolAdmin = session.roleKey === 'school_admin' || session.permissions.includes('*') || actorPermissions.includes('*');
  const isHrRole = isHrRoleSession(session);
  const isTeacherActor =
    session.roleKey === 'teacher' || String(session.roleName || '').toLowerCase().includes('teacher');
  const effectiveStaffOnly = staffAttendanceOnly || (!studentAttendanceOnly && isHrRole);
  const hasStudentWriteAccess =
    isSchoolAdmin ||
    session.roleKey === 'principal' ||
    hasAccess('attendance', 'create') ||
    hasAccess('attendance', 'edit') ||
    (isModuleEnabled('attendance') && actorPermissions.includes('attendance.mark')) ||
    isTeacherActor;
  const canMarkStudentAttendance = !effectiveStaffOnly && hasStudentWriteAccess && (!isHrRole || isSchoolAdmin);
  const canManageStaffAttendance =
    !studentAttendanceOnly &&
    (isSchoolAdmin ||
      isHrRole ||
      session.roleKey === 'principal' ||
      hasModulePermission(session, 'leave_hr', 'approve'));

  const [mode, setMode] = useState<'students' | 'staff'>(
    studentAttendanceOnly ? 'students' : effectiveStaffOnly ? 'staff' : 'students',
  );
  const [staffRoleFilter, setStaffRoleFilter] = useState<'all' | 'teachers' | 'non_teaching'>('all');
  const [classes, setClasses] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [students, setStudents] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [staff, setStaff] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [substitutions, setSubstitutions] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [attendanceDocs, setAttendanceDocs] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [staffAttendanceDocs, setStaffAttendanceDocs] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [overtimeDocs, setOvertimeDocs] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [leaveRequests, setLeaveRequests] = useState<Array<SchoolEntityDoc<any>>>([]);
  const [calendarEvents, setCalendarEvents] = useState<Array<SchoolEntityDoc<any>>>([]);

  const [selectedClassId, setSelectedClassId] = useState('');
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().slice(0, 10));
  const [searchQuery, setSearchQuery] = useState('');
  const [showSummaryMore, setShowSummaryMore] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [showBulkTools, setShowBulkTools] = useState(false);
  const [isEditingSubmitted, setIsEditingSubmitted] = useState(false);
  const [showReadOnlySubmitted, setShowReadOnlySubmitted] = useState(false);
  const [submitConfirmOpen, setSubmitConfirmOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'all' | DraftAttendanceStatus>('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);

  const [bulkStatus, setBulkStatus] = useState<AttendanceStatus>('present');
  const [bulkInTime, setBulkInTime] = useState(DEFAULT_ATTENDANCE_POLICY.shiftStart);
  const [bulkOutTime, setBulkOutTime] = useState(DEFAULT_ATTENDANCE_POLICY.shiftEnd);
  const [bulkRemarks, setBulkRemarks] = useState('');

  const [baselineDraft, setBaselineDraft] = useState<Record<string, RosterDraftEntry>>({});
  const [draft, setDraft] = useState<Record<string, RosterDraftEntry>>({});
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [detailPerson, setDetailPerson] = useState<SchoolEntityDoc<any> | null>(null);
  const [pendingBulkConfirm, setPendingBulkConfirm] = useState<PendingBulkAction | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (studentAttendanceOnly) {
      setMode('students');
    } else if (effectiveStaffOnly) {
      setMode('staff');
    } else if (!canManageStaffAttendance) {
      setMode('students');
    }
  }, [studentAttendanceOnly, effectiveStaffOnly, canManageStaffAttendance]);

  async function loadAll() {
    try {
      const [cls, st, sf, subs, att, sAtt, ot, lvs, calEv] = await Promise.all([
        isSubcollectionEnabled('classes') ? listSchoolSubcollection(session.schoolId, 'classes', authUser).catch(() => []) : Promise.resolve([]),
        isSubcollectionEnabled('students') ? listSchoolSubcollection(session.schoolId, 'students', authUser).catch(() => []) : Promise.resolve([]),
        !studentAttendanceOnly && isSubcollectionEnabled('staff') ? listSchoolSubcollection(session.schoolId, 'staff', authUser).catch(() => []) : Promise.resolve([]),
        isSubcollectionEnabled('substitutions') ? listSchoolSubcollection(session.schoolId, 'substitutions', authUser).catch(() => []) : Promise.resolve([]),
        isSubcollectionEnabled('attendance') ? listSchoolSubcollection(session.schoolId, 'attendance', authUser).catch(() => []) : Promise.resolve([]),
        !studentAttendanceOnly && canManageStaffAttendance && isSubcollectionEnabled('staff_attendance')
          ? listSchoolSubcollection(session.schoolId, 'staff_attendance', authUser).catch(() => [])
          : Promise.resolve([]),
        !studentAttendanceOnly && canManageStaffAttendance && isSubcollectionEnabled('overtime_entries')
          ? listSchoolSubcollection(session.schoolId, 'overtime_entries', authUser).catch(() => [])
          : Promise.resolve([]),
        isSubcollectionEnabled('leave_requests')
          ? listSchoolSubcollection(session.schoolId, 'leave_requests', authUser).catch(() => [])
          : Promise.resolve([]),
        isSubcollectionEnabled('calendar_events')
          ? listSchoolSubcollection(session.schoolId, 'calendar_events', authUser).catch(() => [])
          : Promise.resolve([]),
      ]);
      setClasses(cls);
      setStudents(st.filter((x) => x.status !== 'ARCHIVED' && x.status !== 'TRANSFERRED'));
      setStaff(sf.filter((x) => x.status === 'ACTIVE'));
      setSubstitutions(subs);
      setAttendanceDocs(att);
      setStaffAttendanceDocs(sAtt.filter((rec) => !isAttendanceMetaRecord(rec)));
      setOvertimeDocs(ot);
      setLeaveRequests(lvs);
      setCalendarEvents(calEv);
    } catch (err: any) {
      notify(err?.message || 'Unable to load attendance roster.', 'error');
    }
  }

  useEffect(() => {
    loadAll();
  }, [session.schoolId, enabledModules.join(',')]);

  const calendarData = useMemo(
    () => extractCalendarDataFromEvents(calendarEvents, { useDefaultWeeklyOffWhenUnconfigured: true }),
    [calendarEvents],
  );
  const policy = calendarData.config.policy || DEFAULT_ATTENDANCE_POLICY;
  const calendarDay = useMemo(
    () => resolveCalendarDay(selectedDate, calendarData),
    [selectedDate, calendarData],
  );

  useEffect(() => {
    setBulkInTime(policy.shiftStart || DEFAULT_ATTENDANCE_POLICY.shiftStart);
    setBulkOutTime(policy.shiftEnd || DEFAULT_ATTENDANCE_POLICY.shiftEnd);
  }, [policy.shiftStart, policy.shiftEnd]);

  function getShiftTimes(person?: SchoolEntityDoc<any> | null) {
    const p = person?.payload || {};
    return {
      start: String((mode === 'staff' ? p.shiftStart : '') || policy.shiftStart || DEFAULT_ATTENDANCE_POLICY.shiftStart),
      end: String((mode === 'staff' ? p.shiftEnd : '') || policy.shiftEnd || DEFAULT_ATTENDANCE_POLICY.shiftEnd),
    };
  }

  function computeDraftEntry(
    person: SchoolEntityDoc<any> | null | undefined,
    status: DraftAttendanceStatus,
    inTime: string,
    outTime: string,
    remarks: string,
    overtimeHours?: string,
  ): RosterDraftEntry {
    const worked = isWorkedStatus(status);
    const cleanIn = worked ? inTime : '';
    const cleanOut = worked ? outTime : '';
    const { start, end } = getShiftTimes(person);
    const metrics = calculateDetailedAttendanceMetrics({
      status: toEngineStatus(status),
      inTime: cleanIn,
      outTime: cleanOut,
      calendarDayType: calendarDay.dayType,
      policy,
      shiftStart: start,
      shiftEnd: end,
      breakMinutes: mode === 'students' ? 0 : policy.breakMinutes ?? 0,
      graceMinutes: policy.graceMinutes ?? DEFAULT_ATTENDANCE_POLICY.graceMinutes,
    });
    return {
      status,
      inTime: cleanIn,
      outTime: cleanOut,
      lateMinutes: cleanIn ? metrics.lateMinutes : 0,
      earlyDepartureMinutes: cleanIn && cleanOut ? metrics.earlyDepartureMinutes : 0,
      workingHours: cleanIn && cleanOut ? metrics.workingHours : 0,
      isLate: Boolean(cleanIn && metrics.lateMinutes > 0),
      missingCheckout: Boolean(worked && cleanIn && !cleanOut),
      remarks,
      overtimeHours,
    };
  }

  const myStaff = useMemo(
    () =>
      staff.find(
        (s) =>
          s.payload?.memberId === session.memberId ||
          String(s.payload?.email || '').toLowerCase() === session.memberEmail.toLowerCase(),
      ),
    [staff, session.memberId, session.memberEmail],
  );

  // Selected date's substitute assignments for this teacher
  const mySubstituteClassesForDate = useMemo(() => {
    const myIds = new Set<string>(
      [myStaff?.id, currentStaffId, session.memberId].filter((x): x is string => Boolean(x)),
    );
    const myEmailLower = String(session.memberEmail || '').trim().toLowerCase();
    const myNameLower = String(session.name || '').trim().toLowerCase();
    return substitutions.filter((sub) => {
      if (sub.status === 'CANCELLED' || sub.status === 'REJECTED') return false;
      if (String(sub.payload?.date || '').slice(0, 10) !== selectedDate) return false;
      const subId = String(sub.payload?.substituteTeacherId || sub.payload?.substituteStaffId || '').trim();
      const matchId = Boolean(subId && myIds.has(subId));
      const subEmail = String(sub.payload?.substituteEmail || sub.payload?.substituteTeacherEmail || '').trim().toLowerCase();
      const matchEmail = Boolean(subEmail && myEmailLower && subEmail === myEmailLower);
      const subName = String(sub.payload?.substituteTeacherName || sub.payload?.substituteName || '').trim().toLowerCase();
      const matchName = Boolean(subName && myNameLower && subName === myNameLower);
      return matchId || matchEmail || matchName;
    });
  }, [substitutions, selectedDate, myStaff, currentStaffId, session.memberId, session.memberEmail, session.name]);

  const substituteClassIdSet = useMemo(
    () => new Set(mySubstituteClassesForDate.map((s) => s.payload?.classId).filter(Boolean)),
    [mySubstituteClassesForDate],
  );

  const activeSubRecord = useMemo(
    () => (selectedClassId ? mySubstituteClassesForDate.find((s) => s.payload?.classId === selectedClassId) || null : null),
    [mySubstituteClassesForDate, selectedClassId],
  );

  const availableClasses = useMemo(() => {
    const base = !restrictedClassIds
      ? classes
      : classes.filter((c) => {
          const merged = new Set([...restrictedClassIds, ...Array.from(substituteClassIdSet)]);
          return merged.has(c.id);
        });
    return [...base].sort(
      (a, b) =>
        getClassSortOrder(a.payload?.name || '') - getClassSortOrder(b.payload?.name || '') ||
        String(a.payload?.name || '').localeCompare(String(b.payload?.name || '')),
    );
  }, [classes, restrictedClassIds, substituteClassIdSet]);

  useEffect(() => {
    if (!availableClasses.length) {
      if (selectedClassId) setSelectedClassId('');
      return;
    }
    if (!selectedClassId || !availableClasses.some((c) => c.id === selectedClassId)) {
      setSelectedClassId(availableClasses[0].id);
    }
  }, [availableClasses, selectedClassId]);

  const classRoster = useMemo(() => {
    if (restrictedClassIds && !availableClasses.length) return [];
    if (!selectedClassId) {
      if (!restrictedClassIds) return students;
      const ids = new Set(availableClasses.map((c) => c.id));
      const gKeys = new Set(availableClasses.map((c) => normalizeGradeKey(c.payload?.name || '')).filter(Boolean));
      return students.filter(
        (s) =>
          ids.has(s.payload?.classId) ||
          (!s.payload?.classId && gKeys.has(normalizeGradeKey(s.payload?.gradeKey || s.payload?.className || ''))),
      );
    }
    const selClass = classes.find((c) => c.id === selectedClassId);
    const selGradeKey = selClass ? normalizeGradeKey(selClass.payload?.name || '') : '';
    return students.filter(
      (s) =>
        s.payload?.classId === selectedClassId ||
        (!s.payload?.classId &&
          selGradeKey &&
          normalizeGradeKey(s.payload?.gradeKey || s.payload?.className || '') === selGradeKey),
    );
  }, [students, classes, selectedClassId, restrictedClassIds, availableClasses]);

  const filteredStaff = useMemo(() => {
    if (staffRoleFilter === 'teachers') {
      return staff.filter((s) => s.payload?.roleKey === 'teacher' || s.payload?.isTeacher);
    }
    if (staffRoleFilter === 'non_teaching') {
      return staff.filter((s) => s.payload?.roleKey !== 'teacher' && !s.payload?.isTeacher);
    }
    return staff;
  }, [staff, staffRoleFilter]);

  // Approved leave lookup for selected date (supports both students and staff)
  const approvedLeaveLookup = useMemo(() => {
    const studentById = new Map<string, SchoolEntityDoc<any>>();
    const staffById = new Map<string, SchoolEntityDoc<any>>();
    const staffByEmail = new Map<string, SchoolEntityDoc<any>>();
    for (const lv of leaveRequests) {
      const status = String(lv.status || lv.payload?.status || '').toUpperCase();
      if (status !== 'APPROVED') continue;
      const from = String(lv.payload?.fromDate || '').slice(0, 10);
      const to = String(lv.payload?.toDate || '').slice(0, 10);
      if (!from || !to || selectedDate < from || selectedDate > to) continue;
      if (lv.payload?.studentId) {
        studentById.set(String(lv.payload.studentId), lv);
      }
      if (lv.payload?.staffId) {
        staffById.set(String(lv.payload.staffId), lv);
      }
      if (!lv.payload?.studentId) {
        const email = String(lv.payload?.staffEmail || lv.userEmail || '').trim().toLowerCase();
        if (email) staffByEmail.set(email, lv);
      }
    }
    return { studentById, staffById, staffByEmail };
  }, [leaveRequests, selectedDate]);

  function getApprovedLeaveForPerson(person?: SchoolEntityDoc<any> | null): SchoolEntityDoc<any> | undefined {
    if (!person) return undefined;
    if (mode === 'students') {
      return approvedLeaveLookup.studentById.get(person.id);
    }
    const byId = approvedLeaveLookup.staffById.get(person.id);
    if (byId) return byId;
    const email = String(person.payload?.email || '').trim().toLowerCase();
    return email ? approvedLeaveLookup.staffByEmail.get(email) : undefined;
  }

  function isPersonOnApprovedLeave(personId: string): boolean {
    if (mode === 'students') {
      return approvedLeaveLookup.studentById.has(personId);
    }
    if (approvedLeaveLookup.staffById.has(personId)) return true;
    const person = filteredStaff.find((s) => s.id === personId);
    return Boolean(getApprovedLeaveForPerson(person));
  }

  function toggleExpandRow(personId: string) {
    setExpandedIds((prev) => ({ ...prev, [personId]: !prev[personId] }));
  }

  // Hydrate baseline + draft whenever class, date, filter, policy, or attendance mode changes
  useEffect(() => {
    const next: Record<string, RosterDraftEntry> = {};
    if (mode === 'students') {
      for (const st of classRoster) {
        const existing = attendanceDocs.find(
          (a) => a.payload?.studentId === st.id && a.payload?.date === selectedDate,
        );
        const approvedLv = approvedLeaveLookup.studentById.get(st.id);
        const rawStatus = String(existing?.payload?.status || '').toLowerCase() as AttendanceStatus;
        const resolvedStatus: DraftAttendanceStatus = rawStatus || (approvedLv ? 'leave' : 'not_marked');
        const inTime = String(existing?.payload?.inTime || existing?.payload?.checkInTime || '');
        const outTime = String(existing?.payload?.outTime || existing?.payload?.checkOutTime || '');
        const remarks = existing?.payload?.remarks || (approvedLv ? `Approved: ${approvedLv.payload?.leaveType || 'Leave'}` : '');
        next[st.id] = computeDraftEntry(st, resolvedStatus, inTime, outTime, remarks);
      }
    } else {
      for (const sf of filteredStaff) {
        const existing = staffAttendanceDocs.find(
          (a) => a.payload?.staffId === sf.id && a.payload?.date === selectedDate,
        );
        const email = String(sf.payload?.email || '').trim().toLowerCase();
        const approvedLv =
          approvedLeaveLookup.staffById.get(sf.id) || (email ? approvedLeaveLookup.staffByEmail.get(email) : undefined);
        const rawStatus = String(existing?.payload?.status || '').toLowerCase();
        const normalized: DraftAttendanceStatus =
          rawStatus === 'paid_leave' || rawStatus === 'unpaid_leave'
            ? 'leave'
            : (rawStatus as AttendanceStatus) || (approvedLv ? 'leave' : 'not_marked');
        const inTime = String(existing?.payload?.inTime || existing?.payload?.checkInTime || '');
        const outTime = String(existing?.payload?.outTime || existing?.payload?.checkOutTime || '');
        const remarks = existing?.payload?.remarks || (approvedLv ? `Approved: ${approvedLv.payload?.leaveType || 'Leave'}` : '');
        const ot = existing?.payload?.overtimeHours !== undefined ? String(existing.payload.overtimeHours) : '0';
        next[sf.id] = computeDraftEntry(sf, normalized, inTime, outTime, remarks, ot);
      }
    }
    setBaselineDraft(next);
    setDraft(next);
    setSelectedIds({});
  }, [
    mode,
    selectedClassId,
    selectedDate,
    classRoster,
    filteredStaff,
    attendanceDocs,
    staffAttendanceDocs,
    approvedLeaveLookup,
    policy.shiftStart,
    policy.shiftEnd,
    policy.graceMinutes,
    policy.breakMinutes,
    calendarDay.dayType,
  ]);

  const baseRoster = mode === 'students' ? classRoster : filteredStaff;

  const searchFilteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return baseRoster;
    return baseRoster.filter((person) => {
      const p = person.payload || {};
      const blob =
        mode === 'students'
          ? `${p.name || ''} ${p.fatherName || ''} ${p.guardianName || ''} ${p.rollNo || ''} ${p.admissionNo || ''} ${p.className || ''} ${p.guardianPhone || ''}`
          : `${p.name || ''} ${p.fatherName || ''} ${p.employeeCode || ''} ${p.phone || p.mobile || ''} ${p.departmentName || ''} ${p.designation || p.roleKey || ''}`;
      return blob.toLowerCase().includes(q);
    });
  }, [baseRoster, searchQuery, mode]);

  const activeRows = useMemo(() => {
    if (statusFilter === 'all') return searchFilteredRows;
    return searchFilteredRows.filter((person) => {
      if (statusFilter === 'leave' && getApprovedLeaveForPerson(person)) return true;
      return (draft[person.id]?.status || 'not_marked') === statusFilter;
    });
  }, [searchFilteredRows, statusFilter, draft, approvedLeaveLookup, mode]);

  // Reset edit/preview toggle when switching class, date, or attendance mode
  useEffect(() => {
    setIsEditingSubmitted(false);
    setShowReadOnlySubmitted(false);
  }, [mode, selectedClassId, selectedDate]);

  // Reset pagination when filters change
  useEffect(() => {
    setPage(1);
  }, [mode, selectedClassId, selectedDate, staffRoleFilter, searchQuery, statusFilter, pageSize]);

  const totalPages = Math.max(1, Math.ceil(activeRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedRows = activeRows.slice((safePage - 1) * pageSize, safePage * pageSize);

  const eligibleActiveRows = useMemo(
    () => activeRows.filter((r) => !getApprovedLeaveForPerson(r)),
    [activeRows, approvedLeaveLookup, mode],
  );
  const excludedApprovedLeaveCount = activeRows.length - eligibleActiveRows.length;

  const selectedKeys = useMemo(
    () => eligibleActiveRows.filter((r) => selectedIds[r.id]).map((r) => r.id),
    [eligibleActiveRows, selectedIds],
  );
  const allSelected = eligibleActiveRows.length > 0 && selectedKeys.length === eligibleActiveRows.length;

  const dirtyIds = useMemo(() => {
    const ids = new Set<string>();
    for (const person of baseRoster) {
      const base = baselineDraft[person.id];
      const cur = draft[person.id];
      if (!base || !cur) continue;
      if (
        base.status !== cur.status ||
        base.inTime !== cur.inTime ||
        base.outTime !== cur.outTime ||
        base.remarks !== cur.remarks ||
        (base.overtimeHours || '0') !== (cur.overtimeHours || '0')
      ) {
        ids.add(person.id);
      }
    }
    return ids;
  }, [baseRoster, baselineDraft, draft]);

  const hasUnsavedChanges = dirtyIds.size > 0;

  const isSavedForDate = useMemo(() => {
    if (mode === 'students') {
      return classRoster.some((st) =>
        attendanceDocs.some((a) => a.payload?.studentId === st.id && a.payload?.date === selectedDate),
      );
    }
    return filteredStaff.some((sf) =>
      staffAttendanceDocs.some((a) => a.payload?.staffId === sf.id && a.payload?.date === selectedDate),
    );
  }, [mode, classRoster, filteredStaff, attendanceDocs, staffAttendanceDocs, selectedDate]);

  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const nextDateIso = useMemo(() => {
    const dt = new Date(`${selectedDate}T00:00:00Z`);
    if (Number.isNaN(dt.getTime())) return '';
    dt.setUTCDate(dt.getUTCDate() + 1);
    return dt.toISOString().slice(0, 10);
  }, [selectedDate]);

  const canRoleEdit = mode !== 'students' || canMarkStudentAttendance;
  const isEditable =
    canRoleEdit && !(isSavedForDate && showReadOnlySubmitted && !isEditingSubmitted);
  const hideMarkingWorkspace =
    isSavedForDate && !hasUnsavedChanges && !isEditingSubmitted && !showReadOnlySubmitted;
  const nounPlural = mode === 'students' ? 'students' : 'employees';
  const nounLabel = mode === 'students' ? 'Students' : 'Employees';

  function updatePersonRow(
    personId: string,
    patch: Partial<Pick<RosterDraftEntry, 'status' | 'inTime' | 'outTime' | 'remarks' | 'overtimeHours'>>,
  ) {
    if (!isEditable || isPersonOnApprovedLeave(personId)) return;
    const person = baseRoster.find((r) => r.id === personId);
    setDraft((prev) => {
      const cur = prev[personId] || computeDraftEntry(person, 'not_marked', '', '', '', mode === 'staff' ? '0' : undefined);
      const nextStatus = patch.status !== undefined ? patch.status : cur.status;
      const nextIn = patch.inTime !== undefined ? patch.inTime : cur.inTime;
      const nextOut = patch.outTime !== undefined ? patch.outTime : cur.outTime;
      const nextRemarks = patch.remarks !== undefined ? patch.remarks : cur.remarks;
      const nextOt = patch.overtimeHours !== undefined ? patch.overtimeHours : cur.overtimeHours;
      return {
        ...prev,
        [personId]: computeDraftEntry(person, nextStatus, nextIn, nextOut, nextRemarks, nextOt),
      };
    });
  }

  function handleStatusSelect(person: SchoolEntityDoc<any>, nextStatus: DraftAttendanceStatus) {
    if (!isEditable || getApprovedLeaveForPerson(person)) return;
    const { start, end } = getShiftTimes(person);
    setDraft((prev) => {
      const cur = prev[person.id] || computeDraftEntry(person, 'not_marked', '', '', '', mode === 'staff' ? '0' : undefined);
      let nextIn = cur.inTime;
      let nextOut = cur.outTime;
      if (!isWorkedStatus(nextStatus)) {
        nextIn = '';
        nextOut = '';
      } else if (nextStatus === 'half_day') {
        nextIn = cur.inTime || start;
        nextOut = cur.outTime || addHoursToHhMm(nextIn, 4);
      } else {
        nextIn = cur.inTime || start;
        nextOut = cur.outTime || end;
      }
      return {
        ...prev,
        [person.id]: computeDraftEntry(person, nextStatus, nextIn, nextOut, cur.remarks, cur.overtimeHours),
      };
    });
  }

  function captureNowTime(personId: string, field: 'inTime' | 'outTime') {
    if (!isEditable || isPersonOnApprovedLeave(personId)) return;
    const nowHhMm = getCurrentHhMm();
    const person = baseRoster.find((r) => r.id === personId);
    setDraft((prev) => {
      const cur = prev[personId] || computeDraftEntry(person, 'not_marked', '', '', '', mode === 'staff' ? '0' : undefined);
      const nextStatus: DraftAttendanceStatus = isWorkedStatus(cur.status) ? cur.status : 'present';
      const nextIn = field === 'inTime' ? nowHhMm : cur.inTime;
      const nextOut = field === 'outTime' ? nowHhMm : cur.outTime;
      return {
        ...prev,
        [personId]: computeDraftEntry(person, nextStatus, nextIn, nextOut, cur.remarks, cur.overtimeHours),
      };
    });
  }

  function toggleSelectAll() {
    if (allSelected) {
      setSelectedIds({});
    } else {
      const next: Record<string, boolean> = {};
      for (const r of eligibleActiveRows) next[r.id] = true;
      setSelectedIds(next);
    }
  }

  function getBulkTargetIds(onlySelected: boolean): string[] {
    const raw = onlySelected && selectedKeys.length > 0 ? selectedKeys : eligibleActiveRows.map((r) => r.id);
    return raw.filter((id) => !isPersonOnApprovedLeave(id));
  }

  function applyStatusToRows(
    status: AttendanceStatus,
    onlySelected: boolean,
    customTimes?: { inTime: string; outTime: string },
  ) {
    const targets = getBulkTargetIds(onlySelected);
    if (!targets.length) {
      if (excludedApprovedLeaveCount > 0) {
        notify(`${nounLabel} on approved leave are automatically excluded from bulk attendance actions.`);
      }
      return;
    }
    setDraft((prev) => {
      const updated = { ...prev };
      for (const key of targets) {
        const person = baseRoster.find((r) => r.id === key);
        const cur = updated[key] || computeDraftEntry(person, 'not_marked', '', '', '', mode === 'staff' ? '0' : undefined);
        const { start, end } = getShiftTimes(person);
        let nextIn = cur.inTime;
        let nextOut = cur.outTime;
        if (!isWorkedStatus(status)) {
          nextIn = '';
          nextOut = '';
        } else if (customTimes) {
          nextIn = customTimes.inTime;
          nextOut = customTimes.outTime;
        } else if (status === 'half_day') {
          nextIn = cur.inTime || start;
          nextOut = cur.outTime || addHoursToHhMm(nextIn, 4);
        } else {
          nextIn = cur.inTime || start;
          nextOut = cur.outTime || end;
        }
        updated[key] = computeDraftEntry(person, status, nextIn, nextOut, cur.remarks, cur.overtimeHours);
      }
      return updated;
    });
    notify(`Applied ${formatStatusLabel(status)} to ${targets.length} ${mode === 'students' ? 'student(s)' : 'staff member(s)'}. Click Save Attendance to confirm.`);
  }

  function applyRemarksToRows() {
    const note = bulkRemarks.trim();
    if (!note) return;
    const targets = getBulkTargetIds(selectedKeys.length > 0);
    if (!targets.length) {
      if (excludedApprovedLeaveCount > 0) {
        notify(`${nounLabel} on approved leave are automatically excluded from bulk actions.`);
      }
      return;
    }
    setDraft((prev) => {
      const updated = { ...prev };
      for (const key of targets) {
        const person = baseRoster.find((r) => r.id === key);
        const cur = updated[key] || computeDraftEntry(person, 'not_marked', '', '', '', mode === 'staff' ? '0' : undefined);
        updated[key] = { ...cur, remarks: note };
      }
      return updated;
    });
    setBulkRemarks('');
    notify(`Applied remark to ${targets.length} ${mode === 'students' ? 'student(s)' : 'staff member(s)'}. Click Save Attendance to confirm.`);
  }

  function resetChanges() {
    setDraft(baselineDraft);
    setSelectedIds({});
    notify('Reverted unsaved attendance edits.');
  }

  async function saveAttendance() {
    if (mode === 'students' && !canMarkStudentAttendance) {
      notify('You do not have permission to mark student attendance.', 'error');
      return;
    }
    const rows = activeRows.filter(
      (r) => !getApprovedLeaveForPerson(r) && (draft[r.id]?.status || 'not_marked') !== 'not_marked',
    );
    if (!rows.length) {
      notify(
        `Mark attendance for at least one eligible ${mode === 'students' ? 'student' : 'staff member'} (or use Mark All Present) before saving.`,
        'error',
      );
      return;
    }

    if (mode === 'staff') {
      for (const person of rows) {
        const entry = draft[person.id];
        if (entry?.status === 'present' && (!entry.inTime || !entry.outTime)) {
          notify(`Check In and Check Out are required for ${person.payload?.name || 'staff member'} when marked Present.`, 'error');
          return;
        }
      }
    }

    setSaving(true);
    try {
      const selectedClass = classes.find((c) => c.id === selectedClassId);
      const selClassLabel = selectedClass
        ? `${selectedClass.payload?.name} ${selectedClass.payload?.section || ''}`.trim()
        : 'All Classes';

      for (const person of rows) {
        const entry = draft[person.id]!;
        if (entry.status === 'not_marked') continue;
        if (mode === 'students') {
          const existing = attendanceDocs.find(
            (a) => a.payload?.studentId === person.id && a.payload?.date === selectedDate,
          );
          const payload = {
            studentId: person.id,
            studentName: person.payload?.name,
            rollNo: person.payload?.rollNo || person.payload?.admissionNo || '',
            classId: person.payload?.classId || selectedClassId || '',
            className: person.payload?.className || selClassLabel,
            date: selectedDate,
            status: entry.status,
            inTime: isWorkedStatus(entry.status) ? entry.inTime || '' : '',
            outTime: isWorkedStatus(entry.status) ? entry.outTime || '' : '',
            workingHours: isWorkedStatus(entry.status) ? entry.workingHours : 0,
            lateMinutes: isWorkedStatus(entry.status) ? entry.lateMinutes : 0,
            earlyDepartureMinutes: isWorkedStatus(entry.status) ? entry.earlyDepartureMinutes : 0,
            remarks: entry.remarks,
            markedBy: session.name,
            guardianEmail: person.payload?.guardianEmail || null,
          };
          if (existing) {
            await updateSchoolRecord({
              schoolId: session.schoolId,
              subcollection: 'attendance',
              docId: existing.id,
              fullPayload: payload,
              status: entry.status.toUpperCase(),
              userEmail: person.payload?.guardianEmail || null,
              authUser,
              auditAction: 'ATTENDANCE_UPDATED',
              actorName: session.name,
            });
          } else {
            await createSchoolRecord({
              schoolId: session.schoolId,
              subcollection: 'attendance',
              recordType: 'attendance',
              status: entry.status.toUpperCase(),
              userEmail: person.payload?.guardianEmail || null,
              payload,
              authUser,
              auditAction: 'ATTENDANCE_MARKED',
              actorName: session.name,
            });
          }
          if (entry.status === 'absent' && person.payload?.guardianEmail) {
            await createNotification(authUser, {
              schoolId: session.schoolId,
              schoolName: session.schoolName,
              userEmail: person.payload.guardianEmail,
              title: `Attendance Alert: ${person.payload?.name}`,
              body: `${person.payload?.name} was marked ABSENT on ${formatDateIN(selectedDate)} (${selClassLabel}). ${entry.remarks ? 'Note: ' + entry.remarks : ''}`,
              category: 'ATTENDANCE_ALERT',
              accessEmails: [person.payload.guardianEmail, session.authEmail],
            });
          }
        } else {
          const existing = staffAttendanceDocs.find(
            (a) => a.payload?.staffId === person.id && a.payload?.date === selectedDate,
          );
          const otHrs = Math.max(0, Number(entry.overtimeHours || 0));
          const otHourlyRate = Number(person.payload?.overtimeHourlyRate || 250);
          const payload = {
            staffId: person.id,
            staffName: person.payload?.name,
            departmentName: person.payload?.departmentName || 'General',
            roleKey: person.payload?.roleKey || 'staff',
            date: selectedDate,
            status: entry.status === 'leave' ? 'paid_leave' : entry.status,
            inTime: entry.inTime || '',
            outTime: entry.outTime || '',
            workingHours: entry.workingHours,
            lateMinutes: entry.lateMinutes,
            earlyDepartureMinutes: entry.earlyDepartureMinutes,
            overtimeHours: otHrs,
            remarks: entry.remarks,
            markedBy: session.name,
          };
          if (existing) {
            await updateSchoolRecord({
              schoolId: session.schoolId,
              subcollection: 'staff_attendance',
              docId: existing.id,
              fullPayload: { ...existing.payload, ...payload },
              status: payload.status.toUpperCase(),
              userEmail: person.payload?.email || null,
              authUser,
              auditAction: 'STAFF_ATTENDANCE_UPDATED',
              actorName: session.name,
            });
          } else {
            await createSchoolRecord({
              schoolId: session.schoolId,
              subcollection: 'staff_attendance',
              recordType: 'staff_attendance',
              status: payload.status.toUpperCase(),
              userEmail: person.payload?.email || null,
              payload,
              authUser,
              auditAction: 'STAFF_ATTENDANCE_MARKED',
              actorName: session.name,
            });
          }

          if (otHrs > 0) {
            const existingOt = overtimeDocs.find(
              (o) => o.payload?.staffId === person.id && o.payload?.date === selectedDate && o.payload?.source === 'checkin',
            );
            const otPayload = {
              staffId: person.id,
              staffName: person.payload?.name,
              staffEmail: person.payload?.email || null,
              date: selectedDate,
              hours: otHrs,
              hourlyRate: otHourlyRate,
              amount: Math.round(otHrs * otHourlyRate),
              reason: entry.remarks || 'HR Daily Attendance Overtime Log',
              reviewedBy: session.name,
              source: 'checkin',
            };
            if (existingOt) {
              await updateSchoolRecord({
                schoolId: session.schoolId,
                subcollection: 'overtime_entries',
                docId: existingOt.id,
                fullPayload: otPayload,
                status: 'APPROVED',
                authUser,
              });
            } else {
              await createSchoolRecord({
                schoolId: session.schoolId,
                subcollection: 'overtime_entries',
                recordType: 'overtime',
                status: 'APPROVED',
                userEmail: person.payload?.email || null,
                payload: otPayload,
                authUser,
              });
            }
          }
        }
      }
      await loadAll();
      setIsEditingSubmitted(false);
      setShowReadOnlySubmitted(false);
      notify(`${mode === 'students' ? 'Student' : 'Staff'} attendance saved for ${formatDateIN(selectedDate)} (${rows.length} record(s)).`);
    } catch (err: any) {
      notify(err?.message || 'Unable to save attendance.', 'error');
    } finally {
      setSaving(false);
    }
  }

  const prevDateIso = useMemo(() => {
    const dt = new Date(`${selectedDate}T00:00:00Z`);
    if (Number.isNaN(dt.getTime())) return '';
    dt.setUTCDate(dt.getUTCDate() - 1);
    return dt.toISOString().slice(0, 10);
  }, [selectedDate]);

  const stats = useMemo(() => {
    const scope = searchFilteredRows.map((r) => {
      if (getApprovedLeaveForPerson(r)) return 'leave' as DraftAttendanceStatus;
      return draft[r.id]?.status || 'not_marked';
    });
    const total = scope.length;
    const pct = (n: number) => (total > 0 ? Math.round((n / total) * 100) : 0);
    const present = scope.filter((s) => s === 'present').length;
    const absent = scope.filter((s) => s === 'absent').length;
    const late = scope.filter((s) => s === 'late').length;
    const halfDay = scope.filter((s) => s === 'half_day').length;
    const leave = scope.filter((s) => s === 'leave').length;
    const notMarked = scope.filter((s) => s === 'not_marked').length;

    let prevPresent = 0;
    let prevAbsent = 0;
    let prevLate = 0;
    let prevHalfDay = 0;
    let prevLeave = 0;
    let hasPrev = false;

    if (prevDateIso) {
      const docs = mode === 'students' ? attendanceDocs : staffAttendanceDocs;
      const idField = mode === 'students' ? 'studentId' : 'staffId';
      const idSet = new Set(searchFilteredRows.map((r) => r.id));
      for (const rec of docs) {
        if (rec.payload?.date !== prevDateIso) continue;
        if (!idSet.has(rec.payload?.[idField])) continue;
        hasPrev = true;
        const st = String(rec.payload?.status || '').toLowerCase();
        if (st === 'present') prevPresent += 1;
        else if (st === 'absent') prevAbsent += 1;
        else if (st === 'late') prevLate += 1;
        else if (st === 'half_day') prevHalfDay += 1;
        else if (st === 'leave' || st === 'paid_leave' || st === 'unpaid_leave') prevLeave += 1;
      }
    }

    return {
      total,
      present,
      absent,
      late,
      halfDay,
      leave,
      notMarked,
      presentPct: pct(present),
      absentPct: pct(absent),
      latePct: pct(late),
      halfDayPct: pct(halfDay),
      leavePct: pct(leave),
      notMarkedPct: pct(notMarked),
      presentDelta: hasPrev ? present - prevPresent : null,
      absentDelta: hasPrev ? absent - prevAbsent : null,
      lateDelta: hasPrev ? late - prevLate : null,
      halfDayDelta: hasPrev ? halfDay - prevHalfDay : null,
      leaveDelta: hasPrev ? leave - prevLeave : null,
    };
  }, [searchFilteredRows, draft, prevDateIso, mode, attendanceDocs, staffAttendanceDocs, approvedLeaveLookup]);

  function renderDeltaText(delta: number | null, invertGood = false) {
    if (delta === null) return <span className="text-[10px] text-slate-400">No prev day log</span>;
    if (delta === 0) return <span className="text-[10px] text-slate-400 tabular-nums">Same as prev day</span>;
    const good = invertGood ? delta < 0 : delta > 0;
    return (
      <span className={`text-[10px] font-semibold tabular-nums ${good ? 'text-emerald-300' : 'text-amber-300'}`}>
        {delta > 0 ? `+${delta}` : delta} vs prev day
      </span>
    );
  }

  const classLabel =
    mode === 'staff'
      ? staffRoleFilter === 'teachers'
        ? 'Teachers Only'
        : staffRoleFilter === 'non_teaching'
        ? 'Non-Teaching Staff'
        : 'All Teachers & Staff'
      : availableClasses.find((c) => c.id === selectedClassId)?.payload?.name || 'All Students';

  const isViewingSubClass = Boolean(selectedClassId && substituteClassIdSet.has(selectedClassId));
  const activeFilterCount =
    (searchQuery.trim() ? 1 : 0) +
    (statusFilter !== 'all' ? 1 : 0) +
    (mode === 'staff' && staffRoleFilter !== 'all' ? 1 : 0);

  function handleExportExcel() {
    downloadXlsx(
      `attendance-${classLabel.replace(/\s+/g, '-')}-${selectedDate}`,
      'Daily Attendance',
      ['ID / Roll', 'Name', 'Father / Guardian', 'Date', 'Check In', 'Check Out', 'Duration (h)', 'Status', 'Remarks'],
      activeRows.map((p) => {
        const row = draft[p.id];
        const isAppr = Boolean(getApprovedLeaveForPerson(p));
        return [
          p.payload?.rollNo || p.payload?.admissionNo || p.payload?.employeeCode || p.id,
          p.payload?.name || '',
          p.payload?.fatherName || p.payload?.guardianName || '',
          formatDateIN(selectedDate),
          isAppr ? '' : row?.inTime || '',
          isAppr ? '' : row?.outTime || '',
          isAppr ? 0 : row?.workingHours || 0,
          isAppr ? 'Approved Leave' : formatStatusLabel(row?.status || 'not_marked'),
          row?.remarks || '',
        ];
      }),
    );
  }

  function handleExportCsv() {
    downloadCsv(
      `attendance-${classLabel.replace(/\s+/g, '-')}-${selectedDate}`,
      ['ID / Roll', 'Name', 'Father / Guardian', 'Date', 'Check In', 'Check Out', 'Duration (h)', 'Status', 'Remarks'],
      activeRows.map((p) => {
        const row = draft[p.id];
        const isAppr = Boolean(getApprovedLeaveForPerson(p));
        return [
          p.payload?.rollNo || p.payload?.admissionNo || p.payload?.employeeCode || p.id,
          p.payload?.name || '',
          p.payload?.fatherName || p.payload?.guardianName || '',
          formatDateIN(selectedDate),
          isAppr ? '' : row?.inTime || '',
          isAppr ? '' : row?.outTime || '',
          isAppr ? 0 : row?.workingHours || 0,
          isAppr ? 'Approved Leave' : formatStatusLabel(row?.status || 'not_marked'),
          row?.remarks || '',
        ];
      }),
    );
  }

  function handleExportPdf() {
    generateAttendanceRegisterPdf({
      schoolName: session.schoolName,
      className: classLabel,
      date: formatDateIN(selectedDate),
      rows: activeRows.map((p) => {
        const row = draft[p.id];
        const isAppr = Boolean(getApprovedLeaveForPerson(p));
        const timeTag = !isAppr && (row?.inTime || row?.outTime)
          ? `[${row?.inTime || '--:--'}–${row?.outTime || '--:--'}]`
          : '';
        return {
          rollNo: p.payload?.rollNo || p.payload?.admissionNo || p.payload?.employeeCode || '—',
          studentName: p.payload?.name,
          status: isAppr
            ? 'approved leave'
            : row?.status === 'not_marked'
            ? 'not marked'
            : row?.status || 'not marked',
          remarks: [timeTag, row?.remarks || ''].filter(Boolean).join(' '),
        };
      }),
    });
  }

  const statusChips: Array<{
    key: DraftAttendanceStatus;
    label: string;
    count: number;
    activeClass: string;
    idleClass: string;
  }> = [
    {
      key: 'present',
      label: 'Present',
      count: stats.present,
      activeClass: 'bg-emerald-500 text-white border-emerald-400 shadow-sm',
      idleClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35 hover:bg-emerald-500/25',
    },
    {
      key: 'absent',
      label: 'Absent',
      count: stats.absent,
      activeClass: 'bg-rose-500 text-white border-rose-400 shadow-sm',
      idleClass: 'bg-rose-500/15 text-rose-300 border-rose-400/35 hover:bg-rose-500/25',
    },
    {
      key: 'half_day',
      label: 'Half Day',
      count: stats.halfDay,
      activeClass: 'bg-amber-500 text-white border-amber-400 shadow-sm',
      idleClass: 'bg-amber-500/15 text-amber-300 border-amber-400/35 hover:bg-amber-500/25',
    },
    {
      key: 'leave',
      label: 'Leave',
      count: stats.leave,
      activeClass: 'bg-violet-500 text-white border-violet-400 shadow-sm',
      idleClass: 'bg-violet-500/15 text-violet-300 border-violet-400/35 hover:bg-violet-500/25',
    },
    {
      key: 'late',
      label: 'Late',
      count: stats.late,
      activeClass: 'bg-amber-500 text-white border-amber-400 shadow-sm',
      idleClass: 'bg-amber-500/15 text-amber-200 border-amber-400/35 hover:bg-amber-500/25',
    },
    {
      key: 'not_marked',
      label: 'Not Marked',
      count: stats.notMarked,
      activeClass: 'bg-slate-600 text-white border-slate-400 shadow-sm',
      idleClass: 'bg-slate-500/15 text-slate-300 border-slate-400/30 hover:bg-slate-500/25',
    },
  ];

  const bulkConfirmMeta = useMemo(() => {
    if (!pendingBulkConfirm) return { title: '', message: '', confirmLabel: 'Confirm', danger: false };
    const isSel =
      pendingBulkConfirm.kind === 'mark_selected_present' ||
      pendingBulkConfirm.kind === 'mark_selected_absent' ||
      ((pendingBulkConfirm.kind === 'bulk_status' || pendingBulkConfirm.kind === 'bulk_remarks') && selectedKeys.length > 0);
    const count = isSel ? selectedKeys.length : eligibleActiveRows.length;
    const exclNote =
      !isSel && excludedApprovedLeaveCount > 0
        ? ` (${excludedApprovedLeaveCount} on approved leave automatically excluded)`
        : '';
    switch (pendingBulkConfirm.kind) {
      case 'mark_all_present':
      case 'mark_selected_present':
        return {
          title: `${isSel ? 'Mark Selected' : 'Mark All'} Present?`,
          message: `This applies "Present" to ${count} eligible visible ${nounPlural} on ${formatDateIN(selectedDate)}${exclNote}. You can review before clicking Save Attendance.`,
          confirmLabel: isSel ? `Apply to Selected (${count})` : `Mark All ${count}`,
          danger: false,
        };
      case 'mark_all_absent':
      case 'mark_selected_absent':
        return {
          title: `${isSel ? 'Mark Selected' : 'Mark All'} Absent?`,
          message: `This applies "Absent" to ${count} eligible visible ${nounPlural} on ${formatDateIN(selectedDate)}${exclNote}. You can review before clicking Save Attendance.`,
          confirmLabel: isSel ? `Apply to Selected (${count})` : `Mark All ${count}`,
          danger: true,
        };
      case 'bulk_status':
        return {
          title: `Apply "${formatStatusLabel(bulkStatus)}" to ${count} ${nounPlural}?`,
          message: isWorkedStatus(bulkStatus)
            ? `Sets status to "${formatStatusLabel(bulkStatus)}" with timing ${bulkInTime || '--:--'} – ${bulkOutTime || '--:--'} for ${count} eligible ${nounPlural}${exclNote}.`
            : `Sets status to "${formatStatusLabel(bulkStatus)}" for ${count} eligible ${nounPlural}${exclNote}.`,
          confirmLabel: `Apply to ${count}`,
          danger: bulkStatus === 'absent',
        };
      case 'bulk_remarks':
        return {
          title: `Apply Bulk Remark to ${count} ${nounPlural}?`,
          message: `Sets remark "${bulkRemarks.trim()}" on ${count} eligible ${nounPlural}${exclNote}.`,
          confirmLabel: `Apply Note (${count})`,
          danger: false,
        };
    }
  }, [pendingBulkConfirm, selectedKeys.length, eligibleActiveRows.length, excludedApprovedLeaveCount, nounPlural, selectedDate, bulkStatus, bulkInTime, bulkOutTime, bulkRemarks]);

  function executePendingBulk() {
    if (!pendingBulkConfirm) return;
    switch (pendingBulkConfirm.kind) {
      case 'mark_all_present':
        applyStatusToRows('present', false);
        break;
      case 'mark_selected_present':
        applyStatusToRows('present', true);
        break;
      case 'mark_all_absent':
        applyStatusToRows('absent', false);
        break;
      case 'mark_selected_absent':
        applyStatusToRows('absent', true);
        break;
      case 'bulk_status':
        applyStatusToRows(
          bulkStatus,
          selectedKeys.length > 0,
          isWorkedStatus(bulkStatus) ? { inTime: bulkInTime, outTime: bulkOutTime } : undefined,
        );
        break;
      case 'bulk_remarks':
        applyRemarksToRows();
        break;
    }
    setPendingBulkConfirm(null);
  }

  return (
    <div className="space-y-4 min-w-0 w-full">
      {/* Header + Date + Status + ExportMenu + Filters (Matched 1:1 with Employee Attendance) */}
      <div className="erp-glass rounded-2xl p-3.5 sm:p-5 space-y-3.5 sm:space-y-4 min-w-0 max-w-full">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 sm:gap-4 min-w-0">
          <div className="space-y-1 min-w-0">
            {!studentAttendanceOnly && (
              <div className="flex flex-wrap items-center gap-2 mb-2">
                {!effectiveStaffOnly && (
                  <button
                    type="button"
                    onClick={() => setMode('students')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition whitespace-nowrap cursor-pointer ${
                      mode === 'students'
                        ? 'bg-gradient-to-r from-[#0ba7ff] to-[#6d45f5] text-white'
                        : 'border border-[#284f86] bg-[#081530] text-slate-300'
                    }`}
                  >
                    Student Attendance
                  </button>
                )}
                {(canManageStaffAttendance || effectiveStaffOnly) && (
                  <button
                    type="button"
                    onClick={() => setMode('staff')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition whitespace-nowrap cursor-pointer ${
                      mode === 'staff'
                        ? 'bg-gradient-to-r from-[#0ba7ff] to-[#6d45f5] text-white'
                        : 'border border-[#284f86] bg-[#081530] text-slate-300'
                    }`}
                  >
                    {effectiveStaffOnly ? 'Staff Attendance (HR)' : 'Staff Attendance'}
                  </button>
                )}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2 min-w-0 break-words">
                <CalendarCheck2 className="w-5 h-5 text-cyan-400 shrink-0" />
                <span>{mode === 'students' ? 'Student Attendance' : 'Staff Daily Attendance'}</span>
              </h2>
              <StatusBadge status={hasUnsavedChanges ? 'DRAFT' : isSavedForDate ? 'SAVED' : 'DRAFT'} />
              {mode === 'students' && isTeacherActor && !isViewingSubClass && selectedClassId && (
                <span className="text-[11px] font-semibold text-cyan-300">· Class Teacher</span>
              )}
              {mode === 'students' && isViewingSubClass && (
                <span className="inline-flex items-center gap-1 text-amber-300 text-[11px] font-semibold">
                  <UserCheck className="w-3.5 h-3.5 shrink-0" /> Substitute Cover
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400 break-words">
              {mode === 'students' ? 'School Hours' : 'Shift'}{' '}
              <b className="text-cyan-200">{policy.shiftStart}–{policy.shiftEnd}</b> · Grace{' '}
              <b className="text-cyan-200">{policy.graceMinutes}m</b> · In/Out{' '}
              <b className={mode === 'staff' ? 'text-amber-300' : 'text-emerald-300'}>
                {mode === 'staff' ? 'Required for Present' : 'Optional'}
              </b>
              {mode === 'students' && classLabel ? (
                <span> · Class <b className="text-slate-200">{classLabel}</b></span>
              ) : null}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 print:hidden min-w-0 w-full xl:w-auto">
            <div className="flex items-center gap-1.5 min-w-0">
              <Calendar className="w-4 h-4 text-cyan-400 shrink-0" />
              <IndianDateInput
                value={selectedDate}
                onChange={setSelectedDate}
                className="!w-[148px] sm:!w-[165px] text-xs font-semibold"
                ariaLabel="Attendance date"
              />
            </div>
            <ExportMenu
              label="Export"
              ariaLabel={`Export ${mode === 'students' ? 'student' : 'staff'} daily attendance`}
              items={[
                {
                  label: 'Export Excel',
                  icon: FileSpreadsheet,
                  iconClassName: 'text-emerald-400',
                  onClick: handleExportExcel,
                  disabled: !activeRows.length,
                },
                {
                  label: 'Export CSV',
                  icon: Download,
                  iconClassName: 'text-sky-300',
                  onClick: handleExportCsv,
                  disabled: !activeRows.length,
                },
                {
                  label: 'Register PDF',
                  icon: FileText,
                  iconClassName: 'text-cyan-400',
                  onClick: handleExportPdf,
                  disabled: !activeRows.length,
                },
                {
                  label: 'Print',
                  icon: Printer,
                  iconClassName: 'text-slate-300',
                  onClick: () => window.print(),
                },
              ]}
            />
            {!hideMarkingWorkspace && (
            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              className={`erp-btn-secondary text-xs cursor-pointer ${
                showFilters || activeFilterCount > 0 ? 'erp-btn-secondary-active' : ''
              }`}
            >
              <Filter className="w-3.5 h-3.5" />
              <span>{showFilters ? 'Hide Filters' : `Filters${activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}`}</span>
              {showFilters ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
            )}
          </div>
        </div>

        {/* Direct Class Switcher Pills (visible immediately when teacher has Class Teacher + Substitute classes) */}
        {mode === 'students' && availableClasses.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#1c396b]/80 print:hidden">
            <span className="text-[11px] font-semibold text-slate-400 mr-1">
              {availableClasses.length === 1 ? 'Your Class:' : `Classes (${availableClasses.length}):`}
            </span>
            {availableClasses.map((c) => {
              const isSub = substituteClassIdSet.has(c.id);
              const isSelected = selectedClassId === c.id;
              const label = `${c.payload?.name || 'Class'}${c.payload?.section ? ` - ${c.payload.section}` : ''}`;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedClassId(c.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition inline-flex items-center gap-1.5 cursor-pointer min-h-[36px] ${
                    isSelected
                      ? isSub
                        ? 'bg-amber-500 text-white border-amber-400 shadow-sm'
                        : 'bg-gradient-to-r from-[#0ba7ff] to-[#6d45f5] text-white border-transparent shadow-sm'
                      : isSub
                        ? 'border-amber-400/45 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                        : 'border-[#274b80] bg-[#081530] text-slate-200 hover:border-cyan-400'
                  }`}
                >
                  <span>{label}</span>
                  {isSub ? (
                    <span className={`text-[10px] px-1.5 py-0.5 rounded-md font-bold ${isSelected ? 'bg-black/20 text-white' : 'bg-amber-500/25 text-amber-200'}`}>
                      Substitute
                    </span>
                  ) : isTeacherActor ? (
                    <span className={`text-[10px] px-1.5 py-0.5 rounded-md font-semibold ${isSelected ? 'bg-white/20 text-white' : 'bg-cyan-500/15 text-cyan-300'}`}>
                      My Class
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        )}

        {/* Multi-Filter Bar inside Header Card (Collapsible) */}
        {showFilters && !hideMarkingWorkspace && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 pt-3 border-t border-[#1c396b]/80 print:hidden">
          {mode === 'students' ? (
            <div className="lg:col-span-4">
              <SearchableSelect
                value={selectedClassId}
                onChange={setSelectedClassId}
                ariaLabel="Select class"
                placeholder="Select class…"
                emptyOptionLabel={!restrictedClassIds ? 'All Classes' : undefined}
                options={availableClasses.map((c) => ({
                  value: c.id,
                  label: `${c.payload?.name || 'Class'}${c.payload?.section ? ` - ${c.payload.section}` : ''}${substituteClassIdSet.has(c.id) ? ' (Substitute)' : ''}`,
                }))}
              />
            </div>
          ) : (
            <div className="lg:col-span-4 inline-flex rounded-xl border border-[#24497d] bg-[#081530] p-0.5 text-xs h-10">
              {(['all', 'teachers', 'non_teaching'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setStaffRoleFilter(k)}
                  className={`flex-1 px-2.5 py-1.5 rounded-lg font-medium transition whitespace-nowrap cursor-pointer ${
                    staffRoleFilter === k ? 'bg-cyan-500/20 text-cyan-200' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {k === 'all' ? 'All Staff' : k === 'teachers' ? 'Teachers' : 'Non-Teaching'}
                </button>
              ))}
            </div>
          )}

          <div className="lg:col-span-3">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | DraftAttendanceStatus)}
              aria-label="Filter by attendance status"
              className="erp-input text-xs h-10"
            >
              <option value="all">All Statuses</option>
              <option value="present">Present</option>
              <option value="absent">Absent</option>
              <option value="half_day">Half Day</option>
              <option value="leave">Leave</option>
              <option value="late">Late</option>
              <option value="not_marked">Not Marked</option>
            </select>
          </div>

          <div className="lg:col-span-5 relative flex items-center">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                mode === 'students'
                  ? 'Filter by student name, father name, roll or admission no…'
                  : 'Filter by name, employee ID, department or mobile…'
              }
              className="erp-input text-xs h-10 !pl-9 !pr-8"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 text-slate-400 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
        )}
      </div>

      {effectiveStaffOnly && (
        <div className="rounded-xl border border-violet-500/35 bg-violet-950/35 px-4 py-2.5 text-xs text-violet-100">
          <b>HR Teachers &amp; Staff Attendance Mode:</b> Mark daily Present, Half-Day, Absent, Late, Leave, Check-In/Out &amp; Overtime hours for teachers &amp; staff.
        </div>
      )}

      {mode === 'students' && !canMarkStudentAttendance && (
        <div className="rounded-xl border border-amber-500/45 bg-amber-950/40 px-4 py-3 text-xs text-amber-100">
          <b>View-Only Student Attendance:</b> Your role currently has view-only access for student attendance. Grant Student Attendance mark/edit permission in Roles &amp; Permissions to mark roll call.
        </div>
      )}

      {mode === 'students' && isViewingSubClass && activeSubRecord && (
        <div className="rounded-xl border border-amber-400/45 bg-amber-950/35 px-3.5 sm:px-4 py-2.5 text-xs text-amber-100 break-words">
          <b>Substitute Cover:</b> Covering <b>{classLabel || activeSubRecord.payload?.className || 'this class'}</b> for{' '}
          <b>{activeSubRecord.payload?.absentTeacherName || 'absent teacher'}</b> on {formatDateIN(selectedDate)}
          {activeSubRecord.payload?.periods ? ` (${activeSubRecord.payload.periods})` : ''}.
        </div>
      )}

      {mode === 'students' && canMarkStudentAttendance && restrictedClassIds !== undefined && availableClasses.length === 0 && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-950/35 px-3.5 sm:px-4 py-3 text-xs text-amber-100 break-words">
          <b>No Class Teacher Assignment Today:</b> You can only mark student attendance for the class where you are Class Teacher, or a class assigned to you as a Substitute for this date.
        </div>
      )}

      {/* Clean Done Summary Card when attendance for this date/class is already saved */}
      {hideMarkingWorkspace && (
        <div className="rounded-2xl border border-emerald-400/45 bg-emerald-950/35 p-4 sm:p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/45 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5 text-emerald-400" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm sm:text-base font-bold text-white">
                  {selectedDate === todayIso
                    ? mode === 'students'
                      ? "Today's Student Attendance Has Been Done"
                      : "Today's Staff Attendance Has Been Done"
                    : `${mode === 'students' ? 'Student' : 'Staff'} Attendance Has Been Done (${formatDateIN(selectedDate)})`}
                </h3>
                <p className="text-emerald-200/90 leading-relaxed">
                  {mode === 'students' ? `Class ${classLabel} · ` : ''}
                  {stats.total} {nounPlural} recorded.{' '}
                  {canRoleEdit
                    ? 'Click Edit Attendance if you need to update records, switch class, or select an upcoming date.'
                    : 'View-only mode enabled. Click View List to inspect entries or switch to another date.'}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 print:hidden">
              {mode === 'students' && availableClasses.length > 1 && (
                <div className="w-[210px]">
                  <SearchableSelect
                    value={selectedClassId}
                    onChange={setSelectedClassId}
                    ariaLabel="Switch class"
                    placeholder="Switch class…"
                    emptyOptionLabel={!restrictedClassIds ? 'All Classes' : undefined}
                    options={availableClasses.map((c) => ({
                      value: c.id,
                      label: `${c.payload?.name || 'Class'}${c.payload?.section ? ` - ${c.payload.section}` : ''}${substituteClassIdSet.has(c.id) ? ' (Substitute)' : ''}`,
                    }))}
                  />
                </div>
              )}
              <button
                type="button"
                onClick={() => setShowReadOnlySubmitted(true)}
                className="erp-btn-secondary text-xs cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5 text-cyan-300" /> View List
              </button>
              {nextDateIso && (
                <button
                  type="button"
                  onClick={() => setSelectedDate(nextDateIso)}
                  className="erp-btn-secondary text-xs cursor-pointer"
                >
                  Next Date <ArrowRight className="w-3.5 h-3.5 text-cyan-300" />
                </button>
              )}
              {canRoleEdit && (
                <button
                  type="button"
                  onClick={() => {
                    setShowReadOnlySubmitted(false);
                    setIsEditingSubmitted(true);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-amber-500/20 border border-amber-400/45 text-amber-200 hover:bg-amber-500/30 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" /> Edit Attendance
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            <div className="rounded-xl bg-black/20 border border-white/10 px-3 py-2">
              <span className="text-[10px] text-slate-300 block">Total</span>
              <span className="text-sm font-bold text-white tabular-nums">{stats.total}</span>
            </div>
            <div className="rounded-xl bg-black/20 border border-emerald-400/25 px-3 py-2">
              <span className="text-[10px] text-emerald-300 block">Present</span>
              <span className="text-sm font-bold text-white tabular-nums">{stats.present}</span>
            </div>
            <div className="rounded-xl bg-black/20 border border-rose-400/25 px-3 py-2">
              <span className="text-[10px] text-rose-300 block">Absent</span>
              <span className="text-sm font-bold text-white tabular-nums">{stats.absent}</span>
            </div>
            <div className="rounded-xl bg-black/20 border border-amber-400/25 px-3 py-2">
              <span className="text-[10px] text-amber-300 block">Half Day</span>
              <span className="text-sm font-bold text-white tabular-nums">{stats.halfDay}</span>
            </div>
            <div className="rounded-xl bg-black/20 border border-violet-400/25 px-3 py-2">
              <span className="text-[10px] text-violet-300 block">On Leave</span>
              <span className="text-sm font-bold text-white tabular-nums">{stats.leave}</span>
            </div>
            <div className="rounded-xl bg-black/20 border border-amber-300/25 px-3 py-2">
              <span className="text-[10px] text-amber-200 block">Late</span>
              <span className="text-sm font-bold text-white tabular-nums">{stats.late}</span>
            </div>
          </div>
        </div>
      )}

      {isSavedForDate && !hideMarkingWorkspace && !hasUnsavedChanges && (
        <div className="rounded-xl border border-emerald-400/35 bg-emerald-950/25 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs print:hidden">
          <span className="text-emerald-100">
            <b>{formatDateIN(selectedDate)}:</b>{' '}
            {isEditingSubmitted ? 'Editing saved attendance.' : 'Viewing saved attendance list (read-only).'}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {canRoleEdit && showReadOnlySubmitted && !isEditingSubmitted && (
              <button
                type="button"
                onClick={() => {
                  setShowReadOnlySubmitted(false);
                  setIsEditingSubmitted(true);
                }}
                className="px-3 py-1 rounded-xl bg-amber-500/20 border border-amber-400/45 text-amber-200 hover:bg-amber-500/30 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" /> Edit Attendance
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setIsEditingSubmitted(false);
                setShowReadOnlySubmitted(false);
              }}
              className="erp-btn-secondary !py-1 text-xs cursor-pointer"
            >
              <EyeOff className="w-3.5 h-3.5" /> Collapse to Done Summary
            </button>
          </div>
        </div>
      )}

      {/* 7 Real-Time KPI Summary Cards (expandable via View Summary) */}
      {showSummaryMore && !hideMarkingWorkspace && (
      <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-2.5">
        <button
          type="button"
          onClick={() => setStatusFilter('all')}
          className={`erp-glass rounded-xl p-3 text-left transition hover:border-cyan-400/50 cursor-pointer ${
            statusFilter === 'all' ? 'ring-1 ring-cyan-400/60' : ''
          }`}
        >
          <span className="text-[11px] text-slate-400 block truncate">Total {nounLabel}</span>
          <div className="flex items-baseline justify-between gap-1 mt-0.5">
            <p className="text-xl font-bold text-white tabular-nums">{stats.total}</p>
            <span className="text-[10px] font-semibold text-cyan-300 tabular-nums">100%</span>
          </div>
          <span className="text-[10px] text-slate-400 truncate block">{classLabel}</span>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter(statusFilter === 'present' ? 'all' : 'present')}
          className={`erp-glass-emerald rounded-xl p-3 text-left transition hover:border-emerald-400/60 cursor-pointer ${
            statusFilter === 'present' ? 'ring-1 ring-emerald-400/70' : ''
          }`}
        >
          <span className="text-[11px] text-emerald-300 block truncate">Present Today</span>
          <div className="flex items-baseline justify-between gap-1 mt-0.5">
            <p className="text-xl font-bold text-white tabular-nums">{stats.present}</p>
            <span className="text-[10px] font-semibold text-emerald-300 tabular-nums">{stats.presentPct}%</span>
          </div>
          {renderDeltaText(stats.presentDelta)}
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter(statusFilter === 'absent' ? 'all' : 'absent')}
          className={`erp-glass-rose rounded-xl p-3 text-left transition hover:border-rose-400/60 cursor-pointer ${
            statusFilter === 'absent' ? 'ring-1 ring-rose-400/70' : ''
          }`}
        >
          <span className="text-[11px] text-rose-300 block truncate">Absent Today</span>
          <div className="flex items-baseline justify-between gap-1 mt-0.5">
            <p className="text-xl font-bold text-white tabular-nums">{stats.absent}</p>
            <span className="text-[10px] font-semibold text-rose-300 tabular-nums">{stats.absentPct}%</span>
          </div>
          {renderDeltaText(stats.absentDelta, true)}
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter(statusFilter === 'late' ? 'all' : 'late')}
          className={`erp-glass-amber rounded-xl p-3 text-left transition hover:border-amber-400/60 cursor-pointer ${
            statusFilter === 'late' ? 'ring-1 ring-amber-400/70' : ''
          }`}
        >
          <span className="text-[11px] text-amber-200 block truncate">Late Arrivals</span>
          <div className="flex items-baseline justify-between gap-1 mt-0.5">
            <p className="text-xl font-bold text-white tabular-nums">{stats.late}</p>
            <span className="text-[10px] font-semibold text-amber-300 tabular-nums">{stats.latePct}%</span>
          </div>
          {renderDeltaText(stats.lateDelta, true)}
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter(statusFilter === 'half_day' ? 'all' : 'half_day')}
          className={`erp-glass-amber rounded-xl p-3 text-left transition hover:border-amber-400/60 cursor-pointer ${
            statusFilter === 'half_day' ? 'ring-1 ring-amber-400/70' : ''
          }`}
        >
          <span className="text-[11px] text-amber-300 block truncate">Half Day</span>
          <div className="flex items-baseline justify-between gap-1 mt-0.5">
            <p className="text-xl font-bold text-white tabular-nums">{stats.halfDay}</p>
            <span className="text-[10px] font-semibold text-amber-300 tabular-nums">{stats.halfDayPct}%</span>
          </div>
          {renderDeltaText(stats.halfDayDelta, true)}
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter(statusFilter === 'leave' ? 'all' : 'leave')}
          className={`erp-glass-violet rounded-xl p-3 text-left transition hover:border-violet-400/60 cursor-pointer ${
            statusFilter === 'leave' ? 'ring-1 ring-violet-400/70' : ''
          }`}
        >
          <span className="text-[11px] text-violet-300 block truncate">On Leave</span>
          <div className="flex items-baseline justify-between gap-1 mt-0.5">
            <p className="text-xl font-bold text-white tabular-nums">{stats.leave}</p>
            <span className="text-[10px] font-semibold text-violet-300 tabular-nums">{stats.leavePct}%</span>
          </div>
          {renderDeltaText(stats.leaveDelta, true)}
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter(statusFilter === 'not_marked' ? 'all' : 'not_marked')}
          className={`erp-glass-cyan rounded-xl p-3 text-left transition hover:border-cyan-400/60 cursor-pointer ${
            statusFilter === 'not_marked' ? 'ring-1 ring-cyan-400/70' : ''
          }`}
        >
          <span className="text-[11px] text-cyan-300 block truncate">Not Marked</span>
          <div className="flex items-baseline justify-between gap-1 mt-0.5">
            <p className="text-xl font-bold text-white tabular-nums">{stats.notMarked}</p>
            <span className="text-[10px] font-semibold text-cyan-300 tabular-nums">{stats.notMarkedPct}%</span>
          </div>
          <span className="text-[10px] text-slate-400">Pending input</span>
        </button>
      </div>
      )}

      {/* Attendance List + Filter Chips + Compact Action Bar + Spreadsheet Table */}
      {!hideMarkingWorkspace && (
      <div className="erp-glass rounded-2xl p-3.5 sm:p-5 space-y-3 min-w-0 max-w-full">
        <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <h3 className="text-sm sm:text-base font-bold text-white">
              {mode === 'students' ? 'Student List' : 'Staff List'}
            </h3>
            <span className="px-2.5 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-400/35 text-cyan-200 text-xs font-bold tabular-nums">
              {activeRows.length}
            </span>
            {excludedApprovedLeaveCount > 0 && (
              <span className="text-[11px] text-slate-400">
                ({excludedApprovedLeaveCount} on approved leave)
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 print:hidden w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setShowSummaryMore((v) => !v)}
              className="erp-btn-secondary !py-1.5 text-xs cursor-pointer"
            >
              {showSummaryMore ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              {showSummaryMore ? 'Hide Summary' : 'View Summary'}
            </button>
            {isEditable && (
              <>
                <button
                  type="button"
                  disabled={!eligibleActiveRows.length}
                  onClick={() =>
                    setPendingBulkConfirm({
                      kind: selectedKeys.length > 0 ? 'mark_selected_present' : 'mark_all_present',
                    })
                  }
                  className="px-3 py-1.5 rounded-lg bg-emerald-600/20 border border-emerald-400/45 text-emerald-200 hover:bg-emerald-600/30 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-45 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {selectedKeys.length > 0 ? `Present (${selectedKeys.length})` : 'All Present'}
                </button>
                <button
                  type="button"
                  disabled={!eligibleActiveRows.length}
                  onClick={() =>
                    setPendingBulkConfirm({
                      kind: selectedKeys.length > 0 ? 'mark_selected_absent' : 'mark_all_absent',
                    })
                  }
                  className="px-3 py-1.5 rounded-lg bg-rose-500/15 border border-rose-400/45 text-rose-200 hover:bg-rose-500/25 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-45 cursor-pointer"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  {selectedKeys.length > 0 ? `Absent (${selectedKeys.length})` : 'All Absent'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowBulkTools((v) => !v)}
                  className={`erp-btn-secondary !py-1.5 text-xs cursor-pointer ${
                    showBulkTools || selectedKeys.length > 0 ? 'erp-btn-secondary-active' : ''
                  }`}
                >
                  {showBulkTools || selectedKeys.length > 0 ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  Bulk Tools
                </button>
                {hasUnsavedChanges && (
                  <button
                    type="button"
                    onClick={resetChanges}
                    className="erp-btn-secondary !py-1.5 text-xs cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-amber-300" /> Undo
                  </button>
                )}
                <button
                  type="button"
                  disabled={saving || !activeRows.length}
                  onClick={() => setSubmitConfirmOpen(true)}
                  className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer shadow-sm"
                >
                  <Save className="w-3.5 h-3.5" /> {saving ? 'Saving…' : 'Submit Attendance'}
                </button>
              </>
            )}
          </div>
        </div>

        {/* Status Filter Chips Row */}
        <div className="flex flex-wrap items-center gap-2 pb-2 border-b border-[#1c396b]">
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition whitespace-nowrap cursor-pointer ${
              statusFilter === 'all'
                ? 'bg-cyan-600 text-white border-cyan-500 shadow-sm'
                : 'border-[#274b80] bg-[#081530] text-slate-300 hover:border-cyan-400'
            }`}
          >
            All ({stats.total})
          </button>
          {statusChips.map((chip) => {
            const active = statusFilter === chip.key;
            return (
              <button
                key={chip.key}
                type="button"
                onClick={() => setStatusFilter(active ? 'all' : chip.key)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition whitespace-nowrap cursor-pointer tabular-nums ${
                  active ? chip.activeClass : chip.idleClass
                }`}
              >
                {chip.label} ({chip.count})
              </button>
            );
          })}
        </div>

        {/* Collapsible Selected & Advanced Bulk Toolbar (Ditto Employee Attendance) */}
        {isEditable && (showBulkTools || selectedKeys.length > 0) && (
          <div className="flex flex-wrap items-center justify-between gap-2.5 pb-2 border-b border-[#1c396b] print:hidden">
            <div className="flex flex-wrap items-center gap-2">
              {selectedKeys.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => applyStatusToRows('half_day', true)}
                    className="px-2.5 py-1.5 rounded-lg border border-amber-400/45 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25 text-xs font-semibold cursor-pointer"
                  >
                    Selected Half Day ({selectedKeys.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => applyStatusToRows('leave', true)}
                    className="px-2.5 py-1.5 rounded-lg border border-violet-400/45 bg-violet-500/15 text-violet-200 hover:bg-violet-500/25 text-xs font-semibold cursor-pointer"
                  >
                    Selected On Leave ({selectedKeys.length})
                  </button>
                </>
              )}

              <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#24497d] bg-[#081530] p-1.5">
                <span className="text-[11px] text-slate-300 px-1.5 font-semibold">
                  {selectedKeys.length > 0 ? `Bulk (${selectedKeys.length}):` : 'Bulk Time / Status:'}
                </span>
                <select
                  value={bulkStatus}
                  onChange={(e) => setBulkStatus(e.target.value as AttendanceStatus)}
                  className="erp-input !h-8 !w-auto text-xs"
                  aria-label="Bulk attendance status"
                >
                  {STATUS_SELECT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                {isWorkedStatus(bulkStatus) && (
                  <>
                    <input
                      type="time"
                      value={bulkInTime}
                      onChange={(e) => setBulkInTime(e.target.value)}
                      aria-label="Bulk Check-In Time"
                      title="Bulk Check-in"
                      className="erp-input !h-8 !w-auto text-xs"
                    />
                    <input
                      type="time"
                      value={bulkOutTime}
                      onChange={(e) => setBulkOutTime(e.target.value)}
                      aria-label="Bulk Check-Out Time"
                      title="Bulk Check-out"
                      className="erp-input !h-8 !w-auto text-xs"
                    />
                  </>
                )}
                <button
                  type="button"
                  disabled={!eligibleActiveRows.length}
                  onClick={() => setPendingBulkConfirm({ kind: 'bulk_status' })}
                  className="px-2.5 py-1 rounded-lg bg-cyan-500/20 border border-cyan-400/40 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/30 disabled:opacity-50 cursor-pointer"
                >
                  Apply
                </button>
              </div>

              <div className="flex items-center gap-1.5 rounded-xl border border-[#24497d] bg-[#081530] p-1.5">
                <input
                  type="text"
                  value={bulkRemarks}
                  onChange={(e) => setBulkRemarks(e.target.value)}
                  placeholder="Bulk remarks…"
                  className="erp-input !h-8 !w-36 text-xs"
                />
                <button
                  type="button"
                  disabled={!eligibleActiveRows.length || !bulkRemarks.trim()}
                  onClick={() => setPendingBulkConfirm({ kind: 'bulk_remarks' })}
                  className="px-2.5 py-1 rounded-lg bg-violet-500/20 border border-violet-400/40 text-xs font-semibold text-violet-200 hover:bg-violet-500/30 disabled:opacity-50 cursor-pointer"
                >
                  Apply Note
                </button>
              </div>
            </div>
          </div>
        )}

        {activeRows.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#24497d] p-8 text-center">
            <Users className="w-8 h-8 text-slate-400 mx-auto mb-2" />
            <p className="text-sm font-semibold text-white">No {nounPlural} match your current filter</p>
            <p className="text-xs text-slate-400 mt-1">
              {searchQuery || statusFilter !== 'all'
                ? 'Clear search or switch status filter to view the full roster.'
                : mode === 'students'
                ? 'Enroll students into this class/section first to mark daily attendance.'
                : 'Add staff members first to record staff attendance.'}
            </p>
            {(searchQuery || statusFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('all');
                }}
                className="erp-btn-secondary mt-3 text-xs"
              >
                Show All {nounLabel}
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Always-Visible Spreadsheet Table (Ditto Employee Attendance) */}
            <div className="overflow-x-auto rounded-xl border border-[#1f3e6e]">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#0c2047] border-b border-[#1f3e6e] text-slate-300">
                    {isEditable && (
                      <th className="px-1.5 py-2 sm:px-3 sm:py-3 w-[30px] min-w-[30px] max-w-[30px] sm:w-[42px] sm:min-w-[42px] sm:max-w-[42px] left-0 erp-sticky-col-head">
                        <input
                          type="checkbox"
                          disabled={eligibleActiveRows.length === 0}
                          checked={allSelected}
                          onChange={toggleSelectAll}
                          aria-label={`Select all ${nounPlural}`}
                          className="w-3.5 h-3.5 sm:w-4 sm:h-4 accent-cyan-400 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        />
                      </th>
                    )}
                    <th
                      className={`px-2 py-2 sm:px-3 sm:py-3 font-semibold uppercase tracking-wider whitespace-nowrap ${
                        isEditable ? 'left-[30px] sm:left-[42px]' : 'left-0'
                      } erp-sticky-col-head erp-sticky-col-divider`}
                    >
                      {mode === 'students' ? 'Student' : 'Employee'}
                    </th>
                    <th className="px-2 py-2 sm:px-3 sm:py-3 font-semibold uppercase tracking-wider whitespace-nowrap">Status</th>
                    <th className="px-2 py-2 sm:px-3 sm:py-3 font-semibold uppercase tracking-wider whitespace-nowrap">
                      Check In {mode === 'staff' && <span className="text-amber-300">*</span>}
                    </th>
                    <th className="px-2 py-2 sm:px-3 sm:py-3 font-semibold uppercase tracking-wider whitespace-nowrap">
                      Check Out{' '}
                      {mode === 'staff' ? (
                        <span className="text-amber-300">*</span>
                      ) : (
                        <span className="text-[10px] font-normal normal-case text-slate-400">(Optional)</span>
                      )}
                    </th>
                    <th className="px-2 py-2 sm:px-3 sm:py-3 font-semibold uppercase tracking-wider whitespace-nowrap">Remarks</th>
                    <th className="px-2 py-2 sm:px-3 sm:py-3 font-semibold uppercase tracking-wider whitespace-nowrap text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#173059] bg-[#07132b]/75">
                  {pagedRows.map((person) => {
                    const p = person.payload || {};
                    const row =
                      draft[person.id] ||
                      computeDraftEntry(person, 'not_marked', '', '', '', mode === 'staff' ? '0' : undefined);
                    const worked = isWorkedStatus(row.status);
                    const approvedLeave = getApprovedLeaveForPerson(person);
                    const isApprovedLeaveRow = Boolean(approvedLeave);
                    const rowDisabled = !isEditable || isApprovedLeaveRow;
                    const checked = !isApprovedLeaveRow && Boolean(selectedIds[person.id]);
                    const isExpanded = Boolean(expandedIds[person.id]);
                    const isDirty = !isApprovedLeaveRow && dirtyIds.has(person.id);
                    const atts: AttachmentItem[] = Array.isArray(p.attachments) ? p.attachments : [];
                    const photo = atts.find((a) => a.category === 'Passport Photo' || a.mimeType?.startsWith('image/'));
                    const photoUrl = p.profilePhoto || photo?.dataUrl || '';
                    const fatherLabel =
                      mode === 'students' ? p.fatherName || p.guardianName || '—' : p.fatherName || '—';
                    const totalColSpan = isEditable ? 7 : 6;

                    return (
                      <React.Fragment key={person.id}>
                        <tr
                          className={
                            isApprovedLeaveRow
                              ? 'erp-approved-leave-row text-slate-400 opacity-85'
                              : checked
                              ? 'bg-cyan-500/10 erp-row-checked'
                              : isDirty
                              ? 'bg-amber-500/5 erp-row-dirty'
                              : 'hover:bg-[#0e2349]/65'
                          }
                        >
                          {isEditable && (
                            <td className="px-1.5 py-2 sm:px-3 sm:py-2.5 align-middle w-[30px] min-w-[30px] max-w-[30px] sm:w-[42px] sm:min-w-[42px] sm:max-w-[42px] left-0 erp-sticky-col-cell">
                              <input
                                type="checkbox"
                                disabled={isApprovedLeaveRow}
                                checked={checked}
                                onChange={() => {
                                  if (isApprovedLeaveRow) return;
                                  setSelectedIds((prev) => ({ ...prev, [person.id]: !prev[person.id] }));
                                }}
                                aria-label={`Select ${p.name}`}
                                className="w-3.5 h-3.5 sm:w-4 sm:h-4 accent-cyan-400 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                              />
                            </td>
                          )}
                          <td
                            className={`px-2 py-2 sm:px-3 sm:py-2.5 min-w-[122px] max-w-[138px] sm:min-w-[200px] sm:max-w-none ${
                              isEditable ? 'left-[30px] sm:left-[42px]' : 'left-0'
                            } erp-sticky-col-cell erp-sticky-col-divider`}
                          >
                            <div className="flex items-center gap-2 sm:gap-2.5">
                              {photoUrl ? (
                                <img
                                  src={photoUrl}
                                  alt={p.name || 'Person'}
                                  className="hidden sm:block w-8 h-8 rounded-full object-cover border border-cyan-400/40 shrink-0"
                                />
                              ) : (
                                <div className="hidden sm:flex w-8 h-8 rounded-full bg-gradient-to-br from-cyan-500/30 to-indigo-600/40 border border-cyan-400/40 items-center justify-center text-[11px] font-bold text-cyan-100 shrink-0">
                                  {getInitials(p.name)}
                                </div>
                              )}
                              <div className="min-w-0">
                                <button
                                  type="button"
                                  onClick={() => setDetailPerson(person)}
                                  className="text-[11.5px] sm:text-[13px] font-bold text-white hover:text-cyan-300 text-left truncate block max-w-[116px] sm:max-w-[190px] cursor-pointer leading-tight"
                                  title="View Attendance Details"
                                >
                                  {p.name || 'Unnamed'}
                                </button>
                                <p className="text-[9.5px] sm:text-[11px] text-slate-400 truncate max-w-[116px] sm:max-w-[220px] mt-0.5">
                                  Father: {fatherLabel}
                                  {mode === 'students' && formatClassSection(p.className, p.section)
                                    ? ` · ${formatClassSection(p.className, p.section)}`
                                    : ''}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-2 py-2 sm:px-3 sm:py-2.5 min-w-[126px] sm:min-w-[150px]">
                            {isApprovedLeaveRow ? (
                              <span
                                aria-disabled="true"
                                className="inline-flex items-center gap-1 sm:gap-1.5 h-7 sm:h-8 px-2 sm:px-3 rounded-lg border border-slate-400/50 bg-slate-500/15 text-slate-300 text-[10.5px] sm:text-xs font-semibold cursor-not-allowed select-none whitespace-nowrap"
                              >
                                <Lock className="w-3 h-3 shrink-0 opacity-75" />
                                Approved Leave
                              </span>
                            ) : (
                              <select
                                disabled={rowDisabled}
                                value={row.status}
                                onChange={(e) => handleStatusSelect(person, e.target.value as DraftAttendanceStatus)}
                                aria-label={`Attendance status for ${p.name}`}
                                className={`erp-input !h-7 sm:!h-8 text-[11px] sm:text-xs font-semibold disabled:opacity-50 disabled:cursor-not-allowed ${statusSelectClasses(row.status)}`}
                              >
                                <option value="not_marked">Not Marked</option>
                                {STATUS_SELECT_OPTIONS.map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                            )}
                          </td>
                          <td className="px-2 py-2 sm:px-3 sm:py-2.5 min-w-[132px] sm:min-w-[140px]">
                            <div className="flex items-center gap-1">
                              <input
                                type="time"
                                disabled={!worked || rowDisabled}
                                value={isApprovedLeaveRow ? '' : row.inTime}
                                onChange={(e) => updatePersonRow(person.id, { inTime: e.target.value })}
                                aria-label={`In Time for ${p.name}`}
                                className="erp-input !h-7 sm:!h-8 text-[11px] sm:text-xs disabled:opacity-45 disabled:cursor-not-allowed"
                              />
                              {isEditable && (
                                <button
                                  type="button"
                                  disabled={isApprovedLeaveRow}
                                  onClick={() => captureNowTime(person.id, 'inTime')}
                                  title={isApprovedLeaveRow ? 'Disabled — Approved Leave' : 'Capture current Check-In time'}
                                  className="h-7 sm:h-8 px-1.5 sm:px-2 rounded-lg border border-cyan-400/40 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25 shrink-0 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                                >
                                  <LogIn className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                          <td className="px-2 py-2 sm:px-3 sm:py-2.5 min-w-[136px] sm:min-w-[145px]">
                            <div className="space-y-1">
                              <div className="flex items-center gap-1">
                                <input
                                  type="time"
                                  disabled={!worked || rowDisabled}
                                  value={isApprovedLeaveRow ? '' : row.outTime}
                                  onChange={(e) => updatePersonRow(person.id, { outTime: e.target.value })}
                                  aria-label={`Out Time for ${p.name}`}
                                  className="erp-input !h-7 sm:!h-8 text-[11px] sm:text-xs disabled:opacity-45 disabled:cursor-not-allowed"
                                />
                                {isEditable && (
                                  <button
                                    type="button"
                                    disabled={isApprovedLeaveRow}
                                    onClick={() => captureNowTime(person.id, 'outTime')}
                                    title={isApprovedLeaveRow ? 'Disabled — Approved Leave' : 'Capture current Check-Out time'}
                                    className="h-7 sm:h-8 px-1.5 sm:px-2 rounded-lg border border-emerald-400/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25 shrink-0 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                                  >
                                    <LogOut className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                                  </button>
                                )}
                              </div>
                              {!isApprovedLeaveRow && row.missingCheckout && (
                                <span className="inline-flex items-center gap-1 text-[10px] text-amber-300">
                                  <AlertTriangle className="w-3 h-3" /> Missing Check-Out
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-2 py-2 sm:px-3 sm:py-2.5 min-w-[132px] sm:min-w-[155px]">
                            <input
                              type="text"
                              disabled={rowDisabled}
                              value={row.remarks}
                              onChange={(e) => updatePersonRow(person.id, { remarks: e.target.value })}
                              placeholder={isApprovedLeaveRow ? 'Approved Leave' : 'Add remark…'}
                              className="erp-input !h-7 sm:!h-8 text-[11px] sm:text-xs disabled:opacity-45 disabled:cursor-not-allowed"
                            />
                          </td>
                          <td className="px-3 py-2.5 text-right whitespace-nowrap">
                            <KebabActionMenu
                              buttonText="Actions"
                              label={`Actions for ${p.name || 'person'}`}
                              items={[
                                {
                                  label: isExpanded ? 'Hide Extra Details' : 'View More Details',
                                  onClick: () => toggleExpandRow(person.id),
                                },
                                {
                                  label: 'View Full Details',
                                  onClick: () => setDetailPerson(person),
                                },
                                ...(!rowDisabled && worked && !row.outTime
                                  ? [
                                      {
                                        label:
                                          mode === 'students'
                                            ? 'Mark Early Check-Out (Now)'
                                            : 'Capture Check-Out (Now)',
                                        onClick: () => captureNowTime(person.id, 'outTime'),
                                      },
                                    ]
                                  : []),
                                ...(!rowDisabled && row.status !== 'not_marked'
                                  ? [
                                      {
                                        label: 'Clear to Not Marked',
                                        onClick: () =>
                                          updatePersonRow(person.id, {
                                            status: 'not_marked',
                                            inTime: '',
                                            outTime: '',
                                          }),
                                      },
                                    ]
                                  : []),
                              ]}
                            />
                          </td>
                        </tr>
                        {isExpanded && (
                          <tr
                            className={
                              isApprovedLeaveRow ? 'erp-approved-leave-row' : 'bg-[#081530]/80'
                            }
                          >
                            <td colSpan={totalColSpan} className="px-4 py-3 border-t border-[#173059]/70">
                              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[11px]">
                                {mode === 'students' ? (
                                  <>
                                    <div>
                                      <span className="text-slate-400 block">Roll No</span>
                                      <span className="font-semibold text-slate-200 tabular-nums">
                                        {p.rollNo || '—'}
                                      </span>
                                    </div>
                                    <div>
                                      <span className="text-slate-400 block">Admission ID</span>
                                      <span className="font-mono font-semibold text-slate-200">
                                        {p.admissionNo || 'Auto-assigned'}
                                      </span>
                                    </div>
                                    <div>
                                      <span className="text-slate-400 block">Class</span>
                                      <span className="font-semibold text-slate-200">
                                        {p.className || classLabel}
                                      </span>
                                    </div>
                                    <div>
                                      <span className="text-slate-400 block">Date of Birth</span>
                                      <span className="font-semibold text-slate-200 tabular-nums">
                                        {formatDateIN(p.dob) || '—'}
                                      </span>
                                    </div>
                                    <div>
                                      <span className="text-slate-400 block">Guardian Phone</span>
                                      <span className="font-semibold text-slate-200 tabular-nums">
                                        {p.guardianPhone || p.phone || '—'}
                                      </span>
                                    </div>
                                    <div>
                                      <span className="text-slate-400 block">Guardian Email</span>
                                      <span className="font-semibold text-slate-200 break-all">
                                        {p.guardianEmail || '—'}
                                      </span>
                                    </div>
                                    <div>
                                      <span className="text-slate-400 block">Duration</span>
                                      <span className="font-semibold text-slate-200 tabular-nums">
                                        {!isApprovedLeaveRow && row.workingHours > 0
                                          ? `${row.workingHours.toFixed(2)}h`
                                          : '—'}
                                      </span>
                                    </div>
                                    <div>
                                      <span className="text-slate-400 block">Late / Early</span>
                                      {!isApprovedLeaveRow && (row.lateMinutes > 0 || row.earlyDepartureMinutes > 0) ? (
                                        <div className="flex flex-wrap gap-1 mt-0.5">
                                          {row.lateMinutes > 0 && (
                                            <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-semibold tabular-nums">
                                              Late {row.lateMinutes}m
                                            </span>
                                          )}
                                          {row.earlyDepartureMinutes > 0 && (
                                            <span className="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 text-[10px] font-semibold tabular-nums">
                                              Early {row.earlyDepartureMinutes}m
                                            </span>
                                          )}
                                        </div>
                                      ) : (
                                        <span className="text-emerald-300 font-semibold">On Time</span>
                                      )}
                                    </div>
                                  </>
                                ) : (
                                  <>
                                    <div>
                                      <span className="text-slate-400 block">Employee ID</span>
                                      <span className="font-mono font-semibold text-slate-200">
                                        {p.employeeCode || '—'}
                                      </span>
                                    </div>
                                    <div>
                                      <span className="text-slate-400 block">Designation</span>
                                      <span className="font-semibold text-slate-200">
                                        {p.designation || p.roleKey || 'Staff'}
                                      </span>
                                    </div>
                                    <div>
                                      <span className="text-slate-400 block">Department</span>
                                      <span className="font-semibold text-slate-200">
                                        {p.departmentName || 'General'}
                                      </span>
                                    </div>
                                    <div>
                                      <span className="text-slate-400 block">Mobile</span>
                                      <span className="font-semibold text-slate-200 tabular-nums">
                                        {p.phone || p.mobile || '—'}
                                      </span>
                                    </div>
                                    <div>
                                      <span className="text-slate-400 block">Email</span>
                                      <span className="font-semibold text-slate-200 break-all">
                                        {p.email || '—'}
                                      </span>
                                    </div>
                                    <div>
                                      <span className="text-slate-400 block mb-0.5">Work / OT Hours</span>
                                      <div className="flex items-center gap-2">
                                        <span className="font-semibold text-slate-200 tabular-nums">
                                          {!isApprovedLeaveRow && row.workingHours > 0
                                            ? `${row.workingHours.toFixed(2)}h`
                                            : '0.00h'}
                                        </span>
                                        <input
                                          type="number"
                                          step="0.5"
                                          min="0"
                                          max="12"
                                          disabled={rowDisabled}
                                          value={row.overtimeHours ?? '0'}
                                          onChange={(e) =>
                                            updatePersonRow(person.id, { overtimeHours: e.target.value })
                                          }
                                          title="Overtime hours"
                                          aria-label={`Overtime hours for ${p.name}`}
                                          className="erp-input !h-7 !w-16 text-[11px] text-right tabular-nums disabled:opacity-45 disabled:cursor-not-allowed"
                                        />
                                        <span className="text-[10px] text-slate-400">OT</span>
                                      </div>
                                    </div>
                                    <div>
                                      <span className="text-slate-400 block">Late / Early</span>
                                      {!isApprovedLeaveRow && (row.lateMinutes > 0 || row.earlyDepartureMinutes > 0) ? (
                                        <div className="flex flex-wrap gap-1 mt-0.5">
                                          {row.lateMinutes > 0 && (
                                            <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-semibold tabular-nums">
                                              Late {row.lateMinutes}m
                                            </span>
                                          )}
                                          {row.earlyDepartureMinutes > 0 && (
                                            <span className="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 text-[10px] font-semibold tabular-nums">
                                              Early {row.earlyDepartureMinutes}m
                                            </span>
                                          )}
                                        </div>
                                      ) : (
                                        <span className="text-emerald-300 font-semibold">On Time</span>
                                      )}
                                    </div>
                                  </>
                                )}
                                {approvedLeave && (
                                  <div className="col-span-2 sm:col-span-4 pt-2 border-t border-slate-500/25 flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-300">
                                    <span>
                                      <b className="text-slate-400">Approved Leave:</b>{' '}
                                      {approvedLeave.payload?.leaveType || 'Leave'}
                                    </span>
                                    <span>
                                      <b className="text-slate-400">Period:</b>{' '}
                                      {formatDateIN(approvedLeave.payload?.fromDate)} – {formatDateIN(approvedLeave.payload?.toDate)}
                                    </span>
                                    {approvedLeave.payload?.reason && (
                                      <span>
                                        <b className="text-slate-400">Reason:</b> {approvedLeave.payload.reason}
                                      </span>
                                    )}
                                  </div>
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400 pt-2 border-t border-[#1c396b]">
              <div className="flex items-center gap-3">
                <span className="tabular-nums">
                  Showing {pagedRows.length} of {activeRows.length} {nounPlural}
                </span>
                <label className="inline-flex items-center gap-1.5">
                  <span>Rows:</span>
                  <select
                    value={pageSize}
                    onChange={(e) => setPageSize(Number(e.target.value) || 15)}
                    className="erp-input !h-7 !w-auto text-xs"
                    aria-label="Rows per page"
                  >
                    <option value={10}>10</option>
                    <option value={15}>15</option>
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                  </select>
                </label>
              </div>
              <div className="flex items-center gap-1.5">
                {totalPages > 1 && (
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="p-1.5 rounded-lg border border-[#23487d] bg-[#091734] hover:border-cyan-400/50 disabled:opacity-40"
                    aria-label="Previous page"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                )}
                <span className="px-2 tabular-nums">
                  Page {safePage} of {totalPages}
                </span>
                {totalPages > 1 && (
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="p-1.5 rounded-lg border border-[#23487d] bg-[#091734] hover:border-cyan-400/50 disabled:opacity-40"
                    aria-label="Next page"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          </>
        )}
      </div>
      )}

      {/* Bottom Attendance Actions Card */}
      {!hideMarkingWorkspace && isEditable && activeRows.length > 0 && (
        <div className="erp-glass rounded-2xl p-4 sm:p-5 space-y-3 print:hidden">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-white">Attendance Actions</h3>
              <p className="text-xs text-slate-400">
                Date: <span className="tabular-nums font-medium text-slate-300">{formatDateIN(selectedDate)}</span> ·{' '}
                <span className="tabular-nums">{stats.present + stats.absent + stats.halfDay + stats.leave + stats.late}</span> marked,{' '}
                <span className="tabular-nums">{stats.notMarked}</span> pending
              </p>
            </div>
            <StatusBadge status={hasUnsavedChanges ? 'DRAFT' : isSavedForDate ? 'SAVED' : 'DRAFT'} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              disabled={saving || !activeRows.length}
              onClick={saveAttendance}
              className="w-full min-h-[46px] rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold flex items-center justify-center gap-2 transition shadow-sm disabled:opacity-50 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving Attendance…' : 'Save Attendance'}
            </button>
            <button
              type="button"
              disabled={!hasUnsavedChanges || saving}
              onClick={resetChanges}
              className="w-full min-h-[46px] rounded-full border border-[#2a4f86] bg-[#0c1d42] hover:border-cyan-400/60 text-slate-200 text-sm font-semibold flex items-center justify-center gap-2 transition disabled:opacity-40 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Reset Changes
            </button>
          </div>
        </div>
      )}

      {/* Person Full Profile & Attendance Details Modal */}
      <Modal
        open={Boolean(detailPerson)}
        title={detailPerson?.payload?.name || 'Profile Details'}
        subtitle={
          detailPerson
            ? mode === 'students'
              ? `${detailPerson.payload?.className || classLabel}${detailPerson.payload?.rollNo ? ` · Roll #${detailPerson.payload.rollNo}` : ''}`
              : `${detailPerson.payload?.departmentName || 'General'} · ${detailPerson.payload?.designation || detailPerson.payload?.roleKey || 'Staff'}`
            : ''
        }
        onClose={() => setDetailPerson(null)}
        maxWidth="max-w-lg"
      >
        {detailPerson && (() => {
          const dp = detailPerson.payload || {};
          const cur = draft[detailPerson.id];
          const approvedLv = getApprovedLeaveForPerson(detailPerson);
          return (
            <div className="space-y-3 text-xs">
              <div className="rounded-xl border border-[#1f3e70] bg-[#081530] p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-cyan-300">
                    {mode === 'students' ? 'Student Information' : 'Employee Information'}
                  </span>
                  {approvedLv ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-500/25 text-slate-200 border border-slate-400/45">
                      <Lock className="w-3 h-3" /> Approved Leave
                    </span>
                  ) : (
                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${statusPillClasses(cur?.status || 'not_marked')}`}>
                      {formatStatusLabel(cur?.status || 'not_marked')}
                    </span>
                  )}
                </div>
                {mode === 'students' ? (
                  <>
                    <p><b className="text-slate-400">Admission ID:</b> <span className="font-mono">{dp.admissionNo || 'Auto-assigned'}</span></p>
                    <p><b className="text-slate-400">Roll Number:</b> {dp.rollNo || '—'}</p>
                    <p><b className="text-slate-400">Class:</b> {dp.className || classLabel}</p>
                    <p><b className="text-slate-400">Date of Birth:</b> {formatDateIN(dp.dob)}</p>
                    <p><b className="text-slate-400">Father / Guardian:</b> {dp.fatherName || dp.guardianName || '—'}</p>
                    <p><b className="text-slate-400">Guardian Phone:</b> {dp.guardianPhone || dp.phone || '—'}</p>
                    <p><b className="text-slate-400">Guardian Email:</b> {dp.guardianEmail || '—'}</p>
                  </>
                ) : (
                  <>
                    <p><b className="text-slate-400">Employee ID:</b> <span className="font-mono">{dp.employeeCode || 'Auto-assigned'}</span></p>
                    <p><b className="text-slate-400">Department:</b> {dp.departmentName || 'General'}</p>
                    <p><b className="text-slate-400">Designation:</b> {dp.designation || dp.roleKey || 'Staff'}</p>
                    <p><b className="text-slate-400">Mobile:</b> {dp.phone || dp.mobile || '—'}</p>
                    <p><b className="text-slate-400">Email:</b> {dp.email || '—'}</p>
                  </>
                )}
                <p><b className="text-slate-400">Attendance Date:</b> {formatDateIN(selectedDate)}</p>
                {!approvedLv && (cur?.inTime || cur?.outTime) && (
                  <p>
                    <b className="text-slate-400">Check In / Out:</b>{' '}
                    {formatTime12h(cur.inTime)} – {formatTime12h(cur.outTime)}
                    {cur.workingHours > 0 ? ` (${cur.workingHours.toFixed(2)}h)` : ''}
                  </p>
                )}
                {!approvedLv && (cur?.lateMinutes || 0) > 0 && (
                  <p className="text-amber-300"><b>Late Arrival:</b> {cur?.lateMinutes} min</p>
                )}
                {!approvedLv && (cur?.earlyDepartureMinutes || 0) > 0 && (
                  <p className="text-sky-300"><b>Early Departure:</b> {cur?.earlyDepartureMinutes} min</p>
                )}
                {cur?.remarks && <p><b className="text-slate-400">Remarks:</b> {cur.remarks}</p>}
              </div>
              <div className="flex justify-end">
                <button type="button" onClick={() => setDetailPerson(null)} className="erp-btn-secondary text-xs">
                  Close
                </button>
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* Bulk Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(pendingBulkConfirm)}
        title={bulkConfirmMeta.title}
        message={bulkConfirmMeta.message}
        confirmLabel={bulkConfirmMeta.confirmLabel}
        danger={bulkConfirmMeta.danger}
        onConfirm={executePendingBulk}
        onCancel={() => setPendingBulkConfirm(null)}
      />

      {/* Submit Attendance Confirmation Modal */}
      <Modal
        open={submitConfirmOpen}
        onClose={() => !saving && setSubmitConfirmOpen(false)}
        title="Confirm Attendance Submission"
        subtitle={`Date: ${formatDateIN(selectedDate)}${mode === 'students' ? ` · ${classLabel}` : ''}`}
        maxWidth="max-w-lg"
      >
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center">
            <div className="rounded-xl border border-[#24497d] bg-[#081530] p-2">
              <p className="text-[10px] text-slate-300">Total</p>
              <p className="text-base font-bold text-white tabular-nums">{stats.total}</p>
            </div>
            <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/15 p-2">
              <p className="text-[10px] text-emerald-200">Present</p>
              <p className="text-base font-bold text-white tabular-nums">{stats.present}</p>
            </div>
            <div className="rounded-xl border border-rose-400/35 bg-rose-500/15 p-2">
              <p className="text-[10px] text-rose-200">Absent</p>
              <p className="text-base font-bold text-white tabular-nums">{stats.absent}</p>
            </div>
            <div className="rounded-xl border border-amber-400/35 bg-amber-500/15 p-2">
              <p className="text-[10px] text-amber-200">Half Day</p>
              <p className="text-base font-bold text-white tabular-nums">{stats.halfDay}</p>
            </div>
            <div className="rounded-xl border border-violet-400/35 bg-violet-500/15 p-2">
              <p className="text-[10px] text-violet-200">Leave</p>
              <p className="text-base font-bold text-white tabular-nums">{stats.leave}</p>
            </div>
            <div className="rounded-xl border border-amber-400/35 bg-amber-500/15 p-2">
              <p className="text-[10px] text-amber-200">Late</p>
              <p className="text-base font-bold text-white tabular-nums">{stats.late}</p>
            </div>
          </div>
          {stats.notMarked > 0 && (
            <div className="rounded-xl border border-cyan-400/35 bg-cyan-500/10 px-3 py-2 text-cyan-100">
              Not Marked {nounPlural} remaining: <b className="tabular-nums">{stats.notMarked}</b>
            </div>
          )}
          <div className="rounded-xl border border-emerald-400/40 bg-emerald-950/35 p-3 text-emerald-100">
            Attendance for <b>{formatDateIN(selectedDate)}</b> will be saved and recorded in Audit History. Click <b>Confirm &amp; Done</b> to finish.
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={saving}
              onClick={() => setSubmitConfirmOpen(false)}
              className="erp-btn-secondary text-xs cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={async () => {
                await saveAttendance();
                setSubmitConfirmOpen(false);
              }}
              className="erp-btn-primary text-xs cursor-pointer"
            >
              {saving ? 'Saving…' : 'Confirm & Done'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
