import type { Goal, GoalStatus, Habit, HabitLog, MoodValue, ReviewStatus } from '../types';

export function isValidDateStr(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

export function getTodayInTimezone(date: Date = new Date(), timezone = 'UTC'): string {
  let safeTz = timezone || 'UTC';
  try {
    Intl.DateTimeFormat(undefined, { timeZone: safeTz });
  } catch {
    safeTz = 'UTC';
  }
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

export function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

export function getWeekBounds(date: Date = new Date(), timezone = 'UTC'): {
  weekStart: string;
  weekEnd: string;
  prevWeekStart: string;
  nextWeekStart: string;
  today: string;
} {
  const today = getTodayInTimezone(date, timezone);
  const [y, m, d] = today.split('-').map(Number);
  const utcDay = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const diffToMonday = utcDay === 0 ? -6 : 1 - utcDay;
  const weekStart = addDays(today, diffToMonday);
  const weekEnd = addDays(weekStart, 6);
  return {
    weekStart,
    weekEnd,
    prevWeekStart: addDays(weekStart, -7),
    nextWeekStart: addDays(weekStart, 7),
    today,
  };
}

export function formatShortDate(dateStr: string): string {
  if (!isValidDateStr(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}

export function formatWeekRange(weekStart: string, weekEnd?: string): string {
  const end = weekEnd && isValidDateStr(weekEnd) ? weekEnd : addDays(weekStart, 6);
  const startLabel = formatShortDate(weekStart);
  const endLabel = formatShortDate(end);
  const startYear = weekStart.slice(0, 4);
  const endYear = end.slice(0, 4);
  if (startYear !== endYear) {
    return `${startLabel}, ${startYear} – ${endLabel}, ${endYear}`;
  }
  return `${startLabel} – ${endLabel}`;
}

export function formatWeekdayShort(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' }).format(dt);
}

export function getMonthLabel(dateStr: string): string {
  const [y, m] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, 1));
  return new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(dt);
}

export function computeProductivityScore(params: {
  weeklyRating: number;
  weekGoals: Goal[];
  habits: Habit[];
  habitLogs: HabitLog[];
  weekStart: string;
}): number {
  const { weeklyRating, weekGoals, habits, habitLogs, weekStart } = params;
  const ratingComponent = (Math.max(1, Math.min(10, weeklyRating || 5)) / 10) * 40;

  const activeGoals = weekGoals.filter((g) => g.status !== 'carried_forward');
  const goalRatio =
    activeGoals.length === 0
      ? 0.5
      : activeGoals.filter((g) => g.status === 'completed').length / activeGoals.length;
  const goalComponent = goalRatio * 35;

  const weekEnd = addDays(weekStart, 6);
  const activeHabits = habits.filter((h) => !h.archived);
  const totalTarget = activeHabits.reduce((sum, h) => sum + Math.max(1, h.targetDaysPerWeek), 0);
  const completedLogs = habitLogs.filter(
    (l) => l.completed && l.date >= weekStart && l.date <= weekEnd && activeHabits.some((h) => h.id === l.habitId),
  ).length;
  const habitRatio = totalTarget === 0 ? 0.5 : Math.min(1, completedLogs / totalTarget);
  const habitComponent = habitRatio * 25;

  return Math.round(Math.max(0, Math.min(100, ratingComponent + goalComponent + habitComponent)));
}

export function getScoreLabel(score: number): string {
  if (score >= 85) return 'Great week — keep it up!';
  if (score >= 65) return 'Solid progress — nice and steady.';
  if (score >= 45) return 'Steady start — small wins count.';
  return 'Tough week — next week is a fresh start.';
}

export function formatReviewStatus(status?: ReviewStatus | string): string {
  switch (status) {
    case 'completed':
      return 'Finished';
    case 'draft':
      return 'In progress';
    case 'skipped':
      return 'Skipped';
    default:
      return 'Not started';
  }
}

export function formatGoalStatus(status: GoalStatus | string): string {
  switch (status) {
    case 'completed':
      return 'Done';
    case 'in_progress':
      return 'In progress';
    case 'carried_forward':
      return 'Moved';
    default:
      return 'Planned';
  }
}

export const SIMPLE_MOODS: Array<{ value: MoodValue; label: string; helper: string }> = [
  { value: 'energized', label: 'Good', helper: 'Felt upbeat & steady' },
  { value: 'neutral', label: 'Okay', helper: 'A normal, mixed week' },
  { value: 'tired', label: 'Tough', helper: 'Draining or stressful' },
];

export const ALL_MOODS: Array<{ value: MoodValue; label: string }> = [
  { value: 'energized', label: 'Good / Energized' },
  { value: 'focused', label: 'Focused' },
  { value: 'calm', label: 'Calm' },
  { value: 'neutral', label: 'Okay / Neutral' },
  { value: 'tired', label: 'Tough / Tired' },
  { value: 'stressed', label: 'Stressed' },
];

export const WIN_IDEAS = [
  'Finished an important task on time',
  'Stayed focused without distractions',
  'Kept up with exercise or self-care',
  'Cleared out emails and small errands',
  'Made progress on a personal project',
];

export const STARTER_HABITS = [
  {
    name: '20-minute walk',
    category: 'Health',
    targetDaysPerWeek: 5,
    description: 'Step outside for fresh air and clear your head.',
  },
  {
    name: 'Read for 15 minutes',
    category: 'Learning',
    targetDaysPerWeek: 5,
    description: 'A few pages before lunch or bedtime.',
  },
  {
    name: 'No phone 30 min before bed',
    category: 'Sleep',
    targetDaysPerWeek: 5,
    description: 'Wind down for deeper, calmer rest.',
  },
];

export const HABIT_IDEAS = [
  { name: 'Drink 8 glasses of water', category: 'Health', targetDaysPerWeek: 7 },
  { name: '5-minute stretch', category: 'Health', targetDaysPerWeek: 5 },
  { name: 'Plan tomorrow (5 min)', category: 'Focus', targetDaysPerWeek: 5 },
  { name: 'No late-night scrolling', category: 'Sleep', targetDaysPerWeek: 5 },
];

export const COACH_PRESET_QUESTIONS = [
  'What patterns do you notice in my recent weeks?',
  'Which habits am I staying most consistent with?',
  'What should I simplify for next week?',
  'Why did some of my goals slip lately?',
];

export const COMMON_TIMEZONES = [
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Asia/Dubai',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
];

export function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '').replace(/\r?\n/g, ' ');
  if (/[",]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function getBrowserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function getWeekStartForDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const utcDay = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const diffToMonday = utcDay === 0 ? -6 : 1 - utcDay;
  return addDays(dateStr, diffToMonday);
}

export function calculateHabitStreak(habitId: string, habitLogs: HabitLog[], todayStr: string): number {
  const doneSet = new Set(habitLogs.filter((l) => l.habitId === habitId && l.completed).map((l) => l.date));
  if (doneSet.size === 0) return 0;
  let cursor = doneSet.has(todayStr) ? todayStr : addDays(todayStr, -1);
  let streak = 0;
  while (doneSet.has(cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

export function calculateLongestHabitStreak(habitId: string, habitLogs: HabitLog[]): number {
  const dates = Array.from(
    new Set(habitLogs.filter((l) => l.habitId === habitId && l.completed && isValidDateStr(l.date)).map((l) => l.date)),
  ).sort();
  if (dates.length === 0) return 0;
  let longest = 1;
  let run = 1;
  for (let i = 1; i < dates.length; i += 1) {
    if (addDays(dates[i - 1], 1) === dates[i]) {
      run += 1;
      if (run > longest) longest = run;
    } else {
      run = 1;
    }
  }
  return longest;
}

export function calculateHabitWeeklyStreak(
  habit: Habit,
  habitLogs: HabitLog[],
  todayStr: string,
): number {
  const countsByWeek = new Map<string, number>();
  for (const l of habitLogs) {
    if (l.habitId === habit.id && l.completed && isValidDateStr(l.date) && l.date <= todayStr) {
      const ws = getWeekStartForDate(l.date);
      countsByWeek.set(ws, (countsByWeek.get(ws) ?? 0) + 1);
    }
  }
  const target = Math.max(1, habit.targetDaysPerWeek);
  const currentWeekStart = getWeekStartForDate(todayStr);
  let cursor = (countsByWeek.get(currentWeekStart) ?? 0) >= target ? currentWeekStart : addDays(currentWeekStart, -7);
  let streak = 0;
  while ((countsByWeek.get(cursor) ?? 0) >= target) {
    streak += 1;
    cursor = addDays(cursor, -7);
  }
  return streak;
}

export function calculateOverallStreaks(
  activeHabits: Habit[],
  habitLogs: HabitLog[],
  todayStr: string,
): {
  currentDailyStreak: number;
  longestDailyStreak: number;
  currentPerfectStreak: number;
  longestPerfectStreak: number;
  currentWeeklyStreak: number;
} {
  if (activeHabits.length === 0) {
    return {
      currentDailyStreak: 0,
      longestDailyStreak: 0,
      currentPerfectStreak: 0,
      longestPerfectStreak: 0,
      currentWeeklyStreak: 0,
    };
  }

  const activeIds = new Set(activeHabits.map((h) => h.id));
  const countsByDate = new Map<string, Set<string>>();
  for (const l of habitLogs) {
    if (l.completed && activeIds.has(l.habitId) && isValidDateStr(l.date) && l.date <= todayStr) {
      let set = countsByDate.get(l.date);
      if (!set) {
        set = new Set<string>();
        countsByDate.set(l.date, set);
      }
      set.add(l.habitId);
    }
  }

  const anyDates = Array.from(countsByDate.keys()).sort();
  const perfectDates = anyDates.filter((d) => (countsByDate.get(d)?.size ?? 0) >= activeHabits.length);

  const calcCurrent = (set: Set<string>) => {
    if (set.size === 0) return 0;
    let cursor = set.has(todayStr) ? todayStr : addDays(todayStr, -1);
    let streak = 0;
    while (set.has(cursor)) {
      streak += 1;
      cursor = addDays(cursor, -1);
    }
    return streak;
  };

  const calcLongest = (sortedDates: string[]) => {
    if (sortedDates.length === 0) return 0;
    let longest = 1;
    let run = 1;
    for (let i = 1; i < sortedDates.length; i += 1) {
      if (addDays(sortedDates[i - 1], 1) === sortedDates[i]) {
        run += 1;
        if (run > longest) longest = run;
      } else {
        run = 1;
      }
    }
    return longest;
  };

  const anySet = new Set(anyDates);
  const perfectSet = new Set(perfectDates);

  // Weekly streak: consecutive weeks meeting combined weekly target
  const totalTarget = activeHabits.reduce((sum, h) => sum + Math.max(1, h.targetDaysPerWeek), 0);
  const logsByWeek = new Map<string, number>();
  for (const [date, set] of countsByDate.entries()) {
    const ws = getWeekStartForDate(date);
    logsByWeek.set(ws, (logsByWeek.get(ws) ?? 0) + set.size);
  }
  const currentWeekStart = getWeekStartForDate(todayStr);
  let weekCursor = (logsByWeek.get(currentWeekStart) ?? 0) >= totalTarget ? currentWeekStart : addDays(currentWeekStart, -7);
  let currentWeeklyStreak = 0;
  while ((logsByWeek.get(weekCursor) ?? 0) >= totalTarget) {
    currentWeeklyStreak += 1;
    weekCursor = addDays(weekCursor, -7);
  }

  return {
    currentDailyStreak: calcCurrent(anySet),
    longestDailyStreak: calcLongest(anyDates),
    currentPerfectStreak: calcCurrent(perfectSet),
    longestPerfectStreak: calcLongest(perfectDates),
    currentWeeklyStreak,
  };
}

