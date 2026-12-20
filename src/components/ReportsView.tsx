import React, { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, FileText, Printer } from 'lucide-react';
import type { AiInsight, Goal, HabitLog, UserProfile, WeeklyReview } from '../types';
import {
  addDays,
  escapeCsvCell,
  formatReviewStatus,
  formatWeekRange,
  getTodayInTimezone,
} from '../lib/date';
import { downloadPeriodMarkdown, downloadPeriodPdf } from '../lib/export';
import { useToast } from '../contexts/ToastContext';

type ReportPeriod = 'week' | 'month' | 'quarter' | 'year';

const PERIODS: Array<{ id: ReportPeriod; label: string; days: number }> = [
  { id: 'week', label: 'This week', days: 7 },
  { id: 'month', label: 'Last month', days: 30 },
  { id: 'quarter', label: 'Last 3 months', days: 90 },
  { id: 'year', label: 'Last year', days: 365 },
];

interface ReportsViewProps {
  profile: UserProfile;
  reviews: WeeklyReview[];
  goals: Goal[];
  habitLogs: HabitLog[];
  insights: AiInsight[];
}

export function ReportsView({ profile, reviews, goals, habitLogs, insights }: ReportsViewProps) {
  const { showToast } = useToast();
  const [period, setPeriod] = useState<ReportPeriod>('month');
  const tz = profile.timezone || 'UTC';
  const today = getTodayInTimezone(new Date(), tz);
  const daysBack = PERIODS.find((p) => p.id === period)?.days ?? 30;
  const cutoff = addDays(today, -daysBack);

  const periodReviews = useMemo(
    () => reviews.filter((r) => r.weekStart >= cutoff),
    [reviews, cutoff],
  );
  const periodGoals = useMemo(
    () => goals.filter((g) => g.weekStart >= cutoff && g.status !== 'carried_forward'),
    [goals, cutoff],
  );
  const periodHabitLogs = useMemo(
    () => habitLogs.filter((l) => l.completed && l.date >= cutoff),
    [habitLogs, cutoff],
  );

  const avgProductivity = useMemo(() => {
    const completed = periodReviews.filter((r) => r.status === 'completed');
    if (completed.length === 0) return 0;
    return Math.round(completed.reduce((s, r) => s + r.productivityScore, 0) / completed.length);
  }, [periodReviews]);

  const periodLabel = PERIODS.find((p) => p.id === period)?.label ?? 'Last month';

  const handleDownloadPdf = () => {
    try {
      downloadPeriodPdf({
        profile,
        periodLabel,
        periodSlug: period,
        today,
        reviews: periodReviews,
        goals: periodGoals,
        habitLogs: periodHabitLogs,
        insights,
      });
      showToast({ message: 'Formatted PDF report downloaded.' });
    } catch {
      showToast({ message: 'Could not generate PDF report.', tone: 'error' });
    }
  };

  const handleDownloadMarkdown = () => {
    try {
      downloadPeriodMarkdown({
        profile,
        periodLabel,
        periodSlug: period,
        today,
        reviews: periodReviews,
        goals: periodGoals,
        habitLogs: periodHabitLogs,
        insights,
      });
      showToast({ message: 'Markdown report downloaded.' });
    } catch {
      showToast({ message: 'Could not generate Markdown report.', tone: 'error' });
    }
  };

  const handleDownloadCsv = () => {
    const headers = [
      'Week Start',
      'Week End',
      'Status',
      'Weekly Rating',
      'Energy Level',
      'Mood',
      'Productivity Score',
      'What Went Well',
      'What Slipped',
      'Biggest Achievement',
      'Biggest Lesson',
    ];
    const rows = periodReviews.map((r) =>
      [
        r.weekStart,
        r.weekEnd,
        formatReviewStatus(r.status),
        r.weeklyRating,
        r.energyLevel,
        r.mood,
        r.productivityScore,
        r.wentWell,
        r.slipped,
        r.biggestAchievement,
        r.biggestLesson,
      ]
        .map(escapeCsvCell)
        .join(','),
    );
    const csv = [headers.map(escapeCsvCell).join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `weekly-review-${period}-report-${today}.csv`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
            Print &amp; Downloads
          </h1>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Save a tidy PDF summary, download a spreadsheet, or print a copy for yourself.
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadPdf}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-zinc-950 text-xs font-semibold transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export PDF</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadMarkdown}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-800 whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Export Markdown</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-800 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-800 whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print</span>
          </button>
        </div>
      </div>

      <div className="no-print flex items-center gap-1 p-1 bg-zinc-100 dark:bg-[#121817] rounded-lg border border-zinc-200 dark:border-zinc-800 w-fit">
        {PERIODS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setPeriod(p.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              period === p.id
                ? 'bg-white dark:bg-slate-800 text-zinc-900 dark:text-zinc-100 shadow-xs'
                : 'text-zinc-600 dark:text-zinc-400'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#121817] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5">
          <div className="text-xs text-zinc-500">Reviews Completed</div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-zinc-900 dark:text-zinc-100">
            {periodReviews.filter((r) => r.status === 'completed').length}
          </div>
        </div>
        <div className="bg-white dark:bg-[#121817] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5">
          <div className="text-xs text-zinc-500">Avg Productivity</div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-zinc-900 dark:text-zinc-100">
            {avgProductivity}
          </div>
        </div>
        <div className="bg-white dark:bg-[#121817] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5">
          <div className="text-xs text-zinc-500">Goals Completed</div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-zinc-900 dark:text-zinc-100">
            {periodGoals.filter((g) => g.status === 'completed').length}
          </div>
        </div>
        <div className="bg-white dark:bg-[#121817] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5">
          <div className="text-xs text-zinc-500">Habit Completions</div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-zinc-900 dark:text-zinc-100">
            {periodHabitLogs.length}
          </div>
        </div>
      </section>

      <section className="bg-white dark:bg-[#121817] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 sm:p-6 space-y-4">
        <h2 className="font-display text-base font-semibold text-zinc-900 dark:text-zinc-100">
          Weekly Review Breakdown
        </h2>
        {periodReviews.length === 0 ? (
          <p className="py-8 text-center text-xs text-zinc-500">
            No weekly reviews saved within this period yet.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {periodReviews.map((r) => {
              const ins = insights.find((i) => i.weekStart === r.weekStart);
              return (
                <div key={r.id} className="py-4 space-y-2 text-xs leading-relaxed">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-display text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      Week of {formatWeekRange(r.weekStart, r.weekEnd)}
                    </span>
                    <span className="font-mono tabular-nums text-zinc-500">
                      {formatReviewStatus(r.status)} · Score {r.productivityScore}/100 · Rating {r.weeklyRating}/10
                    </span>
                  </div>
                  {r.wentWell && (
                    <p className="text-slate-700 dark:text-slate-300">
                      <span className="font-semibold text-zinc-900 dark:text-zinc-100">Went well: </span>
                      {r.wentWell}
                    </p>
                  )}
                  {r.slipped && (
                    <p className="text-slate-700 dark:text-slate-300">
                      <span className="font-semibold text-zinc-900 dark:text-zinc-100">Slipped: </span>
                      {r.slipped}
                    </p>
                  )}
                  {ins && (
                    <p className="text-zinc-600 dark:text-zinc-400">
                      <span className="font-semibold text-zinc-900 dark:text-zinc-100">AI Summary: </span>
                      {ins.weeklySummary}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
