import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { GlassCard } from '../../components/UiPrimitives';
import { usePlatformTheme } from '../../lib/useTheme';

export interface QuickActionTabItem {
  key: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  onClick: () => void;
  badge?: string | number;
  tone?: 'cyan' | 'emerald' | 'violet' | 'amber';
  hidden?: boolean;
}

const TONE_ICON_DARK: Record<NonNullable<QuickActionTabItem['tone']>, string> = {
  cyan: 'bg-cyan-500/15 text-cyan-300 border-cyan-400/30',
  emerald: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
  violet: 'bg-violet-500/15 text-violet-300 border-violet-400/30',
  amber: 'bg-amber-500/15 text-amber-300 border-amber-400/30',
};

const TONE_ICON_LIGHT: Record<NonNullable<QuickActionTabItem['tone']>, string> = {
  cyan: 'bg-sky-50 text-sky-700 border-sky-200',
  emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  violet: 'bg-violet-50 text-violet-700 border-violet-200',
  amber: 'bg-amber-50 text-amber-700 border-amber-200',
};

export function QuickActionTabs({ items }: { items: QuickActionTabItem[] }) {
  const { theme } = usePlatformTheme();
  const isLight = theme === 'light';
  const visible = items.filter((item) => !item.hidden);
  if (visible.length === 0) return null;

  return (
    <div
      className="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1 max-w-full"
      role="navigation"
      aria-label="Quick actions"
    >
      {visible.map((item) => {
        const Icon = item.icon;
        const tone = item.tone || 'cyan';
        return (
          <button
            key={item.key}
            type="button"
            onClick={item.onClick}
            className={`group shrink-0 whitespace-nowrap min-h-[40px] inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-all ${
              isLight
                ? 'bg-white border-slate-200 text-slate-800 hover:border-sky-400 hover:bg-sky-50/60 shadow-xs'
                : 'bg-[#081530]/85 border-[#1f3e70] text-slate-100 hover:border-cyan-400/60 hover:bg-[#0d2148]'
            }`}
          >
            <span
              className={`w-6 h-6 rounded-lg border inline-flex items-center justify-center shrink-0 ${
                isLight ? TONE_ICON_LIGHT[tone] : TONE_ICON_DARK[tone]
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
            </span>
            <span>{item.label}</span>
            {item.badge !== undefined && item.badge !== null && String(item.badge) !== '' && (
              <span
                className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold tabular-nums ${
                  isLight ? 'bg-slate-100 text-slate-700' : 'bg-[#122a56] text-cyan-200'
                }`}
              >
                {item.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export interface DonutDatum {
  name: string;
  value: number;
  color: string;
}

export function DonutChartCard({
  eyebrow,
  title,
  subtitle,
  data,
  centerLabel,
  centerSub,
  tooltipStyle,
  action,
  emptyText = 'No data recorded yet.',
  formatValue,
  showChart = false,
  className = '',
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  data: DonutDatum[];
  centerLabel: string | number;
  centerSub?: string;
  tooltipStyle: React.CSSProperties;
  action?: React.ReactNode;
  emptyText?: string;
  formatValue?: (val: number) => string;
  showChart?: boolean;
  className?: string;
}) {
  const { theme } = usePlatformTheme();
  const isLight = theme === 'light';
  const total = data.reduce((sum, d) => sum + Math.max(0, Number(d.value || 0)), 0);
  const nonZero = data.filter((d) => Number(d.value || 0) > 0);
  const fmt = formatValue || ((v: number) => String(v));
  const primaryDatum = nonZero[0] || data[0];
  const primaryPct = total > 0 && primaryDatum ? Math.round((Math.max(0, Number(primaryDatum.value || 0)) / total) * 100) : 0;

  return (
    <GlassCard className={`p-4 sm:p-5 min-w-0 flex flex-col gap-3 ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-2 min-w-0">
        <div className="min-w-0">
          {eyebrow && (
            <p className={`text-[10px] font-bold uppercase tracking-wider ${isLight ? 'text-sky-700' : 'text-cyan-400'}`}>
              {eyebrow}
            </p>
          )}
          <h3 className={`text-sm font-bold break-words ${isLight ? 'text-slate-900' : 'text-white'}`}>{title}</h3>
          {subtitle && (
            <p className={`text-[11px] break-words ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>{subtitle}</p>
          )}
        </div>
        {!showChart && total > 0 ? (
          <div className="text-right shrink-0">
            <p className="text-xl sm:text-2xl font-extrabold tabular-nums leading-none text-emerald-500">
              {centerLabel}
            </p>
            {centerSub && (
              <p className="text-[11px] font-semibold mt-0.5 text-emerald-500">{centerSub}</p>
            )}
          </div>
        ) : (
          action && <div className="shrink-0">{action}</div>
        )}
      </div>

      {total <= 0 ? (
        <div className="flex-1 min-h-[120px] flex items-center justify-center rounded-xl border border-dashed border-slate-600/30 px-4 py-6 text-center">
          <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>{emptyText}</p>
        </div>
      ) : !showChart ? (
        <div className="space-y-3">
          <div className={`w-full h-2.5 rounded-full overflow-hidden flex ${isLight ? 'bg-slate-200' : 'bg-slate-800'}`}>
            {nonZero.map((entry) => {
              const pct = (Math.max(0, Number(entry.value || 0)) / total) * 100;
              return (
                <div
                  key={entry.name}
                  className="h-full transition-all duration-300"
                  style={{ width: `${pct}%`, backgroundColor: entry.color }}
                />
              );
            })}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-2 gap-2">
            {data.map((entry) => {
              const val = Math.max(0, Number(entry.value || 0));
              const pct = total > 0 ? Math.round((val / total) * 100) : 0;
              return (
                <div
                  key={entry.name}
                  className={`rounded-xl border px-3 py-2 min-w-0 flex items-center justify-between gap-2 ${
                    isLight
                      ? 'bg-slate-50 border-slate-200'
                      : 'bg-[#081633]/85 border-[#1e3e72]'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: entry.color }} />
                    <span className={`text-xs truncate ${isLight ? 'text-slate-700' : 'text-slate-200'}`}>{entry.name}</span>
                  </div>
                  <div className="text-right shrink-0 tabular-nums">
                    <p className={`text-xs font-extrabold ${isLight ? 'text-slate-900' : 'text-white'}`}>{fmt(val)}</p>
                    <p className={`text-[10px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                      {entry === primaryDatum ? `${primaryPct}%` : `${pct}%`}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row items-center gap-4 min-w-0 flex-1">
          <div className="relative h-[176px] w-[176px] shrink-0 mx-auto sm:mx-0">
            <ResponsiveContainer width={176} height={176}>
              <PieChart>
                <Pie
                  data={nonZero}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={48}
                  outerRadius={68}
                  paddingAngle={nonZero.length > 1 ? 3 : 0}
                  stroke="none"
                  isAnimationActive={false}
                >
                  {nonZero.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(value: unknown, name: unknown) => [fmt(Number(value || 0)), String(name || '')]}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-3">
              <span className={`text-base font-extrabold leading-tight tabular-nums ${isLight ? 'text-slate-900' : 'text-white'}`}>
                {centerLabel}
              </span>
              {centerSub && (
                <span className={`text-[10px] font-medium leading-tight mt-0.5 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                  {centerSub}
                </span>
              )}
            </div>
          </div>

          <div className="flex-1 w-full min-w-0 space-y-2">
            {data.map((entry) => {
              const val = Math.max(0, Number(entry.value || 0));
              const pct = total > 0 ? Math.round((val / total) * 100) : 0;
              return (
                <div key={entry.name} className="flex items-center justify-between gap-2 text-xs min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: entry.color }} />
                    <span className={`truncate ${isLight ? 'text-slate-700' : 'text-slate-200'}`}>{entry.name}</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                    <span className={`font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>{fmt(val)}</span>
                    <span className={`text-[10px] w-8 text-right ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                      {pct}%
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </GlassCard>
  );
}

export interface SimpleBarSeries {
  dataKey: string;
  name: string;
  color: string;
}

export function SimpleBarChartCard({
  eyebrow,
  title,
  subtitle,
  data,
  xKey,
  bars,
  gridColor,
  axisColor,
  tooltipStyle,
  emptyText = 'No chart data available yet.',
  action,
  valueFormatter,
  showChart = false,
  className = '',
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  data: Array<Record<string, any>>;
  xKey: string;
  bars: SimpleBarSeries[];
  gridColor: string;
  axisColor: string;
  tooltipStyle: React.CSSProperties;
  emptyText?: string;
  action?: React.ReactNode;
  valueFormatter?: (val: number) => string;
  showChart?: boolean;
  className?: string;
}) {
  const { theme } = usePlatformTheme();
  const isLight = theme === 'light';
  const hasAnyValue =
    data.length > 0 &&
    data.some((row) => bars.some((b) => Number(row[b.dataKey] || 0) > 0));
  const fmt = valueFormatter || ((v: number) => String(v));
  const maxVal = Math.max(
    1,
    ...data.flatMap((row) => bars.map((b) => Number(row[b.dataKey] || 0))),
  );

  return (
    <GlassCard className={`p-4 sm:p-5 min-w-0 flex flex-col gap-3 ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-2 min-w-0">
        <div className="min-w-0">
          {eyebrow && (
            <p className={`text-[10px] font-bold uppercase tracking-wider ${isLight ? 'text-sky-700' : 'text-cyan-400'}`}>
              {eyebrow}
            </p>
          )}
          <h3 className={`text-sm font-bold break-words ${isLight ? 'text-slate-900' : 'text-white'}`}>{title}</h3>
          {subtitle && (
            <p className={`text-[11px] break-words ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>{subtitle}</p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {bars.length > 1 && (
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              {bars.map((b) => (
                <span key={b.dataKey} className={`inline-flex items-center gap-1 ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                  <span className="w-2 h-2 rounded-sm shrink-0" style={{ backgroundColor: b.color }} />
                  {b.name}
                </span>
              ))}
            </div>
          )}
          {action}
        </div>
      </div>

      {!hasAnyValue ? (
        <div className="flex-1 min-h-[120px] flex items-center justify-center rounded-xl border border-dashed border-slate-600/30 px-4 py-6 text-center">
          <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>{emptyText}</p>
        </div>
      ) : !showChart ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {data.slice(0, 9).map((row, idx) => {
            const label = String(row[xKey] ?? `Item ${idx + 1}`);
            const primaryBar = bars[0];
            const primaryVal = Number(row[primaryBar.dataKey] || 0);
            const pct = Math.round((Math.max(0, primaryVal) / maxVal) * 100);
            return (
              <div
                key={`${label}-${idx}`}
                className={`rounded-xl border p-2.5 min-w-0 space-y-1.5 ${
                  isLight
                    ? 'bg-slate-50 border-slate-200'
                    : 'bg-[#081633]/85 border-[#1e3e72]'
                }`}
              >
                <p className={`text-xs font-semibold truncate ${isLight ? 'text-slate-800' : 'text-slate-100'}`}>
                  {label}
                </p>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                  {bars.map((b) => (
                    <span key={b.dataKey} className="inline-flex items-center gap-1 text-[11px] font-bold" style={{ color: b.color }}>
                      {fmt(Number(row[b.dataKey] || 0))}
                    </span>
                  ))}
                </div>
                <div className={`w-full h-1.5 rounded-full overflow-hidden ${isLight ? 'bg-slate-200' : 'bg-slate-800'}`}>
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${Math.max(primaryVal > 0 ? 8 : 0, pct)}%`, backgroundColor: primaryBar.color }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="h-[208px] w-full min-w-0">
          <ResponsiveContainer width="100%" height={208} minWidth={0}>
            <BarChart data={data} margin={{ top: 6, right: 8, left: -14, bottom: 2 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
              <XAxis
                dataKey={xKey}
                stroke={axisColor}
                fontSize={10}
                tickLine={false}
                axisLine={false}
                interval={0}
                tickFormatter={(v) => {
                  const s = String(v ?? '');
                  return s.length > 11 ? `${s.slice(0, 10)}…` : s;
                }}
              />
              <YAxis stroke={axisColor} fontSize={10} tickLine={false} axisLine={false} allowDecimals={false} />
              <Tooltip
                contentStyle={tooltipStyle}
                formatter={(value: unknown, name: unknown) => [fmt(Number(value || 0)), String(name || '')]}
              />
              {bars.map((b) => (
                <Bar
                  key={b.dataKey}
                  dataKey={b.dataKey}
                  name={b.name}
                  fill={b.color}
                  radius={[5, 5, 0, 0]}
                  maxBarSize={32}
                  isAnimationActive={false}
                />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </GlassCard>
  );
}
