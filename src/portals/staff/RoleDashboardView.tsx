import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  BedDouble,
  Bell,
  BookOpen,
  Building2,
  Bus,
  CalendarCheck,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileText,
  GraduationCap,
  IndianRupee,
  Layers,
  Package,
  Receipt,
  ShieldCheck,
  Sparkles,
  UserCheck,
  UserPlus,
  Users,
  Utensils,
  Wallet,
} from 'lucide-react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  isHrRoleSession,
  PlatformNotification,
  PortalSession,
  SchoolEntityDoc,
} from '../../lib/types';
import { useSchoolModules } from '../../lib/ModuleAccessContext';
import { MODULE_CATALOG } from '../../lib/moduleCatalog';
import {
  ChartCard,
  formatMoney,
  GlassCard,
  HostelBuildingSvg,
  SparklineSvg,
  StatCard,
  StatusBadge,
  TransportBusSvg,
} from '../../components/UiPrimitives';
import { usePlatformTheme } from '../../lib/useTheme';
import { normalizeGradeKey } from '../../lib/academicCatalog';
import { formatDateIN } from '../../lib/dateFormat';
import { formatStudentIdentityLine } from '../../lib/studentDisplay';
import {
  DonutChartCard,
  QuickActionTabs,
  SimpleBarChartCard,
  type QuickActionTabItem,
} from './roleDashboardWidgets';

export interface StaffDashboardData {
  staffProfile?: SchoolEntityDoc<any> | null;
  students: Array<SchoolEntityDoc<any>>;
  admissions: Array<SchoolEntityDoc<any>>;
  classes: Array<SchoolEntityDoc<any>>;
  timetable: Array<SchoolEntityDoc<any>>;
  studentAttendance: Array<SchoolEntityDoc<any>>;
  syllabusProgress: Array<SchoolEntityDoc<any>>;
  examMarks: Array<SchoolEntityDoc<any>>;
  calendarEvents: Array<SchoolEntityDoc<any>>;
  fees: Array<SchoolEntityDoc<any>>;
  feeReceipts: Array<SchoolEntityDoc<any>>;
  feeRefunds: Array<SchoolEntityDoc<any>>;
  salaryRuns: Array<SchoolEntityDoc<any>>;
  ledger: Array<SchoolEntityDoc<any>>;
  fundRequests: Array<SchoolEntityDoc<any>>;
  fundExpenses: Array<SchoolEntityDoc<any>>;
  allLeaves: Array<SchoolEntityDoc<any>>;
  allOvertime: Array<SchoolEntityDoc<any>>;
  allStaff: Array<SchoolEntityDoc<any>>;
  staffAttendance: Array<SchoolEntityDoc<any>>;
  substitutions: Array<SchoolEntityDoc<any>>;
  drivers: Array<SchoolEntityDoc<any>>;
  fundDisbursements: Array<SchoolEntityDoc<any>>;
  restrictedClassIds?: string[];
  classTeacherClassIds?: string[];
  departments: Array<SchoolEntityDoc<any>>;
  buses: Array<SchoolEntityDoc<any>>;
  routes: Array<SchoolEntityDoc<any>>;
  transportAssignments: Array<SchoolEntityDoc<any>>;
  transportMaintenance: Array<SchoolEntityDoc<any>>;
  hostelRooms: Array<SchoolEntityDoc<any>>;
  hostelAllocations: Array<SchoolEntityDoc<any>>;
  hostelComplaints: Array<SchoolEntityDoc<any>>;
  messPurchases: Array<SchoolEntityDoc<any>>;
  inventoryItems: Array<SchoolEntityDoc<any>>;
}

function DashboardKpi({
  label,
  value,
  sub,
  tone = 'cyan',
  icon,
  spark,
  onClick,
  delay = 0,
}: {
  label: string;
  value: string | number;
  sub: string;
  tone?: 'cyan' | 'violet' | 'emerald' | 'amber';
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  spark?: number[];
  onClick?: () => void;
  delay?: number;
}) {
  const sparkColor = {
    cyan: '#22d3ee',
    violet: '#a78bfa',
    emerald: '#34d399',
    amber: '#fbbf24',
  }[tone];

  return (
    <StatCard
      title={label}
      numericValue={typeof value === 'number' ? value : undefined}
      value={typeof value === 'number' ? undefined : value}
      description={sub}
      tone={tone}
      icon={icon}
      sparkline={spark ? <SparklineSvg values={spark} color={sparkColor} kind="line" /> : undefined}
      onClick={onClick}
      delay={delay}
    />
  );
}

export function RoleDashboardView({
  session,
  data,
  myAttendance,
  myLeaves,
  myOvertime,
  payrollItems,
  notifications,
  onNavigate,
}: {
  session: PortalSession;
  data: StaffDashboardData;
  myAttendance: Array<SchoolEntityDoc<any>>;
  myLeaves: Array<SchoolEntityDoc<any>>;
  myOvertime: Array<SchoolEntityDoc<any>>;
  payrollItems: Array<SchoolEntityDoc<any>>;
  notifications: PlatformNotification[];
  onNavigate: (tab: string) => void;
}) {
  const { theme } = usePlatformTheme();
  const { isModuleEnabled, isAnyModuleEnabled, hasAccess } = useSchoolModules();
  const roleKey = (session.roleKey || '').trim().toLowerCase();
  const roleName = (session.roleName || '').trim().toLowerCase();
  const designation = String(data.staffProfile?.payload?.designation || '').trim().toLowerCase();
  const today = new Date().toISOString().slice(0, 10);
  const unreadNotifs = notifications.filter((n) => !n.readAt).length;
  const chartGrid = theme === 'light' ? '#cbd5e1' : '#1b3563';
  const chartAxis = theme === 'light' ? '#475569' : '#94a3b8';
  const chartTooltipStyle =
    theme === 'light'
      ? { backgroundColor: '#ffffff', borderColor: '#cbd5e1', borderRadius: 12, color: '#0f172a', fontSize: 12 }
      : { backgroundColor: '#071432', borderColor: '#25508f', borderRadius: 12, color: '#ffffff', fontSize: 12 };

  // Smart role matching across built-in keys and custom role names
  const isPrincipal =
    roleKey === 'principal' ||
    roleKey === 'vice_principal' ||
    /\b(vice\s*)?principal\b/.test(roleName);
  const isHr = isHrRoleSession(session);
  const isAcademic =
    !isPrincipal &&
    (roleKey === 'academic_manager' || /\b(academic|curriculum|exam\s*coordinator)\b/.test(roleName));
  const isTeacher =
    !isPrincipal &&
    !isAcademic &&
    !isHr &&
    (roleKey === 'teacher' ||
      roleKey === 'class_teacher' ||
      roleKey === 'subject_teacher' ||
      /\bteacher\b|faculty|educator/.test(roleName));
  const isAdmissions =
    !isPrincipal &&
    (roleKey === 'admissions_officer' || /\badmission/.test(roleName));
  const isFinanceManager =
    !isPrincipal &&
    (roleKey === 'finance_manager' || /\bfinance\s*(manager|controller|head)\b/.test(roleName));
  const isAccountant =
    !isPrincipal &&
    !isFinanceManager &&
    (roleKey === 'accountant' || /\b(accountant|accounts|fee\s*incharge|cashier)\b/.test(roleName));
  const isFinance = isFinanceManager || isAccountant;
  const isOffice =
    !isPrincipal &&
    (roleKey === 'office_manager' || /\b(office\s*manager|front\s*office|receptionist|clerk)\b/.test(roleName));
  const isDeptMgr =
    !isPrincipal &&
    (roleKey === 'department_manager' || /\b(department\s*(manager|head)|hod)\b/.test(roleName));
  const isDriver =
    !isPrincipal &&
    (roleKey === 'driver' ||
      roleKey === 'bus_driver' ||
      (/\bdriver\b/.test(`${roleName} ${designation}`) && roleKey !== 'transport_incharge'));
  const isTransport =
    !isPrincipal &&
    !isDriver &&
    (roleKey === 'transport_incharge' || /\b(transport|fleet)\b/.test(roleName));
  const isHostel =
    !isPrincipal &&
    (roleKey === 'hostel_incharge' || /\b(hostel|warden|mess)\b/.test(roleName));
  const isInventory =
    !isPrincipal &&
    (roleKey === 'inventory_manager' || /\b(inventory|store|stock|procurement)\b/.test(roleName));

  const myDeptIds = useMemo(
    () =>
      Array.from(
        new Set(
          [session.departmentId, ...(session.departmentIds || [])].filter((x): x is string => Boolean(x)),
        ),
      ),
    [session.departmentId, session.departmentIds],
  );

  const cashflowSeries = useMemo(() => {
    const map = new Map<string, { month: string; income: number; expenses: number }>();
    for (const e of data.ledger) {
      const m = String(e.payload?.entryDate || today).slice(0, 7);
      if (!map.has(m)) map.set(m, { month: m, income: 0, expenses: 0 });
      const b = map.get(m)!;
      if (e.payload?.entryType === 'INCOME') b.income += Number(e.payload?.amount || 0);
      if (e.payload?.entryType === 'EXPENSE') b.expenses += Number(e.payload?.amount || 0);
    }
    return Array.from(map.values()).sort((a, b) => a.month.localeCompare(b.month)).slice(-6);
  }, [data.ledger, today]);

  const upcomingEvents = useMemo(() => {
    return [...data.calendarEvents]
      .filter((ev) => String(ev.payload?.eventDate || '') >= today)
      .sort((a, b) => String(a.payload?.eventDate || '').localeCompare(String(b.payload?.eventDate || '')))
      .slice(0, 5);
  }, [data.calendarEvents, today]);

  const showHrSelf = isModuleEnabled('hr');
  const showSalarySelf = isAnyModuleEnabled(['payroll', 'salary']);

  const myAttendanceBreakdown = useMemo(() => {
    let present = 0;
    let late = 0;
    let halfDay = 0;
    let leave = 0;
    let absent = 0;
    for (const rec of myAttendance) {
      const st = String(rec.payload?.status || rec.status || '').toLowerCase();
      if (st === 'present') present += 1;
      else if (st === 'late') late += 1;
      else if (st === 'half_day') halfDay += 1;
      else if (st === 'leave' || st === 'approved_leave') leave += 1;
      else if (st === 'absent') absent += 1;
    }
    return [
      { name: 'Present', value: present, color: '#34d399' },
      { name: 'Late', value: late, color: '#fbbf24' },
      { name: 'Half Day', value: halfDay, color: '#38bdf8' },
      { name: 'On Leave', value: leave, color: '#a78bfa' },
      { name: 'Absent', value: absent, color: '#fb7185' },
    ];
  }, [myAttendance]);

  const myMonthlyAttSeries = useMemo(() => {
    const map = new Map<string, { month: string; present: number; absent: number }>();
    for (const rec of myAttendance) {
      const m = String(rec.payload?.date || '').slice(0, 7);
      if (!m) continue;
      if (!map.has(m)) map.set(m, { month: m, present: 0, absent: 0 });
      const b = map.get(m)!;
      const st = String(rec.payload?.status || rec.status || '').toLowerCase();
      if (['present', 'late', 'half_day'].includes(st)) b.present += 1;
      else if (st === 'absent') b.absent += 1;
    }
    return Array.from(map.values()).sort((a, b) => a.month.localeCompare(b.month)).slice(-6);
  }, [myAttendance]);

  const mySalarySeries = useMemo(() => {
    return [...payrollItems]
      .map((p, idx) => ({
        month: String(p.payload?.monthLabel || p.payload?.month || `Slip ${idx + 1}`),
        net: Number(p.payload?.netSalary ?? p.payload?.amount ?? 0),
      }))
      .sort((a, b) => a.month.localeCompare(b.month))
      .slice(-6);
  }, [payrollItems]);

  const personalStrip =
    showHrSelf || showSalarySelf ? (
      <GlassCard className="p-4 grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        {showHrSelf && (
          <button type="button" onClick={() => onNavigate('my_attendance')} className="text-left rounded-xl border border-[#1f3e70] bg-[#081530]/80 p-3 hover:border-cyan-400/50 transition">
            <p className="text-slate-400">My Attendance</p>
            <p className="text-base font-bold text-white mt-0.5 tabular-nums">{myAttendance.length} days marked</p>
          </button>
        )}
        {showHrSelf && (
          <button type="button" onClick={() => onNavigate('leave')} className="text-left rounded-xl border border-[#1f3e70] bg-[#081530]/80 p-3 hover:border-cyan-400/50 transition">
            <p className="text-slate-400">My Leaves</p>
            <p className="text-base font-bold text-violet-300 mt-0.5 tabular-nums">{myLeaves.filter((l) => l.status === 'PENDING').length} pending</p>
          </button>
        )}
        {showHrSelf && (
          <button type="button" onClick={() => onNavigate('overtime')} className="text-left rounded-xl border border-[#1f3e70] bg-[#081530]/80 p-3 hover:border-cyan-400/50 transition">
            <p className="text-slate-400">My Overtime</p>
            <p className="text-base font-bold text-emerald-300 mt-0.5 tabular-nums">
              {formatMoney(myOvertime.filter((o) => o.status === 'APPROVED').reduce((s, o) => s + Number(o.payload?.amount || 0), 0))} approved
            </p>
          </button>
        )}
        {showSalarySelf && (
          <button type="button" onClick={() => onNavigate('salary')} className="text-left rounded-xl border border-[#1f3e70] bg-[#081530]/80 p-3 hover:border-cyan-400/50 transition">
            <p className="text-slate-400">My Salary Slip</p>
            <p className="text-base font-bold text-cyan-300 mt-0.5 tabular-nums">
              {payrollItems[0] ? formatMoney(payrollItems[0].payload?.netSalary) : `${payrollItems.length} slips`}
            </p>
          </button>
        )}
      </GlassCard>
    ) : null;

  // =========================================================================
  // 0. PRINCIPAL / VICE PRINCIPAL DASHBOARD
  // =========================================================================
  if (isPrincipal) {
    const activeStudents = data.students.filter((s) => s.status === 'ACTIVE');
    const activeStaff = data.allStaff.filter((s) => s.status === 'ACTIVE');
    const teachersCount = activeStaff.filter((s) => s.payload?.roleKey === 'teacher' || s.payload?.isTeacher).length;
    const todayStuAtt = data.studentAttendance.filter((a) => a.payload?.date === today);
    const todayStuPresent = todayStuAtt.filter((a) => ['present', 'late'].includes(String(a.payload?.status || '').toLowerCase())).length;
    const stuAttPct = todayStuAtt.length ? `${Math.round((todayStuPresent / todayStuAtt.length) * 100)}%` : 'Not Marked';

    const todayStaffAtt = data.staffAttendance.filter((a) => a.payload?.date === today);
    const staffPresentToday = todayStaffAtt.filter((a) => ['present', 'late'].includes(String(a.payload?.status || '').toLowerCase())).length;

    const totalCollected = data.fees.reduce((s, f) => s + Number(f.payload?.paidAmount || 0), 0);
    const totalPendingFees = data.fees.reduce((s, f) => s + Math.max(0, Number(f.payload?.netAmount ?? f.payload?.amount ?? 0) - Number(f.payload?.paidAmount || 0)), 0);

    const pendingLeaves = data.allLeaves.filter((l) => l.status === 'PENDING');
    const pendingAdmissions = data.admissions.filter((a) => a.status === 'APPLIED' || a.status === 'UNDER_REVIEW');
    const pendingFunds = data.fundRequests.filter((r) => r.status === 'PENDING');
    const pendingRefunds = data.feeRefunds.filter((r) => r.status === 'PENDING');
    const totalPendingItems = pendingLeaves.length + pendingAdmissions.length + pendingFunds.length + pendingRefunds.length;

    const absentTeachersToday = activeStaff.filter(
      (s) =>
        (s.payload?.roleKey === 'teacher' || s.payload?.isTeacher) &&
        (todayStaffAtt.some((a) => a.payload?.staffId === s.id && ['absent', 'leave'].includes(String(a.payload?.status || '').toLowerCase())) ||
          data.allLeaves.some((l) => l.status === 'APPROVED' && l.payload?.staffId === s.id && l.payload?.fromDate <= today && l.payload?.toDate >= today)),
    );

    const classSummaries = data.classes.map((cls) => {
      const gKey = normalizeGradeKey(cls.payload?.name || '');
      const stuCount = activeStudents.filter(
        (s) => s.payload?.classId === cls.id || (!s.payload?.classId && gKey && normalizeGradeKey(s.payload?.gradeKey || s.payload?.className || '') === gKey),
      ).length;
      const clsAtt = todayStuAtt.filter((a) => a.payload?.classId === cls.id);
      const clsPresent = clsAtt.filter((a) => ['present', 'late'].includes(String(a.payload?.status || '').toLowerCase())).length;
      return {
        id: cls.id,
        label: `${cls.payload?.name || 'Class'}${cls.payload?.section ? ` (${cls.payload.section})` : ''}`,
        teacherName: cls.payload?.classTeacherName || 'Not assigned',
        stuCount,
        markedCount: clsAtt.length,
        presentCount: clsPresent,
      };
    });

    const stuPresentOnly = todayStuAtt.filter((a) => String(a.payload?.status || '').toLowerCase() === 'present').length;
    const stuLateOnly = todayStuAtt.filter((a) => String(a.payload?.status || '').toLowerCase() === 'late').length;
    const stuAbsentOnly = todayStuAtt.filter((a) => ['absent', 'leave'].includes(String(a.payload?.status || '').toLowerCase())).length;
    const stuUnmarked = Math.max(0, activeStudents.length - todayStuAtt.length);
    const principalClassChart = classSummaries.slice(0, 8).map((c) => ({
      name: c.label,
      students: c.stuCount,
      present: c.presentCount,
    }));
    const principalTabs: QuickActionTabItem[] = [
      { key: 'staff_att', label: 'Staff Attendance', icon: UserCheck, tone: 'emerald', onClick: () => onNavigate('employee_attendance'), hidden: !isModuleEnabled('hr') },
      { key: 'students', label: 'Add Student', icon: UserPlus, tone: 'cyan', onClick: () => onNavigate('students_desk'), hidden: !isModuleEnabled('students') },
      { key: 'admissions', label: 'Admissions', icon: ClipboardList, tone: 'violet', badge: pendingAdmissions.length || undefined, onClick: () => onNavigate('admissions_desk'), hidden: !isModuleEnabled('admissions') },
      { key: 'fees', label: 'Collect Fees', icon: IndianRupee, tone: 'emerald', onClick: () => onNavigate('fees_desk'), hidden: !isModuleEnabled('fees') },
      { key: 'leaves', label: 'Leaves & Subs', icon: CalendarCheck, tone: 'amber', badge: pendingLeaves.length || undefined, onClick: () => onNavigate('leave_approvals'), hidden: !isModuleEnabled('hr') },
      { key: 'transport', label: 'Bus & Transport', icon: Bus, tone: 'cyan', onClick: () => onNavigate('transport_desk'), hidden: !isModuleEnabled('transport') },
      { key: 'reports', label: 'Reports & Log', icon: FileText, tone: 'amber', onClick: () => onNavigate('audit_desk'), hidden: !isModuleEnabled('reports') },
    ];

    return (
      <div className="space-y-5 min-w-0 max-w-full">
        <div className="erp-glass rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 min-w-0">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-400/35 text-cyan-300 text-[11px] font-semibold">
              <GraduationCap className="w-3 h-3" /> Principal Dashboard
            </span>
            <h2 className="text-lg sm:text-xl font-extrabold text-white mt-1.5 break-words leading-snug">
              {session.roleName} — {session.schoolName}
            </h2>
            <p className="text-xs text-slate-300 break-words">
              Monitor daily student &amp; teacher attendance, academic progress, fee summary, and school approvals in one view.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            {isModuleEnabled('hr') ? (
              <button type="button" onClick={() => onNavigate('employee_attendance')} className="erp-btn-primary text-xs">
                <CalendarCheck className="w-4 h-4" /> Staff Attendance
              </button>
            ) : isModuleEnabled('students') ? (
              <button type="button" onClick={() => onNavigate('students_desk')} className="erp-btn-primary text-xs">
                <Users className="w-4 h-4" /> Students
              </button>
            ) : null}
            {isModuleEnabled('hr') && (
              <button type="button" onClick={() => onNavigate('leave_approvals')} className="erp-btn-secondary text-xs">
                <UserCheck className="w-4 h-4" /> Leaves &amp; Substitutes
              </button>
            )}
            {isModuleEnabled('reports') && (
              <button type="button" onClick={() => onNavigate('audit_desk')} className="erp-btn-secondary text-xs">
                <ClipboardList className="w-4 h-4" /> Reports &amp; Log
              </button>
            )}
          </div>
        </div>

        <QuickActionTabs items={principalTabs} />

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {isModuleEnabled('students') && (
            <DashboardKpi
              label="Today's Student Attendance"
              value={stuAttPct}
              sub={`${todayStuPresent}/${todayStuAtt.length || activeStudents.length} present · Marked by teachers`}
              tone="cyan"
              icon={GraduationCap}
              delay={0.02}
            />
          )}
          {isModuleEnabled('staff') && (
            <DashboardKpi
              label="Teachers & Staff Today"
              value={`${staffPresentToday}/${activeStaff.length}`}
              sub={`${teachersCount} teachers · ${absentTeachersToday.length} absent today`}
              tone="emerald"
              icon={Users}
              onClick={() => onNavigate(isModuleEnabled('hr') ? 'employee_attendance' : 'staff_directory')}
              delay={0.06}
            />
          )}
          {isModuleEnabled('fees') && (
            <DashboardKpi
              label="Fees Collected"
              value={formatMoney(totalCollected)}
              sub={`${formatMoney(totalPendingFees)} fees pending`}
              tone="violet"
              icon={IndianRupee}
              onClick={() => onNavigate('fees_desk')}
              delay={0.1}
            />
          )}
          <DashboardKpi
            label="Pending Approvals"
            value={totalPendingItems}
            sub={`${pendingLeaves.length} leaves · ${pendingAdmissions.length} admissions · ${pendingFunds.length} funds`}
            tone="amber"
            icon={ShieldCheck}
            onClick={() => onNavigate(pendingLeaves.length > 0 ? 'leave_approvals' : pendingAdmissions.length > 0 ? 'admissions_desk' : 'dept_funds')}
            delay={0.14}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <DonutChartCard
            eyebrow="Attendance"
            title="Today's Student Attendance"
            subtitle="Read-only summary — marked by class teachers"
            centerLabel={stuAttPct}
            centerSub="Present rate"
            tooltipStyle={chartTooltipStyle}
            data={[
              { name: 'Present', value: stuPresentOnly, color: '#34d399' },
              { name: 'Late', value: stuLateOnly, color: '#fbbf24' },
              { name: 'Absent / Leave', value: stuAbsentOnly, color: '#fb7185' },
              { name: 'Unmarked', value: stuUnmarked, color: '#64748b' },
            ]}
            emptyText="No active students or attendance records yet."
          />
          <SimpleBarChartCard
            eyebrow="Classes"
            title="Class Strength & Present Today"
            subtitle={classSummaries.length > 8 ? 'Showing first 8 classes' : 'Active students vs present today'}
            data={principalClassChart}
            xKey="name"
            bars={[
              { dataKey: 'students', name: 'Total', color: '#22d3ee' },
              { dataKey: 'present', name: 'Present', color: '#34d399' },
            ]}
            gridColor={chartGrid}
            axisColor={chartAxis}
            tooltipStyle={chartTooltipStyle}
            emptyText="Add classes and students to see class-wise comparison."
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Class-wise Attendance & Strength */}
          <div className="erp-glass rounded-2xl p-4 sm:p-5 space-y-3 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-white">Class-wise Attendance &amp; Strength</h3>
              <span className="text-[11px] text-slate-400">Marked by teachers</span>
            </div>
            {classSummaries.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">No classes added yet.</p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {classSummaries.map((c) => {
                  const pct = c.markedCount > 0 ? Math.round((c.presentCount / c.markedCount) * 100) : null;
                  return (
                    <div key={c.id} className="flex items-center justify-between gap-2 rounded-xl border border-[#1f3d70] bg-[#081530]/80 px-3 py-2.5 text-xs">
                      <div className="min-w-0">
                        <b className="text-white block truncate">{c.label}</b>
                        <p className="text-[11px] text-slate-400 truncate">
                          {c.stuCount} students · Teacher: {c.teacherName}
                        </p>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold shrink-0 tabular-nums ${
                          pct === null
                            ? 'bg-amber-500/15 text-amber-300'
                            : pct >= 80
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-rose-500/15 text-rose-300'
                        }`}
                      >
                        {pct === null ? 'Not Marked' : `${pct}% (${c.presentCount}/${c.markedCount})`}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Pending Approvals & Absent Teachers */}
          <div className="erp-glass rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Action Queue &amp; Approvals</h3>
              <button type="button" onClick={() => onNavigate('leave_approvals')} className="text-xs text-cyan-400 font-semibold">
                Review all →
              </button>
            </div>
            {totalPendingItems === 0 && absentTeachersToday.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">All pending leaves, admissions, and funds are cleared.</p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {pendingLeaves.slice(0, 3).map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => onNavigate('leave_approvals')}
                    className="w-full text-left flex items-center justify-between gap-2 rounded-xl border border-[#1f3d70] bg-[#081530]/80 hover:border-cyan-400/50 px-3 py-2.5 text-xs transition"
                  >
                    <div className="min-w-0">
                      <b className="text-white block truncate">Leave: {l.payload?.staffName}</b>
                      <p className="text-[11px] text-slate-400 truncate">{l.payload?.leaveType} · {formatDateIN(l.payload?.fromDate)}</p>
                    </div>
                    <StatusBadge status="PENDING" />
                  </button>
                ))}
                {pendingAdmissions.slice(0, 2).map((adm) => (
                  <button
                    key={adm.id}
                    type="button"
                    onClick={() => onNavigate('admissions_desk')}
                    className="w-full text-left flex items-center justify-between gap-2 rounded-xl border border-[#1f3d70] bg-[#081530]/80 hover:border-cyan-400/50 px-3 py-2.5 text-xs transition"
                  >
                    <div className="min-w-0">
                      <b className="text-white block truncate">Admission: {adm.payload?.studentName || adm.payload?.name}</b>
                      <p className="text-[11px] text-slate-400 truncate">{adm.payload?.className || adm.payload?.applyingForClass || 'Class'}</p>
                    </div>
                    <StatusBadge status={adm.status || 'APPLIED'} />
                  </button>
                ))}
                {pendingFunds.slice(0, 2).map((fr) => (
                  <button
                    key={fr.id}
                    type="button"
                    onClick={() => onNavigate('dept_funds')}
                    className="w-full text-left flex items-center justify-between gap-2 rounded-xl border border-[#1f3d70] bg-[#081530]/80 hover:border-cyan-400/50 px-3 py-2.5 text-xs transition"
                  >
                    <div className="min-w-0">
                      <b className="text-white block truncate">Fund: {fr.payload?.purpose || 'Request'}</b>
                      <p className="text-[11px] text-slate-400 truncate">{fr.payload?.departmentName || 'Department'} · {formatMoney(fr.payload?.requestedAmount)}</p>
                    </div>
                    <StatusBadge status="PENDING" />
                  </button>
                ))}
                {absentTeachersToday.slice(0, 2).map((t) => (
                  <div key={t.id} className="flex items-center justify-between gap-2 rounded-xl border border-rose-500/35 bg-rose-950/20 px-3 py-2 text-xs">
                    <div>
                      <b className="text-white">{t.payload?.name}</b>
                      <p className="text-[11px] text-rose-300">Teacher absent today</p>
                    </div>
                    <button type="button" onClick={() => onNavigate('leave_approvals')} className="erp-btn-secondary text-[11px] !py-1 !px-2">
                      Substitute
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {upcomingEvents.length > 0 && (
          <div className="erp-glass rounded-2xl p-5 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Upcoming School Calendar</h3>
              <button type="button" onClick={() => onNavigate('calendar')} className="text-xs text-cyan-400 font-semibold">Open Calendar →</button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {upcomingEvents.slice(0, 3).map((ev) => (
                <div key={ev.id} className="rounded-xl border border-[#1f3d70] bg-[#081530]/80 px-3 py-2.5 text-xs">
                  <b className="text-white block truncate">{ev.payload?.title}</b>
                  <p className="text-[11px] text-cyan-300 mt-0.5">{formatDateIN(ev.payload?.eventDate)} · {ev.payload?.category || 'Event'}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {personalStrip}
      </div>
    );
  }

  // =========================================================================
  // 1. TEACHER DASHBOARD
  // =========================================================================
  if (isTeacher && isAnyModuleEnabled(['teachers', 'academics', 'classes', 'attendance', 'students'])) {
    const hasRestriction = data.restrictedClassIds !== undefined;
    const classSet = new Set(data.restrictedClassIds || []);
    const myClasses = hasRestriction ? data.classes.filter((c) => classSet.has(c.id)) : data.classes;
    const myGradeKeys = new Set(myClasses.map((c) => normalizeGradeKey(c.payload?.name || '')).filter(Boolean));
    const activeStudents = data.students.filter(
      (s) =>
        s.status === 'ACTIVE' &&
        (!hasRestriction ||
          classSet.has(s.payload?.classId) ||
          (!s.payload?.classId && myGradeKeys.has(normalizeGradeKey(s.payload?.gradeKey || s.payload?.className || '')))),
    );
    const todayAtt = data.studentAttendance.filter(
      (a) => a.payload?.date === today && (!hasRestriction || classSet.has(a.payload?.classId)),
    );
    const todayPresent = todayAtt.filter((a) => ['present', 'late'].includes(String(a.payload?.status || '').toLowerCase())).length;
    const todayRate = todayAtt.length ? `${Math.round((todayPresent / todayAtt.length) * 100)}%` : 'Not Marked';
    const mySlots = data.timetable.filter(
      (t) =>
        !t.payload?.teacherName ||
        String(t.payload?.teacherName || '').toLowerCase().includes(session.name.toLowerCase()),
    );
    const myIdsLower = new Set(
      [data.staffProfile?.id, session.memberId].filter(Boolean).map((v) => String(v).trim()),
    );
    const myEmailLower = String(session.memberEmail || '').trim().toLowerCase();
    const myNameLower = String(session.name || '').trim().toLowerCase();
    const mySubsToday = data.substitutions.filter((sub) => {
      const subStatus = String(sub.status || sub.payload?.status || '').toUpperCase();
      if (subStatus === 'CANCELLED' || subStatus === 'REJECTED') return false;
      if (String(sub.payload?.date || '').slice(0, 10) !== today) return false;
      const subId = String(sub.payload?.substituteTeacherId || sub.payload?.substituteStaffId || '').trim();
      const subEmail = String(sub.payload?.substituteEmail || sub.payload?.substituteTeacherEmail || '').trim().toLowerCase();
      const subName = String(sub.payload?.substituteTeacherName || sub.payload?.substituteName || '').trim().toLowerCase();
      return (
        (subId && myIdsLower.has(subId)) ||
        (myEmailLower && subEmail === myEmailLower) ||
        (myNameLower && subName === myNameLower)
      );
    });
    const classTeacherSet = new Set(data.classTeacherClassIds || []);
    const subByClassId = new Map<string, SchoolEntityDoc<any>>();
    for (const sub of mySubsToday) {
      const cid = String(sub.payload?.classId || '').trim();
      if (cid && !subByClassId.has(cid)) subByClassId.set(cid, sub);
    }
    const displayClassMap = new Map<string, SchoolEntityDoc<any>>();
    for (const c of myClasses) displayClassMap.set(c.id, c);
    for (const cid of classTeacherSet) {
      const found = data.classes.find((c) => c.id === cid);
      if (found) displayClassMap.set(found.id, found);
    }
    for (const cid of subByClassId.keys()) {
      const found = data.classes.find((c) => c.id === cid);
      if (found) displayClassMap.set(found.id, found);
    }
    const displayClasses = Array.from(displayClassMap.values());
    const myClassIds = new Set(displayClasses.map((c) => c.id));
    const mySyllabus = data.syllabusProgress.filter((s) => myClassIds.size === 0 || myClassIds.has(s.payload?.classId));
    const completedSyllabus = mySyllabus.filter((s) => String(s.status || s.payload?.status || '').toUpperCase() === 'COMPLETED').length;
    const myExamsCount = data.examMarks.filter((m) => myClassIds.size === 0 || myClassIds.has(m.payload?.classId)).length;

    const myTodayAttAll = data.studentAttendance.filter(
      (a) => String(a.payload?.date || '').slice(0, 10) === today && (myClassIds.size === 0 || myClassIds.has(a.payload?.classId)),
    );
    const tPresentOnly = myTodayAttAll.filter((a) => String(a.payload?.status || '').toLowerCase() === 'present').length;
    const tLateOnly = myTodayAttAll.filter((a) => String(a.payload?.status || '').toLowerCase() === 'late').length;
    const tAbsentOnly = myTodayAttAll.filter((a) => ['absent', 'leave'].includes(String(a.payload?.status || '').toLowerCase())).length;
    const tUnmarked = Math.max(0, activeStudents.length - myTodayAttAll.length);
    const teacherClassChart = displayClasses.slice(0, 8).map((cls) => {
      const gKey = normalizeGradeKey(cls.payload?.name || '');
      const total = data.students.filter(
        (s) =>
          s.status === 'ACTIVE' &&
          (s.payload?.classId === cls.id || (!s.payload?.classId && gKey && normalizeGradeKey(s.payload?.gradeKey || s.payload?.className || '') === gKey)),
      ).length;
      const present = myTodayAttAll.filter(
        (a) => a.payload?.classId === cls.id && ['present', 'late'].includes(String(a.payload?.status || '').toLowerCase()),
      ).length;
      return {
        name: `${cls.payload?.name || 'Class'}${cls.payload?.section ? ` (${cls.payload.section})` : ''}`,
        total,
        present,
      };
    });
    const canMarkAnyClass = classTeacherSet.size > 0 || subByClassId.size > 0;
    const teacherTabs: QuickActionTabItem[] = [
      { key: 'att', label: 'Mark Attendance', icon: CalendarCheck, tone: 'emerald', badge: subByClassId.size > 0 ? `+${subByClassId.size} sub` : undefined, onClick: () => onNavigate('my_class'), hidden: !isModuleEnabled('attendance') || !hasAccess('attendance', 'view') },
      { key: 'students', label: 'My Students', icon: Users, tone: 'cyan', onClick: () => onNavigate('students_desk'), hidden: !isModuleEnabled('students') || !hasAccess('students', 'view') },
      { key: 'timetable', label: 'Timetable', icon: BookOpen, tone: 'cyan', onClick: () => onNavigate('timetable'), hidden: !isModuleEnabled('timetable') },
      { key: 'leave', label: 'Apply Leave', icon: Clock, tone: 'amber', onClick: () => onNavigate('leave'), hidden: !showHrSelf },
      { key: 'salary', label: 'My Salary', icon: Wallet, tone: 'emerald', onClick: () => onNavigate('salary'), hidden: !showSalarySelf },
      { key: 'docs', label: 'My Docs', icon: FileText, tone: 'violet', onClick: () => onNavigate('documents'), hidden: !isModuleEnabled('documents') },
      { key: 'calendar', label: 'Calendar', icon: CalendarDays, tone: 'amber', onClick: () => onNavigate('calendar') },
    ];

    return (
      <div className="space-y-5 min-w-0 max-w-full">
        <div className="erp-glass rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 min-w-0">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-400/35 text-cyan-300 text-[11px] font-semibold">
              <Sparkles className="w-3 h-3" /> Teacher Dashboard
            </span>
            <h2 className="text-lg sm:text-xl font-extrabold text-white mt-1.5 break-words leading-snug">Welcome back, {session.name}</h2>
            <p className="text-xs text-slate-300 break-words">
              {classTeacherSet.size > 0 || subByClassId.size > 0
                ? `Class Teacher of ${classTeacherSet.size} class${classTeacherSet.size === 1 ? '' : 'es'}${subByClassId.size > 0 ? ` · ${subByClassId.size} substitute cover today` : ''}`
                : displayClasses.length > 0
                  ? `My Classes: ${displayClasses.map((c) => `${c.payload?.name}${c.payload?.section ? ` (${c.payload.section})` : ''}`).join(', ')}`
                  : 'Take student attendance, check timetable, and manage leaves.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            {isModuleEnabled('attendance') && hasAccess('attendance', 'view') && canMarkAnyClass && (
              <button type="button" onClick={() => onNavigate('my_class')} className="erp-btn-primary text-xs">
                <CalendarCheck className="w-4 h-4" /> Mark Attendance
              </button>
            )}
            {isModuleEnabled('students') && hasAccess('students', 'view') && (
              <button type="button" onClick={() => onNavigate('students_desk')} className="erp-btn-secondary text-xs">
                <Users className="w-4 h-4" /> My Students
              </button>
            )}
            {isModuleEnabled('hr') && (
              <button type="button" onClick={() => onNavigate('leave')} className="erp-btn-secondary text-xs">
                <Clock className="w-4 h-4" /> Apply Leave
              </button>
            )}
          </div>
        </div>

        <QuickActionTabs items={teacherTabs} />

        {displayClasses.length === 0 && isAnyModuleEnabled(['classes', 'academics']) && (
          <div className="rounded-2xl border border-amber-500/40 bg-amber-950/35 p-4 text-xs text-amber-100">
            <b>No Classes Assigned Yet:</b> Ask your School Admin or HR Manager to assign classes to your profile so your students appear automatically.
          </div>
        )}

        {mySubsToday.length > 0 && isModuleEnabled('attendance') && (
          <div className="rounded-2xl border border-amber-500/40 bg-amber-950/35 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-bold text-amber-300">Today&apos;s Substitute Classes ({mySubsToday.length})</p>
              <p className="text-xs text-slate-200 mt-0.5 break-words">
                {mySubsToday.map((s) => `${s.payload?.className} (For ${s.payload?.absentTeacherName} · ${s.payload?.periods || 'All Periods'})`).join(' · ')}
              </p>
            </div>
            <button type="button" onClick={() => onNavigate('my_class')} className="erp-btn-primary text-xs shrink-0">
              Take Attendance
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {isAnyModuleEnabled(['students', 'classes']) && (
            <DashboardKpi label="My Classes" value={displayClasses.length} sub={`${classTeacherSet.size} class teacher · ${activeStudents.length} students`} tone="cyan" icon={Users} onClick={() => isModuleEnabled('students') && onNavigate('students_desk')} delay={0.02} />
          )}
          {isModuleEnabled('attendance') && (
            <DashboardKpi label="Today's Attendance" value={todayRate} sub={canMarkAnyClass ? `${todayAtt.length} students marked today` : 'Class teacher access only'} tone="emerald" icon={CalendarCheck} onClick={canMarkAnyClass ? () => onNavigate('my_class') : undefined} delay={0.06} />
          )}
          {isModuleEnabled('timetable') && (
            <DashboardKpi label="My Timetable" value={mySlots.length} sub="Scheduled classes per week" tone="violet" icon={BookOpen} onClick={() => onNavigate('timetable')} delay={0.1} />
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {isModuleEnabled('attendance') && (
            <DonutChartCard
              eyebrow="Today"
              title="Student Attendance Snapshot"
              subtitle="Present, late, absent, and unmarked across your classes"
              centerLabel={todayRate}
              centerSub="Present rate"
              tooltipStyle={chartTooltipStyle}
              data={[
                { name: 'Present', value: tPresentOnly, color: '#34d399' },
                { name: 'Late', value: tLateOnly, color: '#fbbf24' },
                { name: 'Absent / Leave', value: tAbsentOnly, color: '#fb7185' },
                { name: 'Unmarked', value: tUnmarked, color: '#64748b' },
              ]}
              emptyText="No attendance records for today yet."
            />
          )}
          <SimpleBarChartCard
            eyebrow="Classes"
            title="Students per Class"
            subtitle="Total students vs marked present today"
            data={teacherClassChart}
            xKey="name"
            bars={[
              { dataKey: 'total', name: 'Students', color: '#22d3ee' },
              { dataKey: 'present', name: 'Present', color: '#34d399' },
            ]}
            gridColor={chartGrid}
            axisColor={chartAxis}
            tooltipStyle={chartTooltipStyle}
            emptyText="Your assigned classes will appear here."
          />
        </div>

        {/* Dedicated Per-Class Quick Action Cards for Teacher */}
        {displayClasses.length > 0 && (
          <div className="erp-glass rounded-2xl p-4 sm:p-5 space-y-3 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-white">My Classes Today</h3>
              <span className="text-xs text-slate-400">Attendance is enabled for your Class Teacher &amp; Substitute classes</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {displayClasses.map((cls) => {
                const gKey = normalizeGradeKey(cls.payload?.name || '');
                const clsStuCount = data.students.filter(
                  (s) =>
                    s.status === 'ACTIVE' &&
                    (s.payload?.classId === cls.id || (!s.payload?.classId && gKey && normalizeGradeKey(s.payload?.gradeKey || s.payload?.className || '') === gKey)),
                ).length;
                const clsAtt = myTodayAttAll.filter((a) => a.payload?.classId === cls.id);
                const clsPresent = clsAtt.filter((a) => ['present', 'late'].includes(String(a.payload?.status || '').toLowerCase())).length;
                const isOwnClass = classTeacherSet.has(cls.id);
                const subRec = subByClassId.get(cls.id);
                const canMarkThis = isOwnClass || Boolean(subRec);
                return (
                  <div key={cls.id} className="rounded-xl border border-[#1f3d70] bg-[#081530]/80 p-3.5 space-y-2.5 text-xs min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <b className="text-sm text-white block truncate">{cls.payload?.name}{cls.payload?.section ? ` (${cls.payload.section})` : ''}</b>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          {isOwnClass && (
                            <span className="px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-400/30 text-cyan-300 text-[10px] font-semibold">
                              Class Teacher
                            </span>
                          )}
                          {subRec && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-400/35 text-amber-300 text-[10px] font-semibold">
                              Substitute
                            </span>
                          )}
                          {!isOwnClass && !subRec && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-500/15 border border-slate-400/25 text-slate-300 text-[10px] font-medium">
                              Subject Class
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-400 mt-1 truncate">
                          {clsStuCount} students{subRec?.payload?.absentTeacherName ? ` · For ${subRec.payload.absentTeacherName}` : ''}
                        </p>
                      </div>
                      <span className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold shrink-0 ${clsAtt.length > 0 ? 'bg-emerald-500/15 text-emerald-300' : 'bg-amber-500/15 text-amber-300'}`}>
                        {clsAtt.length > 0 ? `${clsPresent}/${clsAtt.length} Present` : 'Pending'}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {isModuleEnabled('attendance') && hasAccess('attendance', 'view') && canMarkThis && (
                        <button type="button" onClick={() => onNavigate('my_class')} className="erp-btn-primary text-[11px] !py-1 !px-2.5">
                          Attendance
                        </button>
                      )}
                      {isModuleEnabled('students') && (
                        <button type="button" onClick={() => onNavigate('students_desk')} className="erp-btn-secondary text-[11px] !py-1 !px-2.5">
                          Students
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {isModuleEnabled('timetable') && (
            <div className="erp-glass rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white">Weekly Timetable</h3>
                <button type="button" onClick={() => onNavigate('timetable')} className="text-xs text-cyan-400 font-semibold">Full timetable →</button>
              </div>
              {mySlots.length === 0 ? (
                <p className="text-xs text-slate-400 py-6 text-center">No timetable classes added yet.</p>
              ) : (
                <div className="space-y-2">
                  {mySlots.slice(0, 5).map((slot) => (
                    <div key={slot.id} className="flex items-center justify-between rounded-xl border border-[#1f3d70] bg-[#081530]/80 px-3 py-2.5 text-xs">
                      <div>
                        <b className="text-white">{slot.payload?.subjectName || 'Subject'}</b>
                        <p className="text-[11px] text-slate-400">{slot.payload?.className || 'Class'} · {slot.payload?.dayOfWeek}</p>
                      </div>
                      <span className="px-2.5 py-1 rounded-lg bg-cyan-500/15 text-cyan-300 font-mono text-[11px]">
                        {slot.payload?.timeSlot || (slot.payload?.startTime ? `${slot.payload.startTime}–${slot.payload.endTime || ''}` : 'Period')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {personalStrip}
      </div>
    );
  }

  // =========================================================================
  // 1B. HR MANAGER DASHBOARD
  // =========================================================================
  if (isHr && isModuleEnabled('hr')) {
    const activeStaff = data.allStaff.filter((s) => s.status === 'ACTIVE');
    const teachersCount = activeStaff.filter((s) => s.payload?.roleKey === 'teacher').length;
    const todayCheckins = data.staffAttendance.filter((a) => a.payload?.date === today);
    const presentCount = todayCheckins.filter((a) => String(a.payload?.status || '').toLowerCase() === 'present').length;
    const lateCount = todayCheckins.filter((a) => String(a.payload?.status || '').toLowerCase() === 'late').length;
    const halfDayCount = todayCheckins.filter((a) => String(a.payload?.status || '').toLowerCase() === 'half_day').length;
    const leaveCount = todayCheckins.filter((a) => ['leave', 'approved_leave'].includes(String(a.payload?.status || '').toLowerCase())).length;
    const absentCount = todayCheckins.filter((a) => String(a.payload?.status || '').toLowerCase() === 'absent').length;
    const notMarkedCount = Math.max(0, activeStaff.length - todayCheckins.length);

    const presentToday = presentCount + lateCount;
    const absentTeachersToday = activeStaff.filter(
      (s) =>
        s.payload?.roleKey === 'teacher' &&
        (todayCheckins.some((a) => a.payload?.staffId === s.id && ['absent', 'leave'].includes(String(a.payload?.status || '').toLowerCase())) ||
          data.allLeaves.some((l) => l.status === 'APPROVED' && l.payload?.staffId === s.id && l.payload?.fromDate <= today && l.payload?.toDate >= today)),
    );
    const todaySubs = data.substitutions.filter((sub) => sub.payload?.date === today);
    const pendingLeaves = data.allLeaves.filter((l) => l.status === 'PENDING');
    const pendingOt = data.allOvertime.filter((o) => o.status === 'PENDING');

    const deptNameById = new Map(data.departments.map((d) => [d.id, String(d.payload?.name || 'Department')]));
    const deptCounts = new Map<string, number>();
    for (const s of activeStaff) {
      const label =
        (s.payload?.departmentId && deptNameById.get(s.payload.departmentId)) ||
        String(s.payload?.departmentName || s.payload?.department || 'General');
      deptCounts.set(label, (deptCounts.get(label) || 0) + 1);
    }
    const hrDeptChart = Array.from(deptCounts.entries())
      .map(([name, staff]) => ({ name, staff }))
      .sort((a, b) => b.staff - a.staff)
      .slice(0, 8);
    const hrTabs: QuickActionTabItem[] = [
      { key: 'att', label: 'Staff Attendance', icon: UserCheck, tone: 'emerald', onClick: () => onNavigate('employee_attendance') },
      { key: 'monthly', label: 'Monthly Summary', icon: ClipboardList, tone: 'cyan', onClick: () => onNavigate('monthly_attendance_summary') },
      { key: 'holidays', label: 'Holidays & Shifts', icon: CalendarDays, tone: 'violet', onClick: () => onNavigate('attendance_calendar') },
      { key: 'add_staff', label: 'Add Staff', icon: UserPlus, tone: 'cyan', onClick: () => onNavigate('staff_directory'), hidden: !isModuleEnabled('staff') || !hasAccess('staff', 'view') },
      { key: 'leaves', label: 'Leaves & Subs', icon: Clock, tone: 'amber', badge: pendingLeaves.length + pendingOt.length || undefined, onClick: () => onNavigate('leave_approvals') },
      { key: 'payroll', label: 'Salary & Slips', icon: Wallet, tone: 'emerald', onClick: () => onNavigate('payroll_desk'), hidden: !isAnyModuleEnabled(['payroll', 'salary']) },
      { key: 'profile', label: 'My Profile', icon: Users, tone: 'violet', onClick: () => onNavigate('profile') },
    ];

    return (
      <div className="space-y-5 min-w-0 max-w-full">
        <div className="erp-glass rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 min-w-0">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-violet-500/15 border border-violet-400/35 text-violet-300 text-[11px] font-semibold">
              <UserCheck className="w-3 h-3" /> HR Dashboard
            </span>
            <h2 className="text-lg sm:text-xl font-extrabold text-white mt-1.5 break-words leading-snug">HR &amp; Staff — {session.schoolName}</h2>
            <p className="text-xs text-slate-300 break-words">Mark staff attendance, approve leaves &amp; overtime, assign substitute teachers, and manage salaries.</p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <button type="button" onClick={() => onNavigate('employee_attendance')} className="erp-btn-primary text-xs">
              <UserCheck className="w-4 h-4" /> Staff Attendance
            </button>
            <button type="button" onClick={() => onNavigate('leave_approvals')} className="erp-btn-secondary text-xs">
              <CalendarCheck className="w-4 h-4" /> Leaves &amp; Substitutes
            </button>
            {isAnyModuleEnabled(['payroll', 'salary']) && (
              <button type="button" onClick={() => onNavigate('payroll_desk')} className="erp-btn-secondary text-xs">
                <Wallet className="w-4 h-4" /> Salary &amp; Slips
              </button>
            )}
            {isModuleEnabled('staff') && hasAccess('staff', 'view') && (
              <button type="button" onClick={() => onNavigate('staff_directory')} className="erp-btn-secondary text-xs">
                <Users className="w-4 h-4" /> All Staff
              </button>
            )}
          </div>
        </div>

        <QuickActionTabs items={hrTabs} />

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {isModuleEnabled('staff') && (
            <DashboardKpi label="Active Staff" value={activeStaff.length} sub={`${teachersCount} teachers · ${activeStaff.length - teachersCount} other staff`} tone="cyan" icon={Users} onClick={() => onNavigate('staff_directory')} />
          )}
          <DashboardKpi label="Staff Present Today" value={presentToday} sub={`${todayCheckins.length} marked today`} tone="emerald" icon={CalendarCheck} onClick={() => onNavigate('employee_attendance')} />
          <DashboardKpi label="Pending Requests" value={pendingLeaves.length + pendingOt.length} sub={`${pendingLeaves.length} leave · ${pendingOt.length} overtime`} tone="amber" icon={Clock} onClick={() => onNavigate('leave_approvals')} />
          {isAnyModuleEnabled(['teachers', 'timetable']) && (
            <DashboardKpi label="Substitute Teachers" value={todaySubs.length} sub={`${absentTeachersToday.length} absent teachers today`} tone="violet" icon={UserCheck} onClick={() => onNavigate('leave_approvals')} />
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <DonutChartCard
            eyebrow="Attendance"
            title="Today's Staff Attendance"
            subtitle="Live breakdown across all active staff"
            centerLabel={`${presentToday}/${activeStaff.length}`}
            centerSub="Present"
            tooltipStyle={chartTooltipStyle}
            data={[
              { name: 'Present', value: presentCount, color: '#34d399' },
              { name: 'Late', value: lateCount, color: '#fbbf24' },
              { name: 'Half Day', value: halfDayCount, color: '#38bdf8' },
              { name: 'On Leave', value: leaveCount, color: '#a78bfa' },
              { name: 'Absent', value: absentCount, color: '#fb7185' },
              { name: 'Unmarked', value: notMarkedCount, color: '#64748b' },
            ]}
            emptyText="No active staff found."
          />
          <SimpleBarChartCard
            eyebrow="Departments"
            title="Staff by Department"
            subtitle={deptCounts.size > 8 ? 'Top 8 departments' : 'Active headcount per department'}
            data={hrDeptChart}
            xKey="name"
            bars={[{ dataKey: 'staff', name: 'Staff', color: '#a78bfa' }]}
            gridColor={chartGrid}
            axisColor={chartAxis}
            tooltipStyle={chartTooltipStyle}
            emptyText="Add staff members to view department distribution."
          />
        </div>

        {/* Today's Staff Attendance Breakdown */}
        <GlassCard className="p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h3 className="text-sm font-bold text-white">Today&apos;s Staff Attendance Summary</h3>
            <button type="button" onClick={() => onNavigate('employee_attendance')} className="text-xs text-cyan-400 font-semibold">
              Open Attendance Sheet →
            </button>
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-xs">
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-center">
              <p className="text-emerald-300 font-bold text-base tabular-nums">{presentCount}</p>
              <p className="text-[11px] text-slate-300">Present</p>
            </div>
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 text-center">
              <p className="text-amber-300 font-bold text-base tabular-nums">{lateCount}</p>
              <p className="text-[11px] text-slate-300">Late</p>
            </div>
            <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-2.5 text-center">
              <p className="text-sky-300 font-bold text-base tabular-nums">{halfDayCount}</p>
              <p className="text-[11px] text-slate-300">Half Day</p>
            </div>
            <div className="rounded-xl border border-violet-500/30 bg-violet-500/10 p-2.5 text-center">
              <p className="text-violet-300 font-bold text-base tabular-nums">{leaveCount}</p>
              <p className="text-[11px] text-slate-300">On Leave</p>
            </div>
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-2.5 text-center">
              <p className="text-rose-300 font-bold text-base tabular-nums">{absentCount}</p>
              <p className="text-[11px] text-slate-300">Absent</p>
            </div>
            <div className="rounded-xl border border-[#1f3e70] bg-[#081530]/80 p-2.5 text-center">
              <p className="text-slate-200 font-bold text-base tabular-nums">{notMarkedCount}</p>
              <p className="text-[11px] text-slate-400">Unmarked</p>
            </div>
          </div>
        </GlassCard>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="erp-glass rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Pending Leave &amp; Overtime Requests</h3>
              <button type="button" onClick={() => onNavigate('leave_approvals')} className="text-xs text-cyan-400 font-semibold">Review all →</button>
            </div>
            {pendingLeaves.length === 0 && pendingOt.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">No pending leave or overtime requests.</p>
            ) : (
              <div className="space-y-2">
                {pendingLeaves.slice(0, 4).map((l) => (
                  <div key={l.id} className="rounded-xl border border-[#1f3d70] bg-[#081530]/80 px-3 py-2.5 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <b className="text-white">{l.payload?.staffName} · {l.payload?.leaveType}</b>
                      <span className="text-[11px] text-amber-300">{formatDateIN(l.payload?.fromDate)} → {formatDateIN(l.payload?.toDate)}</span>
                    </div>
                    <p className="text-slate-300">{l.payload?.reason || 'No reason entered'}</p>
                  </div>
                ))}
                {pendingOt.slice(0, 2).map((o) => (
                  <div key={o.id} className="flex items-center justify-between rounded-xl border border-[#1f3d70] bg-[#081530]/80 px-3 py-2.5 text-xs">
                    <div>
                      <b className="text-white">{o.payload?.staffName} · Overtime</b>
                      <p className="text-[11px] text-slate-400">{o.payload?.hours}h on {formatDateIN(o.payload?.date)} · {formatMoney(o.payload?.amount)}</p>
                    </div>
                    <StatusBadge status="PENDING" />
                  </div>
                ))}
              </div>
            )}
          </div>

          {isAnyModuleEnabled(['teachers', 'timetable']) && (
            <div className="erp-glass rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white">Absent Teachers &amp; Substitutes</h3>
                <button type="button" onClick={() => onNavigate('leave_approvals')} className="text-xs text-cyan-400 font-semibold">Assign →</button>
              </div>
              {todaySubs.length === 0 && absentTeachersToday.length === 0 ? (
                <p className="text-xs text-slate-400 py-6 text-center">All teachers present or covered today.</p>
              ) : (
                <div className="space-y-2">
                  {todaySubs.map((s) => (
                    <div key={s.id} className="flex items-center justify-between rounded-xl border border-emerald-500/35 bg-[#081530]/80 px-3 py-2 text-xs">
                      <div>
                        <b className="text-white">{s.payload?.className}</b>
                        <p className="text-[11px] text-slate-300">{s.payload?.substituteTeacherName} covering for {s.payload?.absentTeacherName}</p>
                      </div>
                      <StatusBadge status="COVERED" />
                    </div>
                  ))}
                  {absentTeachersToday
                    .filter((t) => !todaySubs.some((s) => s.payload?.absentTeacherId === t.id))
                    .map((t) => (
                      <div key={t.id} className="flex items-center justify-between rounded-xl border border-rose-500/35 bg-rose-950/25 px-3 py-2 text-xs">
                        <div>
                          <b className="text-white">{t.payload?.name}</b>
                          <p className="text-[11px] text-rose-300">Absent today — needs substitute teacher</p>
                        </div>
                        <button type="button" onClick={() => onNavigate('leave_approvals')} className="erp-btn-secondary text-[11px] !py-1 !px-2">
                          Assign
                        </button>
                      </div>
                    ))}
                </div>
              )}
            </div>
          )}
        </div>

        {personalStrip}
      </div>
    );
  }

  // =========================================================================
  // 1C. ADMISSIONS OFFICER DASHBOARD
  // =========================================================================
  if (isAdmissions && isModuleEnabled('admissions')) {
    const applied = data.admissions.filter((a) => a.status === 'APPLIED').length;
    const review = data.admissions.filter((a) => a.status === 'UNDER_REVIEW').length;
    const approved = data.admissions.filter((a) => a.status === 'APPROVED').length;
    const enrolled = data.admissions.filter((a) => a.status === 'ENROLLED').length;
    const recentAdmissions = data.admissions.filter((a) => a.status !== 'ENROLLED').slice(0, 6);
    const activeStudents = data.students.filter((s) => s.status === 'ACTIVE');

    const rejected = data.admissions.filter((a) => a.status === 'REJECTED').length;
    const admClassChart = data.classes.slice(0, 8).map((cls) => {
      const gKey = normalizeGradeKey(cls.payload?.name || '');
      const students = activeStudents.filter(
        (s) => s.payload?.classId === cls.id || (!s.payload?.classId && gKey && normalizeGradeKey(s.payload?.gradeKey || s.payload?.className || '') === gKey),
      ).length;
      const applicants = data.admissions.filter(
        (a) => a.payload?.classId === cls.id || (gKey && normalizeGradeKey(a.payload?.className || a.payload?.applyingForClass || '') === gKey),
      ).length;
      return {
        name: `${cls.payload?.name || 'Class'}${cls.payload?.section ? ` (${cls.payload.section})` : ''}`,
        students,
        applicants,
      };
    });
    const admTabs: QuickActionTabItem[] = [
      { key: 'new_adm', label: 'New Admission', icon: UserPlus, tone: 'cyan', badge: applied + review || undefined, onClick: () => onNavigate('admissions_desk') },
      { key: 'students', label: 'All Students', icon: Users, tone: 'emerald', onClick: () => onNavigate('students_desk'), hidden: !isModuleEnabled('students') || !hasAccess('students', 'view') },
      { key: 'tc', label: 'Issue TC', icon: FileText, tone: 'amber', onClick: () => onNavigate('transfer_certificate'), hidden: !isModuleEnabled('students') },
      { key: 'promo', label: 'Student Promotion', icon: GraduationCap, tone: 'violet', onClick: () => onNavigate('student_promotion'), hidden: !isModuleEnabled('students') },
      { key: 'calendar', label: 'Calendar', icon: CalendarDays, tone: 'cyan', onClick: () => onNavigate('calendar') },
      { key: 'docs', label: 'Documents', icon: ClipboardList, tone: 'violet', onClick: () => onNavigate('documents'), hidden: !isModuleEnabled('documents') },
    ];

    return (
      <div className="space-y-5 min-w-0 max-w-full">
        <div className="erp-glass rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 min-w-0">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-400/35 text-cyan-300 text-[11px] font-semibold">
              <UserCheck className="w-3 h-3" /> Admissions Dashboard
            </span>
            <h2 className="text-lg sm:text-xl font-extrabold text-white mt-1.5 break-words leading-snug">Student Admissions — {session.schoolName}</h2>
            <p className="text-xs text-slate-300 break-words">Collect admission forms, check documents, and add approved students to their classes.</p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <button type="button" onClick={() => onNavigate('admissions_desk')} className="erp-btn-primary text-xs">
              <Users className="w-4 h-4" /> Open Admissions
            </button>
            {isModuleEnabled('students') && hasAccess('students', 'view') && (
              <button type="button" onClick={() => onNavigate('students_desk')} className="erp-btn-secondary text-xs">
                All Students
              </button>
            )}
          </div>
        </div>

        <QuickActionTabs items={admTabs} />

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <DashboardKpi label="Total Applications" value={data.admissions.length} sub="All admission forms" tone="cyan" icon={ClipboardList} onClick={() => onNavigate('admissions_desk')} />
          <DashboardKpi label="Waiting Review" value={applied + review} sub={`${applied} new · ${review} under check`} tone="amber" icon={Clock} onClick={() => onNavigate('admissions_desk')} />
          <DashboardKpi label="Approved Ready" value={approved} sub="Ready to join class" tone="violet" icon={CheckCircle2} onClick={() => onNavigate('admissions_desk')} />
          {isModuleEnabled('students') && (
            <DashboardKpi label="Joined Students" value={enrolled} sub={`${activeStudents.length} active students`} tone="emerald" icon={Users} onClick={() => onNavigate('students_desk')} />
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <DonutChartCard
            eyebrow="Pipeline"
            title="Admission Status"
            subtitle="Distribution of all admission forms"
            centerLabel={data.admissions.length}
            centerSub="Forms"
            tooltipStyle={chartTooltipStyle}
            data={[
              { name: 'Applied', value: applied, color: '#22d3ee' },
              { name: 'Under Review', value: review, color: '#fbbf24' },
              { name: 'Approved', value: approved, color: '#a78bfa' },
              { name: 'Enrolled', value: enrolled, color: '#34d399' },
              { name: 'Rejected', value: rejected, color: '#fb7185' },
            ]}
            emptyText="No admission applications yet."
          />
          <SimpleBarChartCard
            eyebrow="Classes"
            title="Students vs Applicants by Class"
            subtitle={data.classes.length > 8 ? 'Showing first 8 classes' : 'Current strength vs new applicants'}
            data={admClassChart}
            xKey="name"
            bars={[
              { dataKey: 'students', name: 'Students', color: '#22d3ee' },
              { dataKey: 'applicants', name: 'Applicants', color: '#fbbf24' },
            ]}
            gridColor={chartGrid}
            axisColor={chartAxis}
            tooltipStyle={chartTooltipStyle}
            emptyText="Add classes to compare students and applicants."
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="erp-glass rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Recent Admission Applications</h3>
              <button type="button" onClick={() => onNavigate('admissions_desk')} className="text-xs text-cyan-400 font-semibold">View all →</button>
            </div>
            {recentAdmissions.length === 0 ? (
              <p className="text-xs text-slate-400 py-5 text-center">No pending admission forms right now.</p>
            ) : (
              <div className="space-y-2">
                {recentAdmissions.map((adm) => (
                  <div key={adm.id} className="flex items-center justify-between gap-2 rounded-xl border border-[#1f3d70] bg-[#081530]/80 px-3 py-2.5 text-xs">
                    <div className="min-w-0">
                      <b className="text-white block truncate">{adm.payload?.studentName || adm.payload?.name || 'Applicant'}</b>
                      <p className="text-[11px] text-slate-400 truncate">
                        {adm.payload?.className || adm.payload?.applyingForClass || 'Class'} · {adm.payload?.parentName || adm.payload?.fatherName || 'Parent'}
                        {adm.payload?.phone ? ` · ${adm.payload.phone}` : ''}
                      </p>
                    </div>
                    <StatusBadge status={adm.status || 'APPLIED'} />
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="erp-glass rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Class Strength Overview</h3>
              <span className="text-xs text-slate-400">{data.classes.length} classes</span>
            </div>
            {data.classes.length === 0 ? (
              <p className="text-xs text-slate-400 py-5 text-center">No classes added yet.</p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {data.classes.map((cls) => {
                  const gKey = normalizeGradeKey(cls.payload?.name || '');
                  const cnt = activeStudents.filter(
                    (s) => s.payload?.classId === cls.id || (!s.payload?.classId && gKey && normalizeGradeKey(s.payload?.gradeKey || s.payload?.className || '') === gKey),
                  ).length;
                  const applicantsForClass = data.admissions.filter(
                    (a) => a.payload?.classId === cls.id || normalizeGradeKey(a.payload?.className || a.payload?.applyingForClass || '') === gKey,
                  ).length;
                  return (
                    <div key={cls.id} className="flex items-center justify-between rounded-xl border border-[#1f3d70] bg-[#081530]/80 px-3 py-2 text-xs">
                      <div>
                        <b className="text-white">{cls.payload?.name}{cls.payload?.section ? ` (${cls.payload.section})` : ''}</b>
                        <p className="text-[11px] text-slate-400">{applicantsForClass} admission application(s)</p>
                      </div>
                      <span className="text-cyan-300 font-bold tabular-nums">{cnt} students</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {personalStrip}
      </div>
    );
  }

  // =========================================================================
  // 2. FINANCE MANAGER / ACCOUNTANT DASHBOARD (Distinct views per role)
  // =========================================================================
  if (isFinance && isAnyModuleEnabled(['finance', 'fees', 'expenses', 'fund_requests', 'budgets', 'payroll', 'salary'])) {
    const totalCollected = data.fees.reduce((s, f) => s + Number(f.payload?.paidAmount || 0), 0);
    const feeDues = data.fees
      .map((f) => {
        const net = Number(f.payload?.netAmount ?? f.payload?.amount ?? 0);
        const paid = Number(f.payload?.paidAmount || 0);
        const pending = Math.max(0, net - paid);
        return { doc: f, pending };
      })
      .filter((x) => x.pending > 0)
      .sort((a, b) => b.pending - a.pending);

    const totalPending = feeDues.reduce((s, x) => s + x.pending, 0);
    const pendingRefunds = data.feeRefunds.filter((r) => r.status === 'PENDING').length;
    const pendingFunds = data.fundRequests.filter((r) => r.status === 'PENDING' || r.status === 'APPROVED').length;
    const totalExpenses = data.ledger.filter((l) => l.payload?.entryType === 'EXPENSE').reduce((s, l) => s + Number(l.payload?.amount || 0), 0);
    const totalDeptBudget = data.departments.reduce((s, d) => s + Number(d.payload?.budget || 0), 0);
    const recentReceipts = [...data.feeReceipts].slice(0, 5);

    const deptBudgetChart = data.departments.slice(0, 8).map((dept) => {
      const budget = Number(dept.payload?.budget || 0);
      const spent = data.fundExpenses
        .filter((e) => e.payload?.departmentId === dept.id)
        .reduce((s, e) => s + Number(e.payload?.amount || 0), 0);
      return { name: String(dept.payload?.name || 'Dept'), budget, spent };
    });
    const studentById = new Map(data.students.map((s) => [s.id, s]));
    const financeTabs: QuickActionTabItem[] = [
      { key: 'fees', label: 'Collect Fees', icon: IndianRupee, tone: 'emerald', onClick: () => onNavigate('fees_desk'), hidden: !isModuleEnabled('fees') || !hasAccess('fees', 'view') },
      { key: 'funds', label: 'Funds & Bills', icon: Wallet, tone: 'cyan', badge: pendingFunds || undefined, onClick: () => onNavigate('dept_funds'), hidden: !isAnyModuleEnabled(['fund_requests', 'expenses']) },
      { key: 'payroll', label: 'Salary & Payroll', icon: Layers, tone: 'violet', onClick: () => onNavigate('payroll_desk'), hidden: !isAnyModuleEnabled(['payroll', 'salary']) },
      { key: 'students', label: 'Students', icon: Users, tone: 'cyan', onClick: () => onNavigate('students_desk'), hidden: !isModuleEnabled('students') },
      { key: 'tc', label: 'Issue TC', icon: FileText, tone: 'amber', onClick: () => onNavigate('transfer_certificate'), hidden: !isModuleEnabled('students') },
      { key: 'reports', label: 'Reports & Log', icon: ClipboardList, tone: 'violet', onClick: () => onNavigate('audit_desk'), hidden: !isModuleEnabled('reports') },
    ];

    return (
      <div className="space-y-5 min-w-0 max-w-full">
        <div className="erp-glass rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 min-w-0">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-[11px] font-semibold">
              <IndianRupee className="w-3 h-3" /> {isFinanceManager ? 'Finance Manager Dashboard' : 'Accountant & Fees Dashboard'}
            </span>
            <h2 className="text-lg sm:text-xl font-extrabold text-white mt-1.5 break-words leading-snug">
              Fee Collection &amp; Accounts — {session.schoolName}
            </h2>
            <p className="text-xs text-slate-300 break-words">
              {isFinanceManager
                ? 'Approve fund requests, track fees and expenses, and manage staff salary runs.'
                : 'Collect student fees, print fee receipts, track pending dues, process refunds, and manage bills.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            {isModuleEnabled('fees') && hasAccess('fees', 'view') && (
              <button type="button" onClick={() => onNavigate('fees_desk')} className={`${isAccountant ? 'erp-btn-primary' : 'erp-btn-secondary'} text-xs`}>
                <IndianRupee className="w-4 h-4" /> Collect Fees
              </button>
            )}
            {isAnyModuleEnabled(['fund_requests', 'expenses']) && (
              <button type="button" onClick={() => onNavigate('dept_funds')} className={`${isFinanceManager ? 'erp-btn-primary' : 'erp-btn-secondary'} text-xs`}>
                <Wallet className="w-4 h-4" /> Funds &amp; Bills
              </button>
            )}
            {isAnyModuleEnabled(['payroll', 'salary']) && (
              <button type="button" onClick={() => onNavigate('payroll_desk')} className="erp-btn-secondary text-xs">
                <Layers className="w-4 h-4" /> Salaries
              </button>
            )}
          </div>
        </div>

        <QuickActionTabs items={financeTabs} />

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {isModuleEnabled('fees') && (
            <DashboardKpi label="Fees Collected" value={formatMoney(totalCollected)} sub={`${data.feeReceipts.length} receipts issued`} tone="emerald" icon={IndianRupee} onClick={() => onNavigate('fees_desk')} delay={0.02} />
          )}
          {isModuleEnabled('fees') && (
            <DashboardKpi label="Pending Fee Dues" value={formatMoney(totalPending)} sub={`${feeDues.length} unpaid entries · ${pendingRefunds} refunds`} tone="amber" icon={AlertTriangle} onClick={() => onNavigate('fees_desk')} delay={0.06} />
          )}
          {isAnyModuleEnabled(['finance', 'expenses', 'fund_requests']) && (
            <DashboardKpi label="Total Expenses" value={formatMoney(totalExpenses)} sub={`${pendingFunds} open fund requests`} tone="violet" icon={Wallet} onClick={() => onNavigate('dept_funds')} delay={0.1} />
          )}
          {isAnyModuleEnabled(['payroll', 'salary']) && (
            <DashboardKpi label="Salary Runs" value={data.salaryRuns.length} sub={`${data.salaryRuns.filter((r) => r.status === 'DRAFT').length} pending approval`} tone="cyan" icon={Layers} onClick={() => onNavigate('payroll_desk')} delay={0.14} />
          )}
        </div>

        {(pendingRefunds > 0 || pendingFunds > 0) && (
          <div className="erp-glass rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs">
              <p className="font-bold text-amber-300">Pending Accounts Items</p>
              <p className="text-slate-300 mt-0.5">
                {pendingFunds > 0 ? `${pendingFunds} fund request(s)` : ''}
                {pendingFunds > 0 && pendingRefunds > 0 ? ' · ' : ''}
                {pendingRefunds > 0 ? `${pendingRefunds} fee refund(s)` : ''} waiting for action.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {pendingFunds > 0 && (
                <button type="button" onClick={() => onNavigate('dept_funds')} className="erp-btn-secondary text-xs">
                  Open Funds &amp; Bills
                </button>
              )}
              {pendingRefunds > 0 && (
                <button type="button" onClick={() => onNavigate('fees_desk')} className="erp-btn-secondary text-xs">
                  Open Fee Refunds
                </button>
              )}
            </div>
          </div>
        )}

        {/* Accountant Daily Focus: Pending Student Fee Dues + Recent Receipts */}
        {isAccountant && isModuleEnabled('fees') && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="erp-glass rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white">Students With Pending Fee Dues</h3>
                <button type="button" onClick={() => onNavigate('fees_desk')} className="text-xs text-cyan-400 font-semibold">Collect Fees →</button>
              </div>
              {feeDues.length === 0 ? (
                <p className="text-xs text-slate-400 py-5 text-center">All student fee dues are paid!</p>
              ) : (
                <div className="space-y-2">
                  {feeDues.slice(0, 5).map(({ doc, pending }) => (
                    <div key={doc.id} className="flex items-center justify-between gap-2 rounded-xl border border-[#1f3d70] bg-[#081530]/80 px-3 py-2.5 text-xs">
                      <div className="min-w-0">
                        <b className="text-white block truncate">{doc.payload?.studentName || 'Student'}</b>
                        <p className="text-[11px] text-slate-400 truncate">
                          {formatStudentIdentityLine(doc.payload, studentById.get(doc.payload?.studentId)?.payload)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onNavigate('fees_desk')}
                        className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-400/35 text-amber-300 font-bold tabular-nums shrink-0"
                      >
                        Due {formatMoney(pending)}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="erp-glass rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white">Recent Fee Receipts</h3>
                <button type="button" onClick={() => onNavigate('fees_desk')} className="text-xs text-cyan-400 font-semibold">All receipts →</button>
              </div>
              {recentReceipts.length === 0 ? (
                <p className="text-xs text-slate-400 py-5 text-center">No fee receipts generated yet.</p>
              ) : (
                <div className="space-y-2">
                  {recentReceipts.map((rec) => (
                    <div key={rec.id} className="flex items-center justify-between gap-2 rounded-xl border border-[#1f3d70] bg-[#081530]/80 px-3 py-2.5 text-xs">
                      <div className="min-w-0">
                        <b className="text-white block truncate">{rec.payload?.studentName || 'Student'}</b>
                        <p className="text-[11px] text-slate-400 truncate">
                          {formatStudentIdentityLine(rec.payload, studentById.get(rec.payload?.studentId)?.payload)}
                        </p>
                      </div>
                      <span className="text-emerald-300 font-bold tabular-nums shrink-0">{formatMoney(rec.payload?.amountPaid ?? rec.payload?.amount)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Finance Manager Focus: Open Fund Requests */}
        {isFinanceManager && isAnyModuleEnabled(['fund_requests', 'expenses']) && (
          <div className="erp-glass rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Department Fund Requests</h3>
              <button type="button" onClick={() => onNavigate('dept_funds')} className="text-xs text-cyan-400 font-semibold">Open Funds →</button>
            </div>
            {data.fundRequests.length === 0 ? (
              <p className="text-xs text-slate-400 py-5 text-center">No department fund requests yet.</p>
            ) : (
              <div className="space-y-2">
                {data.fundRequests.slice(0, 5).map((fr) => (
                  <div key={fr.id} className="flex items-center justify-between gap-2 rounded-xl border border-[#1f3d70] bg-[#081530]/80 px-3 py-2 text-xs">
                    <div className="min-w-0">
                      <b className="text-white block truncate">{fr.payload?.purpose || 'Fund Request'}</b>
                      <p className="text-[11px] text-slate-400 truncate">{fr.payload?.departmentName || 'Department'}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-cyan-300 font-bold tabular-nums">{formatMoney(fr.payload?.requestedAmount)}</span>
                      <StatusBadge status={fr.status || 'PENDING'} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <DonutChartCard
            eyebrow="Summary"
            title="Fees & Expenses Breakdown"
            subtitle="Collected fees vs pending dues vs expenses"
            centerLabel={formatMoney(totalCollected)}
            centerSub="Collected"
            tooltipStyle={chartTooltipStyle}
            formatValue={formatMoney}
            data={[
              { name: 'Collected', value: totalCollected, color: '#34d399' },
              { name: 'Pending Dues', value: totalPending, color: '#fbbf24' },
              { name: 'Expenses', value: totalExpenses, color: '#a78bfa' },
            ]}
            emptyText="No fee or expense entries yet."
          />

          {isModuleEnabled('finance') ? (
            <SimpleBarChartCard
              eyebrow="Accounts"
              title="Monthly Income vs Expenses"
              subtitle="Simple monthly summary"
              data={cashflowSeries}
              xKey="month"
              bars={[
                { dataKey: 'income', name: 'Income', color: '#22d3ee' },
                { dataKey: 'expenses', name: 'Expenses', color: '#a78bfa' },
              ]}
              gridColor={chartGrid}
              axisColor={chartAxis}
              tooltipStyle={chartTooltipStyle}
              valueFormatter={formatMoney}
              emptyText="Fee collections and approved expenses will show here automatically."
            />
          ) : (
            <DonutChartCard
              eyebrow="Fees"
              title="Collection Progress"
              centerLabel={totalCollected + totalPending > 0 ? `${Math.round((totalCollected / (totalCollected + totalPending)) * 100)}%` : '0%'}
              centerSub="Collected"
              tooltipStyle={chartTooltipStyle}
              formatValue={formatMoney}
              data={[
                { name: 'Collected', value: totalCollected, color: '#34d399' },
                { name: 'Pending', value: totalPending, color: '#fbbf24' },
              ]}
              emptyText="No fee records yet."
            />
          )}
        </div>

        {personalStrip}
      </div>
    );
  }

  // =========================================================================
  // 2B. OFFICE MANAGER DASHBOARD
  // =========================================================================
  if (isOffice && isModuleEnabled('office')) {
    const activeStudents = data.students.filter((s) => s.status === 'ACTIVE').length;
    const pendingAdmissions = data.admissions.filter((a) => a.status === 'APPLIED' || a.status === 'UNDER_REVIEW');
    const lowStock = data.inventoryItems.filter((i) => Number(i.payload?.currentStock || 0) <= Number(i.payload?.minStock || 5)).length;
    const activeBuses = data.buses.filter((b) => b.status === 'ACTIVE').length;

    const activeStudentDocs = data.students.filter((s) => s.status === 'ACTIVE');
    const officeClassChart = data.classes.slice(0, 8).map((cls) => {
      const gKey = normalizeGradeKey(cls.payload?.name || '');
      const students = activeStudentDocs.filter(
        (s) => s.payload?.classId === cls.id || (!s.payload?.classId && gKey && normalizeGradeKey(s.payload?.gradeKey || s.payload?.className || '') === gKey),
      ).length;
      return {
        name: `${cls.payload?.name || 'Class'}${cls.payload?.section ? ` (${cls.payload.section})` : ''}`,
        students,
      };
    });
    const officeApplied = data.admissions.filter((a) => a.status === 'APPLIED').length;
    const officeReview = data.admissions.filter((a) => a.status === 'UNDER_REVIEW').length;
    const officeApproved = data.admissions.filter((a) => a.status === 'APPROVED').length;
    const officeEnrolled = data.admissions.filter((a) => a.status === 'ENROLLED').length;
    const officeTabs: QuickActionTabItem[] = [
      { key: 'students', label: 'Add Student', icon: UserPlus, tone: 'cyan', onClick: () => onNavigate('students_desk'), hidden: !isModuleEnabled('students') || !hasAccess('students', 'view') },
      { key: 'admissions', label: 'Admissions', icon: UserCheck, tone: 'violet', badge: pendingAdmissions.length || undefined, onClick: () => onNavigate('admissions_desk'), hidden: !isModuleEnabled('admissions') || !hasAccess('admissions', 'view') },
      { key: 'tc', label: 'Issue TC', icon: FileText, tone: 'amber', onClick: () => onNavigate('transfer_certificate'), hidden: !isModuleEnabled('students') || !hasAccess('students', 'view') },
      { key: 'promo', label: 'Promotion', icon: GraduationCap, tone: 'emerald', onClick: () => onNavigate('student_promotion'), hidden: !isModuleEnabled('students') },
      { key: 'transport', label: 'Bus & Transport', icon: Bus, tone: 'cyan', onClick: () => onNavigate('transport_desk'), hidden: !isModuleEnabled('transport') },
      { key: 'inventory', label: 'Store & Stock', icon: Package, tone: 'amber', badge: lowStock || undefined, onClick: () => onNavigate('inventory_desk'), hidden: !isModuleEnabled('inventory') },
      { key: 'docs', label: 'Documents', icon: ClipboardList, tone: 'violet', onClick: () => onNavigate('documents'), hidden: !isModuleEnabled('documents') },
      { key: 'calendar', label: 'Calendar', icon: CalendarDays, tone: 'cyan', onClick: () => onNavigate('calendar') },
    ];

    return (
      <div className="space-y-5 min-w-0 max-w-full">
        <div className="erp-glass rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 min-w-0">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-400/35 text-cyan-300 text-[11px] font-semibold">
              <Building2 className="w-3 h-3" /> Front Office Dashboard
            </span>
            <h2 className="text-lg sm:text-xl font-extrabold text-white mt-1.5 break-words leading-snug">Office &amp; Operations — {session.schoolName}</h2>
            <p className="text-xs text-slate-300 break-words">Manage student records, new admissions, transfer certificates, buses, store items, and school files.</p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            {isModuleEnabled('admissions') && hasAccess('admissions', 'view') && (
              <button type="button" onClick={() => onNavigate('admissions_desk')} className="erp-btn-primary text-xs">
                <UserCheck className="w-4 h-4" /> Admissions
              </button>
            )}
            {isModuleEnabled('students') && hasAccess('students', 'view') && (
              <button type="button" onClick={() => onNavigate('students_desk')} className="erp-btn-secondary text-xs">
                <Users className="w-4 h-4" /> Students
              </button>
            )}
            {isModuleEnabled('students') && hasAccess('students', 'view') && (
              <button type="button" onClick={() => onNavigate('transfer_certificate')} className="erp-btn-secondary text-xs">
                <ClipboardList className="w-4 h-4" /> Certificates (TC)
              </button>
            )}
            {isModuleEnabled('documents') && (
              <button type="button" onClick={() => onNavigate('documents')} className="erp-btn-secondary text-xs">
                Documents
              </button>
            )}
            <button type="button" onClick={() => onNavigate('calendar')} className="erp-btn-secondary text-xs">
              <CalendarCheck className="w-4 h-4" /> School Calendar
            </button>
          </div>
        </div>

        <QuickActionTabs items={officeTabs} />

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {isModuleEnabled('students') && (
            <DashboardKpi label="Active Students" value={activeStudents} sub={`${data.classes.length} active classes`} tone="cyan" icon={Users} onClick={() => onNavigate('students_desk')} delay={0.02} />
          )}
          {isModuleEnabled('admissions') && (
            <DashboardKpi label="Open Admissions" value={pendingAdmissions.length} sub={`${data.admissions.length} total applications`} tone="violet" icon={UserCheck} onClick={() => onNavigate('admissions_desk')} delay={0.06} />
          )}
          {isModuleEnabled('transport') && (
            <DashboardKpi label="Active Buses" value={activeBuses} sub={isModuleEnabled('hostel') ? `${data.hostelRooms.length} hostel rooms` : `${data.routes.length} routes`} tone="emerald" icon={Bus} onClick={() => onNavigate('transport_desk')} delay={0.1} />
          )}
          {isModuleEnabled('inventory') && (
            <DashboardKpi label="Store Stock" value={data.inventoryItems.length} sub={`${lowStock} low-stock items`} tone="amber" icon={Package} onClick={() => onNavigate('inventory_desk')} delay={0.14} />
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <SimpleBarChartCard
            eyebrow="Students"
            title="Students by Class"
            subtitle={data.classes.length > 8 ? 'Showing first 8 classes' : 'Active student strength'}
            data={officeClassChart}
            xKey="name"
            bars={[{ dataKey: 'students', name: 'Students', color: '#22d3ee' }]}
            gridColor={chartGrid}
            axisColor={chartAxis}
            tooltipStyle={chartTooltipStyle}
            emptyText="No classes or students added yet."
          />
          <DonutChartCard
            eyebrow="Admissions"
            title="Admissions Status"
            subtitle="Overview of front-desk admission forms"
            centerLabel={data.admissions.length}
            centerSub="Total"
            tooltipStyle={chartTooltipStyle}
            data={[
              { name: 'Applied', value: officeApplied, color: '#22d3ee' },
              { name: 'Under Review', value: officeReview, color: '#fbbf24' },
              { name: 'Approved', value: officeApproved, color: '#a78bfa' },
              { name: 'Enrolled', value: officeEnrolled, color: '#34d399' },
            ]}
            emptyText="No admission applications yet."
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {isModuleEnabled('admissions') && (
            <div className="erp-glass rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white">Front-Desk Admissions Queue</h3>
                <button type="button" onClick={() => onNavigate('admissions_desk')} className="text-xs text-cyan-400 font-semibold">Open Admissions →</button>
              </div>
              {pendingAdmissions.length === 0 ? (
                <p className="text-xs text-slate-400 py-5 text-center">No pending admission enquiries right now.</p>
              ) : (
                <div className="space-y-2">
                  {pendingAdmissions.slice(0, 5).map((adm) => (
                    <div key={adm.id} className="flex items-center justify-between gap-2 rounded-xl border border-[#1f3d70] bg-[#081530]/80 px-3 py-2.5 text-xs">
                      <div className="min-w-0">
                        <b className="text-white block truncate">{adm.payload?.studentName || adm.payload?.name}</b>
                        <p className="text-[11px] text-slate-400 truncate">
                          {adm.payload?.className || adm.payload?.applyingForClass || 'Class'} · {adm.payload?.parentName || adm.payload?.fatherName || 'Parent'}
                        </p>
                      </div>
                      <StatusBadge status={adm.status || 'APPLIED'} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="erp-glass rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Upcoming School Calendar</h3>
              <button type="button" onClick={() => onNavigate('calendar')} className="text-xs text-cyan-400 font-semibold">Manage Calendar →</button>
            </div>
            {upcomingEvents.length === 0 ? (
              <p className="text-xs text-slate-400 py-5 text-center">No upcoming events scheduled yet.</p>
            ) : (
              <div className="space-y-2">
                {upcomingEvents.map((ev) => (
                  <div key={ev.id} className="flex items-center justify-between gap-2 rounded-xl border border-[#1f3d70] bg-[#081530]/80 px-3 py-2.5 text-xs">
                    <div className="min-w-0">
                      <b className="text-white block truncate">{ev.payload?.title}</b>
                      <p className="text-[11px] text-slate-400 truncate">{ev.payload?.description || ev.payload?.category || 'School Event'}</p>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-cyan-500/15 text-cyan-300 font-semibold text-[11px] shrink-0">
                      {formatDateIN(ev.payload?.eventDate)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {personalStrip}
      </div>
    );
  }

  // =========================================================================
  // 2C. ACADEMIC MANAGER DASHBOARD
  // =========================================================================
  if (isAcademic && isAnyModuleEnabled(['academics', 'classes', 'subjects', 'timetable'])) {
    const activeStudents = data.students.filter((s) => s.status === 'ACTIVE');
    const todayAtt = data.studentAttendance.filter((a) => a.payload?.date === today);
    const todayPresent = todayAtt.filter((a) => ['present', 'late'].includes(String(a.payload?.status || '').toLowerCase())).length;
    const todayRate = todayAtt.length ? `${Math.round((todayPresent / todayAtt.length) * 100)}%` : 'Not Marked';
    const completedSyllabus = data.syllabusProgress.filter((s) => String(s.status || s.payload?.status || '').toUpperCase() === 'COMPLETED').length;

    const inProgressSyllabus = Math.max(0, data.syllabusProgress.length - completedSyllabus);
    const syllabusPct = data.syllabusProgress.length ? `${Math.round((completedSyllabus / data.syllabusProgress.length) * 100)}%` : '0%';
    const acadClassChart = data.classes.slice(0, 8).map((cls) => {
      const gKey = normalizeGradeKey(cls.payload?.name || '');
      const students = activeStudents.filter(
        (s) => s.payload?.classId === cls.id || (!s.payload?.classId && gKey && normalizeGradeKey(s.payload?.gradeKey || s.payload?.className || '') === gKey),
      ).length;
      const present = todayAtt.filter(
        (a) => a.payload?.classId === cls.id && ['present', 'late'].includes(String(a.payload?.status || '').toLowerCase()),
      ).length;
      return {
        name: `${cls.payload?.name || 'Class'}${cls.payload?.section ? ` (${cls.payload.section})` : ''}`,
        students,
        present,
      };
    });
    const acadTabs: QuickActionTabItem[] = [
      { key: 'timetable', label: 'Classes & Timetable', icon: Layers, tone: 'violet', onClick: () => onNavigate('timetable'), hidden: !isAnyModuleEnabled(['classes', 'timetable', 'academics']) },
      { key: 'students', label: 'Students', icon: Users, tone: 'emerald', onClick: () => onNavigate('students_desk'), hidden: !isModuleEnabled('students') },
      { key: 'promo', label: 'Promotion', icon: GraduationCap, tone: 'amber', onClick: () => onNavigate('student_promotion'), hidden: !isModuleEnabled('students') },
      { key: 'calendar', label: 'Calendar', icon: CalendarDays, tone: 'cyan', onClick: () => onNavigate('calendar') },
      { key: 'docs', label: 'Documents', icon: FileText, tone: 'violet', onClick: () => onNavigate('documents'), hidden: !isModuleEnabled('documents') },
    ];

    return (
      <div className="space-y-5 min-w-0 max-w-full">
        <div className="erp-glass rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 min-w-0">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-violet-500/15 border border-violet-400/35 text-violet-300 text-[11px] font-semibold">
              <BookOpen className="w-3 h-3" /> Academics Dashboard
            </span>
            <h2 className="text-lg sm:text-xl font-extrabold text-white mt-1.5 break-words leading-snug">Academics &amp; Classes — {session.schoolName}</h2>
            <p className="text-xs text-slate-300 break-words">Manage classes, subjects, timetable, and review student attendance.</p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            {isAnyModuleEnabled(['classes', 'timetable', 'academics']) && (
              <button type="button" onClick={() => onNavigate('timetable')} className="erp-btn-primary text-xs">
                <Layers className="w-4 h-4" /> Classes &amp; Timetable
              </button>
            )}
            {isModuleEnabled('students') && (
              <button type="button" onClick={() => onNavigate('students_desk')} className="erp-btn-secondary text-xs">
                <Users className="w-4 h-4" /> Students
              </button>
            )}
            {isModuleEnabled('students') && (
              <button type="button" onClick={() => onNavigate('student_promotion')} className="erp-btn-secondary text-xs">
                Student Promotion
              </button>
            )}
          </div>
        </div>

        <QuickActionTabs items={acadTabs} />

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {isAnyModuleEnabled(['classes', 'timetable', 'academics']) && (
            <DashboardKpi label="Classes & Sections" value={data.classes.length} sub={`${data.timetable.length} timetable classes`} tone="cyan" icon={Layers} onClick={() => onNavigate('timetable')} delay={0.02} />
          )}
          {isModuleEnabled('students') && (
            <DashboardKpi label="Active Students" value={activeStudents.length} sub={isModuleEnabled('attendance') ? `${todayRate} attendance today` : 'Total students'} tone="emerald" icon={Users} onClick={() => onNavigate('students_desk')} delay={0.06} />
          )}
          {isModuleEnabled('attendance') && (
            <DashboardKpi label="Today's Attendance" value={todayRate} sub={`${todayAtt.length} marked · Marked by teachers`} tone="violet" icon={CalendarCheck} delay={0.1} />
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <SimpleBarChartCard
            eyebrow="Classes"
            title="Class Strength & Present Today"
            subtitle={data.classes.length > 8 ? 'Showing first 8 classes' : 'Active students vs present today'}
            data={acadClassChart}
            xKey="name"
            bars={[
              { dataKey: 'students', name: 'Students', color: '#22d3ee' },
              { dataKey: 'present', name: 'Present', color: '#34d399' },
            ]}
            gridColor={chartGrid}
            axisColor={chartAxis}
            tooltipStyle={chartTooltipStyle}
            emptyText="Add classes to compare strength and attendance."
          />

          <div className="erp-glass rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Class-wise Attendance &amp; Teachers</h3>
              <button type="button" onClick={() => onNavigate('timetable')} className="text-xs text-cyan-400 font-semibold">Manage Classes →</button>
            </div>
            {data.classes.length === 0 ? (
              <p className="text-xs text-slate-400 py-5 text-center">No classes added yet.</p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {data.classes.map((cls) => {
                  const gKey = normalizeGradeKey(cls.payload?.name || '');
                  const stuCnt = activeStudents.filter(
                    (s) => s.payload?.classId === cls.id || (!s.payload?.classId && gKey && normalizeGradeKey(s.payload?.gradeKey || s.payload?.className || '') === gKey),
                  ).length;
                  const clsAtt = todayAtt.filter((a) => a.payload?.classId === cls.id);
                  const clsPresent = clsAtt.filter((a) => ['present', 'late'].includes(String(a.payload?.status || '').toLowerCase())).length;
                  return (
                    <div key={cls.id} className="flex items-center justify-between gap-2 rounded-xl border border-[#1f3d70] bg-[#081530]/80 px-3 py-2.5 text-xs">
                      <div className="min-w-0">
                        <b className="text-white block truncate">{cls.payload?.name}{cls.payload?.section ? ` (${cls.payload.section})` : ''}</b>
                        <p className="text-[11px] text-slate-400 truncate">
                          {stuCnt} students · Class Teacher: {cls.payload?.classTeacherName || 'Not assigned'}
                        </p>
                      </div>
                      <span className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold shrink-0 ${clsAtt.length > 0 ? 'bg-emerald-500/15 text-emerald-300' : 'bg-amber-500/15 text-amber-300'}`}>
                        {clsAtt.length > 0 ? `${clsPresent}/${clsAtt.length} Present` : 'Pending'}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {personalStrip}
      </div>
    );
  }

  // =========================================================================
  // 3. DEPARTMENT MANAGER DASHBOARD (Supports Multi-Department Oversight)
  // =========================================================================
  if (isDeptMgr) {
    const team = data.allStaff.filter((s) => {
      if (myDeptIds.length === 0) return true;
      const sDepts: string[] = Array.isArray(s.payload?.departmentIds) && s.payload.departmentIds.length
        ? s.payload.departmentIds
        : s.payload?.departmentId
        ? [s.payload.departmentId]
        : [];
      return sDepts.some((d) => myDeptIds.includes(d));
    });
    const myDepts = data.departments.filter((d) => myDeptIds.includes(d.id));
    const deptBudget = myDepts.reduce((s, d) => s + Number(d.payload?.budget || 0), 0);
    const deptReqs = myDeptIds.length
      ? data.fundRequests.filter((r) => myDeptIds.includes(r.payload?.departmentId))
      : data.fundRequests;
    const deptReqIds = new Set(deptReqs.map((r) => r.id));
    const deptReceived = data.fundDisbursements
      .filter((d) => d.status === 'CONFIRMED' && deptReqIds.has(d.payload?.requestId))
      .reduce((s, d) => s + Number(d.payload?.amount || 0), 0);
    const deptExpenses = data.fundExpenses
      .filter((e) => !myDeptIds.length || myDeptIds.includes(e.payload?.departmentId) || deptReqIds.has(e.payload?.requestId))
      .reduce((s, e) => s + Number(e.payload?.amount || 0), 0);
    const pendingTeamLeaves = data.allLeaves.filter((l) => l.status === 'PENDING');
    const pendingTeamOt = data.allOvertime.filter((o) => o.status === 'PENDING');
    const budgetPct = deptBudget > 0 ? Math.min(100, Math.round((deptExpenses / deptBudget) * 100)) : 0;
    const deptLabel = (session.departmentNames && session.departmentNames.length ? session.departmentNames.join(', ') : session.departmentName) || 'Department';
    const todayStaffAtt = data.staffAttendance.filter((a) => a.payload?.date === today);

    const teamIds = new Set(team.map((m) => m.id));
    const teamTodayAtt = todayStaffAtt.filter((a) => teamIds.has(a.payload?.staffId));
    const tmPresent = teamTodayAtt.filter((a) => String(a.payload?.status || '').toLowerCase() === 'present').length;
    const tmLate = teamTodayAtt.filter((a) => String(a.payload?.status || '').toLowerCase() === 'late').length;
    const tmLeave = teamTodayAtt.filter((a) => ['leave', 'approved_leave'].includes(String(a.payload?.status || '').toLowerCase())).length;
    const tmAbsent = teamTodayAtt.filter((a) => String(a.payload?.status || '').toLowerCase() === 'absent').length;
    const tmUnmarked = Math.max(0, team.length - teamTodayAtt.length);
    const deptFinanceBar = [
      { name: 'Received', amount: deptReceived },
      { name: 'Spent', amount: deptExpenses },
    ];
    const deptTabs: QuickActionTabItem[] = [
      { key: 'funds', label: 'Funds & Bills', icon: IndianRupee, tone: 'emerald', onClick: () => onNavigate('dept_funds'), hidden: !isAnyModuleEnabled(['fund_requests', 'expenses']) },
      { key: 'team', label: 'My Team', icon: Users, tone: 'cyan', onClick: () => onNavigate('dept_team'), hidden: !isModuleEnabled('staff') },
      { key: 'leaves', label: 'Team Leaves', icon: CheckCircle2, tone: 'amber', badge: pendingTeamLeaves.length + pendingTeamOt.length || undefined, onClick: () => onNavigate(hasAccess('leave_hr', 'view') ? 'leave_approvals' : 'leave'), hidden: !isModuleEnabled('hr') },
      { key: 'staff_att', label: 'Staff Attendance', icon: CalendarCheck, tone: 'violet', onClick: () => onNavigate('employee_attendance'), hidden: !isModuleEnabled('hr') || !hasAccess('attendance', 'view') },
      { key: 'calendar', label: 'Calendar', icon: CalendarDays, tone: 'cyan', onClick: () => onNavigate('calendar') },
      { key: 'docs', label: 'Documents', icon: FileText, tone: 'violet', onClick: () => onNavigate('documents'), hidden: !isModuleEnabled('documents') },
    ];

    return (
      <div className="space-y-5 min-w-0 max-w-full">
        <div className="erp-glass rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 min-w-0">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-violet-500/15 border border-violet-400/35 text-violet-300 text-[11px] font-semibold">
              <Building2 className="w-3 h-3" /> {deptLabel} Dashboard
            </span>
            <h2 className="text-lg sm:text-xl font-extrabold text-white mt-1.5 break-words leading-snug">Department Dashboard — {session.name}</h2>
            <p className="text-xs text-slate-300 break-words">Check fund requests, bills, team members, and leave requests.</p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            {isAnyModuleEnabled(['fund_requests', 'expenses']) && (
              <button type="button" onClick={() => onNavigate('dept_funds')} className="erp-btn-primary text-xs">
                <IndianRupee className="w-4 h-4" /> Funds &amp; Bills
              </button>
            )}
            {isModuleEnabled('staff') && (
              <button type="button" onClick={() => onNavigate('dept_team')} className="erp-btn-secondary text-xs">
                <Users className="w-4 h-4" /> My Team
              </button>
            )}
            {isModuleEnabled('hr') && hasAccess('leave_hr', 'view') && (
              <button type="button" onClick={() => onNavigate('leave_approvals')} className="erp-btn-secondary text-xs">
                <CheckCircle2 className="w-4 h-4" /> Team Leaves
              </button>
            )}
          </div>
        </div>

        <QuickActionTabs items={deptTabs} />

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {isModuleEnabled('staff') && (
            <DashboardKpi label="My Team" value={team.length} sub={`${team.filter((t) => t.status === 'ACTIVE').length} active members`} tone="cyan" icon={Users} onClick={() => onNavigate('dept_team')} delay={0.02} />
          )}
          {isModuleEnabled('fund_requests') && (
            <DashboardKpi label="Money Received" value={formatMoney(deptReceived)} sub={`${deptReqs.length} fund request(s)`} tone="emerald" icon={Wallet} onClick={() => onNavigate('dept_funds')} delay={0.06} />
          )}
          {isModuleEnabled('expenses') && (
            <DashboardKpi label="Total Bills" value={formatMoney(deptExpenses)} sub="Saved bills" tone="violet" icon={IndianRupee} onClick={() => onNavigate('dept_funds')} delay={0.1} />
          )}
          {isModuleEnabled('hr') && (
            <DashboardKpi label="Pending Leave & Extra Hrs" value={pendingTeamLeaves.length + pendingTeamOt.length} sub={`${pendingTeamLeaves.length} leave · ${pendingTeamOt.length} extra hrs`} tone="amber" icon={Clock} onClick={() => onNavigate(hasAccess('leave_hr', 'view') ? 'leave_approvals' : 'leave')} delay={0.14} />
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <DonutChartCard
            eyebrow="Team"
            title="Team Attendance Today"
            subtitle="Today's status for your department staff"
            centerLabel={`${tmPresent + tmLate}/${team.length}`}
            centerSub="Present"
            tooltipStyle={chartTooltipStyle}
            data={[
              { name: 'Present', value: tmPresent, color: '#34d399' },
              { name: 'Late', value: tmLate, color: '#fbbf24' },
              { name: 'On Leave', value: tmLeave, color: '#a78bfa' },
              { name: 'Absent', value: tmAbsent, color: '#fb7185' },
              { name: 'Unmarked', value: tmUnmarked, color: '#64748b' },
            ]}
            emptyText="No team members assigned yet."
          />
          <SimpleBarChartCard
            eyebrow="Funds"
            title="Received vs Spent"
            subtitle="Money received vs bills spent"
            data={deptFinanceBar}
            xKey="name"
            bars={[{ dataKey: 'amount', name: 'Amount', color: '#22d3ee' }]}
            gridColor={chartGrid}
            axisColor={chartAxis}
            tooltipStyle={chartTooltipStyle}
            valueFormatter={formatMoney}
            emptyText="No department fund records yet."
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {isAnyModuleEnabled(['fund_requests', 'expenses']) && (
            <div className="erp-glass rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-white">Department Fund Requests</h3>
              <div className="space-y-2">
                {deptReqs.slice(0, 4).map((fr) => (
                  <div key={fr.id} className="flex items-center justify-between rounded-xl border border-[#1f3d70] bg-[#081530]/80 px-3 py-2 text-xs">
                    <span>{fr.payload?.purpose}</span>
                    <div className="flex items-center gap-2">
                      <span className="tabular-nums text-cyan-300">{formatMoney(fr.payload?.requestedAmount)}</span>
                      <StatusBadge status={fr.status || 'PENDING'} />
                    </div>
                  </div>
                ))}
                {deptReqs.length === 0 && (
                  <p className="text-xs text-slate-400 py-4 text-center">No fund requests yet.</p>
                )}
              </div>
            </div>
          )}

          {isModuleEnabled('hr') && (
            <div className="erp-glass rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-white">Team Leave &amp; Overtime Requests</h3>
              {pendingTeamLeaves.length + pendingTeamOt.length === 0 ? (
                <p className="text-xs text-slate-400 py-8 text-center">No pending leave or overtime requests.</p>
              ) : (
                <div className="space-y-2">
                  {pendingTeamLeaves.slice(0, 3).map((l) => (
                    <div key={l.id} className="flex items-center justify-between rounded-xl border border-[#1f3d70] bg-[#081530]/80 px-3 py-2 text-xs">
                      <div>
                        <b className="text-white">{l.payload?.staffName}</b>
                        <p className="text-[11px] text-slate-400">{l.payload?.leaveType} · {formatDateIN(l.payload?.fromDate)}</p>
                      </div>
                      <StatusBadge status="PENDING" />
                    </div>
                  ))}
                  {pendingTeamOt.slice(0, 3).map((o) => (
                    <div key={o.id} className="flex items-center justify-between rounded-xl border border-[#1f3d70] bg-[#081530]/80 px-3 py-2 text-xs">
                      <div>
                        <b className="text-white">{o.payload?.staffName}</b>
                        <p className="text-[11px] text-slate-400">OT {o.payload?.hours}h · {formatMoney(o.payload?.amount)}</p>
                      </div>
                      <StatusBadge status="PENDING" />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {team.length > 0 && (
          <div className="erp-glass rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">My Department Team</h3>
              <button type="button" onClick={() => onNavigate('dept_team')} className="text-xs text-cyan-400 font-semibold">Full list →</button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {team.slice(0, 6).map((member) => {
                const att = todayStaffAtt.find((a) => a.payload?.staffId === member.id);
                return (
                  <div key={member.id} className="flex items-center justify-between gap-2 rounded-xl border border-[#1f3d70] bg-[#081530]/80 px-3 py-2 text-xs">
                    <div className="min-w-0">
                      <b className="text-white block truncate">{member.payload?.name}</b>
                      <p className="text-[11px] text-slate-400 truncate">{member.payload?.designation || member.payload?.roleName || 'Staff'}</p>
                    </div>
                    <StatusBadge status={att?.payload?.status ? String(att.payload.status).toUpperCase() : 'UNMARKED'} />
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {personalStrip}
      </div>
    );
  }

  // =========================================================================
  // 4A. BUS DRIVER DASHBOARD
  // =========================================================================
  if (isDriver) {
    const emailLower = session.memberEmail.toLowerCase();
    const nameLower = session.name.toLowerCase();
    const myDriverDoc = data.drivers.find(
      (d) =>
        String(d.payload?.email || d.userEmail || '').toLowerCase() === emailLower ||
        String(d.payload?.name || '').toLowerCase() === nameLower,
    );
    const myBus = data.buses.find(
      (b) =>
        (myDriverDoc && b.payload?.driverId === myDriverDoc.id) ||
        String(b.payload?.driverName || '').toLowerCase() === nameLower,
    );
    const myRoute = myBus ? data.routes.find((r) => r.id === myBus.payload?.routeId) : null;
    const myBusRiders = myBus
      ? data.transportAssignments.filter((a) => a.status === 'ACTIVE' && a.payload?.busId === myBus.id)
      : [];
    const myBusMaint = myBus
      ? data.transportMaintenance.filter((m) => m.payload?.busId === myBus.id)
      : [];

    const myBusCap = Number(myBus?.payload?.capacity || 0);
    const myBusFree = Math.max(0, myBusCap - myBusRiders.length);
    const myBusPct = myBusCap > 0 ? `${Math.min(100, Math.round((myBusRiders.length / myBusCap) * 100))}%` : '—';
    const driverTabs: QuickActionTabItem[] = [
      { key: 'bus', label: 'My Bus & Route', icon: Bus, tone: 'cyan', onClick: () => onNavigate('transport_desk'), hidden: !isAnyModuleEnabled(['transport', 'drivers']) || !hasAccess('transport', 'view') },
      { key: 'att', label: 'My Attendance', icon: CalendarCheck, tone: 'emerald', onClick: () => onNavigate('my_attendance'), hidden: !showHrSelf },
      { key: 'leave', label: 'Apply Leave', icon: Clock, tone: 'amber', onClick: () => onNavigate('leave'), hidden: !showHrSelf },
      { key: 'ot', label: 'My Overtime', icon: IndianRupee, tone: 'violet', onClick: () => onNavigate('overtime'), hidden: !showHrSelf },
      { key: 'salary', label: 'My Salary', icon: Wallet, tone: 'emerald', onClick: () => onNavigate('salary'), hidden: !showSalarySelf },
      { key: 'alerts', label: 'Alerts', icon: Bell, tone: 'amber', badge: unreadNotifs || undefined, onClick: () => onNavigate('notifications') },
      { key: 'profile', label: 'My Profile', icon: Users, tone: 'cyan', onClick: () => onNavigate('profile') },
    ];

    return (
      <div className="space-y-5 min-w-0 max-w-full">
        <div className="erp-glass rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 min-w-0">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-400/35 text-cyan-300 text-[11px] font-semibold">
              <Bus className="w-3 h-3" /> Driver Dashboard
            </span>
            <h2 className="text-lg sm:text-xl font-extrabold text-white mt-1.5 break-words leading-snug">Welcome, {session.name}</h2>
            <p className="text-xs text-slate-300 break-words">
              {myBus
                ? `Assigned Bus: ${myBus.payload?.busNumber} · Route: ${myRoute?.payload?.name || 'School Route'}`
                : 'View your assigned bus, student pickup list, fuel logs, attendance, leaves, and salary slips.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            {isAnyModuleEnabled(['transport', 'drivers']) && hasAccess('transport', 'view') && (
              <button type="button" onClick={() => onNavigate('transport_desk')} className="erp-btn-primary text-xs">
                <Bus className="w-4 h-4" /> My Bus &amp; Route
              </button>
            )}
            {showHrSelf && (
              <button type="button" onClick={() => onNavigate('my_attendance')} className="erp-btn-secondary text-xs">
                <CalendarCheck className="w-4 h-4" /> My Attendance
              </button>
            )}
            {showHrSelf && (
              <button type="button" onClick={() => onNavigate('leave')} className="erp-btn-secondary text-xs">
                <Clock className="w-4 h-4" /> Apply Leave
              </button>
            )}
          </div>
        </div>

        <QuickActionTabs items={driverTabs} />

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <DashboardKpi label="My Bus" value={myBus?.payload?.busNumber || 'Not Assigned'} sub={myBus ? `Capacity ${myBus.payload?.capacity || 40} seats` : 'Contact Transport Incharge'} tone="cyan" icon={Bus} />
          <DashboardKpi label="My Route" value={myRoute?.payload?.name || 'No Route'} sub={myRoute?.payload?.stops || 'Stops assigned by Transport'} tone="violet" icon={Layers} />
          <DashboardKpi label="Students On Bus" value={myBusRiders.length} sub="Active student riders" tone="emerald" icon={Users} />
          <DashboardKpi label="Fuel & Service Logs" value={myBusMaint.length} sub="Entries for my bus" tone="amber" icon={IndianRupee} />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <DonutChartCard
            eyebrow="My Bus"
            title="Bus Seat Occupancy"
            subtitle={myBus ? `${myBus.payload?.busNumber} · ${myBusCap} seats` : 'No bus assigned yet'}
            centerLabel={myBusPct}
            centerSub="Filled"
            tooltipStyle={chartTooltipStyle}
            data={[
              { name: 'Filled Seats', value: myBusRiders.length, color: '#22d3ee' },
              { name: 'Empty Seats', value: myBusFree, color: '#475569' },
            ]}
            emptyText="Seat usage appears once a bus and students are assigned."
          />
          <DonutChartCard
            eyebrow="Attendance"
            title="My Attendance Summary"
            subtitle="All recorded duty days"
            centerLabel={myAttendance.length}
            centerSub="Days"
            tooltipStyle={chartTooltipStyle}
            data={myAttendanceBreakdown}
            emptyText="No attendance entries recorded yet."
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="erp-glass rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-white">Bus Details &amp; Fuel / Repair Logs</h3>
            <div className="flex items-center gap-4 rounded-xl border border-[#1f3d70] bg-[#081530]/80 p-3 text-xs">
              <TransportBusSvg className="w-28 h-auto shrink-0" />
              <div className="space-y-1">
                <p className="font-bold text-white">{myBus?.payload?.busNumber || 'No bus assigned yet'}</p>
                <p className="text-slate-300">Route: {myRoute?.payload?.name || '—'}</p>
                <p className="text-slate-400">License: {myDriverDoc?.payload?.licenseNo || 'Verified'}</p>
              </div>
            </div>
            {myBusMaint.length > 0 && (
              <div className="space-y-2">
                {myBusMaint.slice(0, 4).map((m) => (
                  <div key={m.id} className="flex items-center justify-between rounded-xl border border-[#1f3d70] bg-[#081530]/80 px-3 py-2 text-xs">
                    <span className="text-slate-200 truncate">{m.payload?.description || 'Fuel / Service'}</span>
                    <span className="text-amber-300 font-semibold tabular-nums shrink-0">{formatMoney(m.payload?.cost)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="erp-glass rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-white">Students Riding My Bus</h3>
            {myBusRiders.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">No students assigned to your bus yet.</p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {myBusRiders.map((r) => {
                  const stu = data.students.find((s) => s.id === r.payload?.studentId);
                  return (
                    <div key={r.id} className="flex items-center justify-between gap-2 rounded-xl border border-[#1f3d70] bg-[#081530]/80 px-3 py-2 text-xs">
                      <div className="min-w-0">
                        <b className="text-white block truncate">{r.payload?.studentName || stu?.payload?.name}</b>
                        <p className="text-[11px] text-slate-400 truncate">
                          Stop: {r.payload?.stopName || 'Main Stop'}{stu?.payload?.className ? ` · ${stu.payload.className}` : ''}
                        </p>
                      </div>
                      {stu?.payload?.parentPhone && (
                        <span className="text-[11px] text-cyan-300 font-mono shrink-0">{stu.payload.parentPhone}</span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {personalStrip}
      </div>
    );
  }

  // =========================================================================
  // 4B. TRANSPORT / BUS INCHARGE DASHBOARD
  // =========================================================================
  if (isTransport && isAnyModuleEnabled(['transport', 'drivers'])) {
    const activeBuses = data.buses.filter((b) => b.status === 'ACTIVE');
    const totalSeats = activeBuses.reduce((s, b) => s + Number(b.payload?.capacity || 0), 0);
    const assignedCount = data.transportAssignments.filter((a) => a.status === 'ACTIVE').length;
    const maintCost = data.transportMaintenance.reduce((s, m) => s + Number(m.payload?.cost || 0), 0);
    const transportReqIds = new Set(
      data.fundRequests
        .filter((r) => /transport|bus|fleet/i.test(String(r.payload?.departmentName || '')))
        .map((r) => r.id),
    );
    const transportReceived = data.fundDisbursements
      .filter((d) => d.status === 'CONFIRMED' && transportReqIds.has(d.payload?.requestId))
      .reduce((s, d) => s + Number(d.payload?.amount || 0), 0);

    const emptySeats = Math.max(0, totalSeats - assignedCount);
    const seatPct = totalSeats > 0 ? `${Math.min(100, Math.round((assignedCount / totalSeats) * 100))}%` : '0%';
    const busChart = data.buses.slice(0, 8).map((bus) => {
      const capacity = Number(bus.payload?.capacity || 40);
      const riders = data.transportAssignments.filter((a) => a.status === 'ACTIVE' && a.payload?.busId === bus.id).length;
      return { name: String(bus.payload?.busNumber || 'Bus'), riders, capacity };
    });
    const transportTabs: QuickActionTabItem[] = [
      { key: 'buses', label: 'Buses & Drivers', icon: Bus, tone: 'cyan', onClick: () => onNavigate('transport_desk') },
      { key: 'funds', label: 'Funds & Bills', icon: Wallet, tone: 'emerald', onClick: () => onNavigate('dept_funds'), hidden: !isAnyModuleEnabled(['fund_requests', 'expenses']) },
      { key: 'students', label: 'Students', icon: Users, tone: 'violet', onClick: () => onNavigate('students_desk'), hidden: !isModuleEnabled('students') || !hasAccess('students', 'view') },
      { key: 'att', label: 'My Attendance', icon: CalendarCheck, tone: 'emerald', onClick: () => onNavigate('my_attendance'), hidden: !showHrSelf },
      { key: 'leave', label: 'Apply Leave', icon: Clock, tone: 'amber', onClick: () => onNavigate('leave'), hidden: !showHrSelf },
      { key: 'calendar', label: 'Calendar', icon: CalendarDays, tone: 'cyan', onClick: () => onNavigate('calendar') },
    ];

    return (
      <div className="space-y-5 min-w-0 max-w-full">
        <div className="erp-glass rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 min-w-0">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-400/35 text-cyan-300 text-[11px] font-semibold">
              <Bus className="w-3 h-3" /> Transport Dashboard
            </span>
            <h2 className="text-lg sm:text-xl font-extrabold text-white mt-1.5 break-words leading-snug">Bus &amp; Transport — {session.schoolName}</h2>
            <p className="text-xs text-slate-300 break-words">Manage {isModuleEnabled('drivers') ? 'drivers, ' : ''}school buses, routes, student bus list, and fuel or repair bills.</p>
          </div>
          <button type="button" onClick={() => onNavigate('transport_desk')} className="erp-btn-primary text-xs shrink-0 self-start sm:self-center">
            <Bus className="w-4 h-4" /> Manage Buses &amp; Drivers
          </button>
        </div>

        <QuickActionTabs items={transportTabs} />

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <DashboardKpi
            label={isModuleEnabled('drivers') ? 'Buses & Drivers' : 'Active Buses'}
            value={isModuleEnabled('drivers') ? `${activeBuses.length} / ${data.drivers.length}` : activeBuses.length}
            sub={isModuleEnabled('drivers') ? `${activeBuses.length} active buses · ${data.drivers.length} drivers` : `${activeBuses.length} active buses`}
            tone="cyan"
            icon={Bus}
            onClick={() => onNavigate('transport_desk')}
          />
          <DashboardKpi label="Students in Buses" value={assignedCount} sub={`of ${totalSeats} total seats · ${data.routes.length} routes`} tone="violet" icon={Users} onClick={() => onNavigate('transport_desk')} />
          {isModuleEnabled('fund_requests') && (
            <DashboardKpi label="Money Received" value={formatMoney(transportReceived)} sub="Received from Accounts" tone="emerald" icon={Wallet} onClick={() => onNavigate('transport_desk')} />
          )}
          <DashboardKpi label="Fuel & Repair Bills" value={formatMoney(maintCost)} sub={`${data.transportMaintenance.length} bills · Balance ${formatMoney(transportReceived - maintCost)}`} tone="amber" icon={IndianRupee} onClick={() => onNavigate('transport_desk')} />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <DonutChartCard
            eyebrow="Fleet"
            title="Seat Occupancy"
            subtitle="Total assigned riders across active buses"
            centerLabel={seatPct}
            centerSub="Occupied"
            tooltipStyle={chartTooltipStyle}
            data={[
              { name: 'Assigned Riders', value: assignedCount, color: '#22d3ee' },
              { name: 'Empty Seats', value: emptySeats, color: '#475569' },
            ]}
            emptyText="Add buses and student riders to track occupancy."
          />
          <SimpleBarChartCard
            eyebrow="Buses"
            title="Bus Riders vs Capacity"
            subtitle={data.buses.length > 8 ? 'Showing first 8 buses' : 'Riders compared to total seats'}
            data={busChart}
            xKey="name"
            bars={[
              { dataKey: 'capacity', name: 'Seats', color: '#475569' },
              { dataKey: 'riders', name: 'Riders', color: '#22d3ee' },
            ]}
            gridColor={chartGrid}
            axisColor={chartAxis}
            tooltipStyle={chartTooltipStyle}
            emptyText="No buses added yet."
          />
        </div>

        <div className="erp-glass rounded-2xl p-5 grid grid-cols-1 lg:grid-cols-3 gap-5 items-center">
          <div className="flex justify-center">
            <TransportBusSvg className="w-56 h-auto" />
          </div>
          <div className="lg:col-span-2 space-y-2.5">
            <h3 className="text-sm font-bold text-white">Bus Seat Status</h3>
            {data.buses.length === 0 ? (
              <p className="text-xs text-slate-400">No buses added yet.</p>
            ) : (
              data.buses.slice(0, 5).map((bus) => {
                const cap = Number(bus.payload?.capacity || 40);
                const used = data.transportAssignments.filter((a) => a.status === 'ACTIVE' && a.payload?.busId === bus.id).length;
                const pct = Math.min(100, Math.round((used / Math.max(1, cap)) * 100));
                return (
                  <div key={bus.id} className="space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span className="font-semibold text-white">{bus.payload?.busNumber} · {bus.payload?.driverName}</span>
                      <span className="text-cyan-300 tabular-nums">{used} / {cap} seats</span>
                    </div>
                    <div className="h-2 rounded-full bg-[#071128] overflow-hidden">
                      <div className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-blue-500" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {data.transportMaintenance.length > 0 && (
          <div className="erp-glass rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Recent Fuel &amp; Maintenance Bills</h3>
              <button type="button" onClick={() => onNavigate('transport_desk')} className="text-xs text-cyan-400 font-semibold">Manage bills →</button>
            </div>
            <div className="space-y-2">
              {data.transportMaintenance.slice(0, 4).map((m) => (
                <div key={m.id} className="flex items-center justify-between rounded-xl border border-[#1f3d70] bg-[#081530]/80 px-3 py-2 text-xs">
                  <div>
                    <b className="text-white">{m.payload?.busNumber || 'Bus'}</b>
                    <p className="text-[11px] text-slate-400">{m.payload?.description || 'Fuel / Service'}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-amber-300 font-semibold tabular-nums">{formatMoney(m.payload?.cost)}</span>
                    <StatusBadge status={m.status || 'RECORDED'} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {personalStrip}
      </div>
    );
  }

  // =========================================================================
  // 5. HOSTEL & MESS INCHARGE DASHBOARD
  // =========================================================================
  if (isHostel && isAnyModuleEnabled(['hostel', 'mess'])) {
    const cap = data.hostelRooms.reduce((s, r) => s + Number(r.payload?.capacity || 0), 0);
    const occupied = data.hostelAllocations.filter((a) => a.status === 'ACTIVE').length;
    const openComplaints = data.hostelComplaints.filter((c) => c.status !== 'RESOLVED').length;
    const messSpend = data.messPurchases.reduce((s, m) => s + Number(m.payload?.amount || 0), 0);
    const messReqIds = new Set(
      data.fundRequests
        .filter((r) => /hostel|mess|canteen/i.test(String(r.payload?.departmentName || '')))
        .map((r) => r.id),
    );
    const messReceived = data.fundDisbursements
      .filter((d) => d.status === 'CONFIRMED' && messReqIds.has(d.payload?.requestId))
      .reduce((s, d) => s + Number(d.payload?.amount || 0), 0);

    const freeBeds = Math.max(0, cap - occupied);
    const bedPct = cap > 0 ? `${Math.min(100, Math.round((occupied / cap) * 100))}%` : '0%';
    const roomChart = data.hostelRooms.slice(0, 8).map((rm) => {
      const rCap = Number(rm.payload?.capacity || 0);
      const rOcc = data.hostelAllocations.filter((a) => a.status === 'ACTIVE' && a.payload?.roomId === rm.id).length;
      return { name: String(rm.payload?.roomNo || rm.payload?.name || 'Room'), occupied: rOcc, capacity: rCap };
    });
    const messBar = [
      { name: 'Received', amount: messReceived },
      { name: 'Spent', amount: messSpend },
      { name: 'Balance', amount: Math.max(0, messReceived - messSpend) },
    ];
    const hostelTabs: QuickActionTabItem[] = [
      { key: 'hostel', label: 'Hostel Rooms', icon: BedDouble, tone: 'violet', badge: openComplaints || undefined, onClick: () => onNavigate('hostel_desk'), hidden: !isModuleEnabled('hostel') },
      { key: 'mess', label: 'Mess & Bills', icon: Utensils, tone: 'amber', onClick: () => onNavigate('mess_desk'), hidden: !isModuleEnabled('mess') },
      { key: 'funds', label: 'Funds & Bills', icon: Wallet, tone: 'emerald', onClick: () => onNavigate('dept_funds'), hidden: !isAnyModuleEnabled(['fund_requests', 'expenses']) },
      { key: 'students', label: 'Students', icon: Users, tone: 'cyan', onClick: () => onNavigate('students_desk'), hidden: !isModuleEnabled('students') || !hasAccess('students', 'view') },
      { key: 'calendar', label: 'Calendar', icon: CalendarDays, tone: 'cyan', onClick: () => onNavigate('calendar') },
      { key: 'att', label: 'My Attendance', icon: CalendarCheck, tone: 'emerald', onClick: () => onNavigate('my_attendance'), hidden: !showHrSelf },
    ];

    return (
      <div className="space-y-5 min-w-0 max-w-full">
        <div className="erp-glass rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 min-w-0">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-violet-500/15 border border-violet-400/35 text-violet-300 text-[11px] font-semibold">
              <BedDouble className="w-3 h-3" /> Hostel &amp; Mess Dashboard
            </span>
            <h2 className="text-lg sm:text-xl font-extrabold text-white mt-1.5 break-words leading-snug">Hostel &amp; Mess — {session.name}</h2>
            <p className="text-xs text-slate-300 break-words">Manage room beds, student complaints{isModuleEnabled('mess') ? ', and mess bills' : ''}.</p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            {isModuleEnabled('hostel') && (
              <button type="button" onClick={() => onNavigate('hostel_desk')} className="erp-btn-primary text-xs">
                <BedDouble className="w-4 h-4" /> Manage Hostel
              </button>
            )}
            {isModuleEnabled('mess') && (
              <button type="button" onClick={() => onNavigate('mess_desk')} className="erp-btn-secondary text-xs">
                <Utensils className="w-4 h-4" /> Mess &amp; Bills
              </button>
            )}
          </div>
        </div>

        <QuickActionTabs items={hostelTabs} />

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {isModuleEnabled('hostel') && (
            <DashboardKpi label="Occupied Beds" value={`${occupied} / ${cap}`} sub={`${data.hostelRooms.length} hostel rooms`} tone="cyan" icon={BedDouble} onClick={() => onNavigate('hostel_desk')} />
          )}
          {isModuleEnabled('hostel') && (
            <DashboardKpi label="Open Complaints" value={openComplaints} sub="Student hostel issues" tone="amber" icon={AlertTriangle} onClick={() => onNavigate('hostel_desk')} />
          )}
          {isModuleEnabled('mess') && isModuleEnabled('fund_requests') && (
            <DashboardKpi label="Mess Money Received" value={formatMoney(messReceived)} sub={`Balance: ${formatMoney(messReceived - messSpend)}`} tone="emerald" icon={Wallet} onClick={() => onNavigate('mess_desk')} />
          )}
          {isModuleEnabled('mess') && (
            <DashboardKpi label="Mess Spend" value={formatMoney(messSpend)} sub={`${data.messPurchases.length} purchase bills`} tone="violet" icon={Utensils} onClick={() => onNavigate('mess_desk')} />
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <DonutChartCard
            showChart
            eyebrow="Hostel"
            title="Hostel Bed Occupancy"
            subtitle={`${occupied} occupied out of ${cap} beds`}
            centerLabel={bedPct}
            centerSub="Occupied"
            tooltipStyle={chartTooltipStyle}
            data={[
              { name: 'Occupied Beds', value: occupied, color: '#a78bfa' },
              { name: 'Free Beds', value: freeBeds, color: '#475569' },
            ]}
            emptyText="Add hostel rooms to track bed occupancy."
          />
          {roomChart.length > 0 ? (
            <SimpleBarChartCard
              showChart
              eyebrow="Rooms"
              title="Room Occupancy"
              subtitle={data.hostelRooms.length > 8 ? 'Showing first 8 rooms' : 'Occupied beds vs capacity'}
              data={roomChart}
              xKey="name"
              bars={[
                { dataKey: 'capacity', name: 'Beds', color: '#475569' },
                { dataKey: 'occupied', name: 'Occupied', color: '#a78bfa' },
              ]}
              gridColor={chartGrid}
              axisColor={chartAxis}
              tooltipStyle={chartTooltipStyle}
              emptyText="No hostel rooms added yet."
            />
          ) : (
            <SimpleBarChartCard
              showChart
              eyebrow="Mess"
              title="Mess Funds vs Spend"
              data={messBar}
              xKey="name"
              bars={[{ dataKey: 'amount', name: 'Amount', color: '#34d399' }]}
              gridColor={chartGrid}
              axisColor={chartAxis}
              tooltipStyle={chartTooltipStyle}
              valueFormatter={formatMoney}
              emptyText="No mess bills recorded yet."
            />
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {isModuleEnabled('hostel') && (
            <div className="erp-glass rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white">Recent Hostel Complaints</h3>
                <button type="button" onClick={() => onNavigate('hostel_desk')} className="text-xs text-cyan-400 font-semibold">Open Hostel →</button>
              </div>
              <div className="flex justify-center py-1">
                <HostelBuildingSvg className="w-44 h-auto" />
              </div>
              {data.hostelComplaints.length === 0 ? (
                <p className="text-xs text-slate-400 text-center">No open hostel complaints right now.</p>
              ) : (
                <div className="space-y-2">
                  {data.hostelComplaints.slice(0, 4).map((c) => (
                    <div key={c.id} className="flex items-center justify-between rounded-xl border border-[#1f3d70] bg-[#081530]/80 px-3 py-2 text-xs">
                      <span className="truncate pr-2">
                        <b>{c.payload?.studentName || (c.payload?.roomNo ? `Room ${c.payload.roomNo}` : c.payload?.reportedBy || 'Hostel')}</b>
                        {' — '}
                        {c.payload?.issue || c.payload?.title}
                      </span>
                      <StatusBadge status={c.status || 'OPEN'} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {isModuleEnabled('mess') && (
            <div className="erp-glass rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white">Recent Mess Purchases</h3>
                <button type="button" onClick={() => onNavigate('mess_desk')} className="text-xs text-cyan-400 font-semibold">Open Mess →</button>
              </div>
              {data.messPurchases.length === 0 ? (
                <p className="text-xs text-slate-400 py-8 text-center">No mess purchase bills recorded yet.</p>
              ) : (
                <div className="space-y-2">
                  {data.messPurchases.slice(0, 5).map((m) => (
                    <div key={m.id} className="flex items-center justify-between rounded-xl border border-[#1f3d70] bg-[#081530]/80 px-3 py-2.5 text-xs">
                      <div className="min-w-0">
                        <b className="text-white block truncate">{m.payload?.itemName || m.payload?.title || m.payload?.description || 'Mess Purchase'}</b>
                        <p className="text-[11px] text-slate-400 truncate">{m.payload?.vendorName || m.payload?.category || 'Canteen & Mess'}</p>
                      </div>
                      <span className="text-violet-300 font-bold tabular-nums shrink-0">{formatMoney(m.payload?.amount)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {personalStrip}
      </div>
    );
  }

  // =========================================================================
  // 6. STORE & INVENTORY INCHARGE DASHBOARD
  // =========================================================================
  if (isInventory && isAnyModuleEnabled(['inventory', 'purchase'])) {
    const lowStock = data.inventoryItems.filter((i) => Number(i.payload?.currentStock || 0) <= Number(i.payload?.minStock || 5));
    const stockVal = data.inventoryItems.reduce((s, i) => s + Number(i.payload?.currentStock || 0) * Number(i.payload?.unitPrice ?? i.payload?.unitCost ?? 0), 0);
    const openFunds = data.fundRequests.filter((f) => f.status === 'PENDING').length;

    const healthyStockCount = Math.max(0, data.inventoryItems.length - lowStock.length);
    const healthyPct = data.inventoryItems.length ? `${Math.round((healthyStockCount / data.inventoryItems.length) * 100)}%` : '0%';
    const catTotals = new Map<string, number>();
    for (const item of data.inventoryItems) {
      const cat = String(item.payload?.category || 'General').trim() || 'General';
      const val = Number(item.payload?.currentStock || 0) * Number(item.payload?.unitPrice ?? item.payload?.unitCost ?? 0);
      catTotals.set(cat, (catTotals.get(cat) || 0) + val);
    }
    const catValueChart = Array.from(catTotals.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 8);
    const invTabs: QuickActionTabItem[] = [
      { key: 'store', label: 'Store & Stock', icon: Package, tone: 'amber', badge: lowStock.length || undefined, onClick: () => onNavigate('inventory_desk') },
      { key: 'funds', label: 'Request Funds', icon: IndianRupee, tone: 'emerald', onClick: () => onNavigate('dept_funds'), hidden: !isModuleEnabled('fund_requests') },
      { key: 'calendar', label: 'Calendar', icon: CalendarDays, tone: 'cyan', onClick: () => onNavigate('calendar') },
      { key: 'docs', label: 'Documents', icon: FileText, tone: 'violet', onClick: () => onNavigate('documents'), hidden: !isModuleEnabled('documents') },
      { key: 'att', label: 'My Attendance', icon: CalendarCheck, tone: 'emerald', onClick: () => onNavigate('my_attendance'), hidden: !showHrSelf },
      { key: 'leave', label: 'Apply Leave', icon: Clock, tone: 'amber', onClick: () => onNavigate('leave'), hidden: !showHrSelf },
    ];

    return (
      <div className="space-y-5 min-w-0 max-w-full">
        <div className="erp-glass rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 min-w-0">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/35 text-amber-300 text-[11px] font-semibold">
              <Package className="w-3 h-3" /> Store &amp; Stock Dashboard
            </span>
            <h2 className="text-lg sm:text-xl font-extrabold text-white mt-1.5 break-words leading-snug">Store &amp; Stock — {session.schoolName}</h2>
            <p className="text-xs text-slate-300 break-words">Check school stock items, low-stock alerts, suppliers, and purchase fund requests.</p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <button type="button" onClick={() => onNavigate('inventory_desk')} className="erp-btn-primary text-xs">
              <Package className="w-4 h-4" /> Open Store &amp; Suppliers
            </button>
            {isModuleEnabled('fund_requests') && (
              <button type="button" onClick={() => onNavigate('dept_funds')} className="erp-btn-secondary text-xs">
                <IndianRupee className="w-4 h-4" /> Request Funds
              </button>
            )}
          </div>
        </div>

        <QuickActionTabs items={invTabs} />

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <DashboardKpi label="Total Stock Items" value={data.inventoryItems.length} sub="Items tracked in school store" tone="cyan" icon={Package} onClick={() => onNavigate('inventory_desk')} />
          <DashboardKpi label="Low Stock Items" value={lowStock.length} sub="Needs reorder soon" tone="amber" icon={AlertTriangle} onClick={() => onNavigate('inventory_desk')} />
          <DashboardKpi label="Total Stock Value" value={formatMoney(stockVal)} sub="Current store value" tone="emerald" icon={IndianRupee} onClick={() => onNavigate('inventory_desk')} />
          {isModuleEnabled('fund_requests') && (
            <DashboardKpi label="Open Fund Requests" value={openFunds} sub="Waiting for Admin approval" tone="violet" icon={Wallet} onClick={() => onNavigate('dept_funds')} />
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <DonutChartCard
            eyebrow="Inventory"
            title="Stock Health"
            subtitle="Items above minimum stock vs low-stock alerts"
            centerLabel={healthyPct}
            centerSub="Healthy"
            tooltipStyle={chartTooltipStyle}
            data={[
              { name: 'Healthy Stock', value: healthyStockCount, color: '#34d399' },
              { name: 'Low Stock', value: lowStock.length, color: '#fbbf24' },
            ]}
            emptyText="No store items added yet."
          />
          <SimpleBarChartCard
            eyebrow="Value"
            title="Stock Value by Category"
            subtitle={catTotals.size > 8 ? 'Top 8 categories' : 'Current value per category'}
            data={catValueChart}
            xKey="name"
            bars={[{ dataKey: 'value', name: 'Value', color: '#fbbf24' }]}
            gridColor={chartGrid}
            axisColor={chartAxis}
            tooltipStyle={chartTooltipStyle}
            valueFormatter={formatMoney}
            emptyText="Add item prices and quantities to view category value."
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="erp-glass rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Low Stock Reorder Alerts</h3>
              <button type="button" onClick={() => onNavigate('inventory_desk')} className="text-xs text-cyan-400 font-semibold">Manage stock →</button>
            </div>
            {lowStock.length === 0 ? (
              <p className="text-xs text-slate-400 py-5 text-center">All stock items are above minimum quantity.</p>
            ) : (
              <div className="space-y-2">
                {lowStock.slice(0, 5).map((item) => (
                  <div key={item.id} className="flex items-center justify-between rounded-xl border border-amber-500/30 bg-[#081530]/80 px-3 py-2 text-xs">
                    <div>
                      <b className="text-white">{item.payload?.itemName || item.payload?.name || 'Item'}</b>
                      <p className="text-[11px] text-slate-400">{item.payload?.category || 'Store Item'}</p>
                    </div>
                    <span className="text-amber-300 font-semibold tabular-nums">
                      {item.payload?.currentStock ?? 0} left (min {item.payload?.minStock ?? 5})
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="erp-glass rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Store Items Summary</h3>
              <button type="button" onClick={() => onNavigate('inventory_desk')} className="text-xs text-cyan-400 font-semibold">Full catalog →</button>
            </div>
            {data.inventoryItems.length === 0 ? (
              <p className="text-xs text-slate-400 py-5 text-center">No store items added yet.</p>
            ) : (
              <div className="space-y-2">
                {data.inventoryItems.slice(0, 5).map((item) => (
                  <div key={item.id} className="flex items-center justify-between rounded-xl border border-[#1f3d70] bg-[#081530]/80 px-3 py-2 text-xs">
                    <div>
                      <b className="text-white">{item.payload?.itemName || item.payload?.name || 'Item'}</b>
                      <p className="text-[11px] text-slate-400">{item.payload?.category || 'General'} · {formatMoney(item.payload?.unitPrice ?? item.payload?.unitCost ?? 0)}/unit</p>
                    </div>
                    <span className="text-cyan-300 font-semibold tabular-nums">{item.payload?.currentStock ?? 0} in stock</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {personalStrip}
      </div>
    );
  }

  // =========================================================================
  // 7. DYNAMIC CUSTOM ROLE DASHBOARD (Fallback for custom created roles)
  // =========================================================================
  const grantedModules = MODULE_CATALOG.filter(
    (m) => isModuleEnabled(m.key) && hasAccess(m.key, 'view'),
  );
  const moduleCards: Array<{
    key: string;
    label: string;
    value: string | number;
    sub: string;
    tab?: string;
    tone: 'cyan' | 'violet' | 'emerald' | 'amber';
    icon: React.ComponentType<{ className?: string }>;
  }> = [];

  if (isModuleEnabled('students') && hasAccess('students', 'view')) {
    moduleCards.push({ key: 'students', label: 'Active Students', value: data.students.filter((s) => s.status === 'ACTIVE').length, sub: `${data.classes.length} classes`, tab: 'students_desk', tone: 'cyan', icon: Users });
  }
  if (isModuleEnabled('admissions') && hasAccess('admissions', 'view')) {
    moduleCards.push({ key: 'admissions', label: 'Admissions', value: data.admissions.length, sub: `${data.admissions.filter((a) => a.status === 'PENDING' || a.status === 'APPLIED').length} waiting review`, tab: 'admissions_desk', tone: 'violet', icon: UserCheck });
  }
  if (isModuleEnabled('fees') && hasAccess('fees', 'view')) {
    const col = data.fees.reduce((s, f) => s + Number(f.payload?.paidAmount || 0), 0);
    moduleCards.push({ key: 'fees', label: 'Fees Collected', value: formatMoney(col), sub: `${data.feeReceipts.length} receipts`, tab: 'fees_desk', tone: 'emerald', icon: IndianRupee });
  }
  if (isModuleEnabled('inventory') && hasAccess('inventory', 'view')) {
    const low = data.inventoryItems.filter((i) => Number(i.payload?.currentStock || 0) <= Number(i.payload?.minStock || 5)).length;
    moduleCards.push({ key: 'inventory', label: 'Store Items', value: data.inventoryItems.length, sub: `${low} low-stock alerts`, tab: 'inventory_desk', tone: 'amber', icon: Package });
  }
  if (isModuleEnabled('hr') && hasAccess('leave_hr', 'view')) {
    moduleCards.push({ key: 'leave_hr', label: 'Pending Leaves', value: data.allLeaves.filter((l) => l.status === 'PENDING').length, sub: `${data.allOvertime.filter((o) => o.status === 'PENDING').length} pending overtime`, tab: 'leave_approvals', tone: 'amber', icon: Clock });
  }
  if (isModuleEnabled('attendance') && hasAccess('attendance', 'view')) {
    if (isModuleEnabled('hr') && hasAccess('leave_hr', 'approve')) {
      const todayStaffCount = data.staffAttendance.filter((a) => a.payload?.date === today).length;
      moduleCards.push({ key: 'attendance', label: 'Staff Attendance Today', value: todayStaffCount, sub: 'Staff marked today', tab: 'employee_attendance', tone: 'emerald', icon: CalendarCheck });
    } else if (isTeacher) {
      const todayCount = data.studentAttendance.filter((a) => a.payload?.date === today).length;
      moduleCards.push({ key: 'attendance', label: "Today's Attendance", value: todayCount, sub: 'Students marked today', tab: 'my_class', tone: 'emerald', icon: CalendarCheck });
    } else {
      const todayCount = data.studentAttendance.filter((a) => a.payload?.date === today).length;
      moduleCards.push({ key: 'attendance', label: 'Student Attendance', value: todayCount, sub: 'Marked by teachers', tone: 'emerald', icon: CalendarCheck });
    }
  }
  if (isAnyModuleEnabled(['academics', 'classes']) && (hasAccess('academics', 'view') || hasAccess('classes', 'view'))) {
    moduleCards.push({ key: 'academics', label: 'Classes & Sections', value: data.classes.length, sub: `${data.timetable.length} timetable classes`, tab: 'timetable', tone: 'violet', icon: BookOpen });
  }
  if (isModuleEnabled('transport') && hasAccess('transport', 'view')) {
    moduleCards.push({ key: 'transport', label: 'Active Buses', value: data.buses.filter((b) => b.status === 'ACTIVE').length, sub: `${data.routes.length} routes`, tab: 'transport_desk', tone: 'cyan', icon: Bus });
  }

  const customTabs: QuickActionTabItem[] = [
    ...moduleCards
      .filter((mc): mc is typeof mc & { tab: string } => Boolean(mc.tab))
      .slice(0, 4)
      .map((mc) => ({
        key: `mod_${mc.key}`,
        label: mc.label.replace('Active ', '').replace(' Today', ''),
        icon: mc.icon,
        tone: mc.tone,
        onClick: () => onNavigate(mc.tab),
      })),
    { key: 'my_att', label: 'My Attendance', icon: CalendarCheck, tone: 'emerald', onClick: () => onNavigate('my_attendance'), hidden: !showHrSelf },
    { key: 'my_leave', label: 'Apply Leave', icon: Clock, tone: 'amber', onClick: () => onNavigate('leave'), hidden: !showHrSelf },
    { key: 'my_salary', label: 'My Salary', icon: Wallet, tone: 'cyan', onClick: () => onNavigate('salary'), hidden: !showSalarySelf },
    { key: 'my_docs', label: 'Documents', icon: FileText, tone: 'violet', onClick: () => onNavigate('documents'), hidden: !isModuleEnabled('documents') },
    { key: 'my_cal', label: 'Calendar', icon: CalendarDays, tone: 'cyan', onClick: () => onNavigate('calendar') },
  ];

  return (
    <div className="space-y-5 min-w-0 max-w-full">
      <div className="erp-glass rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 min-w-0">
        <div className="min-w-0">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-400/35 text-cyan-300 text-[11px] font-semibold">
            <ShieldCheck className="w-3 h-3" /> {session.roleName} Dashboard
          </span>
          <h2 className="text-lg sm:text-xl font-extrabold text-white mt-1.5 break-words leading-snug">Welcome, {session.name}</h2>
          <p className="text-xs text-slate-300 break-words">
            {session.roleName} · {grantedModules.length > 0 ? `${grantedModules.length} work section(s) available` : 'Personal attendance, leave & salary workspace'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          {showHrSelf && (
            <button type="button" onClick={() => onNavigate('my_attendance')} className="erp-btn-primary text-xs">
              <CalendarCheck className="w-4 h-4" /> My Attendance
            </button>
          )}
          {showHrSelf && (
            <button type="button" onClick={() => onNavigate('leave')} className="erp-btn-secondary text-xs">
              <Clock className="w-4 h-4" /> Apply Leave
            </button>
          )}
          <button type="button" onClick={() => onNavigate('notifications')} className="erp-btn-secondary text-xs">
            <Bell className="w-4 h-4" /> Alerts ({unreadNotifs} unread)
          </button>
        </div>
      </div>

      <QuickActionTabs items={customTabs} />

      {moduleCards.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {moduleCards.slice(0, 4).map((mc, i) => (
            <DashboardKpi
              key={mc.key}
              label={mc.label}
              value={mc.value}
              sub={mc.sub}
              tone={mc.tone}
              icon={mc.icon}
              onClick={mc.tab ? () => onNavigate(mc.tab!) : undefined}
              delay={i * 0.04}
            />
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <DonutChartCard
          eyebrow="Attendance"
          title="My Attendance Summary"
          subtitle="Breakdown of your marked days"
          centerLabel={myAttendance.length}
          centerSub="Days"
          tooltipStyle={chartTooltipStyle}
          data={myAttendanceBreakdown}
          emptyText="Your attendance history will appear here once marked."
        />
        {mySalarySeries.length > 0 && showSalarySelf ? (
          <SimpleBarChartCard
            eyebrow="Salary"
            title="My Recent Salary Slips"
            subtitle="Net salary credited by month"
            data={mySalarySeries}
            xKey="month"
            bars={[{ dataKey: 'net', name: 'Net Salary', color: '#34d399' }]}
            gridColor={chartGrid}
            axisColor={chartAxis}
            tooltipStyle={chartTooltipStyle}
            valueFormatter={formatMoney}
            emptyText="No salary slips issued yet."
          />
        ) : (
          <SimpleBarChartCard
            eyebrow="Monthly"
            title="My Monthly Attendance"
            subtitle="Present vs absent days over recent months"
            data={myMonthlyAttSeries}
            xKey="month"
            bars={[
              { dataKey: 'present', name: 'Present', color: '#22d3ee' },
              { dataKey: 'absent', name: 'Absent', color: '#fb7185' },
            ]}
            gridColor={chartGrid}
            axisColor={chartAxis}
            tooltipStyle={chartTooltipStyle}
            emptyText="Monthly attendance trends will appear here once recorded."
          />
        )}
      </div>

      <div className="erp-glass rounded-2xl p-4 sm:p-5 space-y-3 min-w-0">
        <h3 className="text-sm font-bold text-white">Quick Access</h3>
        {grantedModules.length === 0 ? (
          <p className="text-xs text-slate-400">
            {showHrSelf || showSalarySelf
              ? 'Use the cards below or the left menu to check your attendance, apply for leave, submit overtime, or download your salary slips.'
              : 'Your assigned sections will appear here once enabled by School Admin.'}
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {grantedModules.map((mod) => {
              const tabMap: Record<string, string> = {
                students: 'students_desk',
                admissions: 'admissions_desk',
                teachers: 'staff_directory',
                academics: 'timetable',
                classes: 'timetable',
                subjects: 'timetable',
                timetable: 'timetable',
                attendance: isTeacher ? 'my_class' : isModuleEnabled('hr') ? 'employee_attendance' : 'my_attendance',
                fees: 'fees_desk',
                finance: 'fees_desk',
                fund_requests: 'dept_funds',
                expenses: 'dept_funds',
                payroll: 'payroll_desk',
                salary: 'payroll_desk',
                office: 'calendar',
                hr: 'employee_attendance',
                staff: 'staff_directory',
                transport: 'transport_desk',
                drivers: 'transport_desk',
                hostel: 'hostel_desk',
                mess: 'mess_desk',
                maintenance: 'inventory_desk',
                inventory: 'inventory_desk',
                purchase: 'inventory_desk',
                documents: 'documents',
                tasks: 'requests',
                reports: 'audit_desk',
              };
              const targetTab = tabMap[mod.key] || 'workspace';
              return (
                <button
                  key={mod.key}
                  type="button"
                  onClick={() => onNavigate(targetTab)}
                  className="text-left rounded-xl border border-[#1f3e70] bg-[#081530]/80 hover:border-cyan-400/60 hover:bg-[#0d2148] p-3 flex items-center justify-between gap-2 text-xs transition-all"
                >
                  <div className="min-w-0">
                    <b className="text-white block truncate">{mod.name}</b>
                    <p className="text-[11px] text-slate-400 line-clamp-1">{mod.description}</p>
                  </div>
                  <ArrowUpRight className="w-4 h-4 text-cyan-400 shrink-0" />
                </button>
              );
            })}
          </div>
        )}
      </div>

      {upcomingEvents.length > 0 && (
        <div className="erp-glass rounded-2xl p-5 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white">Upcoming School Calendar</h3>
            <button type="button" onClick={() => onNavigate('calendar')} className="text-xs text-cyan-400 font-semibold">Open Calendar →</button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {upcomingEvents.slice(0, 3).map((ev) => (
              <div key={ev.id} className="rounded-xl border border-[#1f3d70] bg-[#081530]/80 px-3 py-2.5 text-xs">
                <b className="text-white block truncate">{ev.payload?.title}</b>
                <p className="text-[11px] text-cyan-300 mt-0.5">{formatDateIN(ev.payload?.eventDate)} · {ev.payload?.category || 'Event'}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {personalStrip}
    </div>
  );
}
