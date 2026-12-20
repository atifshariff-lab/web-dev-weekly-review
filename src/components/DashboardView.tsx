import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Circle,
  Plus,
} from 'lucide-react';
import type {
  AchievementBadge,
  AiInsight,
  Goal,
  Habit,
  HabitLog,
  JournalEntry,
  MoodValue,
  NavSection,
  UserProfile,
  WeeklyReview,
} from '../types';
import {
  addDays,
  computeProductivityScore,
  formatReviewStatus,
  formatShortDate,
  formatWeekdayShort,
  formatWeekRange,
  getScoreLabel,
  getWeekBounds,
  SIMPLE_MOODS,
  STARTER_HABITS,
} from '../lib/date';
import {
  addJournalEntry,
  calculateReviewStreak,
  saveGoal,
  saveHabit,
  saveReview,
  setHabitLog,
} from '../lib/storage';
import { useTheme } from '../contexts/ThemeContext';
import { useToast } from '../contexts/ToastContext';

interface DashboardViewProps {
  profile: UserProfile;
  reviews: WeeklyReview[];
  goals: Goal[];
  habits: Habit[];
  habitLogs: HabitLog[];
  insights: AiInsight[];
  journalEntries: JournalEntry[];
  badges: AchievementBadge[];
  onNavigate: (section: NavSection, weekStart?: string) => void;
  onRefresh: () => void;
}

export function DashboardView({
  profile,
  reviews,
  goals,
  habits,
  habitLogs,
  insights,
  journalEntries,
  badges,
  onNavigate,
  onRefresh,
}: DashboardViewProps) {
  const { showToast } = useToast();
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';

  const tz = profile.timezone || 'UTC';
  const { weekStart, weekEnd, today } = useMemo(() => getWeekBounds(new Date(), tz), [tz]);
  const weekDays = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)), [weekStart]);

  const [selectedDay, setSelectedDay] = useState(today);
  const [showScoreBreakdown, setShowScoreBreakdown] = useState(false);
  const [quickGoal, setQuickGoal] = useState('');
  const [quickNote, setQuickNote] = useState('');
  const [addingStarters, setAddingStarters] = useState(false);
  const [popKey, setPopKey] = useState<string>('');

  const activeHabits = useMemo(() => habits.filter((h) => !h.archived), [habits]);
  const thisWeekGoals = useMemo(
    () => goals.filter((g) => g.weekStart === weekStart && g.status !== 'carried_forward'),
    [goals, weekStart],
  );
  const completedWeekGoals = useMemo(
    () => thisWeekGoals.filter((g) => g.status === 'completed').length,
    [thisWeekGoals],
  );
  const thisWeekReview = useMemo(
    () => reviews.find((r) => r.weekStart === weekStart) ?? null,
    [reviews, weekStart],
  );

  const ratingScore = Math.round(((thisWeekReview?.weeklyRating ?? 7) / 10) * 40);
  const goalRatio =
    thisWeekGoals.length === 0 ? 0.5 : completedWeekGoals / thisWeekGoals.length;
  const goalScore = Math.round(goalRatio * 35);

  const weekHabitTarget = useMemo(
    () => activeHabits.reduce((sum, h) => sum + Math.max(1, h.targetDaysPerWeek), 0),
    [activeHabits],
  );
  const weekHabitDone = useMemo(
    () =>
      habitLogs.filter(
        (l) =>
          l.completed &&
          l.date >= weekStart &&
          l.date <= weekEnd &&
          activeHabits.some((h) => h.id === l.habitId),
      ).length,
    [habitLogs, weekStart, weekEnd, activeHabits],
  );
  const habitScore = Math.round(
    (weekHabitTarget === 0 ? 0.5 : Math.min(1, weekHabitDone / weekHabitTarget)) * 25,
  );

  const liveScore = useMemo(() => {
    if (thisWeekReview?.status === 'completed') return thisWeekReview.productivityScore;
    return computeProductivityScore({
      weeklyRating: thisWeekReview?.weeklyRating ?? 7,
      weekGoals: goals.filter((g) => g.weekStart === weekStart),
      habits,
      habitLogs,
      weekStart,
    });
  }, [thisWeekReview, goals, habits, habitLogs, weekStart]);

  const { currentStreak } = useMemo(() => calculateReviewStreak(reviews, tz), [reviews, tz]);
  const latestInsight = insights[0] ?? null;

  const chartData = useMemo(() => {
    return reviews
      .filter((r) => r.status === 'completed')
      .slice(0, 8)
      .reverse()
      .map((r) => ({
        week: formatShortDate(r.weekStart),
        score: r.productivityScore,
      }));
  }, [reviews]);

  const ringRadius = 46;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc - (Math.max(0, Math.min(100, liveScore)) / 100) * ringCirc;

  const handleMoodPulse = (mood: MoodValue) => {
    try {
      const nextRating = mood === 'energized' ? 8 : mood === 'tired' ? 5 : 7;
      saveReview({
        weekStart,
        weekEnd,
        status: thisWeekReview?.status ?? 'draft',
        wentWell: thisWeekReview?.wentWell ?? '',
        achievements: thisWeekReview?.achievements ?? [],
        achievementTags: thisWeekReview?.achievementTags ?? [],
        slipped: thisWeekReview?.slipped ?? '',
        unfinishedTasks: thisWeekReview?.unfinishedTasks ?? [],
        obstacles: thisWeekReview?.obstacles ?? [],
        distractions: thisWeekReview?.distractions ?? [],
        improvementNotes: thisWeekReview?.improvementNotes ?? '',
        weeklyRating: thisWeekReview ? thisWeekReview.weeklyRating : nextRating,
        mood,
        energyLevel: thisWeekReview?.energyLevel ?? 7,
        biggestAchievement: thisWeekReview?.biggestAchievement ?? '',
        biggestLesson: thisWeekReview?.biggestLesson ?? '',
        oneThingToImprove: thisWeekReview?.oneThingToImprove ?? '',
        productivityScore: computeProductivityScore({
          weeklyRating: thisWeekReview ? thisWeekReview.weeklyRating : nextRating,
          weekGoals: goals.filter((g) => g.weekStart === weekStart),
          habits,
          habitLogs,
          weekStart,
        }),
      });
      onRefresh();
      const label = SIMPLE_MOODS.find((m) => m.value === mood)?.label ?? 'Updated';
      showToast({ message: `Week mood set to ${label}.` });
    } catch {
      showToast({ message: 'Could not update mood.', tone: 'error' });
    }
  };

  const handleToggleGoal = (goal: Goal) => {
    try {
      const nextStatus = goal.status === 'completed' ? 'pending' : 'completed';
      saveGoal({
        id: goal.id,
        weekStart: goal.weekStart,
        title: goal.title,
        status: nextStatus,
        progress: nextStatus === 'completed' ? 100 : Math.min(goal.progress, 90),
      });
      setPopKey(`goal-${goal.id}-${Date.now()}`);
      onRefresh();
      if (nextStatus === 'completed') {
        showToast({ message: `Completed "${goal.title}"` });
      }
    } catch {
      showToast({ message: 'Could not update goal.', tone: 'error' });
    }
  };

  const handleQuickGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickGoal.trim();
    if (!trimmed) return;
    try {
      saveGoal({
        weekStart,
        title: trimmed,
        priority: 'medium',
        category: 'General',
        deadline: weekEnd,
      });
      setQuickGoal('');
      onRefresh();
      showToast({ message: `Added goal "${trimmed}".` });
    } catch {
      showToast({ message: 'Could not add goal.', tone: 'error' });
    }
  };

  const handleToggleHabit = (habit: Habit, day: string) => {
    try {
      const isDone = habitLogs.some((l) => l.habitId === habit.id && l.date === day && l.completed);
      setHabitLog(habit.id, day, !isDone);
      setPopKey(`habit-${habit.id}-${day}-${Date.now()}`);
      onRefresh();
    } catch {
      showToast({ message: 'Could not update habit.', tone: 'error' });
    }
  };

  const handleCheckAllHabitsForDay = () => {
    try {
      for (const h of activeHabits) {
        setHabitLog(h.id, selectedDay, true);
      }
      onRefresh();
      showToast({ message: `All habits marked done for ${formatShortDate(selectedDay)}.` });
    } catch {
      showToast({ message: 'Could not update habits.', tone: 'error' });
    }
  };

  const handleAddStarterHabits = () => {
    setAddingStarters(true);
    try {
      for (const item of STARTER_HABITS) {
        saveHabit(item);
      }
      onRefresh();
      showToast({ message: 'Added 3 starter habits.' });
    } catch {
      showToast({ message: 'Could not add starter habits.', tone: 'error' });
    } finally {
      setAddingStarters(false);
    }
  };

  const handleSaveNote = (e: React.FormEvent) => {
    e.preventDefault();
    const text = quickNote.trim();
    if (!text) return;
    try {
      addJournalEntry(weekStart, text, 'Quick win');
      setQuickNote('');
      onRefresh();
      showToast({ message: 'Note saved for your weekly check-in.' });
    } catch {
      showToast({ message: 'Could not save note.', tone: 'error' });
    }
  };

  const selectedDayDoneCount = activeHabits.filter((h) =>
    habitLogs.some((l) => l.habitId === h.id && l.date === selectedDay && l.completed),
  ).length;

  return (
    <div className="space-y-6">
      <section className="bg-white dark:bg-[#121817] border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 sm:p-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-8 space-y-5">
            <div className="space-y-2">
              <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Week of {formatWeekRange(weekStart, weekEnd)}
                <span aria-hidden="true" className="mx-2">·</span>
                <span>{formatReviewStatus(thisWeekReview?.status)}</span>
                {currentStreak > 0 && (
                  <>
                    <span aria-hidden="true" className="mx-2">·</span>
                    <span className="font-mono tabular-nums text-amber-700 dark:text-amber-400">
                      {currentStreak}-week streak
                    </span>
                  </>
                )}
              </div>
              <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100 text-balance">
                Good to see you, {profile.displayName || 'Member'}
              </h1>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 max-w-xl leading-relaxed">
                Tap your vibe for the week, check off daily habits, and keep your top priorities moving forward.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-zinc-500 mr-1">Week pulse:</span>
              {SIMPLE_MOODS.map((m) => {
                const active = (thisWeekReview?.mood ?? 'neutral') === m.value;
                return (
                  <button
                    key={m.value}
                    type="button"
                    onClick={() => handleMoodPulse(m.value)}
                    className={`px-3.5 py-2 rounded-lg text-xs font-semibold border transition-all active:scale-[0.97] ${
                      active
                        ? 'border-teal-700 dark:border-teal-400 bg-teal-700 dark:bg-teal-500 text-white dark:text-zinc-950'
                        : 'border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:border-zinc-400 dark:hover:border-zinc-500'
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => onNavigate('review', weekStart)}
                className="ml-auto inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-semibold hover:opacity-90 transition-all active:scale-[0.98] whitespace-nowrap"
              >
                <span>{thisWeekReview?.status === 'completed' ? 'Open Check-In' : 'Start 5-Min Check-In'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="lg:col-span-4 flex flex-col items-center lg:items-end">
            <button
              type="button"
              onClick={() => setShowScoreBreakdown((v) => !v)}
              className="group w-full sm:w-auto flex items-center gap-5 p-4 rounded-xl bg-zinc-50 dark:bg-[#0d1211] border border-zinc-200 dark:border-zinc-800 hover:border-teal-600/50 dark:hover:border-teal-500/50 transition-colors text-left"
            >
              <div className="relative w-[108px] h-[108px] shrink-0">
                <svg className="w-full h-full -rotate-90" viewBox="0 0 112 112">
                  <circle
                    cx="56"
                    cy="56"
                    r={ringRadius}
                    fill="none"
                    stroke={isDark ? '#1f2a28' : '#e4e4e0'}
                    strokeWidth="9"
                  />
                  <circle
                    cx="56"
                    cy="56"
                    r={ringRadius}
                    fill="none"
                    stroke={isDark ? '#2dd4bf' : '#0f766e'}
                    strokeWidth="9"
                    strokeLinecap="round"
                    strokeDasharray={ringCirc}
                    strokeDashoffset={ringOffset}
                    className="transition-all duration-500"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="font-mono tabular-nums text-2xl font-bold text-zinc-900 dark:text-zinc-100">
                    {liveScore}
                  </span>
                  <span className="text-[10px] text-zinc-500 font-mono">/ 100</span>
                </div>
              </div>
              <div className="space-y-1.5 min-w-[130px]">
                <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  Weekly Score
                </div>
                <div className="text-xs text-zinc-500 dark:text-zinc-400 leading-snug">
                  {getScoreLabel(liveScore)}
                </div>
                <div className="text-[11px] font-medium text-teal-700 dark:text-teal-400 group-hover:underline">
                  {showScoreBreakdown ? 'Hide breakdown' : 'Tap for breakdown'}
                </div>
              </div>
            </button>

            {showScoreBreakdown && (
              <div className="mt-3 w-full max-w-[290px] grid grid-cols-3 gap-2 text-center text-xs">
                <div className="p-2 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                  <div className="font-mono tabular-nums font-semibold">{ratingScore}/40</div>
                  <div className="text-[10px] text-zinc-500">Rating</div>
                </div>
                <div className="p-2 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                  <div className="font-mono tabular-nums font-semibold">{goalScore}/35</div>
                  <div className="text-[10px] text-zinc-500">Goals</div>
                </div>
                <div className="p-2 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                  <div className="font-mono tabular-nums font-semibold">{habitScore}/25</div>
                  <div className="text-[10px] text-zinc-500">Habits</div>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="bg-white dark:bg-[#121817] border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
            Interactive Week Strip · Tap any day to log habits
          </div>
          <span className="font-mono tabular-nums text-xs text-zinc-500">
            {weekHabitDone} / {weekHabitTarget} weekly checks
          </span>
        </div>
        <div className="grid grid-cols-7 gap-2">
          {weekDays.map((day) => {
            const count = activeHabits.filter((h) =>
              habitLogs.some((l) => l.habitId === h.id && l.date === day && l.completed),
            ).length;
            const pct = activeHabits.length > 0 ? Math.round((count / activeHabits.length) * 100) : 0;
            const isSelected = selectedDay === day;
            const isToday = day === today;
            return (
              <button
                key={day}
                type="button"
                onClick={() => setSelectedDay(day)}
                className={`p-2.5 sm:p-3 rounded-xl border text-center transition-all active:scale-[0.97] ${
                  isSelected
                    ? 'border-teal-700 dark:border-teal-400 bg-teal-50/80 dark:bg-teal-950/40'
                    : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-[#0d1211] hover:border-zinc-400 dark:hover:border-zinc-600'
                }`}
              >
                <div className="text-[11px] font-medium text-zinc-500">{formatWeekdayShort(day)}</div>
                <div
                  className={`mt-0.5 font-mono tabular-nums text-sm font-bold ${
                    isToday ? 'text-teal-700 dark:text-teal-400' : 'text-zinc-900 dark:text-zinc-100'
                  }`}
                >
                  {day.slice(8)}
                </div>
                <div className="mt-2 h-1.5 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                  <div
                    className="h-full bg-teal-700 dark:bg-teal-400 transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="mt-1 font-mono tabular-nums text-[10px] text-zinc-500">
                  {activeHabits.length > 0 ? `${count}/${activeHabits.length}` : '—'}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-6">
          <section className="bg-white dark:bg-[#121817] border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-semibold">This week&apos;s goals</h2>
                <p className="text-xs text-zinc-500 mt-0.5 font-mono tabular-nums">
                  {completedWeekGoals} of {thisWeekGoals.length} completed
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('goals')}
                className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap"
              >
                Open Board
              </button>
            </div>

            {thisWeekGoals.length === 0 ? (
              <div className="py-8 text-center text-xs text-zinc-500 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-xl">
                Add your first focus goal for the week below.
              </div>
            ) : (
              <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                {thisWeekGoals.map((goal) => {
                  const done = goal.status === 'completed';
                  const isPopped = popKey.startsWith(`goal-${goal.id}-`);
                  return (
                    <li key={goal.id} className="py-3 flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => handleToggleGoal(goal)}
                        className="flex items-center gap-3 text-left min-w-0 flex-1 group"
                      >
                        <span className={isPopped ? 'animate-check-pop' : ''}>
                          {done ? (
                            <CheckCircle2 className="w-5 h-5 text-teal-600 dark:text-teal-400 shrink-0" />
                          ) : (
                            <Circle className="w-5 h-5 text-zinc-300 dark:text-zinc-600 group-hover:text-teal-600 shrink-0 transition-colors" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <div
                            className={`text-sm font-medium truncate transition-colors ${
                              done ? 'line-through text-zinc-400' : 'text-zinc-900 dark:text-zinc-100'
                            }`}
                          >
                            {goal.title}
                          </div>
                          <div className="text-xs text-zinc-500">
                            {goal.category}
                            <span aria-hidden="true" className="mx-1.5">·</span>
                            <span className="capitalize">{goal.priority}</span>
                          </div>
                        </div>
                      </button>
                      <div className="flex items-center gap-2 shrink-0">
                        <div className="hidden sm:block w-16 h-1.5 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                          <div
                            className="h-full bg-teal-600 dark:bg-teal-400 transition-all duration-300"
                            style={{ width: `${goal.progress}%` }}
                          />
                        </div>
                        <span className="font-mono tabular-nums text-xs text-zinc-500 w-9 text-right">
                          {goal.progress}%
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            <form onSubmit={handleQuickGoal} className="pt-2 flex gap-2">
              <input
                type="text"
                value={quickGoal}
                onChange={(e) => setQuickGoal(e.target.value)}
                placeholder="Add a goal for this week..."
                className="flex-1 min-h-[40px] px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
              <button
                type="submit"
                disabled={!quickGoal.trim()}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-zinc-950 text-xs font-semibold disabled:opacity-40 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </form>
          </section>

          <section className="bg-white dark:bg-[#121817] border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 sm:p-6">
            <div className="flex items-center justify-between gap-4 mb-4">
              <div>
                <h2 className="font-display text-lg font-semibold">Momentum trend</h2>
                <p className="text-xs text-zinc-500 mt-0.5">Weekly score over recent check-ins</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('analytics')}
                className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap"
              >
                All Charts
              </button>
            </div>
            {chartData.length === 0 ? (
              <div className="py-10 text-center text-xs text-zinc-500 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-xl">
                Complete your first weekly check-in to unlock your trend curve.
              </div>
            ) : (
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#1f2a28' : '#e4e4e0'} />
                    <XAxis
                      dataKey="week"
                      tick={{ fontSize: 11, fill: isDark ? '#9ca3af' : '#71717a' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      domain={[0, 100]}
                      tick={{ fontSize: 11, fill: isDark ? '#9ca3af' : '#71717a' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: isDark ? '#121817' : '#ffffff',
                        borderColor: isDark ? '#27272a' : '#e4e4e0',
                        borderRadius: '10px',
                        fontSize: '12px',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="score"
                      name="Weekly Score"
                      stroke={isDark ? '#2dd4bf' : '#0f766e'}
                      strokeWidth={2.5}
                      fill={isDark ? '#2dd4bf' : '#0f766e'}
                      fillOpacity={isDark ? 0.16 : 0.1}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>
        </div>

        <div className="lg:col-span-5 space-y-6">
          <section className="bg-white dark:bg-[#121817] border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-semibold">
                  Habits · {selectedDay === today ? 'Today' : formatShortDate(selectedDay)}
                </h2>
                <p className="text-xs text-zinc-500 mt-0.5 font-mono tabular-nums">
                  {selectedDayDoneCount}/{activeHabits.length} checked off
                </p>
              </div>
              {activeHabits.length > 0 && selectedDayDoneCount < activeHabits.length && (
                <button
                  type="button"
                  onClick={handleCheckAllHabitsForDay}
                  className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap"
                >
                  Mark all
                </button>
              )}
            </div>

            {activeHabits.length === 0 ? (
              <div className="py-6 text-center space-y-3 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-xl px-4">
                <p className="text-xs text-zinc-500">Start with 3 simple daily habits in one click.</p>
                <button
                  type="button"
                  disabled={addingStarters}
                  onClick={handleAddStarterHabits}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-zinc-950 text-xs font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add 3 Starter Habits</span>
                </button>
              </div>
            ) : (
              <ul className="space-y-2">
                {activeHabits.map((habit) => {
                  const done = habitLogs.some(
                    (l) => l.habitId === habit.id && l.date === selectedDay && l.completed,
                  );
                  const isPopped = popKey.startsWith(`habit-${habit.id}-${selectedDay}-`);
                  return (
                    <li key={habit.id}>
                      <button
                        type="button"
                        onClick={() => handleToggleHabit(habit, selectedDay)}
                        className={`w-full p-3 rounded-xl border flex items-center justify-between gap-3 text-left transition-all active:scale-[0.98] ${
                          done
                            ? 'border-teal-600/40 bg-teal-50/70 dark:bg-teal-950/30'
                            : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                              isPopped ? 'animate-check-pop' : ''
                            } ${
                              done
                                ? 'bg-teal-700 dark:bg-teal-400 border-teal-700 dark:border-teal-400 text-white dark:text-zinc-950'
                                : 'border-zinc-300 dark:border-zinc-600 bg-white dark:bg-zinc-950'
                            }`}
                          >
                            {done && <Check className="w-3.5 h-3.5" />}
                          </span>
                          <div className="min-w-0">
                            <div
                              className={`text-sm font-medium truncate ${
                                done ? 'line-through text-zinc-500' : 'text-zinc-900 dark:text-zinc-100'
                              }`}
                            >
                              {habit.name}
                            </div>
                            <div className="text-[11px] text-zinc-500">
                              {habit.category} · {habit.targetDaysPerWeek}d/wk
                            </div>
                          </div>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}

            <button
              type="button"
              onClick={() => onNavigate('habits')}
              className="w-full py-2 text-xs font-medium text-zinc-500 hover:text-teal-700 dark:hover:text-teal-400 transition-colors"
            >
              View full habit grid &amp; 28-day heatmap →
            </button>
          </section>

          <section className="bg-white dark:bg-[#121817] border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-3">
            <h2 className="font-display text-lg font-semibold">Quick notes</h2>
            <form onSubmit={handleSaveNote} className="flex gap-2">
              <input
                type="text"
                value={quickNote}
                onChange={(e) => setQuickNote(e.target.value)}
                placeholder="Jot down a win or thought..."
                className="flex-1 min-h-[40px] px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-xs focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
              <button
                type="submit"
                disabled={!quickNote.trim()}
                className="px-3.5 py-2 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-semibold disabled:opacity-40"
              >
                Save
              </button>
            </form>
            {journalEntries.length > 0 && (
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                {journalEntries.slice(0, 3).map((entry) => (
                  <div key={entry.id} className="py-2 flex items-start justify-between gap-2 text-xs">
                    <span className="text-zinc-700 dark:text-zinc-300 leading-relaxed">{entry.content}</span>
                    <span className="text-zinc-400 font-mono tabular-nums shrink-0">
                      {formatShortDate(entry.createdAt.slice(0, 10))}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="bg-white dark:bg-[#121817] border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-lg font-semibold">Latest AI summary</h2>
              <button
                type="button"
                onClick={() => onNavigate('review', weekStart)}
                className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap"
              >
                Open Check-In
              </button>
            </div>
            {latestInsight ? (
              <div className="space-y-2.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                <p className="text-zinc-800 dark:text-zinc-200">{latestInsight.weeklySummary}</p>
                {latestInsight.recommendations[0] && (
                  <div className="p-3 rounded-lg bg-zinc-50 dark:bg-[#0d1211] border border-zinc-200 dark:border-zinc-800">
                    <span className="font-semibold text-zinc-900 dark:text-zinc-100">Try next: </span>
                    {latestInsight.recommendations[0]}
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-zinc-500 leading-relaxed">
                Finish your first weekly check-in to get a tailored summary and practical next-week tips here.
              </p>
            )}
            {badges.length > 0 && (
              <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 text-xs text-zinc-500">
                Milestones unlocked: <span className="font-mono tabular-nums font-semibold text-zinc-900 dark:text-zinc-100">{badges.length}</span>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
