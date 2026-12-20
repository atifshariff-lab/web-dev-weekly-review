import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Award } from 'lucide-react';
import type { AchievementBadge, Goal, Habit, HabitLog, NavSection, UserProfile, WeeklyReview } from '../types';
import { addDays, formatShortDate, getMonthLabel, getTodayInTimezone } from '../lib/date';
import { useTheme } from '../contexts/ThemeContext';
import { HabitHeatmap } from './HabitHeatmap';

type Timeframe = '7d' | '1m' | '3m' | '1y';

const TIMEFRAMES: Array<{ id: Timeframe; label: string; days: number }> = [
  { id: '7d', label: 'Last 7 days', days: 7 },
  { id: '1m', label: 'Last month', days: 30 },
  { id: '3m', label: 'Last 3 months', days: 90 },
  { id: '1y', label: 'Last year', days: 365 },
];

interface AnalyticsViewProps {
  profile: UserProfile;
  reviews: WeeklyReview[];
  goals: Goal[];
  habits: Habit[];
  habitLogs: HabitLog[];
  badges: AchievementBadge[];
  onRefresh?: () => void;
  onNavigate?: (section: NavSection) => void;
}

export function AnalyticsView({
  profile,
  reviews,
  goals,
  habits,
  habitLogs,
  badges,
  onRefresh,
  onNavigate,
}: AnalyticsViewProps) {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';
  const [timeframe, setTimeframe] = useState<Timeframe>('3m');

  const tz = profile.timezone || 'UTC';
  const today = getTodayInTimezone(new Date(), tz);
  const daysBack = TIMEFRAMES.find((t) => t.id === timeframe)?.days ?? 90;
  const cutoff = addDays(today, -daysBack);

  const rangeReviews = useMemo(
    () =>
      reviews
        .filter((r) => r.status === 'completed' && r.weekStart >= cutoff)
        .sort((a, b) => a.weekStart.localeCompare(b.weekStart)),
    [reviews, cutoff],
  );

  const rangeGoals = useMemo(
    () => goals.filter((g) => g.weekStart >= cutoff && g.status !== 'carried_forward'),
    [goals, cutoff],
  );

  const activeHabits = useMemo(() => habits.filter((h) => !h.archived), [habits]);

  const avgScore = useMemo(() => {
    if (rangeReviews.length === 0) return 0;
    return Math.round(rangeReviews.reduce((s, r) => s + r.productivityScore, 0) / rangeReviews.length);
  }, [rangeReviews]);

  const goalRate = useMemo(() => {
    if (rangeGoals.length === 0) return 0;
    return Math.round((rangeGoals.filter((g) => g.status === 'completed').length / rangeGoals.length) * 100);
  }, [rangeGoals]);

  const reviewRate = useMemo(() => {
    const expectedWeeks = Math.max(1, Math.round(daysBack / 7));
    return Math.min(100, Math.round((rangeReviews.length / expectedWeeks) * 100));
  }, [rangeReviews, daysBack]);

  const latestRating = rangeReviews.length > 0 ? rangeReviews[rangeReviews.length - 1].weeklyRating : 0;

  const trendData = useMemo(
    () =>
      rangeReviews.map((r) => ({
        week: formatShortDate(r.weekStart),
        score: r.productivityScore,
        rating: r.weeklyRating,
        energy: r.energyLevel,
      })),
    [rangeReviews],
  );

  const goalsByMonth = useMemo(() => {
    const map = new Map<string, { month: string; completed: number; unfinished: number }>();
    for (const g of rangeGoals) {
      const m = getMonthLabel(g.weekStart);
      const entry = map.get(m) ?? { month: m, completed: 0, unfinished: 0 };
      if (g.status === 'completed') entry.completed += 1;
      else entry.unfinished += 1;
      map.set(m, entry);
    }
    return Array.from(map.values());
  }, [rangeGoals]);

  const habitCounts = useMemo(() => {
    return activeHabits.map((h) => ({
      name: h.name.length > 18 ? `${h.name.slice(0, 17)}…` : h.name,
      count: habitLogs.filter((l) => l.habitId === h.id && l.completed && l.date >= cutoff).length,
    }));
  }, [activeHabits, habitLogs, cutoff]);

  const axisColor = isDark ? '#94a3b8' : '#64748b';
  const gridColor = isDark ? '#1e293b' : '#e2e8f0';
  const tooltipStyle = {
    backgroundColor: isDark ? '#0f172a' : '#ffffff',
    borderColor: isDark ? '#1e293b' : '#e2e8f0',
    borderRadius: '8px',
    fontSize: '12px',
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
            Progress Charts
          </h1>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            See how your weeks, goals, and habits are trending over time.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-zinc-100 dark:bg-[#121817] rounded-lg border border-zinc-200 dark:border-zinc-800 w-fit">
          {TIMEFRAMES.map((tf) => (
            <button
              key={tf.id}
              type="button"
              onClick={() => setTimeframe(tf.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                timeframe === tf.id
                  ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              {tf.label}
            </button>
          ))}
        </div>
      </div>

      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#121817] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5">
          <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Avg Productivity Score</div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-zinc-900 dark:text-zinc-100">
            {avgScore} <span className="text-xs font-normal text-zinc-500">/ 100</span>
          </div>
        </div>
        <div className="bg-white dark:bg-[#121817] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5">
          <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Goal Completion Rate</div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-zinc-900 dark:text-zinc-100">
            {goalRate}%
          </div>
        </div>
        <div className="bg-white dark:bg-[#121817] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5">
          <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Review Completion Rate</div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-zinc-900 dark:text-zinc-100">
            {reviewRate}%
          </div>
        </div>
        <div className="bg-white dark:bg-[#121817] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5">
          <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Latest Weekly Rating</div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-zinc-900 dark:text-zinc-100">
            {latestRating} <span className="text-xs font-normal text-zinc-500">/ 10</span>
          </div>
        </div>
      </section>

      <HabitHeatmap
        habits={habits}
        habitLogs={habitLogs}
        today={today}
        onRefresh={onRefresh}
        onNavigate={onNavigate}
      />

      {rangeReviews.length === 0 && rangeGoals.length === 0 ? (
        <section className="bg-white dark:bg-[#121817] border border-zinc-200 dark:border-zinc-800 rounded-xl p-10 text-center text-xs text-zinc-500 dark:text-zinc-400">
          No saved reviews or goals found in this timeframe yet. Complete a weekly review to see live analytics charts.
        </section>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="bg-white dark:bg-[#121817] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 sm:p-6">
            <h2 className="font-display text-base font-semibold text-zinc-900 dark:text-zinc-100 mb-4">
              Weekly Productivity Trend
            </h2>
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trendData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                  <XAxis dataKey="week" tick={{ fontSize: 11, fill: axisColor }} axisLine={false} tickLine={false} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: axisColor }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Line type="monotone" dataKey="score" name="Score" stroke="#0f766e" strokeWidth={2} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="bg-white dark:bg-[#121817] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 sm:p-6">
            <h2 className="font-display text-base font-semibold text-zinc-900 dark:text-zinc-100 mb-4">
              Weekly Rating vs Energy Level
            </h2>
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trendData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                  <XAxis dataKey="week" tick={{ fontSize: 11, fill: axisColor }} axisLine={false} tickLine={false} />
                  <YAxis domain={[1, 10]} tick={{ fontSize: 11, fill: axisColor }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Line type="monotone" dataKey="rating" name="Rating" stroke="#0f766e" strokeWidth={2} />
                  <Line type="monotone" dataKey="energy" name="Energy" stroke="#16a34a" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="bg-white dark:bg-[#121817] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 sm:p-6">
            <h2 className="font-display text-base font-semibold text-zinc-900 dark:text-zinc-100 mb-4">
              Completed vs Unfinished Goals by Month
            </h2>
            {goalsByMonth.length === 0 ? (
              <p className="py-16 text-center text-xs text-zinc-500">Add goals to compare completion by month.</p>
            ) : (
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={goalsByMonth} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                    <XAxis dataKey="month" tick={{ fontSize: 11, fill: axisColor }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: axisColor }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar dataKey="completed" name="Completed" fill="#16a34a" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="unfinished" name="Unfinished" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>

          <section className="bg-white dark:bg-[#121817] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 sm:p-6">
            <h2 className="font-display text-base font-semibold text-zinc-900 dark:text-zinc-100 mb-4">
              Habit Completions in Range
            </h2>
            {habitCounts.length === 0 ? (
              <p className="py-16 text-center text-xs text-zinc-500">Add habits to visualize completion counts here.</p>
            ) : (
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={habitCounts} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: axisColor }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: axisColor }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Bar dataKey="count" name="Days Logged" fill="#0f766e" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>
        </div>
      )}

      <section className="bg-white dark:bg-[#121817] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 sm:p-6 space-y-2">
        <h2 className="font-display text-base font-semibold text-zinc-900 dark:text-zinc-100">
          How are these numbers calculated?
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed pt-1">
          <div>
            <span className="font-semibold text-zinc-900 dark:text-zinc-100">Weekly Score (0–100): </span>
            40% your self-rating, 35% completed weekly goals, and 25% logged daily habits vs target.
          </div>
          <div>
            <span className="font-semibold text-zinc-900 dark:text-zinc-100">Goals Done %: </span>
            Percentage of active goals (excluding carried-forward goals) marked completed in the selected range.
          </div>
          <div>
            <span className="font-semibold text-zinc-900 dark:text-zinc-100">Check-Ins Done %: </span>
            Completed Sunday reviews divided by total weeks in the selected range.
          </div>
        </div>
      </section>

      <section className="bg-white dark:bg-[#121817] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="font-display text-base font-semibold text-zinc-900 dark:text-zinc-100">
            Personal Growth Milestones
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Milestones unlock automatically as you log reviews, complete goals, and build habit streaks.
          </p>
        </div>

        {badges.length === 0 ? (
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Complete your first weekly check-in to unlock your first milestone.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {badges.map((badge) => (
              <div
                key={badge.id}
                className="p-4 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0d1211] flex items-start gap-3"
              >
                <Award className="w-5 h-5 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">{badge.title}</div>
                  <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">{badge.description}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
