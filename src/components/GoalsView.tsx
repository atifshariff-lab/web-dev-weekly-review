import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Columns3,
  List,
  Pencil,
  Plus,
  Search,
  SkipForward,
  Trash2,
} from 'lucide-react';
import type { Goal, GoalMilestone, GoalPriority, GoalStatus, UserProfile } from '../types';
import { addDays, formatGoalStatus, formatWeekRange, getWeekBounds } from '../lib/date';
import {
  carryGoalForward,
  deleteGoal,
  restoreGoal,
  saveGoal,
} from '../lib/storage';
import { useToast } from '../contexts/ToastContext';

interface GoalsViewProps {
  profile: UserProfile;
  goals: Goal[];
  onRefresh: () => void;
}

const BOARD_COLUMNS: Array<{ status: GoalStatus; label: string }> = [
  { status: 'pending', label: 'Planned' },
  { status: 'in_progress', label: 'In Progress' },
  { status: 'completed', label: 'Done' },
];

export function GoalsView({ profile, goals, onRefresh }: GoalsViewProps) {
  const { showToast } = useToast();
  const tz = profile.timezone || 'UTC';
  const currentBounds = useMemo(() => getWeekBounds(new Date(), tz), [tz]);

  const [viewMode, setViewMode] = useState<'board' | 'list'>('board');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | GoalStatus>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | GoalPriority>('all');
  const [quickTitle, setQuickTitle] = useState('');
  const [showFullForm, setShowFullForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<GoalStatus | null>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<GoalPriority>('medium');
  const [category, setCategory] = useState('General');
  const [weekStart, setWeekStart] = useState(currentBounds.weekStart);
  const [deadline, setDeadline] = useState(currentBounds.weekEnd);
  const [measurableTarget, setMeasurableTarget] = useState('');
  const [longTermObjective, setLongTermObjective] = useState('');
  const [milestoneInputs, setMilestoneInputs] = useState<Record<string, string>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [moveGoal, setMoveGoal] = useState<Goal | null>(null);
  const [moveTarget, setMoveTarget] = useState('');

  const filteredGoals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return goals.filter((g) => {
      if (viewMode === 'list' && statusFilter !== 'all' && g.status !== statusFilter) return false;
      if (viewMode === 'board' && g.status === 'carried_forward') return false;
      if (priorityFilter !== 'all' && g.priority !== priorityFilter) return false;
      if (q && !g.title.toLowerCase().includes(q) && !g.category.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [goals, statusFilter, priorityFilter, searchQuery, viewMode]);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setDescription('');
    setPriority('medium');
    setCategory('General');
    setWeekStart(currentBounds.weekStart);
    setDeadline(currentBounds.weekEnd);
    setMeasurableTarget('');
    setLongTermObjective('');
    setShowFullForm(false);
    setErrorMsg(null);
  };

  const openEdit = (goal: Goal) => {
    setEditingId(goal.id);
    setTitle(goal.title);
    setDescription(goal.description || '');
    setPriority(goal.priority);
    setCategory(goal.category || 'General');
    setWeekStart(goal.weekStart);
    setDeadline(goal.deadline || addDays(goal.weekStart, 6));
    setMeasurableTarget(goal.measurableTarget || '');
    setLongTermObjective(goal.longTermObjective || '');
    setShowFullForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickTitle.trim();
    if (!trimmed) return;
    setErrorMsg(null);
    try {
      saveGoal({
        weekStart: currentBounds.weekStart,
        slotIndex: goals.filter((g) => g.weekStart === currentBounds.weekStart).length,
        title: trimmed,
        priority: 'medium',
        category: 'General',
        deadline: currentBounds.weekEnd,
      });
      setQuickTitle('');
      onRefresh();
      showToast({ message: `Added goal "${trimmed}".` });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save goal.');
    }
  };

  const handleFullSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      setErrorMsg('Please enter a goal name.');
      return;
    }
    setErrorMsg(null);
    try {
      saveGoal({
        id: editingId ?? undefined,
        weekStart,
        title: trimmed,
        description,
        priority,
        category: category.trim() || 'General',
        deadline: deadline || addDays(weekStart, 6),
        measurableTarget,
        longTermObjective,
      });
      onRefresh();
      showToast({ message: editingId ? 'Goal updated.' : 'Goal added.' });
      resetForm();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save goal.');
    }
  };

  const moveToColumn = (goal: Goal, nextStatus: GoalStatus) => {
    if (goal.status === nextStatus) return;
    const nextProgress =
      nextStatus === 'completed'
        ? 100
        : nextStatus === 'in_progress'
        ? Math.max(goal.progress || 25, 25) < 100
          ? Math.max(goal.progress || 25, 25)
          : 50
        : 0;
    try {
      saveGoal({
        id: goal.id,
        weekStart: goal.weekStart,
        title: goal.title,
        status: nextStatus,
        progress: nextProgress,
      });
      onRefresh();
      showToast({ message: `Moved "${goal.title}" to ${formatGoalStatus(nextStatus)}.` });
    } catch {
      showToast({ message: 'Could not move goal.', tone: 'error' });
    }
  };

  const handleToggleDone = (goal: Goal) => {
    moveToColumn(goal, goal.status === 'completed' ? 'pending' : 'completed');
  };

  const handleProgressChange = (goal: Goal, nextProgress: number) => {
    try {
      const nextStatus: GoalStatus =
        nextProgress >= 100 ? 'completed' : nextProgress > 0 ? 'in_progress' : 'pending';
      saveGoal({
        id: goal.id,
        weekStart: goal.weekStart,
        title: goal.title,
        progress: nextProgress,
        status: nextStatus,
      });
      onRefresh();
    } catch {
      showToast({ message: 'Could not update progress.', tone: 'error' });
    }
  };

  const handleDelete = (goal: Goal) => {
    try {
      const removed = deleteGoal(goal.id);
      onRefresh();
      if (removed) {
        showToast({
          message: `Removed "${goal.title}"`,
          actionLabel: 'Undo',
          onAction: () => {
            try {
              restoreGoal(removed);
              onRefresh();
              showToast({ message: `Restored "${goal.title}"` });
            } catch {
              showToast({ message: 'Could not undo delete.', tone: 'error' });
            }
          },
        });
      }
    } catch {
      showToast({ message: 'Could not remove goal.', tone: 'error' });
    }
  };

  const handleAddMilestone = (goal: Goal) => {
    const text = (milestoneInputs[goal.id] || '').trim();
    if (!text) return;
    try {
      const nextMilestones: GoalMilestone[] = [
        ...(goal.milestones || []),
        { id: `m_${Date.now()}`, title: text, completed: false },
      ];
      saveGoal({
        id: goal.id,
        weekStart: goal.weekStart,
        title: goal.title,
        milestones: nextMilestones,
      });
      setMilestoneInputs((prev) => ({ ...prev, [goal.id]: '' }));
      onRefresh();
      showToast({ message: 'Step added!' });
    } catch {
      showToast({ message: 'Could not add step.', tone: 'error' });
    }
  };

  const handleToggleMilestone = (goal: Goal, milestoneId: string) => {
    try {
      const nextMilestones = (goal.milestones || []).map((m) =>
        m.id === milestoneId ? { ...m, completed: !m.completed } : m,
      );
      const completedCount = nextMilestones.filter((m) => m.completed).length;
      const pct = nextMilestones.length > 0 ? Math.round((completedCount / nextMilestones.length) * 100) : goal.progress;
      saveGoal({
        id: goal.id,
        weekStart: goal.weekStart,
        title: goal.title,
        milestones: nextMilestones,
        progress: pct,
        status: pct >= 100 ? 'completed' : pct > 0 ? 'in_progress' : 'pending',
      });
      onRefresh();
    } catch {
      showToast({ message: 'Could not update step.', tone: 'error' });
    }
  };

  const handleConfirmMove = (e: React.FormEvent) => {
    e.preventDefault();
    if (!moveGoal) return;
    const nextWs = addDays(moveGoal.weekStart, 7);
    try {
      carryGoalForward(moveGoal, nextWs, {
        measurableTarget: moveTarget.trim() || moveGoal.measurableTarget,
      });
      setMoveGoal(null);
      setMoveTarget('');
      onRefresh();
      showToast({ message: `Moved goal to week of ${formatWeekRange(nextWs)}.` });
    } catch {
      showToast({ message: 'Could not move goal.', tone: 'error' });
    }
  };

  const renderGoalCard = (goal: Goal, compact = false) => {
    const isDone = goal.status === 'completed';
    return (
      <article
        key={goal.id}
        draggable={viewMode === 'board'}
        onDragStart={() => setDraggingId(goal.id)}
        onDragEnd={() => {
          setDraggingId(null);
          setDragOverCol(null);
        }}
        className={`bg-white dark:bg-[#121817] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 space-y-3 transition-all ${
          viewMode === 'board' ? 'cursor-grab active:cursor-grabbing hover:border-teal-600/50' : ''
        } ${draggingId === goal.id ? 'opacity-40 scale-[0.98]' : ''}`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => handleToggleDone(goal)}
              aria-label={isDone ? 'Mark goal not done' : 'Mark goal done'}
              className="mt-0.5 shrink-0"
            >
              {isDone ? (
                <CheckCircle2 className="w-5 h-5 text-teal-600 dark:text-teal-400" />
              ) : (
                <Circle className="w-5 h-5 text-zinc-300 dark:text-zinc-600 hover:text-teal-600 transition-colors" />
              )}
            </button>
            <div className="min-w-0">
              <h3
                className={`text-sm font-semibold leading-snug ${
                  isDone ? 'line-through text-zinc-400' : 'text-zinc-900 dark:text-zinc-100'
                }`}
              >
                {goal.title}
              </h3>
              <div className="mt-1 text-xs text-zinc-500 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                <span className="capitalize">{goal.priority}</span>
                <span aria-hidden="true">·</span>
                <span>{goal.category}</span>
                {!compact && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{formatWeekRange(goal.weekStart)}</span>
                  </>
                )}
              </div>
              {goal.measurableTarget && (
                <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-300">
                  Target: {goal.measurableTarget}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-0.5 shrink-0">
            {goal.status !== 'completed' && goal.status !== 'carried_forward' && (
              <button
                type="button"
                onClick={() => {
                  setMoveGoal(goal);
                  setMoveTarget(goal.measurableTarget || '');
                }}
                title="Move to next week"
                aria-label="Move to next week"
                className="p-1.5 rounded-lg text-zinc-400 hover:text-teal-700 dark:hover:text-teal-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <SkipForward className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => openEdit(goal)}
              aria-label="Edit goal"
              className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => handleDelete(goal)}
              aria-label="Delete goal"
              className="p-1.5 rounded-lg text-zinc-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] text-zinc-500">
            <span>Progress</span>
            <span className="font-mono tabular-nums">{goal.progress}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={goal.progress}
            onChange={(e) => handleProgressChange(goal, Number(e.target.value))}
            className="w-full accent-teal-700 dark:accent-teal-400"
          />
        </div>

        {compact && (
          <div className="flex items-center gap-1.5 pt-1">
            {BOARD_COLUMNS.filter((c) => c.status !== goal.status).map((c) => (
              <button
                key={c.status}
                type="button"
                onClick={() => moveToColumn(goal, c.status)}
                className="px-2 py-1 rounded-md border border-zinc-200 dark:border-zinc-700 text-[11px] font-medium text-zinc-600 dark:text-zinc-400 hover:border-teal-600 hover:text-teal-700 dark:hover:text-teal-400 transition-colors"
              >
                → {c.label}
              </button>
            ))}
          </div>
        )}

        <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 space-y-2">
          {(goal.milestones || []).length > 0 && (
            <ul className="space-y-1.5">
              {goal.milestones.map((m) => (
                <li key={m.id}>
                  <button
                    type="button"
                    onClick={() => handleToggleMilestone(goal, m.id)}
                    className="flex items-center gap-2 text-xs text-left"
                  >
                    {m.completed ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                    ) : (
                      <Circle className="w-3.5 h-3.5 text-zinc-300 dark:text-zinc-600 shrink-0" />
                    )}
                    <span className={m.completed ? 'line-through text-zinc-400' : 'text-zinc-700 dark:text-zinc-300'}>
                      {m.title}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="flex gap-1.5">
            <input
              type="text"
              value={milestoneInputs[goal.id] || ''}
              onChange={(e) =>
                setMilestoneInputs((prev) => ({ ...prev, [goal.id]: e.target.value }))
              }
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddMilestone(goal);
                }
              }}
              placeholder="Add tiny step..."
              className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-xs"
            />
            <button
              type="button"
              onClick={() => handleAddMilestone(goal)}
              className="px-2.5 py-1.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-semibold shrink-0"
            >
              Add
            </button>
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight">Goals</h1>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Drag cards between columns or switch to List view for full history.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-zinc-200/60 dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => setViewMode('board')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                viewMode === 'board'
                  ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              <Columns3 className="w-3.5 h-3.5" />
              <span>Board</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                viewMode === 'list'
                  ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>List</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowFullForm((v) => !v)}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#121817] text-xs font-semibold hover:border-zinc-400 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{showFullForm ? 'Close' : 'Full Form'}</span>
          </button>
        </div>
      </div>

      <section className="bg-white dark:bg-[#121817] border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 sm:p-5 space-y-4">
        <form onSubmit={handleQuickAdd} className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={quickTitle}
            onChange={(e) => setQuickTitle(e.target.value)}
            placeholder="Type a goal for this week and press Enter..."
            className="flex-1 min-h-[42px] px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
          />
          <button
            type="submit"
            disabled={!quickTitle.trim()}
            className="min-h-[42px] px-5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-zinc-950 text-xs font-semibold disabled:opacity-40 whitespace-nowrap"
          >
            Add Goal
          </button>
        </form>

        {errorMsg && <p className="text-xs text-red-600 dark:text-red-400">{errorMsg}</p>}

        {showFullForm && (
          <form onSubmit={handleFullSubmit} className="pt-4 border-t border-zinc-100 dark:border-zinc-800 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Goal name</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Example: Finish my slides"
                  className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Bigger goal (optional)</label>
                <input
                  type="text"
                  value={longTermObjective}
                  onChange={(e) => setLongTermObjective(e.target.value)}
                  placeholder="Example: Ready for spring launch"
                  className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-sm"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Week</label>
                <input
                  type="date"
                  value={weekStart}
                  onChange={(e) => setWeekStart(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Importance</label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as GoalPriority)}
                  className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-xs"
                >
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Area</label>
                <input
                  type="text"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="Work, Health..."
                  className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Due date</label>
                <input
                  type="date"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-xs"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Measurable target (optional)</label>
              <input
                type="text"
                value={measurableTarget}
                onChange={(e) => setMeasurableTarget(e.target.value)}
                placeholder="Example: 3 walks this week"
                className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">Notes (optional)</label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="First small step..."
                className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-sm"
              />
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={resetForm}
                className="px-4 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-500 text-white dark:text-zinc-950 text-xs font-semibold"
              >
                {editingId ? 'Save Changes' : 'Save Goal'}
              </button>
            </div>
          </form>
        )}
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px] max-w-xs">
          <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter goals..."
            className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121817] text-xs"
          />
        </div>

        {viewMode === 'list' && (
          <div className="flex items-center gap-1 p-1 bg-zinc-200/60 dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800">
            {(['all', 'pending', 'in_progress', 'completed', 'carried_forward'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  statusFilter === st
                    ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400'
                }`}
              >
                {st === 'all' ? 'All' : formatGoalStatus(st)}
              </button>
            ))}
          </div>
        )}

        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value as 'all' | GoalPriority)}
          className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121817] text-xs font-medium"
        >
          <option value="all">All importance</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
      </div>

      {viewMode === 'board' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
          {BOARD_COLUMNS.map((col) => {
            const colGoals = filteredGoals.filter((g) => g.status === col.status);
            const isOver = dragOverCol === col.status;
            return (
              <div
                key={col.status}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverCol(col.status);
                }}
                onDragLeave={() => setDragOverCol(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  const goal = goals.find((g) => g.id === draggingId);
                  if (goal) moveToColumn(goal, col.status);
                  setDraggingId(null);
                  setDragOverCol(null);
                }}
                className={`rounded-2xl p-3.5 border transition-colors min-h-[260px] space-y-3 ${
                  isOver
                    ? 'border-teal-600 bg-teal-50/50 dark:bg-teal-950/20'
                    : 'border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-100/70 dark:bg-[#0e1412]'
                }`}
              >
                <div className="px-1 flex items-center justify-between">
                  <h2 className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">{col.label}</h2>
                  <span className="font-mono tabular-nums text-xs text-zinc-500">{colGoals.length}</span>
                </div>
                {colGoals.length === 0 ? (
                  <div className="py-10 text-center text-xs text-zinc-400 border border-dashed border-zinc-300/70 dark:border-zinc-700/70 rounded-xl">
                    Drop a goal here
                  </div>
                ) : (
                  <div className="space-y-3">{colGoals.map((g) => renderGoalCard(g, true))}</div>
                )}
              </div>
            );
          })}
        </div>
      ) : filteredGoals.length === 0 ? (
        <section className="bg-white dark:bg-[#121817] border border-zinc-200 dark:border-zinc-800 rounded-2xl p-10 text-center text-xs text-zinc-500">
          No goals match your filters yet.
        </section>
      ) : (
        <div className="space-y-4">{filteredGoals.map((g) => renderGoalCard(g, false))}</div>
      )}

      {moveGoal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/60">
          <form
            onSubmit={handleConfirmMove}
            className="w-full max-w-md bg-white dark:bg-[#121817] border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 space-y-4"
          >
            <h2 className="font-display text-lg font-semibold">Move goal to next week</h2>
            <p className="text-xs text-zinc-500">
              Moving <span className="font-semibold text-zinc-900 dark:text-zinc-100">{moveGoal.title}</span> to the week of{' '}
              {formatWeekRange(addDays(moveGoal.weekStart, 7))}.
            </p>
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                Target for next week (optional)
              </label>
              <input
                type="text"
                value={moveTarget}
                onChange={(e) => setMoveTarget(e.target.value)}
                placeholder="Keep current target or adjust..."
                className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-sm"
              />
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setMoveGoal(null)}
                className="px-4 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-500 text-white dark:text-zinc-950 text-xs font-semibold"
              >
                Move to next week
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
