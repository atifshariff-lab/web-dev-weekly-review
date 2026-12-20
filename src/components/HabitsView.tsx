import React, { useMemo, useState } from 'react';
import { Check, CheckCheck, Pencil, Plus, Trash2 } from 'lucide-react';
import type { Habit, HabitLog, UserProfile } from '../types';
import {
  addDays,
  calculateHabitStreak,
  formatShortDate,
  formatWeekdayShort,
  getWeekBounds,
  HABIT_IDEAS,
} from '../lib/date';
import {
  deleteHabit,
  restoreHabit,
  saveHabit,
  setHabitLog,
} from '../lib/storage';
import { useToast } from '../contexts/ToastContext';

interface HabitsViewProps {
  profile: UserProfile;
  habits: Habit[];
  habitLogs: HabitLog[];
  onRefresh: () => void;
}

export function HabitsView({ profile, habits, habitLogs, onRefresh }: HabitsViewProps) {
  const { showToast } = useToast();
  const tz = profile.timezone || 'UTC';
  const { weekStart, today } = useMemo(() => getWeekBounds(new Date(), tz), [tz]);
  const weekDays = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)), [weekStart]);
  const last28Days = useMemo(() => Array.from({ length: 28 }, (_, i) => addDays(today, i - 27)), [today]);

  const activeHabits = useMemo(() => habits.filter((h) => !h.archived), [habits]);

  const [quickName, setQuickName] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Health');
  const [targetDaysPerWeek, setTargetDaysPerWeek] = useState(5);
  const [description, setDescription] = useState('');
  const [focusedDate, setFocusedDate] = useState<string | null>(null);
  const [popKey, setPopKey] = useState('');

  const bestStreak = useMemo(() => {
    let best = 0;
    for (const h of activeHabits) {
      const s = calculateHabitStreak(h.id, habitLogs, today);
      if (s > best) best = s;
    }
    return best;
  }, [activeHabits, habitLogs, today]);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setCategory('Health');
    setTargetDaysPerWeek(5);
    setDescription('');
    setShowForm(false);
  };

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickName.trim();
    if (!trimmed) return;
    try {
      saveHabit({ name: trimmed, category: 'Daily', targetDaysPerWeek: 5 });
      setQuickName('');
      onRefresh();
      showToast({ message: `Added habit "${trimmed}"` });
    } catch {
      showToast({ message: 'Could not add habit.', tone: 'error' });
    }
  };

  const handleAddIdea = (idea: { name: string; category: string; targetDaysPerWeek: number }) => {
    try {
      saveHabit(idea);
      onRefresh();
      showToast({ message: `Added "${idea.name}"` });
    } catch {
      showToast({ message: 'Could not add habit idea.', tone: 'error' });
    }
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    try {
      saveHabit({
        id: editingId ?? undefined,
        name: trimmed,
        category: category.trim() || 'Daily',
        targetDaysPerWeek,
        description,
      });
      onRefresh();
      showToast({ message: editingId ? 'Habit updated.' : `Added habit "${trimmed}"` });
      resetForm();
    } catch {
      showToast({ message: 'Could not save habit.', tone: 'error' });
    }
  };

  const handleToggleDay = (habitId: string, dateStr: string) => {
    try {
      const done = habitLogs.some((l) => l.habitId === habitId && l.date === dateStr && l.completed);
      setHabitLog(habitId, dateStr, !done);
      setPopKey(`${habitId}_${dateStr}_${Date.now()}`);
      onRefresh();
    } catch {
      showToast({ message: 'Could not update habit.', tone: 'error' });
    }
  };

  const handleLogAllToday = () => {
    try {
      for (const h of activeHabits) {
        setHabitLog(h.id, today, true);
      }
      onRefresh();
      showToast({ message: 'All habits marked complete for today!' });
    } catch {
      showToast({ message: 'Could not update habits.', tone: 'error' });
    }
  };

  const handleDelete = (habit: Habit) => {
    try {
      const removed = deleteHabit(habit.id);
      onRefresh();
      if (removed) {
        showToast({
          message: `Removed "${habit.name}"`,
          actionLabel: 'Undo',
          onAction: () => {
            try {
              restoreHabit(removed.habit, removed.logs);
              onRefresh();
              showToast({ message: `Restored "${habit.name}"` });
            } catch {
              showToast({ message: 'Could not undo delete.', tone: 'error' });
            }
          },
        });
      }
    } catch {
      showToast({ message: 'Could not remove habit.', tone: 'error' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight">Daily Habits</h1>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Check off any day directly in the weekly grid or click a square in the 28-day heatmap.
            {bestStreak > 0 && (
              <>
                <span aria-hidden="true" className="mx-1.5">·</span>
                <span className="font-mono tabular-nums text-amber-700 dark:text-amber-400">
                  Best active streak: {bestStreak}d
                </span>
              </>
            )}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {activeHabits.length > 0 && (
            <button
              type="button"
              onClick={handleLogAllToday}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-zinc-950 text-xs font-semibold whitespace-nowrap active:scale-[0.98]"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>Log All Today</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#121817] text-xs font-semibold hover:border-zinc-400 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{showForm ? 'Close' : 'Custom Habit'}</span>
          </button>
        </div>
      </div>

      <section className="bg-white dark:bg-[#121817] border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 space-y-4">
        <form onSubmit={handleQuickAdd} className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={quickName}
            onChange={(e) => setQuickName(e.target.value)}
            placeholder="Type a daily habit (like Drink water) and press Enter..."
            className="flex-1 min-h-[42px] px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
          />
          <button
            type="submit"
            disabled={!quickName.trim()}
            className="min-h-[42px] px-5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-500 text-white dark:text-zinc-950 text-xs font-semibold disabled:opacity-40 whitespace-nowrap"
          >
            Add Habit
          </button>
        </form>

        <div>
          <div className="text-xs font-medium text-zinc-500 mb-2">One-click starter ideas:</div>
          <div className="flex flex-wrap gap-2">
            {HABIT_IDEAS.map((idea) => {
              const exists = activeHabits.some((h) => h.name.toLowerCase() === idea.name.toLowerCase());
              return (
                <button
                  key={idea.name}
                  type="button"
                  disabled={exists}
                  onClick={() => handleAddIdea(idea)}
                  className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium hover:border-teal-600 hover:text-teal-700 dark:hover:text-teal-400 transition-colors disabled:opacity-40"
                >
                  {exists ? `${idea.name} (added)` : `+ ${idea.name}`}
                </button>
              );
            })}
          </div>
        </div>

        {showForm && (
          <form onSubmit={handleSaveForm} className="pt-4 border-t border-zinc-100 dark:border-zinc-800 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Habit name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Example: 20-minute walk"
                  className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Area</label>
                <input
                  type="text"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="Health, Focus, Learning..."
                  className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Days per week goal</label>
                <input
                  type="number"
                  min={1}
                  max={7}
                  value={targetDaysPerWeek}
                  onChange={(e) => setTargetDaysPerWeek(Math.max(1, Math.min(7, Number(e.target.value))))}
                  className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-sm font-mono tabular-nums"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Reminder note (optional)</label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g., Right after breakfast"
                className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-sm"
              />
            </div>
            <div className="flex items-center justify-end gap-2">
              <button type="button" onClick={resetForm} className="px-4 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-500 text-white dark:text-zinc-950 text-xs font-semibold">
                {editingId ? 'Save Changes' : 'Save Habit'}
              </button>
            </div>
          </form>
        )}
      </section>

      <section className="bg-white dark:bg-[#121817] border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 sm:p-6 overflow-x-auto">
        <h2 className="font-display text-lg font-semibold mb-4">This Week</h2>
        {activeHabits.length === 0 ? (
          <p className="py-8 text-center text-xs text-zinc-500">
            No habits yet — type one above or tap any idea to get started.
          </p>
        ) : (
          <table className="w-full min-w-[620px] text-left border-collapse">
            <thead>
              <tr className="border-b border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500">
                <th className="py-2 pr-4 font-medium">Habit</th>
                {weekDays.map((day) => (
                  <th key={day} className="py-2 px-1 text-center font-medium w-12">
                    <div>{formatWeekdayShort(day)}</div>
                    <div className={`font-mono tabular-nums text-[11px] ${day === today ? 'text-teal-700 dark:text-teal-400 font-bold' : ''}`}>
                      {day.slice(8)}
                    </div>
                  </th>
                ))}
                <th className="py-2 px-2 text-right font-medium">Week</th>
                <th className="py-2 px-2 text-right font-medium">Streak</th>
                <th className="py-2 pl-2 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
              {activeHabits.map((habit) => {
                const doneThisWeek = weekDays.filter((d) =>
                  habitLogs.some((l) => l.habitId === habit.id && l.date === d && l.completed),
                ).length;
                const streak = calculateHabitStreak(habit.id, habitLogs, today);
                return (
                  <tr key={habit.id} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40 transition-colors">
                    <td className="py-3 pr-4">
                      <div className="text-sm font-medium">{habit.name}</div>
                      <div className="text-xs text-zinc-500">{habit.category}</div>
                    </td>
                    {weekDays.map((day) => {
                      const done = habitLogs.some(
                        (l) => l.habitId === habit.id && l.date === day && l.completed,
                      );
                      const isPopped = popKey.startsWith(`${habit.id}_${day}_`);
                      return (
                        <td key={day} className="py-3 px-1 text-center">
                          <button
                            type="button"
                            onClick={() => handleToggleDay(habit.id, day)}
                            aria-label={`${habit.name} on ${day}: ${done ? 'done' : 'not done'}`}
                            className={`w-8 h-8 rounded-lg inline-flex items-center justify-center border transition-all active:scale-90 ${
                              isPopped ? 'animate-check-pop' : ''
                            } ${
                              done
                                ? 'bg-teal-700 dark:bg-teal-400 border-teal-700 dark:border-teal-400 text-white dark:text-zinc-950'
                                : 'bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-700 hover:border-teal-600'
                            }`}
                          >
                            {done && <Check className="w-4 h-4" />}
                          </button>
                        </td>
                      );
                    })}
                    <td className="py-3 px-2 text-right font-mono tabular-nums text-xs">
                      {doneThisWeek}/{habit.targetDaysPerWeek}
                    </td>
                    <td className="py-3 px-2 text-right font-mono tabular-nums text-xs text-amber-700 dark:text-amber-400">
                      {streak}d
                    </td>
                    <td className="py-3 pl-2 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(habit.id);
                          setName(habit.name);
                          setCategory(habit.category);
                          setTargetDaysPerWeek(habit.targetDaysPerWeek);
                          setDescription(habit.description || '');
                          setShowForm(true);
                        }}
                        aria-label="Edit habit"
                        className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(habit)}
                        aria-label="Delete habit"
                        className="p-1.5 rounded-lg text-zinc-400 hover:text-red-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      {activeHabits.length > 0 && (
        <section className="bg-white dark:bg-[#121817] border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-semibold">Interactive 28-Day Heatmap</h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Tap any square to inspect or log habits for that date.
              </p>
            </div>
            {focusedDate && (
              <span className="text-xs font-mono tabular-nums text-teal-700 dark:text-teal-400">
                Editing: {formatShortDate(focusedDate)}
              </span>
            )}
          </div>

          <div className="grid grid-cols-7 sm:grid-cols-14 gap-2">
            {last28Days.map((day) => {
              const count = habitLogs.filter(
                (l) => l.date === day && l.completed && activeHabits.some((h) => h.id === l.habitId),
              ).length;
              const ratio = activeHabits.length > 0 ? count / activeHabits.length : 0;
              const bgClass =
                count === 0
                  ? 'bg-zinc-100 dark:bg-zinc-800/80'
                  : ratio >= 1
                  ? 'bg-teal-700 dark:bg-teal-400'
                  : ratio >= 0.6
                  ? 'bg-teal-600/80 dark:bg-teal-500/80'
                  : ratio >= 0.3
                  ? 'bg-teal-400/70 dark:bg-teal-600/60'
                  : 'bg-teal-200 dark:bg-teal-900';
              const isSelected = focusedDate === day;
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => setFocusedDate(isSelected ? null : day)}
                  title={`${day}: ${count}/${activeHabits.length} habits`}
                  className={`aspect-square rounded-lg border transition-all active:scale-90 ${bgClass} ${
                    isSelected
                      ? 'border-zinc-900 dark:border-white ring-2 ring-teal-500/50'
                      : 'border-transparent hover:border-zinc-400'
                  }`}
                />
              );
            })}
          </div>

          {focusedDate && (
            <div className="p-4 rounded-xl bg-zinc-50 dark:bg-[#0d1211] border border-zinc-200 dark:border-zinc-800 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">
                  Habits on {formatShortDate(focusedDate)}
                </span>
                <button
                  type="button"
                  onClick={() => setFocusedDate(null)}
                  className="text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                >
                  Done
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {activeHabits.map((h) => {
                  const done = habitLogs.some((l) => l.habitId === h.id && l.date === focusedDate && l.completed);
                  return (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => handleToggleDay(h.id, focusedDate)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-all active:scale-[0.97] ${
                        done
                          ? 'bg-teal-700 dark:bg-teal-400 border-teal-700 dark:border-teal-400 text-white dark:text-zinc-950'
                          : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300'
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
        </section>
      )}
    </div>
  );
}
