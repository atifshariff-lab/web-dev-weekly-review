import React, { useEffect, useState } from 'react';
import { ArrowRight, NotebookPen, Repeat, Target, X } from 'lucide-react';
import type { GoalPriority, NavSection, UserProfile } from '../types';
import { getWeekBounds } from '../lib/date';
import { addJournalEntry, saveGoal, saveHabit } from '../lib/storage';
import { useToast } from '../contexts/ToastContext';

interface QuickAddModalProps {
  open: boolean;
  onClose: () => void;
  profile: UserProfile;
  onNavigate: (section: NavSection) => void;
  onRefresh: () => void;
}

type QuickTab = 'goal' | 'habit' | 'note';

export function QuickAddModal({
  open,
  onClose,
  profile,
  onNavigate,
  onRefresh,
}: QuickAddModalProps) {
  const { showToast } = useToast();
  const [tab, setTab] = useState<QuickTab>('goal');
  const [text, setText] = useState('');
  const [priority, setPriority] = useState<GoalPriority>('high');
  const [targetDays, setTargetDays] = useState(5);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const bounds = getWeekBounds(new Date(), profile.timezone || 'UTC');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    try {
      if (tab === 'goal') {
        saveGoal({
          weekStart: bounds.weekStart,
          title: trimmed,
          priority,
          category: 'General',
          deadline: bounds.weekEnd,
        });
        showToast({ message: `Added goal "${trimmed}".` });
      } else if (tab === 'habit') {
        saveHabit({
          name: trimmed,
          category: 'Daily',
          targetDaysPerWeek: targetDays,
        });
        showToast({ message: `Added habit "${trimmed}".` });
      } else {
        addJournalEntry(bounds.weekStart, trimmed, 'Quick win');
        showToast({ message: 'Saved note for your Sunday check-in.' });
      }
      setText('');
      onRefresh();
      onClose();
    } catch {
      showToast({ message: 'Could not save item.', tone: 'error' });
    }
  };

  const jump = (dest: NavSection) => {
    onNavigate(dest);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 bg-zinc-950/60 backdrop-blur-xs">
      <div className="fixed inset-0" onClick={onClose} />
      <div className="relative z-10 w-full max-w-lg bg-white dark:bg-[#121817] border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between">
          <h2 className="font-display text-base font-semibold">Quick Add &amp; Jump</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="grid grid-cols-3 gap-1.5 p-1 bg-zinc-100 dark:bg-zinc-900 rounded-lg">
            {[
              { id: 'goal' as const, label: 'Goal', icon: Target },
              { id: 'habit' as const, label: 'Habit', icon: Repeat },
              { id: 'note' as const, label: 'Quick Note', icon: NotebookPen },
            ].map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTab(item.id);
                    setText('');
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-white dark:bg-zinc-800 text-teal-700 dark:text-teal-400 shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            <input
              type="text"
              autoFocus
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={
                tab === 'goal'
                  ? 'e.g., Ship the landing page draft...'
                  : tab === 'habit'
                  ? 'e.g., 15-minute morning stretch...'
                  : 'e.g., Felt sharp after blocking 2 focus hours...'
              }
              className="w-full min-h-[46px] px-4 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
            />

            <div className="flex items-center justify-between gap-3">
              {tab === 'goal' ? (
                <div className="flex items-center gap-1.5">
                  {(['high', 'medium', 'low'] as const).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPriority(p)}
                      className={`px-2.5 py-1 rounded-md text-xs capitalize font-medium border transition-colors ${
                        priority === p
                          ? 'border-teal-700 dark:border-teal-400 bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300'
                          : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              ) : tab === 'habit' ? (
                <label className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
                  <span>Target:</span>
                  <input
                    type="number"
                    min={1}
                    max={7}
                    value={targetDays}
                    onChange={(e) => setTargetDays(Math.max(1, Math.min(7, Number(e.target.value))))}
                    className="w-14 px-2 py-1 rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 font-mono tabular-nums text-xs"
                  />
                  <span>days/wk</span>
                </label>
              ) : (
                <span className="text-xs text-zinc-500">Saved to this week&apos;s notes</span>
              )}

              <button
                type="submit"
                disabled={!text.trim()}
                className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-zinc-950 text-xs font-semibold disabled:opacity-40 whitespace-nowrap"
              >
                Save {tab === 'goal' ? 'Goal' : tab === 'habit' ? 'Habit' : 'Note'}
              </button>
            </div>
          </form>

          <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 flex flex-wrap items-center gap-2">
            <span className="text-[11px] text-zinc-400 mr-1">Jump to:</span>
            {[
              { label: 'Weekly Check-In', target: 'review' as NavSection },
              { label: 'Past Weeks', target: 'calendar' as NavSection },
              { label: 'Progress Charts', target: 'analytics' as NavSection },
              { label: 'Print & Exports', target: 'reports' as NavSection },
            ].map((item) => (
              <button
                key={item.target}
                type="button"
                onClick={() => jump(item.target)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs text-zinc-600 dark:text-zinc-400 hover:text-teal-700 dark:hover:text-teal-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                <span>{item.label}</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
