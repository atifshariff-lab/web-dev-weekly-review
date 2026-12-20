import React, { useMemo, useState } from 'react';
import { CalendarDays, Download, FileText } from 'lucide-react';
import type { AiInsight, Goal, Habit, HabitLog, NavSection, UserProfile, WeeklyReview } from '../types';
import { addDays, formatReviewStatus, formatWeekRange, getMonthLabel } from '../lib/date';
import { downloadWeekMarkdown, downloadWeekPdf } from '../lib/export';
import { useToast } from '../contexts/ToastContext';

interface CalendarViewProps {
  profile: UserProfile;
  reviews: WeeklyReview[];
  goals: Goal[];
  habits: Habit[];
  habitLogs: HabitLog[];
  insights: AiInsight[];
  onOpenWeek: (weekStart: string) => void;
  onNavigate: (section: NavSection) => void;
}

export function CalendarView({
  profile,
  reviews,
  goals,
  habits,
  habitLogs,
  insights,
  onOpenWeek,
  onNavigate,
}: CalendarViewProps) {
  const { showToast } = useToast();
  const [mode, setMode] = useState<'weekly' | 'monthly'>('weekly');

  const groupedByMonth = useMemo(() => {
    const map = new Map<string, WeeklyReview[]>();
    for (const r of reviews) {
      const label = getMonthLabel(r.weekStart);
      const list = map.get(label) ?? [];
      list.push(r);
      map.set(label, list);
    }
    return Array.from(map.entries());
  }, [reviews]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
            Past Weeks
          </h1>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Browse your previous check-ins, notes, and AI summaries.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-zinc-100 dark:bg-[#121817] rounded-lg border border-zinc-200 dark:border-zinc-800 w-fit">
          <button
            type="button"
            onClick={() => setMode('weekly')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              mode === 'weekly'
                ? 'bg-white dark:bg-slate-800 text-zinc-900 dark:text-zinc-100 shadow-xs'
                : 'text-zinc-600 dark:text-zinc-400'
            }`}
          >
            Weekly View
          </button>
          <button
            type="button"
            onClick={() => setMode('monthly')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              mode === 'monthly'
                ? 'bg-white dark:bg-slate-800 text-zinc-900 dark:text-zinc-100 shadow-xs'
                : 'text-zinc-600 dark:text-zinc-400'
            }`}
          >
            Monthly View
          </button>
        </div>
      </div>

      {reviews.length === 0 ? (
        <section className="bg-white dark:bg-[#121817] border border-zinc-200 dark:border-zinc-800 rounded-xl p-10 text-center space-y-3">
          <CalendarDays className="w-8 h-8 text-slate-400 mx-auto" />
          <h2 className="font-display text-base font-semibold text-zinc-900 dark:text-zinc-100">
            No past check-ins yet
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Once you complete your first weekly check-in, your history will appear here.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('review')}
            className="inline-flex px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-zinc-950 text-xs font-semibold"
          >
            Fill Out This Week
          </button>
        </section>
      ) : mode === 'weekly' ? (
        <div className="space-y-4">
          {reviews.map((review) => {
            const insight = insights.find((i) => i.weekStart === review.weekStart);
            const weekGoals = goals.filter((g) => g.weekStart === review.weekStart && g.status !== 'carried_forward');
            const doneGoals = weekGoals.filter((g) => g.status === 'completed').length;
            return (
              <article
                key={review.id}
                className="bg-white dark:bg-[#121817] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 sm:p-6 space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-zinc-100 dark:border-zinc-800">
                  <div>
                    <h2 className="font-display text-base font-semibold text-zinc-900 dark:text-zinc-100">
                      Week of {formatWeekRange(review.weekStart, review.weekEnd)}
                    </h2>
                    <div className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                      {formatReviewStatus(review.status)}
                      <span aria-hidden="true" className="mx-1.5">·</span>
                      <span className="font-mono tabular-nums">Score {review.productivityScore}/100</span>
                      <span aria-hidden="true" className="mx-1.5">·</span>
                      <span className="font-mono tabular-nums">Rating {review.weeklyRating}/10</span>
                      <span aria-hidden="true" className="mx-1.5">·</span>
                      <span className="font-mono tabular-nums">Goals {doneGoals}/{weekGoals.length}</span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 self-start sm:self-center">
                    <button
                      type="button"
                      onClick={() => {
                        const nextWs = addDays(review.weekStart, 7);
                        downloadWeekPdf({
                          profile,
                          weekStart: review.weekStart,
                          weekEnd: review.weekEnd,
                          review,
                          weekGoals,
                          nextWeekGoals: goals.filter((g) => g.weekStart === nextWs && g.status !== 'carried_forward'),
                          habits,
                          habitLogs,
                          insight: insight ?? null,
                        });
                        showToast({ message: 'Weekly PDF downloaded.' });
                      }}
                      title="Export week as PDF"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium hover:bg-zinc-50 dark:hover:bg-zinc-800 whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const nextWs = addDays(review.weekStart, 7);
                        downloadWeekMarkdown({
                          profile,
                          weekStart: review.weekStart,
                          weekEnd: review.weekEnd,
                          review,
                          weekGoals,
                          nextWeekGoals: goals.filter((g) => g.weekStart === nextWs && g.status !== 'carried_forward'),
                          habits,
                          habitLogs,
                          insight: insight ?? null,
                        });
                        showToast({ message: 'Weekly Markdown downloaded.' });
                      }}
                      title="Export week as Markdown"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium hover:bg-zinc-50 dark:hover:bg-zinc-800 whitespace-nowrap"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>.md</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenWeek(review.weekStart)}
                      className="px-3.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium hover:bg-zinc-50 dark:hover:bg-zinc-800 whitespace-nowrap"
                    >
                      Open Week
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs leading-relaxed">
                  {review.wentWell && (
                    <div>
                      <div className="font-semibold text-zinc-900 dark:text-zinc-100 mb-1">What went well</div>
                      <p className="text-zinc-600 dark:text-zinc-400">{review.wentWell}</p>
                    </div>
                  )}
                  {review.slipped && (
                    <div>
                      <div className="font-semibold text-zinc-900 dark:text-zinc-100 mb-1">What got in the way</div>
                      <p className="text-zinc-600 dark:text-zinc-400">{review.slipped}</p>
                    </div>
                  )}
                </div>

                {insight && (
                  <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 text-xs text-zinc-600 dark:text-zinc-400">
                    <span className="font-semibold text-zinc-900 dark:text-zinc-100">AI Summary: </span>
                    {insight.weeklySummary}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      ) : (
        <div className="space-y-6">
          {groupedByMonth.map(([monthLabel, monthReviews]) => {
            const avgScore = Math.round(
              monthReviews.reduce((s, r) => s + r.productivityScore, 0) / monthReviews.length,
            );
            return (
              <section
                key={monthLabel}
                className="bg-white dark:bg-[#121817] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 sm:p-6 space-y-4"
              >
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-zinc-100 dark:border-zinc-800">
                  <h2 className="font-display text-base font-semibold text-zinc-900 dark:text-zinc-100">
                    {monthLabel}
                  </h2>
                  <div className="text-xs text-zinc-500 font-mono tabular-nums">
                    {monthReviews.length} week(s) · Avg {avgScore}/100
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {monthReviews.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => onOpenWeek(r.weekStart)}
                      className="p-4 rounded-lg border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-slate-800/60 text-left transition-colors"
                    >
                      <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                        {formatWeekRange(r.weekStart, r.weekEnd)}
                      </div>
                      <div className="mt-1 text-xs text-zinc-500 font-mono tabular-nums">
                        {formatReviewStatus(r.status)} · {r.productivityScore}/100
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
