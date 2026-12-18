import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  BarChart3,
  ChevronDown,
  ChevronUp,
  GraduationCap,
  IndianRupee,
  Users,
} from 'lucide-react';
import { formatMoney } from '../../components/UiPrimitives';
import { usePlatformTheme } from '../../lib/useTheme';
import { DonutChartCard, SimpleBarChartCard } from '../staff/roleDashboardWidgets';

export function useChartTheme() {
  const { theme } = usePlatformTheme();
  const isLight = theme === 'light';
  return useMemo(
    () => ({
      isLight,
      gridColor: isLight ? 'rgba(148, 163, 184, 0.35)' : 'rgba(56, 102, 168, 0.28)',
      axisColor: isLight ? '#475569' : '#94a3b8',
      tooltipStyle: {
        backgroundColor: isLight ? '#ffffff' : '#081530',
        border: isLight ? '1px solid #cbd5e1' : '1px solid #244a82',
        borderRadius: '12px',
        color: isLight ? '#0f172a' : '#f8fafc',
        fontSize: '12px',
        boxShadow: isLight ? '0 8px 24px rgba(15, 23, 42, 0.12)' : '0 10px 28px rgba(2, 6, 23, 0.55)',
      } as React.CSSProperties,
    }),
    [isLight],
  );
}

export interface SegmentedTabItem {
  id: string;
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
  count?: number | string;
  hidden?: boolean;
}

export function SegmentedTabBar({
  tabs,
  activeId,
  onChange,
  ariaLabel = 'Section views',
  className = '',
  rightSlot,
}: {
  tabs: SegmentedTabItem[];
  activeId: string;
  onChange: (id: string) => void;
  ariaLabel?: string;
  className?: string;
  rightSlot?: React.ReactNode;
}) {
  const { theme } = usePlatformTheme();
  const isLight = theme === 'light';
  const visible = tabs.filter((t) => !t.hidden);
  if (visible.length === 0) return null;

  return (
    <div className={`flex flex-wrap items-center justify-between gap-2 min-w-0 ${className}`}>
      <div
        role="tablist"
        aria-label={ariaLabel}
        className={`flex items-center gap-1 overflow-x-auto no-scrollbar max-w-full rounded-xl sm:rounded-2xl border p-1 ${
          isLight
            ? 'bg-slate-100/90 border-slate-200/95'
            : 'bg-[#07142e]/90 border-[#1e3c6e]'
        }`}
      >
        {visible.map((tab) => {
          const Icon = tab.icon;
          const isActive = tab.id === activeId;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onChange(tab.id)}
              className={`shrink-0 whitespace-nowrap min-h-[30px] sm:min-h-[40px] inline-flex items-center gap-1.5 sm:gap-2 rounded-lg sm:rounded-xl px-2.5 py-1.5 sm:px-3.5 sm:py-2 text-[10.5px] sm:text-xs font-semibold transition-all duration-150 cursor-pointer ${
                isActive
                  ? 'bg-gradient-to-r from-[#0ea5e9] via-[#2563eb] to-[#4f46e5] text-white shadow-[0_4px_14px_rgba(37,99,235,0.3)]'
                  : isLight
                    ? 'text-slate-600 hover:text-slate-950 hover:bg-white/80'
                    : 'text-slate-300 hover:text-white hover:bg-[#10254f]/85'
              }`}
            >
              {Icon && <Icon className={`w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 ${isActive ? 'text-white' : ''}`} />}
              <span>{tab.label}</span>
              {tab.count !== undefined && tab.count !== null && String(tab.count) !== '' && (
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold tabular-nums leading-none ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : isLight
                        ? 'bg-slate-200/90 text-slate-700'
                        : 'bg-[#122b59] text-cyan-200'
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {rightSlot && <div className="flex items-center gap-2 shrink-0">{rightSlot}</div>}
    </div>
  );
}

interface MiniKpi {
  label: string;
  value: string | number;
  sub?: string;
  tone: 'cyan' | 'emerald' | 'amber' | 'violet';
}

const KPI_TONE_CLASS: Record<MiniKpi['tone'], string> = {
  cyan: 'erp-glass-cyan',
  emerald: 'erp-glass-emerald',
  amber: 'erp-glass-amber',
  violet: 'erp-glass',
};

const KPI_LABEL_CLASS: Record<MiniKpi['tone'], { light: string; dark: string }> = {
  cyan: { light: 'text-sky-700', dark: 'text-cyan-300' },
  emerald: { light: 'text-emerald-700', dark: 'text-emerald-300' },
  amber: { light: 'text-amber-700', dark: 'text-amber-300' },
  violet: { light: 'text-indigo-700', dark: 'text-violet-300' },
};

export function SectionDashboardHeader({
  section,
  summary,
  tabs,
  activeTabId,
  onSelectTab,
  isLandingTab,
}: {
  section: 'students' | 'staff' | 'finance';
  summary: any;
  tabs: SegmentedTabItem[];
  activeTabId: string;
  onSelectTab: (id: string) => void;
  isLandingTab: boolean;
}) {
  const { isLight, gridColor, axisColor, tooltipStyle } = useChartTheme();
  const prefersReduced = useReducedMotion();
  const [showOverview, setShowOverview] = useState<boolean>(isLandingTab);

  // Auto-expand overview graphs when entering the section's main dashboard tab,
  // and tuck them away neatly on secondary tabs so the list/action area stays up front.
  useEffect(() => {
    setShowOverview(isLandingTab);
  }, [section, isLandingTab]);

  const meta =
    section === 'students'
      ? {
          title: 'Student Dashboard',
          subtitle: 'Overview, attendance summary, and quick tabs for students, admissions & TC',
          icon: GraduationCap,
          iconBg: isLight ? 'bg-sky-100 text-sky-700 border-sky-200' : 'bg-cyan-500/15 text-cyan-300 border-cyan-400/30',
        }
      : section === 'staff'
        ? {
            title: 'Staff Dashboard',
            subtitle: 'Teachers, non-teaching team, attendance summary, leaves & salary',
            icon: Users,
            iconBg: isLight ? 'bg-emerald-100 text-emerald-700 border-emerald-200' : 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
          }
        : {
            title: 'Fees & Accounts Dashboard',
            subtitle: 'Fee collection, pending dues, monthly income vs expenses & approvals',
            icon: IndianRupee,
            iconBg: isLight ? 'bg-amber-100 text-amber-700 border-amber-200' : 'bg-amber-500/15 text-amber-300 border-amber-400/30',
          };

  const Icon = meta.icon;

  const kpis = useMemo<MiniKpi[]>(() => {
    if (!summary) return [];
    if (section === 'students') {
      const att = summary.attendance || {};
      const statusCounts = summary.studentStatusCounts || {};
      return [
        {
          label: 'Active Students',
          value: summary.studentsCount ?? 0,
          sub: `${summary.classesCount ?? 0} classes configured`,
          tone: 'cyan',
        },
        {
          label: 'Present Today',
          value: att.marked ? `${att.present ?? 0}` : 'Not marked',
          sub: att.marked ? `${att.rate ?? 0}% of ${att.totalMarked ?? 0} marked` : 'Marked by class teachers',
          tone: 'emerald',
        },
        {
          label: 'Absent / Late',
          value: att.marked ? `${(att.absent ?? 0) + (att.late ?? 0)}` : '0',
          sub: `${att.absent ?? 0} absent · ${att.late ?? 0} late`,
          tone: 'amber',
        },
        {
          label: 'Alumni / TC',
          value: (statusCounts.alumni ?? 0) + (statusCounts.transferred ?? 0),
          sub: `${statusCounts.alumni ?? 0} passed out · ${statusCounts.transferred ?? 0} TC`,
          tone: 'violet',
        },
      ];
    }
    if (section === 'staff') {
      const sa = summary.staffAttendance || {};
      const markedStaff = (sa.present ?? 0) + (sa.absent ?? 0) + (sa.late ?? 0);
      return [
        {
          label: 'Total Staff',
          value: summary.staffCount ?? 0,
          sub: `${summary.teachersCount ?? 0} teachers · ${summary.nonTeachingCount ?? 0} other`,
          tone: 'cyan',
        },
        {
          label: 'Present Today',
          value: sa.present ?? 0,
          sub: markedStaff > 0 ? `${sa.late ?? 0} late · ${sa.absent ?? 0} absent` : 'Attendance not marked yet',
          tone: 'emerald',
        },
        {
          label: 'Departments',
          value: summary.departmentsCount ?? 0,
          sub: `${summary.classesCount ?? 0} active classes`,
          tone: 'violet',
        },
        {
          label: 'Pending Requests',
          value: (summary.pendingLeavesCount ?? 0) + (summary.pendingOvertimeCount ?? 0),
          sub: `${summary.pendingLeavesCount ?? 0} leave · ${summary.pendingOvertimeCount ?? 0} overtime`,
          tone: 'amber',
        },
      ];
    }
    const collected = Number(summary.feesCollected || 0);
    const pending = Number(summary.pendingFees || 0);
    const expenses = Number(summary.expenses || 0);
    const net = collected - expenses;
    return [
      {
        label: 'Fees Collected',
        value: formatMoney(collected),
        sub: 'Total income received',
        tone: 'emerald',
      },
      {
        label: 'Pending Fees',
        value: formatMoney(pending),
        sub: 'Remaining student dues',
        tone: 'amber',
      },
      {
        label: 'Total Expenses',
        value: formatMoney(expenses),
        sub: 'Salary, bills & dept spend',
        tone: 'violet',
      },
      {
        label: 'Net Balance',
        value: formatMoney(net),
        sub: net >= 0 ? 'Income ahead of spend' : 'Spend exceeds income',
        tone: 'cyan',
      },
    ];
  }, [section, summary]);

  const financeDonutData = useMemo(() => {
    const collected = Number(summary?.feesCollected || 0);
    const pending = Number(summary?.pendingFees || 0);
    const expenses = Number(summary?.expenses || 0);
    return [
      { name: 'Collected', value: collected, color: '#10b981' },
      { name: 'Pending Dues', value: pending, color: '#f59e0b' },
      { name: 'Expenses', value: expenses, color: '#6366f1' },
    ];
  }, [summary]);

  const cashflowRecent = useMemo(() => {
    const list = Array.isArray(summary?.cashflowSeries) ? summary.cashflowSeries : [];
    return list.slice(-6);
  }, [summary]);

  const studentsByClass = useMemo(() => {
    return Array.isArray(summary?.studentsByClass) ? summary.studentsByClass.slice(0, 8) : [];
  }, [summary]);

  const staffByDept = useMemo(() => {
    const list = Array.isArray(summary?.staffByDepartment) ? summary.staffByDepartment : [];
    return [...list].sort((a, b) => Number(b.count || 0) - Number(a.count || 0)).slice(0, 8);
  }, [summary]);

  return (
    <div className="space-y-3">
      {/* Compact Title Row + Graph Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <div className={`w-8 h-8 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl border flex items-center justify-center shrink-0 ${meta.iconBg}`}>
            <Icon className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0">
            <h1 className={`text-sm sm:text-lg font-extrabold tracking-tight truncate ${isLight ? 'text-slate-900' : 'text-white'}`}>
              {meta.title}
            </h1>
            <p className={`text-[10.5px] sm:text-xs truncate ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
              {meta.subtitle}
            </p>
          </div>
        </div>
        {summary && (
          <button
            type="button"
            onClick={() => setShowOverview((v) => !v)}
            className={`shrink-0 min-h-[28px] sm:min-h-[38px] inline-flex items-center gap-1 sm:gap-1.5 rounded-lg sm:rounded-xl border px-2 py-1 sm:px-3 sm:py-1.5 text-[10.5px] sm:text-xs font-semibold transition cursor-pointer ${
              isLight
                ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 hover:border-slate-300'
                : 'bg-[#081530]/85 border-[#204075] text-slate-200 hover:border-cyan-400/50 hover:text-white'
            }`}
          >
            <BarChart3 className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
            <span>{showOverview ? 'Hide Summary' : 'Show Summary'}</span>
            {showOverview ? <ChevronUp className="w-3 h-3 sm:w-3.5 sm:h-3.5" /> : <ChevronDown className="w-3 h-3 sm:w-3.5 sm:h-3.5" />}
          </button>
        )}
      </div>

      {/* Collapsible KPIs + Compact Graphs */}
      <AnimatePresence initial={false}>
        {showOverview && summary && (
          <motion.div
            key={`${section}-overview`}
            initial={prefersReduced ? false : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={prefersReduced ? undefined : { opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div className="space-y-3 pb-1">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
                {kpis.map((kpi) => (
                  <div key={kpi.label} className={`${KPI_TONE_CLASS[kpi.tone]} rounded-xl sm:rounded-2xl p-2.5 sm:p-4 min-w-0`}>
                    <p className={`text-[10px] sm:text-[11px] font-semibold truncate ${isLight ? KPI_LABEL_CLASS[kpi.tone].light : KPI_LABEL_CLASS[kpi.tone].dark}`}>
                      {kpi.label}
                    </p>
                    <p className={`text-base sm:text-2xl font-extrabold tabular-nums mt-0.5 truncate ${isLight ? 'text-slate-900' : 'text-white'}`}>
                      {kpi.value}
                    </p>
                    {kpi.sub && (
                      <p className={`text-[9.5px] sm:text-[11px] truncate mt-0.5 ${isLight ? 'text-slate-500' : 'text-slate-300/80'}`}>
                        {kpi.sub}
                      </p>
                    )}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                {section === 'students' && (() => {
                  const att = summary.attendance || {};
                  const totalStudents = Number(summary.studentsCount || 0);
                  const present = Number(att.present || 0);
                  const absent = Number(att.absent || 0);
                  const late = Number(att.late || 0);
                  const unmarked = Math.max(0, totalStudents - (present + absent + late));
                  const rate = att.marked && att.rate !== null && att.rate !== undefined ? Number(att.rate) : null;
                  const maxClassCount = Math.max(
                    1,
                    ...studentsByClass.map((c: any) => Number(c.count || 0)),
                  );
                  return (
                    <>
                      {/* Simple Today's Student Attendance Container (no circle/graph) */}
                      <div className="erp-glass rounded-2xl p-4 sm:p-5 min-w-0 flex flex-col justify-between gap-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h3 className={`text-sm font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>
                              Today&apos;s Student Attendance
                            </h3>
                            <p className={`text-[11px] mt-0.5 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                              Updated by class teachers
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="text-2xl sm:text-3xl font-extrabold tabular-nums leading-none text-emerald-500">
                              {rate !== null ? `${rate}%` : '—'}
                            </p>
                            <p className="text-[11px] font-semibold mt-1 text-emerald-500">
                              {att.marked ? 'Present' : 'Not marked'}
                            </p>
                          </div>
                        </div>

                        <div className={`w-full h-2.5 rounded-full overflow-hidden ${isLight ? 'bg-slate-200' : 'bg-slate-800'}`}>
                          <div
                            className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                            style={{ width: `${Math.min(100, Math.max(0, rate ?? 0))}%` }}
                          />
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          <div className={`rounded-xl border px-3 py-2 ${isLight ? 'bg-emerald-50 border-emerald-200' : 'bg-emerald-500/10 border-emerald-500/25'}`}>
                            <p className={`text-[10px] font-semibold ${isLight ? 'text-emerald-700' : 'text-emerald-300'}`}>Present</p>
                            <p className={`text-base font-extrabold tabular-nums ${isLight ? 'text-emerald-800' : 'text-emerald-300'}`}>{present}</p>
                          </div>
                          <div className={`rounded-xl border px-3 py-2 ${isLight ? 'bg-rose-50 border-rose-200' : 'bg-rose-500/10 border-rose-500/25'}`}>
                            <p className={`text-[10px] font-semibold ${isLight ? 'text-rose-700' : 'text-rose-300'}`}>Absent</p>
                            <p className={`text-base font-extrabold tabular-nums ${isLight ? 'text-rose-800' : 'text-rose-300'}`}>{absent}</p>
                          </div>
                          <div className={`rounded-xl border px-3 py-2 ${isLight ? 'bg-amber-50 border-amber-200' : 'bg-amber-500/10 border-amber-500/25'}`}>
                            <p className={`text-[10px] font-semibold ${isLight ? 'text-amber-700' : 'text-amber-300'}`}>Late</p>
                            <p className={`text-base font-extrabold tabular-nums ${isLight ? 'text-amber-800' : 'text-amber-300'}`}>{late}</p>
                          </div>
                          <div className={`rounded-xl border px-3 py-2 ${isLight ? 'bg-slate-100 border-slate-200' : 'bg-slate-500/10 border-slate-500/25'}`}>
                            <p className={`text-[10px] font-semibold ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>Not Marked</p>
                            <p className={`text-base font-extrabold tabular-nums ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>{unmarked}</p>
                          </div>
                        </div>
                      </div>

                      {/* Simple Students by Class Container (no bar graph) */}
                      <div className="erp-glass rounded-2xl p-4 sm:p-5 min-w-0 flex flex-col gap-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className={`text-sm font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>
                              Students by Class
                            </h3>
                            <p className={`text-[11px] mt-0.5 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                              Active students across classes
                            </p>
                          </div>
                          <span className={`shrink-0 rounded-lg px-2 py-1 text-[11px] font-bold tabular-nums ${isLight ? 'bg-sky-100 text-sky-700' : 'bg-cyan-500/15 text-cyan-300'}`}>
                            {totalStudents} Total
                          </span>
                        </div>

                        {studentsByClass.length === 0 ? (
                          <div className="flex-1 min-h-[120px] flex items-center justify-center rounded-xl border border-dashed border-slate-500/30 px-4 py-6 text-center">
                            <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                              No class-wise student records yet.
                            </p>
                          </div>
                        ) : (
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {studentsByClass.map((cls: any) => {
                              const cnt = Number(cls.count || 0);
                              const pct = Math.round((cnt / maxClassCount) * 100);
                              return (
                                <div
                                  key={String(cls.name)}
                                  className={`rounded-xl border p-2.5 min-w-0 ${
                                    isLight
                                      ? 'bg-slate-50 border-slate-200'
                                      : 'bg-[#081633]/85 border-[#1e3e72]'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-1.5">
                                    <span className={`text-xs font-semibold truncate ${isLight ? 'text-slate-700' : 'text-slate-200'}`}>
                                      {cls.name}
                                    </span>
                                    <span className={`text-sm font-extrabold tabular-nums shrink-0 ${isLight ? 'text-sky-700' : 'text-cyan-300'}`}>
                                      {cnt}
                                    </span>
                                  </div>
                                  <div className={`w-full h-1.5 rounded-full overflow-hidden mt-2 ${isLight ? 'bg-slate-200' : 'bg-slate-800'}`}>
                                    <div
                                      className="h-full rounded-full bg-sky-500"
                                      style={{ width: `${Math.max(cnt > 0 ? 8 : 0, pct)}%` }}
                                    />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </>
                  );
                })()}

                {section === 'staff' && (() => {
                  const sa = summary.staffAttendance || {};
                  const totalStaff = Number(summary.staffCount || 0);
                  const present = Number(sa.present || 0);
                  const absent = Number(sa.absent || 0);
                  const late = Number(sa.late || 0);
                  const unmarked = Math.max(0, totalStaff - (present + absent + late));
                  const markedAny = present + absent + late > 0;
                  const staffRate = totalStaff > 0 && markedAny ? Math.round(((present + late) / totalStaff) * 100) : null;
                  const maxDeptCount = Math.max(
                    1,
                    ...staffByDept.map((d: any) => Number(d.count || 0)),
                  );
                  return (
                    <>
                      {/* Simple Today's Staff Attendance Container (no circle/graph) */}
                      <div className="erp-glass rounded-2xl p-4 sm:p-5 min-w-0 flex flex-col justify-between gap-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h3 className={`text-sm font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>
                              Today&apos;s Staff Attendance
                            </h3>
                            <p className={`text-[11px] mt-0.5 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                              Live snapshot of teachers &amp; staff
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="text-2xl sm:text-3xl font-extrabold tabular-nums leading-none text-emerald-500">
                              {staffRate !== null ? `${staffRate}%` : '—'}
                            </p>
                            <p className="text-[11px] font-semibold mt-1 text-emerald-500">
                              {markedAny ? 'Present' : 'Not marked'}
                            </p>
                          </div>
                        </div>

                        <div className={`w-full h-2.5 rounded-full overflow-hidden ${isLight ? 'bg-slate-200' : 'bg-slate-800'}`}>
                          <div
                            className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                            style={{ width: `${Math.min(100, Math.max(0, staffRate ?? 0))}%` }}
                          />
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          <div className={`rounded-xl border px-3 py-2 ${isLight ? 'bg-emerald-50 border-emerald-200' : 'bg-emerald-500/10 border-emerald-500/25'}`}>
                            <p className={`text-[10px] font-semibold ${isLight ? 'text-emerald-700' : 'text-emerald-300'}`}>Present</p>
                            <p className={`text-base font-extrabold tabular-nums ${isLight ? 'text-emerald-800' : 'text-emerald-300'}`}>{present}</p>
                          </div>
                          <div className={`rounded-xl border px-3 py-2 ${isLight ? 'bg-rose-50 border-rose-200' : 'bg-rose-500/10 border-rose-500/25'}`}>
                            <p className={`text-[10px] font-semibold ${isLight ? 'text-rose-700' : 'text-rose-300'}`}>Absent</p>
                            <p className={`text-base font-extrabold tabular-nums ${isLight ? 'text-rose-800' : 'text-rose-300'}`}>{absent}</p>
                          </div>
                          <div className={`rounded-xl border px-3 py-2 ${isLight ? 'bg-amber-50 border-amber-200' : 'bg-amber-500/10 border-amber-500/25'}`}>
                            <p className={`text-[10px] font-semibold ${isLight ? 'text-amber-700' : 'text-amber-300'}`}>Late</p>
                            <p className={`text-base font-extrabold tabular-nums ${isLight ? 'text-amber-800' : 'text-amber-300'}`}>{late}</p>
                          </div>
                          <div className={`rounded-xl border px-3 py-2 ${isLight ? 'bg-slate-100 border-slate-200' : 'bg-slate-500/10 border-slate-500/25'}`}>
                            <p className={`text-[10px] font-semibold ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>Not Marked</p>
                            <p className={`text-base font-extrabold tabular-nums ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>{unmarked}</p>
                          </div>
                        </div>
                      </div>

                      {/* Simple Staff by Department Container (no bar graph) */}
                      <div className="erp-glass rounded-2xl p-4 sm:p-5 min-w-0 flex flex-col gap-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className={`text-sm font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>
                              Staff by Department
                            </h3>
                            <p className={`text-[11px] mt-0.5 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                              Active team size per department
                            </p>
                          </div>
                          <span className={`shrink-0 rounded-lg px-2 py-1 text-[11px] font-bold tabular-nums ${isLight ? 'bg-emerald-100 text-emerald-700' : 'bg-emerald-500/15 text-emerald-300'}`}>
                            {totalStaff} Total
                          </span>
                        </div>

                        {staffByDept.length === 0 ? (
                          <div className="flex-1 min-h-[120px] flex items-center justify-center rounded-xl border border-dashed border-slate-500/30 px-4 py-6 text-center">
                            <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                              Assign staff to departments to see distribution.
                            </p>
                          </div>
                        ) : (
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {staffByDept.map((dept: any) => {
                              const cnt = Number(dept.count || 0);
                              const pct = Math.round((cnt / maxDeptCount) * 100);
                              return (
                                <div
                                  key={String(dept.department)}
                                  className={`rounded-xl border p-2.5 min-w-0 ${
                                    isLight
                                      ? 'bg-slate-50 border-slate-200'
                                      : 'bg-[#081633]/85 border-[#1e3e72]'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-1.5">
                                    <span className={`text-xs font-semibold truncate ${isLight ? 'text-slate-700' : 'text-slate-200'}`}>
                                      {dept.department}
                                    </span>
                                    <span className={`text-sm font-extrabold tabular-nums shrink-0 ${isLight ? 'text-emerald-700' : 'text-emerald-300'}`}>
                                      {cnt}
                                    </span>
                                  </div>
                                  <div className={`w-full h-1.5 rounded-full overflow-hidden mt-2 ${isLight ? 'bg-slate-200' : 'bg-slate-800'}`}>
                                    <div
                                      className="h-full rounded-full bg-emerald-500"
                                      style={{ width: `${Math.max(cnt > 0 ? 8 : 0, pct)}%` }}
                                    />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </>
                  );
                })()}

                {section === 'finance' && (
                  <>
                    <DonutChartCard
                      title="Fees & Expenses Split"
                      subtitle="Collected fees, pending dues & total spend"
                      data={financeDonutData}
                      centerLabel={formatMoney(Number(summary.feesCollected || 0))}
                      centerSub="Collected"
                      tooltipStyle={tooltipStyle}
                      formatValue={(v) => formatMoney(v)}
                      emptyText="No fee or expense entries recorded yet."
                    />
                    <SimpleBarChartCard
                      title="Monthly Income vs Expenses"
                      subtitle="Last 6 months overview"
                      data={cashflowRecent}
                      xKey="label"
                      bars={[
                        { dataKey: 'income', name: 'Income', color: '#10b981' },
                        { dataKey: 'expenses', name: 'Expenses', color: '#f59e0b' },
                      ]}
                      gridColor={gridColor}
                      axisColor={axisColor}
                      tooltipStyle={tooltipStyle}
                      valueFormatter={(v) => formatMoney(v)}
                      emptyText="No monthly income or expense entries yet."
                    />
                  </>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Smooth Horizontal Tab Strip */}
      <SegmentedTabBar
        tabs={tabs}
        activeId={activeTabId}
        onChange={onSelectTab}
        ariaLabel={`${meta.title} tabs`}
      />
    </div>
  );
}
