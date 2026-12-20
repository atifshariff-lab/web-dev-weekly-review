import React, { useMemo, useState } from 'react';
import { ArrowRight, Check, Flame, Trophy } from 'lucide-react';
import type { Habit, HabitLog, NavSection } from '../types';
import {
  addDays,
  calculateHabitStreak,
  calculateHabitWeeklyStreak,
  calculateLongestHabitStreak,
  calculateOverallStreaks,
  formatShortDate,
  formatWeekRange,
  getWeekStartForDate,
} from '../lib/date';
import { setHabitLog } from '../lib/storage';
import { useToast } from '../contexts/ToastContext';

type HeatmapRange = 12 | 26 | 52;

const RANGE_OPTIONS: Array<{ weeks: HeatmapRange; label: string }> = [
  { weeks: 12, label: '12 weeks' },
  { weeks: 26, label: '26 weeks' },
  { weeks: 52, label: '1 year' },
];

const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

interface HabitHeatmapProps {
  habits: Habit[];
  habitLogs: HabitLog[];
  today: string;
  onRefresh?: () => void;
  onNavigate?: (section: NavSection) => void;
}

interface DayCell {
  date: string;
  count: number;
  total: number;
  ratio: number;
  level: 0 | 1 | 2 | 3 | 4;
  isFuture: boolean;
  isToday: boolean;
  completedHabitIds: Set<string>;
}

interface WeekColumn {
  weekStart: string;
  days: DayCell[];
  completedCount: number;
  possibleCount: number;
  monthLabel: string | null;
}

function getLevelColor(level: 0 | 1 | 2 | 3 | 4, isFuture: boolean): string {
  if (isFuture) {
    return 'bg-zinc-50 dark:bg-zinc-900/40 border border-dashed border-zinc-200/70 dark:border-zinc-800/70';
  }
  switch (level) {
    case 4:
      return 'bg-teal-700 dark:bg-teal-400 border border-teal-800/20 dark:border-teal-300/30';
    case 3:
      return 'bg-teal-500 dark:bg-teal-500/85 border border-teal-600/20 dark:border-teal-400/20';
    case 2:
      return 'bg-teal-300 dark:bg-teal-700/90 border border-teal-400/25 dark:border-teal-600/30';
    case 1:
      return 'bg-teal-100 dark:bg-teal-900/90 border border-teal-200/80 dark:border-teal-800/80';
    default:
      return 'bg-zinc-100 dark:bg-zinc-800/70 border border-zinc-200/60 dark:border-zinc-700/50';
  }
}

export function HabitHeatmap({
  habits,
  habitLogs,
  today,
  onRefresh,
  onNavigate,
}: HabitHeatmapProps) {
  const { showToast } = useToast();
  const [rangeWeeks, setRangeWeeks] = useState<HeatmapRange>(26);
  const [selectedHabitId, setSelectedHabitId] = useState<string>('all');
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [hoveredCell, setHoveredCell] = useState<DayCell | null>(null);
  const [hoveredWeek, setHoveredWeek] = useState<WeekColumn | null>(null);
  const [popKey, setPopKey] = useState('');

  const activeHabits = useMemo(() => habits.filter((h) => !h.archived), [habits]);

  const effectiveHabitId =
    selectedHabitId !== 'all' && !activeHabits.some((h) => h.id === selectedHabitId)
      ? 'all'
      : selectedHabitId;

  const filteredHabits = useMemo(
    () =>
      effectiveHabitId === 'all'
        ? activeHabits
        : activeHabits.filter((h) => h.id === effectiveHabitId),
    [activeHabits, effectiveHabitId],
  );

  // Build fast lookup: date -> set of completed habit IDs among activeHabits
  const completedByDate = useMemo(() => {
    const activeIds = new Set(activeHabits.map((h) => h.id));
    const map = new Map<string, Set<string>>();
    for (const log of habitLogs) {
      if (!log.completed || !activeIds.has(log.habitId)) continue;
      let set = map.get(log.date);
      if (!set) {
        set = new Set<string>();
        map.set(log.date, set);
      }
      set.add(log.habitId);
    }
    return map;
  }, [activeHabits, habitLogs]);

  const currentWeekStart = useMemo(() => getWeekStartForDate(today), [today]);

  const weeks = useMemo<WeekColumn[]>(() => {
    const result: WeekColumn[] = [];
    const total = Math.max(1, filteredHabits.length);
    const filteredIds = new Set(filteredHabits.map((h) => h.id));
    let lastLabeledMonth = -1;

    for (let w = rangeWeeks - 1; w >= 0; w -= 1) {
      const ws = addDays(currentWeekStart, -w * 7);
      const days: DayCell[] = [];
      let completedCount = 0;
      let possibleCount = 0;

      for (let d = 0; d < 7; d += 1) {
        const date = addDays(ws, d);
        const isFuture = date > today;
        const rawSet = completedByDate.get(date);
        const matched = new Set<string>();
        if (rawSet) {
          for (const id of rawSet) {
            if (filteredIds.has(id)) matched.add(id);
          }
        }
        const count = matched.size;
        const ratio = isFuture ? 0 : count / total;
        let level: 0 | 1 | 2 | 3 | 4 = 0;
        if (!isFuture && count > 0) {
          if (filteredHabits.length === 1) {
            level = 4;
          } else if (ratio >= 1) {
            level = 4;
          } else if (ratio >= 0.7) {
            level = 3;
          } else if (ratio >= 0.4) {
            level = 2;
          } else {
            level = 1;
          }
        }

        if (!isFuture) {
          completedCount += count;
          possibleCount += total;
        }

        days.push({
          date,
          count,
          total,
          ratio,
          level,
          isFuture,
          isToday: date === today,
          completedHabitIds: matched,
        });
      }

      // Label the column where the 1st of a month falls, or the very first column
      const firstOfMonth = days.find((d) => d.date.slice(8, 10) === '01');
      let monthLabel: string | null = null;
      if (firstOfMonth) {
        const mIdx = Number(firstOfMonth.date.slice(5, 7)) - 1;
        if (mIdx !== lastLabeledMonth) {
          monthLabel = MONTH_NAMES[mIdx] ?? null;
          lastLabeledMonth = mIdx;
        }
      } else if (w === rangeWeeks - 1) {
        const mIdx = Number(ws.slice(5, 7)) - 1;
        monthLabel = MONTH_NAMES[mIdx] ?? null;
        lastLabeledMonth = mIdx;
      }

      result.push({
        weekStart: ws,
        days,
        completedCount,
        possibleCount,
        monthLabel,
      });
    }
    return result;
  }, [rangeWeeks, currentWeekStart, today, completedByDate, filteredHabits]);

  const rangeStats = useMemo(() => {
    let totalCompleted = 0;
    let totalPossible = 0;
    let activeDays = 0;
    let perfectDays = 0;

    for (const wk of weeks) {
      for (const day of wk.days) {
        if (day.isFuture) continue;
        totalCompleted += day.count;
        totalPossible += day.total;
        if (day.count > 0) activeDays += 1;
        if (day.total > 0 && day.count >= day.total) perfectDays += 1;
      }
    }

    const rate = totalPossible > 0 ? Math.round((totalCompleted / totalPossible) * 100) : 0;
    return { totalCompleted, totalPossible, activeDays, perfectDays, rate };
  }, [weeks]);

  const streakSummary = useMemo(() => {
    if (effectiveHabitId === 'all') {
      const overall = calculateOverallStreaks(activeHabits, habitLogs, today);
      return {
        current: overall.currentDailyStreak,
        longest: overall.longestDailyStreak,
        perfect: overall.currentPerfectStreak,
        weeklyTargetStreak: overall.currentWeeklyStreak,
        currentLabel: 'Current Streak',
        longestLabel: 'Longest Streak',
      };
    }
    const habit = activeHabits.find((h) => h.id === effectiveHabitId);
    if (!habit) {
      return {
        current: 0,
        longest: 0,
        perfect: 0,
        weeklyTargetStreak: 0,
        currentLabel: 'Current Streak',
        longestLabel: 'Longest Streak',
      };
    }
    return {
      current: calculateHabitStreak(habit.id, habitLogs, today),
      longest: calculateLongestHabitStreak(habit.id, habitLogs),
      perfect: calculateHabitStreak(habit.id, habitLogs, today),
      weeklyTargetStreak: calculateHabitWeeklyStreak(habit, habitLogs, today),
      currentLabel: 'Current Streak',
      longestLabel: 'Longest Streak',
    };
  }, [effectiveHabitId, activeHabits, habitLogs, today]);

  const perHabitStreaks = useMemo(() => {
    const startCutoff = addDays(currentWeekStart, -(rangeWeeks - 1) * 7);
    return activeHabits
      .map((habit) => {
        const current = calculateHabitStreak(habit.id, habitLogs, today);
        const longest = calculateLongestHabitStreak(habit.id, habitLogs);
        const weeklyStreak = calculateHabitWeeklyStreak(habit, habitLogs, today);
        const weekDone = Array.from({ length: 7 }, (_, i) => addDays(currentWeekStart, i)).filter(
          (d) => completedByDate.get(d)?.has(habit.id),
        ).length;
        const rangeDone = habitLogs.filter(
          (l) =>
            l.habitId === habit.id &&
            l.completed &&
            l.date >= startCutoff &&
            l.date <= today,
        ).length;
        const expectedInRange = Math.max(1, Math.round((rangeWeeks * habit.targetDaysPerWeek)));
        const consistencyPct = Math.min(100, Math.round((rangeDone / expectedInRange) * 100));

        return {
          habit,
          current,
          longest,
          weeklyStreak,
          weekDone,
          rangeDone,
          consistencyPct,
        };
      })
      .sort((a, b) => b.current - a.current || b.longest - a.longest || b.consistencyPct - a.consistencyPct);
  }, [activeHabits, habitLogs, today, currentWeekStart, rangeWeeks, completedByDate]);

  const handleToggleDateHabit = (habitId: string, dateStr: string) => {
    if (!onRefresh) return;
    try {
      const done = completedByDate.get(dateStr)?.has(habitId) ?? false;
      setHabitLog(habitId, dateStr, !done);
      setPopKey(`${habitId}_${dateStr}_${Date.now()}`);
      onRefresh();
    } catch {
      showToast({ message: 'Could not update habit log.', tone: 'error' });
    }
  };

  const selectedDayInfo = useMemo(() => {
    if (!selectedDate) return null;
    for (const wk of weeks) {
      const match = wk.days.find((d) => d.date === selectedDate);
      if (match) return { day: match, week: wk };
    }
    return null;
  }, [selectedDate, weeks]);

  const activeHoverText = useMemo(() => {
    if (hoveredCell && !hoveredCell.isFuture) {
      const pct = Math.round(hoveredCell.ratio * 100);
      return `${formatShortDate(hoveredCell.date)} · ${hoveredCell.count} / ${hoveredCell.total} ${
        hoveredCell.total === 1 ? 'habit' : 'habits'
      } (${pct}%)`;
    }
    if (hoveredWeek) {
      const pct =
        hoveredWeek.possibleCount > 0
          ? Math.round((hoveredWeek.completedCount / hoveredWeek.possibleCount) * 100)
          : 0;
      return `Week of ${formatWeekRange(hoveredWeek.weekStart)} · ${hoveredWeek.completedCount} / ${
        hoveredWeek.possibleCount
      } logged (${pct}%)`;
    }
    return null;
  }, [hoveredCell, hoveredWeek]);

  if (activeHabits.length === 0) {
    return (
      <section className="bg-white dark:bg-[#121817] border border-zinc-200 dark:border-zinc-800 rounded-xl p-6 sm:p-8 text-center space-y-3">
        <h2 className="font-display text-base font-semibold text-zinc-900 dark:text-zinc-100">
          Habit Completion Heatmap
        </h2>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
          Add your daily habits to unlock the GitHub-style weekly completion heatmap and live streak tracking.
        </p>
        {onNavigate && (
          <button
            type="button"
            onClick={() => onNavigate('habits')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-zinc-950 text-xs font-semibold transition-colors whitespace-nowrap"
          >
            <span>Add First Habit</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}
      </section>
    );
  }

  const cellSizeClass =
    rangeWeeks === 52
      ? 'w-3 h-3 rounded-[3px]'
      : rangeWeeks === 26
      ? 'w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-[3px]'
      : 'w-4 h-4 sm:w-5 sm:h-5 rounded-[4px]';

  const colWidthClass =
    rangeWeeks === 52 ? 'w-3' : rangeWeeks === 26 ? 'w-3.5 sm:w-4' : 'w-4 sm:w-5';

  return (
    <section className="bg-white dark:bg-[#121817] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 sm:p-6 space-y-6">
      {/* Header row with title, habit filter, and timeframe switch */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-base sm:text-lg font-semibold text-zinc-900 dark:text-zinc-100">
            Habit Completion Heatmap
          </h2>
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
            <span className="font-mono tabular-nums text-zinc-900 dark:text-zinc-100 font-medium">
              {rangeStats.totalCompleted}
            </span>{' '}
            completions across{' '}
            <span className="font-mono tabular-nums text-zinc-900 dark:text-zinc-100 font-medium">
              {rangeStats.activeDays}
            </span>{' '}
            active days
            <span aria-hidden="true" className="mx-1.5">·</span>
            <span className="font-mono tabular-nums">{rangeStats.rate}%</span> consistency
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter heatmap by habit"
            value={effectiveHabitId}
            onChange={(e) => {
              setSelectedHabitId(e.target.value);
              setHoveredCell(null);
            }}
            className="min-h-[34px] px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-xs font-medium text-zinc-800 dark:text-zinc-200 focus:outline-none focus:ring-2 focus:ring-teal-600 max-w-[200px] truncate"
          >
            <option value="all">All habits ({activeHabits.length})</option>
            {activeHabits.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-0.5 p-1 bg-zinc-100 dark:bg-[#0d1211] rounded-lg border border-zinc-200 dark:border-zinc-800">
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.weeks}
                type="button"
                onClick={() => setRangeWeeks(opt.weeks)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  rangeWeeks === opt.weeks
                    ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Streak KPI strip (flat hairline-separated layout, no nested cards) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-y-4 gap-x-6 py-4 border-y border-zinc-100 dark:border-zinc-800/80">
        <div>
          <div className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
            <Flame className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>{streakSummary.currentLabel}</span>
          </div>
          <div className="mt-1 font-mono tabular-nums text-2xl font-bold text-zinc-900 dark:text-zinc-100">
            {streakSummary.current}
            <span className="ml-1 text-xs font-normal text-zinc-500 dark:text-zinc-400">
              {streakSummary.current === 1 ? 'day' : 'days'}
            </span>
          </div>
        </div>

        <div>
          <div className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
            <Trophy className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0" />
            <span>{streakSummary.longestLabel}</span>
          </div>
          <div className="mt-1 font-mono tabular-nums text-2xl font-bold text-zinc-900 dark:text-zinc-100">
            {streakSummary.longest}
            <span className="ml-1 text-xs font-normal text-zinc-500 dark:text-zinc-400">
              {streakSummary.longest === 1 ? 'day' : 'days'}
            </span>
          </div>
        </div>

        <div>
          <div className="text-xs text-zinc-500 dark:text-zinc-400">Weekly Target Streak</div>
          <div className="mt-1 font-mono tabular-nums text-2xl font-bold text-zinc-900 dark:text-zinc-100">
            {streakSummary.weeklyTargetStreak}
            <span className="ml-1 text-xs font-normal text-zinc-500 dark:text-zinc-400">
              {streakSummary.weeklyTargetStreak === 1 ? 'week' : 'weeks'}
            </span>
          </div>
        </div>

        <div>
          <div className="text-xs text-zinc-500 dark:text-zinc-400">
            {effectiveHabitId === 'all' ? 'Perfect Days (100%)' : 'Completed in Range'}
          </div>
          <div className="mt-1 font-mono tabular-nums text-2xl font-bold text-zinc-900 dark:text-zinc-100">
            {effectiveHabitId === 'all' ? rangeStats.perfectDays : rangeStats.totalCompleted}
            <span className="ml-1 text-xs font-normal text-zinc-500 dark:text-zinc-400">
              {effectiveHabitId === 'all'
                ? rangeStats.perfectDays === 1
                  ? 'day'
                  : 'days'
                : 'logged'}
            </span>
          </div>
        </div>
      </div>

      {/* GitHub-style Contribution Grid (columns = weeks, rows = Mon–Sun) */}
      <div className="space-y-2">
        <div className="overflow-x-auto pb-2">
          <div className="inline-flex flex-col gap-1 min-w-max">
            {/* Month labels row */}
            <div className="flex items-end gap-[3px] pl-9">
              {weeks.map((wk) => (
                <div
                  key={`m_${wk.weekStart}`}
                  className={`${colWidthClass} shrink-0 text-[11px] leading-none text-zinc-500 dark:text-zinc-400 whitespace-nowrap overflow-visible`}
                >
                  {wk.monthLabel ?? ''}
                </div>
              ))}
            </div>

            {/* Day rows matrix */}
            <div className="flex items-start gap-2">
              {/* Weekday labels column */}
              <div className="flex flex-col gap-[3px] w-7 shrink-0 text-[10px] leading-none text-zinc-400 dark:text-zinc-500 select-none">
                {WEEKDAY_LABELS.map((label, rowIdx) => (
                  <div
                    key={label}
                    className={`${
                      rangeWeeks === 52
                        ? 'h-3'
                        : rangeWeeks === 26
                        ? 'h-3.5 sm:h-4'
                        : 'h-4 sm:h-5'
                    } flex items-center`}
                  >
                    {rowIdx % 2 === 0 ? label : ''}
                  </div>
                ))}
              </div>

              {/* Week columns */}
              <div
                className="flex items-start gap-[3px]"
                onMouseLeave={() => {
                  setHoveredCell(null);
                  setHoveredWeek(null);
                }}
              >
                {weeks.map((wk) => (
                  <div
                    key={wk.weekStart}
                    className="flex flex-col gap-[3px]"
                    onMouseEnter={() => setHoveredWeek(wk)}
                  >
                    {wk.days.map((day) => {
                      const isSelected = selectedDate === day.date;
                      return (
                        <button
                          key={day.date}
                          type="button"
                          disabled={day.isFuture}
                          onMouseEnter={() => setHoveredCell(day)}
                          onFocus={() => setHoveredCell(day)}
                          onClick={() => setSelectedDate(isSelected ? null : day.date)}
                          aria-label={
                            day.isFuture
                              ? `${formatShortDate(day.date)}: upcoming`
                              : `${formatShortDate(day.date)}: ${day.count} of ${day.total} habits completed`
                          }
                          aria-pressed={isSelected}
                          title={
                            day.isFuture
                              ? `${day.date} (upcoming)`
                              : `${day.date}: ${day.count}/${day.total} habits`
                          }
                          className={`${cellSizeClass} shrink-0 transition-transform duration-150 ${getLevelColor(
                            day.level,
                            day.isFuture,
                          )} ${
                            day.isFuture
                              ? 'cursor-default'
                              : 'hover:scale-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500'
                          } ${
                            isSelected
                              ? 'ring-2 ring-zinc-900 dark:ring-white scale-110'
                              : day.isToday
                              ? 'ring-1 ring-teal-700/70 dark:ring-teal-300/70'
                              : ''
                          }`}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Dynamic hover readout & GitHub legend */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
          <div className="min-h-[18px] font-mono tabular-nums truncate">
            {activeHoverText ?? 'Hover any square or click a day to inspect and update habits.'}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span>Less</span>
            {([0, 1, 2, 3, 4] as const).map((lvl) => (
              <span
                key={lvl}
                aria-hidden="true"
                className={`w-3 h-3 rounded-[3px] inline-block ${getLevelColor(lvl, false)}`}
              />
            ))}
            <span>More</span>
          </div>
        </div>
      </div>

      {/* Inline selected-day habit editor */}
      {selectedDayInfo && (
        <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800/80 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs">
              <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                {formatShortDate(selectedDayInfo.day.date)}
              </span>
              <span aria-hidden="true" className="mx-1.5 text-zinc-400">·</span>
              <span className="font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                {selectedDayInfo.day.count}/{selectedDayInfo.day.total} completed
              </span>
              <span aria-hidden="true" className="mx-1.5 text-zinc-400">·</span>
              <span className="text-zinc-500 dark:text-zinc-400">
                Week of {formatWeekRange(selectedDayInfo.week.weekStart)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSelectedDate(null)}
              className="text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 whitespace-nowrap"
            >
              Close
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {activeHabits.map((h) => {
              const done = completedByDate.get(selectedDayInfo.day.date)?.has(h.id) ?? false;
              const isPopped = popKey.startsWith(`${h.id}_${selectedDayInfo.day.date}_`);
              return (
                <button
                  key={h.id}
                  type="button"
                  disabled={!onRefresh}
                  onClick={() => handleToggleDateHabit(h.id, selectedDayInfo.day.date)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-all active:scale-[0.97] ${
                    isPopped ? 'animate-check-pop' : ''
                  } ${
                    done
                      ? 'bg-teal-700 dark:bg-teal-400 border-teal-700 dark:border-teal-400 text-white dark:text-zinc-950'
                      : 'bg-zinc-50 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:border-teal-600'
                  }`}
                >
                  {done && <Check className="w-3.5 h-3.5" />}
                  <span>{h.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Per-habit streak leaderboard table */}
      <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800/80 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Habit Streaks
          </h3>
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('habits')}
              className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap"
            >
              Manage habits
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[540px] text-left border-collapse">
            <thead>
              <tr className="border-b border-zinc-200/80 dark:border-zinc-800 text-xs text-zinc-500 dark:text-zinc-400">
                <th className="py-2 pr-4 font-medium">Habit</th>
                <th className="py-2 px-3 font-medium text-right">Current</th>
                <th className="py-2 px-3 font-medium text-right">Longest</th>
                <th className="py-2 px-3 font-medium text-right">Target Streak</th>
                <th className="py-2 px-3 font-medium text-right">This Week</th>
                <th className="py-2 pl-3 font-medium w-40">Consistency</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
              {perHabitStreaks.map((row) => {
                const isSelectedHabit = effectiveHabitId === row.habit.id;
                return (
                  <tr
                    key={row.habit.id}
                    onClick={() =>
                      setSelectedHabitId(isSelectedHabit ? 'all' : row.habit.id)
                    }
                    className={`cursor-pointer transition-colors ${
                      isSelectedHabit
                        ? 'bg-teal-50/70 dark:bg-teal-950/30'
                        : 'hover:bg-zinc-50/80 dark:hover:bg-zinc-900/40'
                    }`}
                  >
                    <td className="py-2.5 pr-4">
                      <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                        {row.habit.name}
                      </div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        {row.habit.category} · {row.habit.targetDaysPerWeek}d/wk target
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs">
                      <span
                        className={`inline-flex items-center justify-end gap-1 font-semibold ${
                          row.current > 0
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-zinc-400 dark:text-zinc-500'
                        }`}
                      >
                        {row.current > 0 && <Flame className="w-3 h-3" />}
                        {row.current}d
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-zinc-700 dark:text-zinc-300">
                      {row.longest}d
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-zinc-700 dark:text-zinc-300">
                      {row.weeklyStreak}w
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-zinc-700 dark:text-zinc-300">
                      {row.weekDone}/{row.habit.targetDaysPerWeek}
                    </td>
                    <td className="py-2.5 pl-3">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-1.5 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-teal-600 dark:bg-teal-400"
                            style={{ width: `${row.consistencyPct}%` }}
                          />
                        </div>
                        <span className="w-9 text-right font-mono tabular-nums text-[11px] text-zinc-600 dark:text-zinc-400">
                          {row.consistencyPct}%
                        </span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
