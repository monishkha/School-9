import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  BedDouble,
  Building2,
  Bus,
  CalendarCheck,
  CalendarDays,
  CheckCircle2,
  Clock3,
  CreditCard,
  Download,
  FileText,
  GraduationCap,
  IndianRupee,
  Package,
  Plus,
  Receipt,
  Settings,
  ShieldAlert,
  Sparkles,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import {
  ChartCard,
  DashboardCard,
  EmptyState,
  formatMoney,
  GlassCard,
  GradientButton,
  HostelBuildingSvg,
  IconContainer,
  SparklineSvg,
  StatCard,
  StatusBadge,
  TransportBusSvg,
} from '../../components/UiPrimitives';
import { tsToIso } from '../../lib/erpDb';
import { useSchoolModules } from '../../lib/ModuleAccessContext';
import { buildAuditEventTargetModules, isModuleEnabledInList } from '../../lib/moduleCatalog';
import { SchoolRecord } from '../../lib/types';

import {
  getCachedDocumentTemplates,
  subscribeDocumentTemplates,
} from '../../lib/documentTemplates';

function getGreeting(date: Date = new Date()): string {
  const hrStr = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: 'numeric',
    hour12: false,
  }).format(date);
  const hr = Number(hrStr) % 24;
  if (hr >= 5 && hr < 12) return 'Good morning';
  if (hr >= 12 && hr < 17) return 'Good afternoon';
  if (hr >= 17 && hr < 21) return 'Good evening';
  return 'Welcome back';
}

export function SchoolDashboardView({
  summary,
  school,
  academicSession = '2025–26',
  adminName = 'School Admin',
  theme = 'dark',
  onNavigate,
  onUploadQuickDocument,
  onDownloadDocument,
  onOpenPaymentModal,
  onPopulateSchoolData,
  populatingData = false,
  onQuickAddStaff,
  onOpenSettings,
}: {
  summary: any;
  school?: SchoolRecord;
  academicSession?: string;
  adminName?: string;
  theme?: 'dark' | 'light';
  onNavigate: (tab: string) => void;
  onUploadQuickDocument: (file: File) => Promise<void>;
  onDownloadDocument: (doc: any) => void;
  onOpenPaymentModal?: () => void;
  onPopulateSchoolData?: () => void;
  populatingData?: boolean;
  onQuickAddStaff?: () => void;
  onOpenSettings?: (tab?: 'info' | 'fee_receipt' | 'tc' | 'other') => void;
}) {
  const { isModuleEnabled, isAnyModuleEnabled, hasAccess, enabledModules } = useSchoolModules();
  const docsEnabled = isModuleEnabled('documents');
  const [trendRange, setTrendRange] = useState<6 | 12>(12);
  const [bottomTab, setBottomTab] = useState<'upload' | 'documents' | 'alerts'>(() =>
    docsEnabled ? 'upload' : 'alerts',
  );
  const [uploading, setUploading] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [hoveredMonthIdx, setHoveredMonthIdx] = useState<number | null>(null);
  const [schoolLogoUrl, setSchoolLogoUrl] = useState<string>(
    () => getCachedDocumentTemplates(school?.id).branding.logoDataUrl || '',
  );

  useEffect(() => {
    const syncLogo = () => {
      setSchoolLogoUrl(getCachedDocumentTemplates(school?.id).branding.logoDataUrl || '');
    };
    syncLogo();
    return subscribeDocumentTemplates(syncLogo);
  }, [school?.id]);

  useEffect(() => {
    if (!docsEnabled && bottomTab !== 'alerts') {
      setBottomTab('alerts');
    }
  }, [docsEnabled, bottomTab]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const filteredAudits = (summary?.recentAudits || []).filter((au: any) => {
    const targetMod = buildAuditEventTargetModules(au);
    return !targetMod || isModuleEnabledInList(enabledModules, targetMod);
  });
  const filteredAlerts = (summary?.pendingAlertItems || []).filter((al: any) => {
    if (al.kind === 'Overtime' || al.kind === 'Leave') return isModuleEnabled('hr');
    if (al.kind === 'Fee Refund') return isModuleEnabled('fees');
    return true;
  });

  const cashflow = (summary?.cashflowSeries || []).slice(-trendRange);
  const fees = Number(summary?.feesCollected || 0);
  const expenses = Number(summary?.expenses || 0);
  const pendingFees = Number(summary?.pendingFees || 0);
  const totalFinance = fees + expenses;
  const totalSplit = fees + expenses + pendingFees;
  const feeShare = totalSplit > 0 ? Math.round((fees / totalSplit) * 100) : 0;

  const studentsCount = Number(summary?.studentsCount ?? 0);
  const teachersCount = Number(summary?.teachersCount ?? 0);
  const staffCount = Number(summary?.staffCount ?? 0);
  const nonTeachingCount = Number(summary?.nonTeachingCount ?? Math.max(0, staffCount - teachersCount));
  const pendingApprovals = Number(summary?.pendingApprovals ?? 0);

  const attRate = summary?.attendance?.rate ?? 0;
  const attPresent = summary?.attendance?.present ?? 0;
  const attAbsent = summary?.attendance?.absent ?? 0;
  const attLate = summary?.attendance?.late ?? 0;

  const chartGrid = theme === 'light' ? '#cbd5e1' : '#1b3563';
  const chartAxis = theme === 'light' ? '#475569' : '#94a3b8';

  async function handleFileDrop(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    try {
      await onUploadQuickDocument(file);
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="space-y-2.5 sm:space-y-5">
      {/* Dashboard Welcome Banner */}
      <GlassCard tone="cyan" className="p-3 sm:p-6">
        <div className="relative z-[3] flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 sm:gap-4">
          <div className="flex items-start sm:items-center gap-2.5 sm:gap-4 min-w-0">
            {schoolLogoUrl ? (
              <div className="w-10 h-10 sm:w-16 sm:h-16 rounded-xl sm:rounded-2xl bg-white p-1 sm:p-1.5 border border-cyan-400/35 shadow-lg shrink-0 flex items-center justify-center overflow-hidden">
                <img
                  src={schoolLogoUrl}
                  alt={school?.name || 'School logo'}
                  className="w-full h-full object-contain"
                />
              </div>
            ) : (
              <IconContainer icon={GraduationCap} tone="cyan" size="lg" />
            )}
            <div className="min-w-0 space-y-0.5 sm:space-y-1">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 sm:px-2.5 rounded-md sm:rounded-lg bg-cyan-500/15 border border-cyan-400/35 text-cyan-300 text-[9.5px] sm:text-[11px] font-semibold">
                  <Sparkles className="w-2.5 h-2.5 sm:w-3 sm:h-3" /> School Dashboard
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 sm:px-2.5 rounded-md sm:rounded-lg bg-violet-500/15 border border-violet-400/35 text-violet-300 text-[9.5px] sm:text-[11px] font-semibold">
                  <CalendarDays className="w-2.5 h-2.5 sm:w-3 sm:h-3" /> Session {academicSession}
                </span>
                {school?.registrationNo && (
                  <span className="text-[9.5px] sm:text-[11px] font-mono text-slate-400">#{school.registrationNo}</span>
                )}
              </div>
              <h2 className="text-[13.5px] sm:text-xl font-extrabold text-white tracking-tight sm:truncate leading-snug break-words">
                {getGreeting(now)}, {adminName} — {school?.name || 'School Campus'}
              </h2>
              <p className="text-xs text-slate-300 flex flex-wrap items-center gap-x-3 gap-y-1">
                <span>
                  {now.toLocaleDateString('en-IN', {
                    timeZone: 'Asia/Kolkata',
                    weekday: 'long',
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  })}
                </span>
                <span className="text-cyan-300 font-semibold tabular-nums">
                  {now.toLocaleTimeString('en-IN', {
                    timeZone: 'Asia/Kolkata',
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: true,
                  })}
                </span>
                {(school?.city || school?.state) && (
                  <span className="text-slate-400">
                    {[school?.city, school?.state].filter(Boolean).join(', ')}
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="hidden sm:flex flex-wrap items-center gap-2.5 shrink-0">
            {isModuleEnabled('students') && (
              <GradientButton variant="secondary" onClick={() => onNavigate('students')}>
                <Plus className="w-4 h-4" /> Add Student
              </GradientButton>
            )}
            {isAnyModuleEnabled(['staff', 'teachers']) && (hasAccess('staff', 'create') || hasAccess('teachers', 'create')) && (
              <GradientButton
                variant="secondary"
                onClick={() => (onQuickAddStaff ? onQuickAddStaff() : onNavigate('staff'))}
              >
                <UserPlus className="w-4 h-4" /> Add Staff
              </GradientButton>
            )}
            {isAnyModuleEnabled(['attendance', 'hr']) && (
              <GradientButton variant="secondary" onClick={() => onNavigate('employee_attendance')}>
                <UserCheck className="w-4 h-4" /> Staff Attendance
              </GradientButton>
            )}
            {isModuleEnabled('fees') && (
              <GradientButton variant="primary" onClick={() => onNavigate('fees')}>
                <Receipt className="w-4 h-4" /> Collect Fees
              </GradientButton>
            )}
          </div>
        </div>
      </GlassCard>

      {/* Quick Action Tabs Strip */}
      <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar pb-0.5 sm:pb-1 -mx-0.5 px-0.5">
        {isModuleEnabled('students') && (
          <button type="button" onClick={() => onNavigate('students')} className="erp-btn-secondary !py-1.5 !px-2.5 sm:!py-2 sm:!px-3 text-[11px] sm:text-xs whitespace-nowrap shrink-0 min-h-[30px] sm:min-h-[40px]">
            <Plus className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-cyan-400" /> Add Student
          </button>
        )}
        {isModuleEnabled('admissions') && (
          <button type="button" onClick={() => onNavigate('admissions')} className="erp-btn-secondary !py-1.5 !px-2.5 sm:!py-2 sm:!px-3 text-[11px] sm:text-xs whitespace-nowrap shrink-0 min-h-[30px] sm:min-h-[40px]">
            <UserPlus className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-sky-400" /> Admissions
          </button>
        )}
        {isModuleEnabled('fees') && (
          <button type="button" onClick={() => onNavigate('fees')} className="erp-btn-secondary !py-1.5 !px-2.5 sm:!py-2 sm:!px-3 text-[11px] sm:text-xs whitespace-nowrap shrink-0 min-h-[30px] sm:min-h-[40px]">
            <Receipt className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-emerald-400" /> Collect Fees
          </button>
        )}
        {isAnyModuleEnabled(['staff', 'teachers']) && (hasAccess('staff', 'create') || hasAccess('teachers', 'create')) && (
          <button type="button" onClick={() => (onQuickAddStaff ? onQuickAddStaff() : onNavigate('staff'))} className="erp-btn-secondary !py-1.5 !px-2.5 sm:!py-2 sm:!px-3 text-[11px] sm:text-xs whitespace-nowrap shrink-0 min-h-[30px] sm:min-h-[40px]">
            <Users className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-indigo-400" /> Add Staff
          </button>
        )}
        {isAnyModuleEnabled(['attendance', 'hr']) && (
          <button type="button" onClick={() => onNavigate('employee_attendance')} className="erp-btn-secondary !py-1.5 !px-2.5 sm:!py-2 sm:!px-3 text-[11px] sm:text-xs whitespace-nowrap shrink-0 min-h-[30px] sm:min-h-[40px]">
            <UserCheck className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-violet-400" /> Staff Attendance
          </button>
        )}
        {isAnyModuleEnabled(['transport', 'drivers']) && (
          <button type="button" onClick={() => onNavigate('dept_transport')} className="erp-btn-secondary !py-1.5 !px-2.5 sm:!py-2 sm:!px-3 text-[11px] sm:text-xs whitespace-nowrap shrink-0 min-h-[30px] sm:min-h-[40px]">
            <Bus className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-amber-400" /> Bus &amp; Drivers
          </button>
        )}
        {isModuleEnabled('students') && (
          <button type="button" onClick={() => onNavigate('transfer_certificate')} className="erp-btn-secondary !py-1.5 !px-2.5 sm:!py-2 sm:!px-3 text-[11px] sm:text-xs whitespace-nowrap shrink-0 min-h-[30px] sm:min-h-[40px]">
            <FileText className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-cyan-300" /> Issue TC
          </button>
        )}
        {onOpenSettings && (
          <button type="button" onClick={() => onOpenSettings('fee_receipt')} className="erp-btn-secondary !py-1.5 !px-2.5 sm:!py-2 sm:!px-3 text-[11px] sm:text-xs whitespace-nowrap shrink-0 min-h-[30px] sm:min-h-[40px]">
            <Settings className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-violet-300" /> Receipt &amp; TC Formats
          </button>
        )}
      </div>

      {onPopulateSchoolData && (studentsCount < 20 || staffCount < 5 || pendingApprovals === 0) && (
        <GlassCard tone="violet" className="px-4 py-3 sm:px-5">
          <div className="relative z-[3] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-bold text-cyan-300 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 shrink-0" /> Quick Setup Helper
              </p>
              <p className="text-xs text-slate-300 mt-0.5">
                Fill empty school sections with ready sample records (without changing your existing data).
              </p>
            </div>
            <GradientButton variant="secondary" size="sm" disabled={populatingData} onClick={onPopulateSchoolData} className="shrink-0">
              <Sparkles className="w-3.5 h-3.5" />
              {populatingData ? 'Adding Sample Data…' : 'Load Sample Data'}
            </GradientButton>
          </div>
        </GlassCard>
      )}

      {/* Card 1: Core Dashboard KPIs (Total Students → Pending Approvals) */}
      <DashboardCard
        eyebrow="Overview"
        title="School Highlights"
        className="mt-2 sm:mt-3 !p-3 sm:!p-5"
      >
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-4">
          {isModuleEnabled('students') && (
            <StatCard
              title="Total Students"
              numericValue={studentsCount}
              description={`${summary?.classesCount ?? 0} classes · ${summary?.departmentsCount ?? 0} departments`}
              trend="Active"
              trendDirection="up"
              icon={GraduationCap}
              tone="cyan"
              sparkline={<SparklineSvg values={[12, 16, 15, 22, 26, Math.max(20, studentsCount || 28)]} color="#22d3ee" kind="line" />}
              onClick={() => onNavigate('students')}
              delay={0.02}
            />
          )}

          {isAnyModuleEnabled(['staff', 'teachers', 'academics']) && (
            <StatCard
              title="All Staff"
              numericValue={staffCount}
              description={`Teaching: ${teachersCount} · Other: ${nonTeachingCount} · ${summary?.staffAttendance?.present ?? 0} present today`}
              trend={`${teachersCount} Teachers`}
              trendDirection="neutral"
              icon={Users}
              tone="indigo"
              sparkline={<SparklineSvg values={[6, 10, 14, 12, 18, Math.max(12, staffCount || 20)]} color="#818cf8" kind="bars" />}
              onClick={() => onNavigate('staff')}
              delay={0.05}
            />
          )}

          {isModuleEnabled('attendance') && (
            <StatCard
              title="Student Attendance (Today)"
              value={summary?.attendance?.marked ? undefined : 'Not Marked'}
              numericValue={summary?.attendance?.marked ? attRate : undefined}
              suffix={summary?.attendance?.marked ? '%' : ''}
              description={`Marked by teachers · Present ${attPresent} · Absent ${attAbsent} · Late ${attLate}`}
              trend={summary?.attendance?.marked ? (attRate >= 85 ? 'Good' : 'Low') : 'Teacher-marked'}
              trendDirection={summary?.attendance?.marked && attRate >= 85 ? 'up' : 'neutral'}
              icon={CalendarCheck}
              tone="violet"
              sparkline={<SparklineSvg values={[65, 72, 78, 74, 84, Math.max(20, attRate)]} color="#a78bfa" kind="bars" />}
              delay={0.11}
            />
          )}

          {isModuleEnabled('fees') && (
            <StatCard
              title="Fees Collected"
              numericValue={fees}
              prefix="₹"
              description="Total student fees received"
              trend={`${feeShare}% share`}
              trendDirection="up"
              icon={Receipt}
              tone="emerald"
              sparkline={<SparklineSvg values={[10, 18, 15, 27, 29, 38]} color="#34d399" kind="line" />}
              onClick={() => onNavigate('fees')}
              delay={0.14}
            />
          )}

          {isModuleEnabled('fees') && (
            <StatCard
              title="Pending Fees"
              numericValue={pendingFees}
              prefix="₹"
              description="Student fees waiting to be paid"
              trend={pendingFees > 0 ? 'Due' : 'All Paid'}
              trendDirection={pendingFees > 0 ? 'down' : 'up'}
              icon={AlertTriangle}
              tone="amber"
              onClick={() => onNavigate('fees')}
              delay={0.17}
            />
          )}

          {isAnyModuleEnabled(['expenses', 'finance', 'payroll', 'fund_requests']) && (
            <StatCard
              title="Total Expenses"
              numericValue={expenses}
              prefix="₹"
              description="Approved bills, funds & salaries"
              trend="Spent"
              trendDirection="neutral"
              icon={Wallet}
              tone="rose"
              onClick={() => onNavigate(isAnyModuleEnabled(['expenses', 'fund_requests']) ? 'expenses' : 'fees')}
              delay={0.2}
            />
          )}

          {isAnyModuleEnabled(['hr', 'expenses', 'fund_requests', 'fees']) && (
            <div className="col-span-2 lg:col-span-1">
              <StatCard
                title="Pending Approvals"
                numericValue={pendingApprovals}
                description="Leaves, bills & requests waiting"
                trend={pendingApprovals > 0 ? 'Needs Review' : 'All Clear'}
                trendDirection={pendingApprovals > 0 ? 'down' : 'up'}
                icon={ShieldAlert}
                tone="amber"
                onClick={() => onNavigate(isAnyModuleEnabled(['expenses', 'fund_requests']) ? 'expenses' : 'leave_hr')}
                delay={0.26}
              />
            </div>
          )}
        </div>
      </DashboardCard>

      {/* Card 2: Quick Operations Summary (Salaries Paid → Low Stock Items) */}
      {isAnyModuleEnabled(['payroll', 'salary', 'fund_requests', 'expenses', 'transport', 'drivers', 'hostel', 'inventory']) && (
        <DashboardCard
          eyebrow="Operations"
          title="Salaries, Transport & Campus"
          className="!p-3 sm:!p-5"
        >
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3.5">
            {isAnyModuleEnabled(['payroll', 'salary']) && (
              <button
                type="button"
                onClick={() => onNavigate('payroll')}
                className={`w-full text-left rounded-xl border shadow-none p-3 sm:p-3.5 transition cursor-pointer ${
                  theme === 'light'
                    ? 'bg-white border-cyan-300 hover:bg-cyan-50/40'
                    : 'bg-[#081530]/60 border-cyan-500/45 hover:border-cyan-400'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <IconContainer icon={Wallet} tone="cyan" size="sm" />
                  <div className="min-w-0">
                    <p className="text-[10px] sm:text-[11px] text-slate-400 font-medium truncate">Salaries Paid</p>
                    <p className="text-sm sm:text-base font-bold text-cyan-300 mt-0.5 tabular-nums truncate">
                      {formatMoney(summary?.financeBreakdown?.payrollDisbursed || 0)}
                    </p>
                  </div>
                </div>
              </button>
            )}
            {isAnyModuleEnabled(['fund_requests', 'expenses']) && (
              <button
                type="button"
                onClick={() => onNavigate('expenses')}
                className={`w-full text-left rounded-xl border shadow-none p-3 sm:p-3.5 transition cursor-pointer ${
                  theme === 'light'
                    ? 'bg-white border-violet-300 hover:bg-violet-50/40'
                    : 'bg-[#081530]/60 border-violet-500/45 hover:border-violet-400'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <IconContainer icon={Receipt} tone="violet" size="sm" />
                  <div className="min-w-0">
                    <p className="text-[10px] sm:text-[11px] text-slate-400 font-medium truncate">Dept Spend</p>
                    <p className="text-sm sm:text-base font-bold text-violet-300 mt-0.5 tabular-nums truncate">
                      {formatMoney(summary?.financeBreakdown?.fundDisbursed || 0)}
                    </p>
                  </div>
                </div>
              </button>
            )}
            {isAnyModuleEnabled(['transport', 'drivers']) && (
              <button
                type="button"
                onClick={() => onNavigate('dept_transport')}
                className={`w-full text-left rounded-xl border shadow-none p-3 sm:p-3.5 transition cursor-pointer ${
                  theme === 'light'
                    ? 'bg-white border-amber-300 hover:bg-amber-50/40'
                    : 'bg-[#081530]/60 border-amber-500/45 hover:border-amber-400'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <IconContainer icon={Bus} tone="amber" size="sm" />
                  <div className="min-w-0">
                    <p className="text-[10px] sm:text-[11px] text-slate-400 font-medium truncate">School Buses</p>
                    <p className="text-sm sm:text-base font-bold text-amber-300 mt-0.5 tabular-nums truncate">
                      {summary?.transport?.activeBuses ?? 0}/{summary?.transport?.totalBuses ?? 0} Active
                    </p>
                  </div>
                </div>
              </button>
            )}
            {isModuleEnabled('hostel') && (
              <button
                type="button"
                onClick={() => onNavigate('dept_hostel')}
                className={`w-full text-left rounded-xl border shadow-none p-3 sm:p-3.5 transition cursor-pointer ${
                  theme === 'light'
                    ? 'bg-white border-sky-300 hover:bg-sky-50/40'
                    : 'bg-[#081530]/60 border-sky-500/45 hover:border-sky-400'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <IconContainer icon={BedDouble} tone="indigo" size="sm" />
                  <div className="min-w-0">
                    <p className="text-[10px] sm:text-[11px] text-slate-400 font-medium truncate">Hostel Beds</p>
                    <p className="text-sm sm:text-base font-bold text-sky-300 mt-0.5 tabular-nums truncate">
                      {summary?.hostel?.occupiedBeds ?? 0}/{summary?.hostel?.bedCapacity ?? 0} Used
                    </p>
                  </div>
                </div>
              </button>
            )}
            {isModuleEnabled('inventory') && (
              <button
                type="button"
                onClick={() => onNavigate('dept_inventory')}
                className={`col-span-2 sm:col-span-1 w-full text-left rounded-xl border shadow-none p-3 sm:p-3.5 transition cursor-pointer ${
                  theme === 'light'
                    ? 'bg-white border-rose-300 hover:bg-rose-50/40'
                    : 'bg-[#081530]/60 border-rose-500/45 hover:border-rose-400'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <IconContainer icon={Package} tone="rose" size="sm" />
                  <div className="min-w-0">
                    <p className="text-[10px] sm:text-[11px] text-slate-400 font-medium truncate">Low Stock Items</p>
                    <p className="text-sm sm:text-base font-bold text-rose-300 mt-0.5 tabular-nums truncate">
                      {summary?.inventory?.lowStockCount ?? 0} Low / {summary?.inventory?.totalItems ?? 0}
                    </p>
                  </div>
                </div>
              </button>
            )}
          </div>
        </DashboardCard>
      )}

      {/* Row 3: Combo Income & Expense Chart + Fees vs Expenses Donut + Subscription & Academics */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {isAnyModuleEnabled(['finance', 'fees', 'expenses']) && (
        <ChartCard
          eyebrow="Accounts"
          title="Monthly Fees & Expenses"
          className="lg:col-span-6"
          empty={!cashflow.some((c: any) => c.income > 0 || c.expenses > 0)}
          emptyTitle="No fee or expense entries yet"
          emptyDescription="Collect student fees or approve expenses to see the monthly chart."
          emptyAction={
            isModuleEnabled('fees') ? (
              <GradientButton variant="secondary" onClick={() => onNavigate('fees')}>
                Collect First Fee
              </GradientButton>
            ) : undefined
          }
          filterSlot={
            <div className="flex items-center gap-1 rounded-xl border border-[#254b82] bg-[#07132c] p-1">
              {([6, 12] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setTrendRange(m)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition ${
                    trendRange === m
                      ? 'bg-gradient-to-r from-[#0ba7ff] to-[#6e46f5] text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {m}M
                </button>
              ))}
            </div>
          }
        >
          {(() => {
            const W = 620;
            const H = 220;
            const padL = 48;
            const padR = 14;
            const padT = 16;
            const padB = 30;
            const plotW = W - padL - padR;
            const plotH = H - padT - padB;
            const maxVal = Math.max(
              1,
              ...cashflow.flatMap((c: any) => [Number(c.income || 0), Number(c.expenses || 0)]),
            );
            const formatCompact = (v: number) =>
              v >= 100000 ? `${(v / 100000).toFixed(1)}L` : v >= 1000 ? `${Math.round(v / 1000)}k` : `${Math.round(v)}`;
            const count = Math.max(1, cashflow.length);
            const slotW = plotW / count;
            const barW = Math.min(18, Math.max(5, slotW * 0.3));
            const yFor = (val: number) => padT + plotH - (Math.max(0, val) / maxVal) * plotH;
            const linePts = cashflow.map((c: any, idx: number) => {
              const cx = padL + idx * slotW + slotW / 2;
              const cy = yFor(Number(c.income || 0));
              return { cx, cy };
            });
            const polyline = linePts
              .map((p: { cx: number; cy: number }) => `${p.cx.toFixed(1)},${p.cy.toFixed(1)}`)
              .join(' ');
            const activeIdx =
              hoveredMonthIdx !== null && hoveredMonthIdx < cashflow.length
                ? hoveredMonthIdx
                : Math.max(0, cashflow.length - 1);
            const activeRow = cashflow[activeIdx];
            return (
              <div className="w-full min-w-0 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex items-center gap-1.5 text-slate-300">
                      <span className="w-2.5 h-2.5 rounded-sm bg-sky-400" /> Income
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-slate-300">
                      <span className="w-2.5 h-2.5 rounded-sm bg-violet-500" /> Expenses
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-slate-300">
                      <span className="w-3 h-0.5 bg-cyan-400 rounded-full" /> Trend
                    </span>
                  </div>
                  {activeRow && (
                    <span className="text-slate-300 tabular-nums font-medium">
                      <b className="text-white">{activeRow.label}:</b>{' '}
                      <span className="text-cyan-300">{formatMoney(Number(activeRow.income || 0))}</span> ·{' '}
                      <span className="text-violet-300">{formatMoney(Number(activeRow.expenses || 0))}</span>
                    </span>
                  )}
                </div>

                <svg
                  viewBox={`0 0 ${W} ${H}`}
                  className="w-full h-auto block overflow-visible"
                  role="img"
                  aria-label="Monthly fees and expenses chart"
                >
                  <defs>
                    <linearGradient id="svgBarInc" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#38bdf8" />
                      <stop offset="100%" stopColor="#4f46e5" stopOpacity="0.82" />
                    </linearGradient>
                  </defs>
                  {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                    const y = padT + plotH * (1 - t);
                    return (
                      <g key={t}>
                        <line x1={padL} y1={y} x2={W - padR} y2={y} stroke={chartGrid} strokeDasharray="3 4" />
                        <text x={padL - 6} y={y + 3.5} textAnchor="end" fill={chartAxis} fontSize="10">
                          {formatCompact(maxVal * t)}
                        </text>
                      </g>
                    );
                  })}
                  {cashflow.map((c: any, idx: number) => {
                    const inc = Number(c.income || 0);
                    const exp = Number(c.expenses || 0);
                    const cx = padL + idx * slotW + slotW / 2;
                    const incY = yFor(inc);
                    const expY = yFor(exp);
                    const incH = Math.max(inc > 0 ? 3 : 0, padT + plotH - incY);
                    const expH = Math.max(exp > 0 ? 3 : 0, padT + plotH - expY);
                    const isAct = idx === activeIdx;
                    const labelEvery = cashflow.length > 8 ? 2 : 1;
                    return (
                      <g
                        key={`${c.label}-${idx}`}
                        className="cursor-pointer"
                        onMouseEnter={() => setHoveredMonthIdx(idx)}
                        onClick={() => setHoveredMonthIdx(idx)}
                      >
                        <rect
                          x={padL + idx * slotW}
                          y={padT}
                          width={slotW}
                          height={plotH}
                          fill={isAct ? 'rgba(56,189,248,0.08)' : 'transparent'}
                          rx={4}
                        />
                        <rect
                          x={cx - barW - 1}
                          y={incY}
                          width={barW}
                          height={incH}
                          fill="url(#svgBarInc)"
                          rx={3}
                        />
                        <rect
                          x={cx + 1}
                          y={expY}
                          width={barW}
                          height={expH}
                          fill="#8b5cf6"
                          rx={3}
                        />
                        {(idx % labelEvery === 0 || idx === cashflow.length - 1) && (
                          <text
                            x={cx}
                            y={H - 8}
                            textAnchor="middle"
                            fill={isAct ? (theme === 'light' ? '#0f172a' : '#f8fafc') : chartAxis}
                            fontSize="10"
                            fontWeight={isAct ? 700 : 500}
                          >
                            {String(c.label || '').slice(0, 6)}
                          </text>
                        )}
                      </g>
                    );
                  })}
                  {linePts.length > 1 && (
                    <polyline
                      fill="none"
                      stroke="#22d3ee"
                      strokeWidth="2.5"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      points={polyline}
                    />
                  )}
                  {linePts.map((pt: { cx: number; cy: number }, idx: number) => (
                    <circle
                      key={`pt-${idx}`}
                      cx={pt.cx}
                      cy={pt.cy}
                      r={idx === activeIdx ? 4.5 : 3}
                      fill="#22d3ee"
                      stroke={theme === 'light' ? '#ffffff' : '#081533'}
                      strokeWidth="1.5"
                    />
                  ))}
                </svg>
              </div>
            );
          })()}
        </ChartCard>
        )}

        {isAnyModuleEnabled(['fees', 'finance', 'expenses']) && (
        <DashboardCard eyebrow="Fees & Bills" title="Income vs Expenses" className="lg:col-span-3">
          {(() => {
            const R = 64;
            const C = 2 * Math.PI * R;
            const segments = [
              { label: 'Collected', value: fees, color: '#22d3ee' },
              { label: 'Expenses', value: expenses, color: '#8b5cf6' },
              { label: 'Pending Fees', value: pendingFees, color: '#f59e0b' },
            ];
            let offsetAcc = 0;
            return (
              <>
                <div className="relative flex items-center justify-center my-2">
                  <svg
                    viewBox="0 0 180 180"
                    width="172"
                    height="172"
                    className="block -rotate-90"
                    role="img"
                    aria-label="Income vs expenses donut chart"
                  >
                    <circle
                      cx="90"
                      cy="90"
                      r={R}
                      fill="none"
                      stroke={theme === 'light' ? '#e2e8f0' : '#1b3563'}
                      strokeWidth="20"
                    />
                    {totalSplit > 0 &&
                      segments
                        .filter((s) => s.value > 0)
                        .map((seg) => {
                          const frac = seg.value / totalSplit;
                          const len = frac * C;
                          const dashOffset = -offsetAcc;
                          offsetAcc += len;
                          return (
                            <circle
                              key={seg.label}
                              cx="90"
                              cy="90"
                              r={R}
                              fill="none"
                              stroke={seg.color}
                              strokeWidth="20"
                              strokeDasharray={`${len} ${C}`}
                              strokeDashoffset={dashOffset}
                              strokeLinecap="butt"
                            />
                          );
                        })}
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                    <span className="text-2xl font-extrabold text-white tabular-nums">{feeShare}%</span>
                    <span className="text-[10px] text-slate-400">Income Share</span>
                  </div>
                </div>
                <div className="space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-slate-300">
                      <span className="w-2.5 h-2.5 rounded-full bg-cyan-400" /> Collected
                    </span>
                    <b className="text-white tabular-nums">{formatMoney(fees)}</b>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-slate-300">
                      <span className="w-2.5 h-2.5 rounded-full bg-violet-500" /> Expenses
                    </span>
                    <b className="text-white tabular-nums">{formatMoney(expenses)}</b>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-slate-300">
                      <span className="w-2.5 h-2.5 rounded-full bg-amber-400" /> Pending Fees
                    </span>
                    <b className="text-white tabular-nums">{formatMoney(pendingFees)}</b>
                  </div>
                </div>
              </>
            );
          })()}
        </DashboardCard>
        )}

        <DashboardCard
          eyebrow={isAnyModuleEnabled(['academics', 'classes']) ? 'School Plan' : 'Plan & Billing'}
          title="Plan & Academics"
          className="lg:col-span-3"
        >
          <div className="space-y-3 mb-3">
            {school && (() => {
              const endsAt = school.subscriptionEndsAt ? new Date(school.subscriptionEndsAt) : null;
              const daysLeft = endsAt && !isNaN(endsAt.getTime())
                ? Math.ceil((endsAt.getTime() - Date.now()) / 86400000)
                : null;
              const isExpiring = daysLeft !== null && daysLeft <= 14;
              return (
                <div className="rounded-xl border border-cyan-500/35 bg-[#081635]/90 p-3 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-cyan-300 flex items-center gap-1.5">
                      <CreditCard className="w-3.5 h-3.5" /> {school.planName || 'Pro'} ({school.billingCycle || 'Monthly'})
                    </span>
                    <StatusBadge status={school.subscriptionStatus || school.status || 'ACTIVE'} />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-300">
                    <span>Plan Fee: <b className="text-white">{formatMoney(school.planPrice || 0)}</b></span>
                    {daysLeft !== null && (
                      <span className={`font-semibold ${isExpiring ? 'text-amber-300' : 'text-emerald-300'}`}>
                        {daysLeft > 0 ? `${daysLeft}d left` : 'Expired'}
                      </span>
                    )}
                  </div>
                  {(school.subscriptionStartsAt || school.subscriptionEndsAt) && (
                    <p className="text-[10px] text-slate-400">
                      {school.subscriptionStartsAt ? `Start: ${school.subscriptionStartsAt.slice(0, 10)}` : ''}{' '}
                      {school.subscriptionEndsAt ? `· Valid till: ${school.subscriptionEndsAt.slice(0, 10)}` : ''}
                    </p>
                  )}
                  {onOpenPaymentModal && (
                    <button
                      type="button"
                      onClick={onOpenPaymentModal}
                      className="w-full py-1.5 rounded-lg bg-cyan-500/15 border border-cyan-400/40 text-cyan-200 font-semibold hover:bg-cyan-500/25 text-[11px]"
                    >
                      Pay / Renew Plan
                    </button>
                  )}
                </div>
              );
            })()}
          </div>
          {isAnyModuleEnabled(['academics', 'classes']) && (
            <GradientButton variant="secondary" size="sm" onClick={() => onNavigate('dept_academics')} className="w-full">
              Classes &amp; Subjects
            </GradientButton>
          )}
        </DashboardCard>
      </div>

      {/* Row 4: Attendance Gauge + School Buses + Hostel Card */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {isModuleEnabled('attendance') && (
        <DashboardCard
          eyebrow="Attendance"
          title="Today's Student Attendance"
          action={
            <span className="text-[11px] font-medium text-slate-400">
              Marked by teachers
            </span>
          }
        >
          <div className="flex items-center gap-4">
            <div className="w-28 h-28 relative shrink-0 flex items-center justify-center rounded-full border-4 border-[#19386b] bg-[#07142e]">
              <div
                className="absolute inset-0 rounded-full"
                style={{
                  background: `conic-gradient(#22d3ee ${attRate * 3.6}deg, rgba(30,58,108,0.35) 0deg)`,
                  WebkitMask: 'radial-gradient(farthest-side, transparent calc(100% - 8px), #000 0)',
                  mask: 'radial-gradient(farthest-side, transparent calc(100% - 8px), #000 0)',
                }}
              />
              <div className="text-center">
                <span className="text-xl font-extrabold text-white tabular-nums">
                  {summary?.attendance?.marked ? `${attRate}%` : '—'}
                </span>
                <p className="text-[10px] text-slate-400">Present</p>
              </div>
            </div>
            <div className="flex-1 space-y-2 text-xs">
              <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
                <span className="text-emerald-300 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Present
                </span>
                <b className="text-white tabular-nums">{attPresent}</b>
              </div>
              <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/20">
                <span className="text-amber-300 flex items-center gap-1.5">
                  <Clock3 className="w-3.5 h-3.5" /> Late
                </span>
                <b className="text-white tabular-nums">{attLate}</b>
              </div>
              <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-rose-500/10 border border-rose-500/20">
                <span className="text-rose-300 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5" /> Absent
                </span>
                <b className="text-white tabular-nums">{attAbsent}</b>
              </div>
            </div>
          </div>
        </DashboardCard>
        )}

        {isAnyModuleEnabled(['transport', 'drivers']) && (
        <DashboardCard
          eyebrow="Transport"
          title="Buses & Drivers"
          action={
            <button type="button" onClick={() => onNavigate('dept_transport')} className="text-xs text-cyan-300 hover:underline flex items-center gap-1">
              Manage <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          }
        >
          <div className="flex items-center gap-3 my-2">
            <TransportBusSvg className="w-32 h-20 shrink-0" />
            <div className="space-y-1.5 text-xs flex-1">
              <div className="flex justify-between">
                <span className="text-slate-400 flex items-center gap-1"><Bus className="w-3.5 h-3.5 text-cyan-400" /> Active Buses</span>
                <b className="text-white tabular-nums">{summary?.transport?.activeBuses ?? 0}</b>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Bus Students</span>
                <b className="text-cyan-300 tabular-nums">{summary?.transport?.assignedStudents ?? 0}</b>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Fuel &amp; Repair</span>
                <b className="text-amber-300 tabular-nums">{formatMoney(summary?.transport?.maintenanceSpend || 0)}</b>
              </div>
            </div>
          </div>
        </DashboardCard>
        )}

        {isAnyModuleEnabled(['hostel', 'mess']) && (
        <DashboardCard
          eyebrow={
            isModuleEnabled('hostel') && isModuleEnabled('mess')
              ? 'Hostel & Mess'
              : isModuleEnabled('mess')
                ? 'Mess & Canteen'
                : 'Hostel'
          }
          title={isModuleEnabled('hostel') ? 'Rooms & Spend' : 'Mess Spend'}
          action={
            <button type="button" onClick={() => onNavigate('dept_hostel')} className="text-xs text-violet-300 hover:underline flex items-center gap-1">
              Summary <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          }
        >
          <div className="flex items-center gap-3 my-2">
            <HostelBuildingSvg className="w-32 h-20 shrink-0" />
            <div className="space-y-1.5 text-xs flex-1">
              {isModuleEnabled('hostel') && (
                <>
                  <div className="flex justify-between">
                    <span className="text-slate-400 flex items-center gap-1"><BedDouble className="w-3.5 h-3.5 text-violet-400" /> Active Rooms</span>
                    <b className="text-white tabular-nums">{summary?.hostel?.activeRooms ?? 0}</b>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Occupied Beds</span>
                    <b className="text-violet-300 tabular-nums">{summary?.hostel?.occupiedBeds ?? 0}/{summary?.hostel?.bedCapacity ?? 0}</b>
                  </div>
                </>
              )}
              {isModuleEnabled('mess') && (
                <div className="flex justify-between">
                  <span className="text-slate-400">Mess Spend</span>
                  <b className="text-rose-300 tabular-nums">{formatMoney(summary?.hostel?.messSpend || 0)}</b>
                </div>
              )}
            </div>
          </div>
        </DashboardCard>
        )}
      </div>

      {/* Row 5: Tabbed Upload Document / Recent Documents / Recent Alerts & Activity */}
      {(() => {
        const recentDocs = (summary?.recentDocuments || []).slice(0, 8);
        const combinedActivity: Array<{ type: 'alert' | 'audit'; key: string; item: any }> = [
          ...filteredAlerts.map((al: any) => ({ type: 'alert' as const, key: `al-${al.id}`, item: al })),
          ...filteredAudits.map((au: any) => ({ type: 'audit' as const, key: `au-${au.id}`, item: au })),
        ].slice(0, 8);
        const totalAlertsCount = filteredAlerts.length + filteredAudits.length;

        const tabItems: Array<{ id: 'upload' | 'documents' | 'alerts'; label: string; count?: number; icon: React.ComponentType<{ className?: string }> }> = [
          ...(docsEnabled
            ? [
                { id: 'upload' as const, label: 'Upload Document', icon: Upload },
                { id: 'documents' as const, label: 'Recent Documents', count: recentDocs.length, icon: FileText },
              ]
            : []),
          { id: 'alerts' as const, label: 'Recent Alerts & Activity', count: totalAlertsCount, icon: AlertTriangle },
        ];

        const activeBottomTab = docsEnabled ? bottomTab : 'alerts';

        return (
          <DashboardCard
            eyebrow="Documents & Updates"
            title={
              activeBottomTab === 'upload'
                ? 'Upload Document'
                : activeBottomTab === 'documents'
                  ? 'Recent Documents'
                  : 'Recent Alerts & Activity'
            }
            subtitle={
              activeBottomTab === 'upload'
                ? 'Upload PDF, JPG or PNG (max 10 MB)'
                : activeBottomTab === 'documents'
                  ? 'Showing latest 8 school files'
                  : 'Showing latest 8 updates & pending approvals'
            }
            action={
              activeBottomTab === 'documents' && docsEnabled ? (
                <button
                  type="button"
                  onClick={() => onNavigate('documents')}
                  className="text-xs font-semibold text-cyan-300 hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  See All <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              ) : activeBottomTab === 'alerts' && isModuleEnabled('reports') ? (
                <button
                  type="button"
                  onClick={() => onNavigate('reports')}
                  className="text-xs font-semibold text-cyan-300 hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  See All <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              ) : undefined
            }
          >
            {/* 3 Tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-3 mb-3 border-b border-[#1c396b]">
              {tabItems.map((tab) => {
                const TabIcon = tab.icon;
                const active = activeBottomTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setBottomTab(tab.id)}
                    className={`shrink-0 inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                      active
                        ? 'bg-gradient-to-r from-[#0ea5e9] via-[#2563eb] to-[#4f46e5] text-white shadow-[0_6px_16px_rgba(37,99,235,0.28)]'
                        : theme === 'light'
                          ? 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200'
                          : 'bg-[#081633] text-slate-300 hover:bg-[#102652] border border-[#1f3e70]'
                    }`}
                  >
                    <TabIcon className="w-3.5 h-3.5 shrink-0" />
                    <span>{tab.label}</span>
                    {typeof tab.count === 'number' && tab.count > 0 && (
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none tabular-nums ${
                          active
                            ? 'bg-white/20 text-white'
                            : theme === 'light'
                              ? 'bg-sky-100 text-sky-700'
                              : 'bg-cyan-500/20 text-cyan-200'
                        }`}
                      >
                        {tab.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {activeBottomTab === 'upload' && docsEnabled && (
              <div className="space-y-3">
                <label className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#2b5ea3] bg-[#071530]/80 p-8 cursor-pointer hover:border-cyan-400 transition">
                  <Upload className="w-8 h-8 text-cyan-400" />
                  <span className="text-sm font-semibold text-white">
                    {uploading ? 'Uploading…' : 'Click to upload a school file'}
                  </span>
                  <span className="text-xs text-slate-400">PDF, JPG or PNG · Max 10 MB · Saved privately for your school</span>
                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                    className="hidden"
                    disabled={uploading}
                    onChange={(e) => {
                      handleFileDrop(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                </label>
                <div className="flex justify-end">
                  <GradientButton variant="primary" onClick={() => onNavigate('documents')} className="w-full sm:w-auto">
                    See All Documents
                  </GradientButton>
                </div>
              </div>
            )}

            {activeBottomTab === 'documents' && docsEnabled && (
              <div className="space-y-3">
                {recentDocs.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {recentDocs.map((doc: any) => (
                      <div
                        key={doc.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[#1f3e70] bg-[#081633] px-3 py-2.5"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <FileText className="w-4 h-4 text-cyan-400 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-white truncate">{doc.payload?.fileName}</p>
                            <p className="text-[10px] text-slate-400">
                              {doc.payload?.ownerType} · {new Date(tsToIso(doc.createdAt)).toLocaleDateString('en-IN')}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onDownloadDocument(doc)}
                          className="p-1.5 rounded-lg border border-[#2a528a] text-cyan-300 hover:bg-[#112957] shrink-0 cursor-pointer"
                          title="Download"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <EmptyState
                    icon={FileText}
                    title="No files uploaded yet"
                    description="Upload notices, student papers, or school records from the Upload Document tab."
                    tone="blue"
                  />
                )}
                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={() => onNavigate('documents')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#2a528a] px-4 py-2 text-xs font-semibold text-cyan-300 hover:bg-[#112957] transition cursor-pointer"
                  >
                    See All Documents <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {activeBottomTab === 'alerts' && (
              <div className="space-y-3">
                {combinedActivity.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {combinedActivity.map((entry) =>
                      entry.type === 'alert' ? (
                        <div
                          key={entry.key}
                          className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-xs"
                        >
                          <div className="min-w-0">
                            <span className="font-semibold text-amber-300">{entry.item.kind}: </span>
                            <span className="text-slate-100 truncate">{entry.item.label}</span>
                          </div>
                          <StatusBadge status="PENDING" />
                        </div>
                      ) : (
                        <div
                          key={entry.key}
                          className="flex items-start gap-2.5 rounded-xl border border-[#1d3969] bg-[#081530]/80 px-3 py-2.5 text-xs"
                        >
                          <span className="w-2 h-2 rounded-full bg-cyan-400 mt-1.5 shrink-0" />
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-100 truncate">
                              {String(entry.item.payload?.action || '').replace(/_/g, ' ')}
                            </p>
                            <p className="text-[10px] text-slate-400">
                              {entry.item.payload?.actorName || 'System'} · {new Date(tsToIso(entry.item.createdAt)).toLocaleString('en-IN')}
                            </p>
                          </div>
                        </div>
                      ),
                    )}
                  </div>
                ) : (
                  <EmptyState
                    icon={IndianRupee}
                    title="No activity recorded yet"
                    description="School approvals, fee entries, and staff updates appear live here."
                    tone="indigo"
                  />
                )}
                {isModuleEnabled('reports') && (
                  <div className="flex justify-end pt-1">
                    <button
                      type="button"
                      onClick={() => onNavigate('reports')}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#2a528a] px-4 py-2 text-xs font-semibold text-cyan-300 hover:bg-[#112957] transition cursor-pointer"
                    >
                      See All Activity <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            )}
          </DashboardCard>
        );
      })()}
    </div>
  );
}
