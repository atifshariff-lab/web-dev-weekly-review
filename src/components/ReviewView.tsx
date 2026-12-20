import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Mic,
  MicOff,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { downloadWeekMarkdown, downloadWeekPdf } from '../lib/export';
import type {
  AiInsight,
  Goal,
  GoalPriority,
  GoalStatus,
  Habit,
  HabitLog,
  MoodValue,
  UserProfile,
  WeeklyReview,
} from '../types';
import {
  addDays,
  ALL_MOODS,
  computeProductivityScore,
  formatGoalStatus,
  formatReviewStatus,
  formatWeekRange,
  getWeekBounds,
  SIMPLE_MOODS,
  WIN_IDEAS,
} from '../lib/date';
import {
  carryGoalForward,
  saveGoal,
  saveInsight,
  saveReview,
} from '../lib/storage';
import { useToast } from '../contexts/ToastContext';

interface NextWeekSlot {
  id: string;
  title: string;
  priority: GoalPriority;
  status: GoalStatus;
  category: string;
  measurableTarget: string;
  deadline: string;
  description: string;
}

const STEPS = [
  { step: 1, label: '1. Wins', shortLabel: 'Wins' },
  { step: 2, label: '2. Roadblocks', shortLabel: 'Roadblocks' },
  { step: 3, label: '3. Next Week', shortLabel: 'Next Week' },
];

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface ReviewViewProps {
  profile: UserProfile;
  selectedWeekStart: string;
  onSelectWeek: (weekStart: string) => void;
  reviews: WeeklyReview[];
  goals: Goal[];
  habits: Habit[];
  habitLogs: HabitLog[];
  insights: AiInsight[];
  onRefresh: () => void;
}

export function ReviewView({
  profile,
  selectedWeekStart,
  onSelectWeek,
  reviews,
  goals,
  habits,
  habitLogs,
  insights,
  onRefresh,
}: ReviewViewProps) {
  const { showToast } = useToast();
  const tz = profile.timezone || 'UTC';
  const currentBounds = useMemo(() => getWeekBounds(new Date(), tz), [tz]);
  const weekEnd = addDays(selectedWeekStart, 6);
  const nextWeekStart = addDays(selectedWeekStart, 7);
  const nextWeekEnd = addDays(nextWeekStart, 6);

  const existingReview = useMemo(
    () => reviews.find((r) => r.weekStart === selectedWeekStart) ?? null,
    [reviews, selectedWeekStart],
  );
  const existingInsight = useMemo(
    () => insights.find((i) => i.weekStart === selectedWeekStart) ?? null,
    [insights, selectedWeekStart],
  );

  const weekGoals = useMemo(
    () => goals.filter((g) => g.weekStart === selectedWeekStart),
    [goals, selectedWeekStart],
  );
  const unfinishedGoals = useMemo(
    () => weekGoals.filter((g) => g.status === 'pending' || g.status === 'in_progress'),
    [weekGoals],
  );
  const activeHabits = useMemo(() => habits.filter((h) => !h.archived), [habits]);
  const weekHabitLogs = useMemo(
    () => habitLogs.filter((l) => l.completed && l.date >= selectedWeekStart && l.date <= weekEnd),
    [habitLogs, selectedWeekStart, weekEnd],
  );

  const [step, setStep] = useState<number>(1);
  const [wentWell, setWentWell] = useState('');
  const [achievements, setAchievements] = useState<string[]>([]);
  const [achievementInput, setAchievementInput] = useState('');
  const [achievementTags, setAchievementTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [showWinExtras, setShowWinExtras] = useState(false);

  const [mood, setMood] = useState<MoodValue>('neutral');
  const [weeklyRating, setWeeklyRating] = useState(7);
  const [energyLevel, setEnergyLevel] = useState(7);
  const [slipped, setSlipped] = useState('');
  const [unfinishedTasks, setUnfinishedTasks] = useState<string[]>([]);
  const [unfinishedInput, setUnfinishedInput] = useState('');
  const [obstacles, setObstacles] = useState<string[]>([]);
  const [obstacleInput, setObstacleInput] = useState('');
  const [distractions, setDistractions] = useState<string[]>([]);
  const [distractionInput, setDistractionInput] = useState('');
  const [improvementNotes, setImprovementNotes] = useState('');
  const [showRoadblockExtras, setShowRoadblockExtras] = useState(false);

  const [nextSlots, setNextSlots] = useState<NextWeekSlot[]>([]);
  const [expandedSlot, setExpandedSlot] = useState<number | null>(null);
  const [biggestAchievement, setBiggestAchievement] = useState('');
  const [biggestLesson, setBiggestLesson] = useState('');
  const [oneThingToImprove, setOneThingToImprove] = useState('');
  const [showTakeaways, setShowTakeaways] = useState(false);

  const [dirty, setDirty] = useState(false);
  const [savingState, setSavingState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [generatingAi, setGeneratingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [movingGoalId, setMovingGoalId] = useState<string | null>(null);
  const [listeningField, setListeningField] = useState<'wins' | 'roadblocks' | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const insightRef = useRef<HTMLElement | null>(null);
  const hydratedWeekRef = useRef<string>('');

  useEffect(() => {
    const hydrateKey = `${selectedWeekStart}_${existingReview?.updatedAt ?? 'none'}`;
    if (hydratedWeekRef.current === hydrateKey) return;
    hydratedWeekRef.current = hydrateKey;

    setWentWell(existingReview?.wentWell ?? '');
    setAchievements(existingReview?.achievements ?? []);
    setAchievementTags(existingReview?.achievementTags ?? []);
    setMood(existingReview?.mood ?? 'neutral');
    setWeeklyRating(existingReview?.weeklyRating ?? 7);
    setEnergyLevel(existingReview?.energyLevel ?? 7);
    setSlipped(existingReview?.slipped ?? '');
    setUnfinishedTasks(existingReview?.unfinishedTasks ?? []);
    setObstacles(existingReview?.obstacles ?? []);
    setDistractions(existingReview?.distractions ?? []);
    setImprovementNotes(existingReview?.improvementNotes ?? '');
    setBiggestAchievement(existingReview?.biggestAchievement ?? '');
    setBiggestLesson(existingReview?.biggestLesson ?? '');
    setOneThingToImprove(existingReview?.oneThingToImprove ?? '');

    const nextGoals = goals.filter((g) => g.weekStart === nextWeekStart).sort((a, b) => a.slotIndex - b.slotIndex);
    const builtSlots: NextWeekSlot[] = [0, 1, 2].map((idx) => {
      const existing = nextGoals[idx];
      return {
        id: existing?.id ?? '',
        title: existing?.title ?? '',
        priority: existing?.priority ?? (idx === 0 ? 'high' : 'medium'),
        status: existing?.status ?? 'pending',
        category: existing?.category ?? 'General',
        measurableTarget: existing?.measurableTarget ?? '',
        deadline: existing?.deadline ?? nextWeekEnd,
        description: existing?.description ?? '',
      };
    });
    setNextSlots(builtSlots);
    setDirty(false);
    setSavingState('idle');
    setSaveError(null);
    setAiError(null);
  }, [selectedWeekStart, existingReview, goals, nextWeekStart, nextWeekEnd]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  const stepDone = [
    Boolean(wentWell.trim() || achievements.length > 0),
    Boolean(slipped.trim() || obstacles.length > 0 || mood !== 'neutral'),
    nextSlots.some((s) => s.title.trim().length > 0),
  ];

  const persistDraft = (status: 'draft' | 'completed' | 'skipped', quiet = false): boolean => {
    setSavingState('saving');
    setSaveError(null);
    try {
      const score = computeProductivityScore({
        weeklyRating,
        weekGoals,
        habits,
        habitLogs,
        weekStart: selectedWeekStart,
      });

      saveReview({
        weekStart: selectedWeekStart,
        weekEnd,
        status,
        wentWell,
        achievements,
        achievementTags,
        slipped,
        unfinishedTasks,
        obstacles,
        distractions,
        improvementNotes,
        weeklyRating,
        mood,
        energyLevel,
        biggestAchievement,
        biggestLesson,
        oneThingToImprove,
        productivityScore: score,
      });

      const updatedSlots = [...nextSlots];
      updatedSlots.forEach((slot, idx) => {
        if (!slot.title.trim()) return;
        const saved = saveGoal({
          id: slot.id || `goal_${nextWeekStart}_slot_${idx}`,
          weekStart: nextWeekStart,
          slotIndex: idx,
          title: slot.title.trim(),
          description: slot.description,
          priority: slot.priority,
          category: slot.category || 'General',
          deadline: slot.deadline || nextWeekEnd,
          measurableTarget: slot.measurableTarget,
          status: slot.status || 'pending',
        });
        updatedSlots[idx] = { ...slot, id: saved.id };
      });
      setNextSlots(updatedSlots);
      setDirty(false);
      setSavingState('saved');
      onRefresh();
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not save check-in.';
      setSavingState('error');
      setSaveError(msg);
      if (!quiet) showToast({ message: msg, tone: 'error' });
      return false;
    }
  };

  useEffect(() => {
    if (!dirty) return;
    const timer = window.setTimeout(() => {
      persistDraft(existingReview?.status === 'completed' ? 'completed' : 'draft', true);
    }, 1500);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    dirty,
    wentWell,
    achievements,
    achievementTags,
    slipped,
    unfinishedTasks,
    obstacles,
    distractions,
    improvementNotes,
    weeklyRating,
    mood,
    energyLevel,
    biggestAchievement,
    biggestLesson,
    oneThingToImprove,
    nextSlots,
  ]);

  const handleGenerateAiSummary = async () => {
    setAiError(null);
    setGeneratingAi(true);
    try {
      const previousReviews = reviews
        .filter((r) => r.weekStart < selectedWeekStart && r.status === 'completed')
        .slice(0, 4)
        .map((r) => ({
          weekStart: r.weekStart,
          weeklyRating: r.weeklyRating,
          wentWell: r.wentWell.slice(0, 1000),
          slipped: r.slipped.slice(0, 1000),
          obstacles: (r.obstacles || []).slice(0, 10),
        }));

      const habitSummary = activeHabits.map((h) => ({
        name: h.name,
        targetDaysPerWeek: h.targetDaysPerWeek,
        completedDays: weekHabitLogs.filter((l) => l.habitId === h.id).length,
      }));

      const res = await fetch('/api/ai/analyze-review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          aiTone: profile.aiTone || 'analytical',
          currentReview: {
            weekStart: selectedWeekStart,
            weekEnd,
            wentWell,
            achievements,
            achievementTags,
            slipped,
            unfinishedTasks,
            obstacles,
            distractions,
            improvementNotes,
            weeklyRating,
            mood,
            energyLevel,
            biggestAchievement,
            biggestLesson,
            oneThingToImprove,
          },
          weekGoals: weekGoals.map((g) => ({
            title: g.title,
            priority: g.priority,
            status: g.status,
            progress: g.progress,
            measurableTarget: g.measurableTarget || '',
          })),
          nextWeekGoals: nextSlots
            .filter((s) => s.title.trim())
            .map((s) => ({
              title: s.title.trim(),
              priority: s.priority,
              measurableTarget: s.measurableTarget,
            })),
          habitSummary,
          previousReviews,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.analysis) {
        throw new Error(data.error || 'Could not create your AI summary right now.');
      }

      saveInsight({
        weekStart: selectedWeekStart,
        weeklySummary: data.analysis.weekly_summary,
        achievements: data.analysis.achievements || [],
        improvementAreas: data.analysis.improvement_areas || [],
        recurringObstacles: data.analysis.recurring_obstacles || [],
        productivityObservations: data.analysis.productivity_observations || '',
        goalAnalysis: data.analysis.goal_analysis || '',
        habitObservations: data.analysis.habit_observations || '',
        unfinishedGoalReasons: data.analysis.unfinished_goal_reasons || '',
        recommendations: data.analysis.recommendations || [],
        nextWeekStrategy: data.analysis.next_week_strategy || '',
        motivationalMessage: data.analysis.motivational_message || '',
        modelUsed: data.modelUsed || 'gemini-helium',
      });
      onRefresh();
      showToast({ message: 'AI summary ready.' });
      window.setTimeout(() => {
        insightRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 100);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Could not create your AI summary right now.');
    } finally {
      setGeneratingAi(false);
    }
  };

  const handleSaveForLater = () => {
    if (persistDraft('draft')) {
      showToast({ message: 'Draft saved for later.' });
    }
  };

  const handleSkipWeek = () => {
    if (persistDraft('skipped')) {
      showToast({ message: 'Marked this week as skipped.' });
    }
  };

  const handleComplete = async () => {
    const ok = persistDraft('completed');
    if (!ok) return;
    if (profile.aiEnabled) {
      showToast({ message: 'Check-in saved. Writing your AI summary...' });
      await handleGenerateAiSummary();
    } else {
      showToast({ message: 'Check-in saved.' });
    }
  };

  const toggleVoiceInput = (field: 'wins' | 'roadblocks') => {
    if (listeningField && recognitionRef.current) {
      recognitionRef.current.stop();
      setListeningField(null);
      if (listeningField === field) return;
    }

    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechRec) {
      showToast({ message: 'Voice input is not supported in this browser.', tone: 'error' });
      return;
    }

    const rec = new SpeechRec();
    rec.lang = 'en-US';
    rec.continuous = true;
    rec.interimResults = false;
    rec.onresult = (event) => {
      const last = event.results[event.results.length - 1];
      const transcript = last?.[0]?.transcript?.trim();
      if (!transcript) return;
      if (field === 'wins') {
        setWentWell((prev) => `${prev}${prev ? ' ' : ''}${transcript}`);
      } else {
        setSlipped((prev) => `${prev}${prev ? ' ' : ''}${transcript}`);
      }
      setDirty(true);
    };
    rec.onerror = () => setListeningField(null);
    rec.onend = () => setListeningField(null);
    recognitionRef.current = rec;
    setListeningField(field);
    rec.start();
  };

  const addChipItem = (
    value: string,
    setter: React.Dispatch<React.SetStateAction<string[]>>,
    clearInput: () => void,
  ) => {
    const trimmed = value.trim();
    if (!trimmed) return;
    setter((prev) => [...prev, trimmed]);
    clearInput();
    setDirty(true);
  };

  const removeChipItem = (idx: number, setter: React.Dispatch<React.SetStateAction<string[]>>) => {
    setter((prev) => prev.filter((_, i) => i !== idx));
    setDirty(true);
  };

  const handleMoveGoalNextWeek = (goal: Goal) => {
    setMovingGoalId(goal.id);
    try {
      carryGoalForward(goal, nextWeekStart);
      onRefresh();
      showToast({ message: `Moved "${goal.title}" to next week.` });
    } catch {
      showToast({ message: 'Could not move that goal. Please try again.', tone: 'error' });
    } finally {
      setMovingGoalId(null);
    }
  };

  const updateSlot = (idx: number, patch: Partial<NextWeekSlot>) => {
    setNextSlots((prev) => prev.map((item, i) => (i === idx ? { ...item, ...patch } : item)));
    setDirty(true);
  };

  const buildCurrentWeekExport = () => {
    const score = computeProductivityScore({
      weeklyRating,
      weekGoals,
      habits,
      habitLogs,
      weekStart: selectedWeekStart,
    });
    const draftReview: WeeklyReview = {
      id: selectedWeekStart,
      userId: profile.uid,
      weekStart: selectedWeekStart,
      weekEnd,
      status: existingReview?.status ?? 'draft',
      wentWell,
      achievements,
      achievementTags,
      slipped,
      unfinishedTasks,
      obstacles,
      distractions,
      improvementNotes,
      weeklyRating,
      mood,
      energyLevel,
      biggestAchievement,
      biggestLesson,
      oneThingToImprove,
      productivityScore: existingReview?.status === 'completed' ? existingReview.productivityScore : score,
      createdAt: existingReview?.createdAt ?? new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const plannedNextGoals: Goal[] = nextSlots
      .filter((s) => s.title.trim())
      .map((s, idx) => ({
        id: s.id || `next_${idx}`,
        userId: profile.uid,
        weekStart: nextWeekStart,
        slotIndex: idx,
        title: s.title.trim(),
        description: s.description,
        priority: s.priority,
        category: s.category || 'General',
        deadline: s.deadline || nextWeekEnd,
        measurableTarget: s.measurableTarget,
        longTermObjective: '',
        status: s.status || 'pending',
        progress: 0,
        milestones: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }));

    return {
      profile,
      weekStart: selectedWeekStart,
      weekEnd,
      review: draftReview,
      weekGoals: weekGoals.filter((g) => g.status !== 'carried_forward'),
      nextWeekGoals: plannedNextGoals,
      habits,
      habitLogs,
      insight: existingInsight,
    };
  };

  const handleExportPdf = () => {
    try {
      downloadWeekPdf(buildCurrentWeekExport());
      showToast({ message: 'Weekly PDF summary downloaded.' });
    } catch {
      showToast({ message: 'Could not create PDF export.', tone: 'error' });
    }
  };

  const handleExportMarkdown = () => {
    try {
      downloadWeekMarkdown(buildCurrentWeekExport());
      showToast({ message: 'Weekly Markdown file downloaded.' });
    } catch {
      showToast({ message: 'Could not create Markdown export.', tone: 'error' });
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <section className="bg-white dark:bg-[#121817] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
              Weekly Check-In
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
              <span>{formatWeekRange(selectedWeekStart, weekEnd)}</span>
              <span aria-hidden="true">·</span>
              <span>{formatReviewStatus(existingReview?.status)}</span>
              <span aria-hidden="true">·</span>
              <span className={savingState === 'error' ? 'text-red-600 dark:text-red-400' : ''}>
                {savingState === 'saving'
                  ? 'Saving...'
                  : savingState === 'error'
                  ? `Could not save: ${saveError}`
                  : dirty
                  ? 'Saving soon...'
                  : 'Saved automatically'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onSelectWeek(addDays(selectedWeekStart, -7))}
              aria-label="Previous week"
              className="p-2 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-slate-800"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onSelectWeek(currentBounds.weekStart)}
              className="px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium hover:bg-zinc-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              This week
            </button>
            <button
              type="button"
              onClick={() => onSelectWeek(addDays(selectedWeekStart, 7))}
              aria-label="Next week"
              className="p-2 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-slate-800"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="space-y-3" aria-label="Check-in steps">
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-500 dark:text-zinc-400">
            <div className="flex items-center gap-3">
              <span>Step {step} of 3</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {weekGoals.filter((g) => g.status === 'completed').length}/{weekGoals.length} goals done
              </span>
            </div>
          </div>
          <div className="h-1.5 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
            <div
              className="h-full bg-teal-700 dark:bg-teal-400 transition-all duration-200"
              style={{ width: `${(step / 3) * 100}%` }}
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            {STEPS.map((s, idx) => {
              const active = step === s.step;
              const filled = stepDone[idx];
              return (
                <button
                  key={s.step}
                  type="button"
                  onClick={() => setStep(s.step)}
                  className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-all whitespace-nowrap active:scale-[0.98] ${
                    active
                      ? 'bg-teal-700 dark:bg-teal-500 text-white dark:text-zinc-950'
                      : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700'
                  }`}
                >
                  {filled && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                  <span className="sm:hidden">{s.shortLabel}</span>
                  <span className="hidden sm:inline">{s.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {step === 1 && (
        <section className="bg-white dark:bg-[#121817] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                What went well this week?
              </h2>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                Big or small — even one good moment counts. Write casually, or tap to speak.
              </p>
            </div>
            <button
              type="button"
              onClick={() => toggleVoiceInput('wins')}
              className={`w-full sm:w-auto min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                listeningField === 'wins'
                  ? 'border-red-500 text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40'
                  : 'border-slate-300 dark:border-zinc-700 text-slate-800 dark:text-slate-200 hover:bg-zinc-50 dark:hover:bg-slate-800'
              }`}
            >
              {listeningField === 'wins' ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              <span>{listeningField === 'wins' ? 'Stop listening' : 'Speak instead of typing'}</span>
            </button>
          </div>

          <textarea
            rows={5}
            value={wentWell}
            onChange={(e) => {
              setWentWell(e.target.value);
              setDirty(true);
            }}
            placeholder="Example: I finished the report on Thursday, took three walks outside, and slept better this week."
            className="w-full p-4 text-sm sm:text-base rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-teal-600 leading-relaxed"
          />

          <div>
            <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-2">
              Need ideas? Tap any win to add it:
            </div>
            <div className="flex flex-wrap gap-2">
              {WIN_IDEAS.map((idea) => {
                const added = achievements.includes(idea);
                return (
                  <button
                    key={idea}
                    type="button"
                    onClick={() => {
                      if (!added) {
                        setAchievements((prev) => [...prev, idea]);
                        setDirty(true);
                        showToast({ message: 'Added to your wins list.' });
                      }
                    }}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                      added
                        ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                        : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-slate-700 dark:text-slate-300 hover:bg-zinc-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {added ? idea : `+ ${idea}`}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => setShowWinExtras((v) => !v)}
              className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline"
            >
              {showWinExtras ? 'Hide extra win details' : 'Add more details (optional)'}
              {(achievements.length > 0 || achievementTags.length > 0) &&
                ` (${achievements.length + achievementTags.length})`}
            </button>

            {showWinExtras && (
              <div className="mt-4 space-y-5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Specific wins ({achievements.length})
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={achievementInput}
                      onChange={(e) => setAchievementInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addChipItem(achievementInput, setAchievements, () => setAchievementInput(''));
                        }
                      }}
                      placeholder="Add a specific win and press Enter..."
                      className="flex-1 min-h-[40px] px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => addChipItem(achievementInput, setAchievements, () => setAchievementInput(''))}
                      className="px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-semibold"
                    >
                      Add
                    </button>
                  </div>
                  {achievements.length > 0 && (
                    <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
                      {achievements.map((item, idx) => (
                        <li key={`${item}-${idx}`} className="py-1.5 flex items-center justify-between gap-2 text-xs">
                          <span>{item}</span>
                          <button
                            type="button"
                            onClick={() => removeChipItem(idx, setAchievements)}
                            aria-label="Remove win"
                            className="text-slate-400 hover:text-red-600 p-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Themes or areas ({achievementTags.length})
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={tagInput}
                      onChange={(e) => setTagInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addChipItem(tagInput, setAchievementTags, () => setTagInput(''));
                        }
                      }}
                      placeholder="Work, Health, Family..."
                      className="flex-1 min-h-[40px] px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => addChipItem(tagInput, setAchievementTags, () => setTagInput(''))}
                      className="px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-semibold"
                    >
                      Add
                    </button>
                  </div>
                  {achievementTags.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {achievementTags.map((tag, idx) => (
                        <span
                          key={`${tag}-${idx}`}
                          className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300"
                        >
                          <span>{tag}</span>
                          <button
                            type="button"
                            onClick={() => removeChipItem(idx, setAchievementTags)}
                            aria-label="Remove tag"
                            className="text-slate-400 hover:text-red-600"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {step === 2 && (
        <section className="bg-white dark:bg-[#121817] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 sm:p-6 space-y-6">
          <div>
            <h2 className="font-display text-lg font-semibold text-zinc-900 dark:text-zinc-100">
              How did this week feel?
            </h2>
            <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-3">
              {SIMPLE_MOODS.map((m) => {
                const selected = mood === m.value;
                return (
                  <button
                    key={m.value}
                    type="button"
                    onClick={() => {
                      setMood(m.value);
                      setDirty(true);
                    }}
                    className={`p-4 rounded-xl border text-left transition-colors ${
                      selected
                        ? 'border-teal-700 bg-teal-50/70 dark:bg-teal-950/30 text-zinc-900 dark:text-zinc-100'
                        : 'border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <div className="text-sm font-semibold">{m.label}</div>
                    <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">{m.helper}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div>
              <div className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
                <span>Weekly rating</span>
                <span className="font-mono tabular-nums font-semibold text-zinc-900 dark:text-zinc-100">
                  {weeklyRating} / 10
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={10}
                value={weeklyRating}
                onChange={(e) => {
                  setWeeklyRating(Number(e.target.value));
                  setDirty(true);
                }}
                className="w-full accent-teal-700"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
                <span>Energy level</span>
                <span className="font-mono tabular-nums font-semibold text-zinc-900 dark:text-zinc-100">
                  {energyLevel} / 10
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={10}
                value={energyLevel}
                onChange={(e) => {
                  setEnergyLevel(Number(e.target.value));
                  setDirty(true);
                }}
                className="w-full accent-teal-700"
              />
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h3 className="font-display text-base font-semibold text-zinc-900 dark:text-zinc-100">
                What got in the way or slipped?
              </h3>
              <button
                type="button"
                onClick={() => toggleVoiceInput('roadblocks')}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                  listeningField === 'roadblocks'
                    ? 'border-red-500 text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40'
                    : 'border-slate-300 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-slate-800'
                }`}
              >
                {listeningField === 'roadblocks' ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                <span>{listeningField === 'roadblocks' ? 'Stop' : 'Speak'}</span>
              </button>
            </div>
            <textarea
              rows={4}
              value={slipped}
              onChange={(e) => {
                setSlipped(e.target.value);
                setDirty(true);
              }}
              placeholder="Example: Meetings ran long on Wednesday, so I skipped my evening walk and put off laundry."
              className="w-full p-4 text-sm sm:text-base rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-teal-600 leading-relaxed"
            />
          </div>

          {unfinishedGoals.length > 0 && (
            <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 space-y-2">
              <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Unfinished goals from this week
              </h3>
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {unfinishedGoals.map((goal) => (
                  <li key={goal.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                        {goal.title}
                      </div>
                      <div className="text-xs text-zinc-500">
                        {formatGoalStatus(goal.status)} · <span className="font-mono tabular-nums">{goal.progress}%</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={movingGoalId === goal.id}
                      onClick={() => handleMoveGoalNextWeek(goal)}
                      className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium hover:bg-zinc-50 dark:hover:bg-slate-800 whitespace-nowrap disabled:opacity-50"
                    >
                      {movingGoalId === goal.id ? 'Moving...' : 'Move to next week'}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => setShowRoadblockExtras((v) => !v)}
              className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline"
            >
              {showRoadblockExtras ? 'Hide extra details' : 'Add more details (optional)'}
            </button>

            {showRoadblockExtras && (
              <div className="mt-4 space-y-5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Pick a more specific mood
                  </label>
                  <select
                    value={mood}
                    onChange={(e) => {
                      setMood(e.target.value as MoodValue);
                      setDirty(true);
                    }}
                    className="w-full sm:w-64 min-h-[40px] px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-sm"
                  >
                    {ALL_MOODS.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>

                {[
                  {
                    label: 'Left unfinished',
                    placeholder: 'A task that waited...',
                    value: unfinishedInput,
                    setValue: setUnfinishedInput,
                    items: unfinishedTasks,
                    setItems: setUnfinishedTasks,
                  },
                  {
                    label: 'Main blockers',
                    placeholder: 'What held you back?',
                    value: obstacleInput,
                    setValue: setObstacleInput,
                    items: obstacles,
                    setItems: setObstacles,
                  },
                  {
                    label: 'Distractions',
                    placeholder: 'Social media, noise...',
                    value: distractionInput,
                    setValue: setDistractionInput,
                    items: distractions,
                    setItems: setDistractions,
                  },
                ].map((group) => (
                  <div key={group.label}>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      {group.label} ({group.items.length})
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={group.value}
                        onChange={(e) => group.setValue(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addChipItem(group.value, group.setItems, () => group.setValue(''));
                          }
                        }}
                        placeholder={group.placeholder}
                        className="flex-1 min-h-[40px] px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => addChipItem(group.value, group.setItems, () => group.setValue(''))}
                        aria-label={`Add ${group.label}`}
                        className="px-3 rounded-lg bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-900"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                    {group.items.length > 0 && (
                      <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
                        {group.items.map((item, idx) => (
                          <li key={`${item}-${idx}`} className="py-1.5 flex items-center justify-between gap-2 text-xs">
                            <span>{item}</span>
                            <button
                              type="button"
                              onClick={() => removeChipItem(idx, group.setItems)}
                              aria-label="Remove item"
                              className="text-slate-400 hover:text-red-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Notes for improvement
                  </label>
                  <textarea
                    rows={2}
                    value={improvementNotes}
                    onChange={(e) => {
                      setImprovementNotes(e.target.value);
                      setDirty(true);
                    }}
                    placeholder="What could make next week smoother?"
                    className="w-full p-3 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                  />
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {step === 3 && (
        <section className="bg-white dark:bg-[#121817] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 sm:p-6 space-y-6">
          <div>
            <h2 className="font-display text-lg font-semibold text-zinc-900 dark:text-zinc-100">
              Top 3 goals for next week
            </h2>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Week of {formatWeekRange(nextWeekStart, nextWeekEnd)}. Keep them small and clear.
            </p>
          </div>

          <div className="space-y-4">
            {nextSlots.map((slot, idx) => {
              const isOpen = expandedSlot === idx;
              const placeholders = [
                'Example: Finish my presentation slides',
                'Example: Call the dentist',
                'Example: Walk 20 minutes, 3 times',
              ];
              return (
                <div
                  key={idx}
                  className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#0d1211] space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor={`next-goal-${idx}`}
                      className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Goal {idx + 1}
                    </label>
                    <button
                      type="button"
                      onClick={() => setExpandedSlot(isOpen ? null : idx)}
                      className="text-xs text-teal-700 dark:text-teal-400 hover:underline"
                    >
                      {isOpen ? 'Hide details' : 'More details'}
                    </button>
                  </div>
                  <input
                    id={`next-goal-${idx}`}
                    type="text"
                    value={slot.title}
                    onChange={(e) => updateSlot(idx, { title: e.target.value })}
                    placeholder={placeholders[idx]}
                    className="w-full min-h-[42px] px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#121817] text-sm text-zinc-900 dark:text-zinc-100"
                  />

                  {isOpen && (
                    <div className="pt-2 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-xs text-zinc-500 mb-1">Importance</label>
                          <select
                            value={slot.priority}
                            onChange={(e) => updateSlot(idx, { priority: e.target.value as GoalPriority })}
                            className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#121817] text-xs"
                          >
                            <option value="high">High importance</option>
                            <option value="medium">Medium importance</option>
                            <option value="low">Low importance</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs text-zinc-500 mb-1">Area</label>
                          <input
                            type="text"
                            value={slot.category}
                            onChange={(e) => updateSlot(idx, { category: e.target.value })}
                            placeholder="Work, Health..."
                            className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#121817] text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-xs text-zinc-500 mb-1">Due date</label>
                          <input
                            type="date"
                            value={slot.deadline}
                            onChange={(e) => updateSlot(idx, { deadline: e.target.value })}
                            className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#121817] text-xs"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs text-zinc-500 mb-1">How you&apos;ll know it&apos;s done</label>
                        <input
                          type="text"
                          value={slot.measurableTarget}
                          onChange={(e) => updateSlot(idx, { measurableTarget: e.target.value })}
                          placeholder="Example: 3 walks"
                          className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#121817] text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-zinc-500 mb-1">Notes (optional)</label>
                        <textarea
                          rows={2}
                          value={slot.description}
                          onChange={(e) => updateSlot(idx, { description: e.target.value })}
                          placeholder="First small step to get started..."
                          className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#121817] text-xs"
                        />
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => setShowTakeaways((v) => !v)}
              className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline"
            >
              {showTakeaways ? 'Hide key takeaways' : 'Add key takeaways (optional)'}
            </button>

            {showTakeaways && (
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Biggest win
                  </label>
                  <input
                    type="text"
                    value={biggestAchievement}
                    onChange={(e) => {
                      setBiggestAchievement(e.target.value);
                      setDirty(true);
                    }}
                    placeholder="What you're proudest of"
                    className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Biggest lesson
                  </label>
                  <input
                    type="text"
                    value={biggestLesson}
                    onChange={(e) => {
                      setBiggestLesson(e.target.value);
                      setDirty(true);
                    }}
                    placeholder="One thing you learned"
                    className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    One small change
                  </label>
                  <input
                    type="text"
                    value={oneThingToImprove}
                    onChange={(e) => {
                      setOneThingToImprove(e.target.value);
                      setDirty(true);
                    }}
                    placeholder="What to tweak next week"
                    className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-xs"
                  />
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {step > 1 && (
            <button
              type="button"
              onClick={() => setStep((s) => s - 1)}
              className="min-h-[42px] px-4 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-semibold hover:bg-zinc-50 dark:hover:bg-slate-800"
            >
              Back
            </button>
          )}
          <button
            type="button"
            onClick={handleSaveForLater}
            className="min-h-[42px] px-4 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium hover:bg-zinc-50 dark:hover:bg-slate-800"
          >
            Save for later
          </button>
          <button
            type="button"
            onClick={handleSkipWeek}
            className="min-h-[42px] px-3 py-2 rounded-lg text-xs font-medium text-zinc-500 hover:text-slate-800 dark:hover:text-slate-200"
          >
            Skip this week
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportPdf}
            title="Export this week as PDF"
            className="min-h-[42px] inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium hover:bg-zinc-50 dark:hover:bg-zinc-800 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>PDF</span>
          </button>
          <button
            type="button"
            onClick={handleExportMarkdown}
            title="Export this week as Markdown"
            className="min-h-[42px] inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium hover:bg-zinc-50 dark:hover:bg-zinc-800 whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>.md</span>
          </button>
          {step === 1 && (
            <button
              type="button"
              onClick={() => setStep(2)}
              className="min-h-[42px] px-5 py-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-zinc-950 text-xs font-semibold"
            >
              Next: Roadblocks
            </button>
          )}
          {step === 2 && (
            <button
              type="button"
              onClick={() => setStep(3)}
              className="min-h-[42px] px-5 py-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-zinc-950 text-xs font-semibold"
            >
              Next: Next Week
            </button>
          )}
          {step === 3 && (
            <button
              type="button"
              disabled={generatingAi}
              onClick={handleComplete}
              className="min-h-[42px] px-5 py-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-zinc-950 text-xs font-semibold disabled:opacity-60"
            >
              {generatingAi
                ? 'Writing your summary...'
                : existingInsight
                ? 'Save & Update My AI Summary'
                : 'Save & Get My AI Summary'}
            </button>
          )}
        </div>
      </div>

      {(existingInsight || generatingAi || aiError) && (
        <section
          ref={insightRef}
          className="bg-white dark:bg-[#121817] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 sm:p-6 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 dark:border-zinc-800 pb-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                Your AI Summary · {formatWeekRange(selectedWeekStart, weekEnd)}
              </h2>
            </div>
            <button
              type="button"
              disabled={generatingAi}
              onClick={handleGenerateAiSummary}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-50 whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${generatingAi ? 'animate-spin' : ''}`} />
              <span>Refresh summary</span>
            </button>
          </div>

          {generatingAi && (
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Reading your notes and preparing simple suggestions for next week...
            </p>
          )}

          {aiError && (
            <div className="p-4 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300">
              <div className="font-semibold">
                We couldn&apos;t finish the AI summary (your check-in is safely saved)
              </div>
              <p className="mt-1 text-xs">{aiError}</p>
              <button
                type="button"
                onClick={handleGenerateAiSummary}
                className="mt-3 px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold"
              >
                Try again
              </button>
            </div>
          )}

          {existingInsight && !generatingAi && (
            <div className="space-y-5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
              <p className="text-zinc-900 dark:text-zinc-100 font-medium">{existingInsight.weeklySummary}</p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {existingInsight.achievements.length > 0 && (
                  <div>
                    <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 mb-2">
                      Key achievements
                    </h3>
                    <ul className="space-y-1.5 list-disc pl-4 text-xs">
                      {existingInsight.achievements.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {existingInsight.improvementAreas.length > 0 && (
                  <div>
                    <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 mb-2">
                      Areas to improve
                    </h3>
                    <ul className="space-y-1.5 list-disc pl-4 text-xs">
                      {existingInsight.improvementAreas.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {existingInsight.recurringObstacles.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 mb-2">
                    Recurring obstacles
                  </h3>
                  <ul className="space-y-1.5 list-disc pl-4 text-xs">
                    {existingInsight.recurringObstacles.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs pt-2 border-t border-zinc-100 dark:border-zinc-800">
                <div className="space-y-2">
                  <div>
                    <span className="font-semibold text-zinc-900 dark:text-zinc-100">Energy &amp; rhythm: </span>
                    {existingInsight.productivityObservations}
                  </div>
                  {existingInsight.habitObservations && (
                    <div>
                      <span className="font-semibold text-zinc-900 dark:text-zinc-100">Habits: </span>
                      {existingInsight.habitObservations}
                    </div>
                  )}
                </div>
                <div className="space-y-2">
                  <div>
                    <span className="font-semibold text-zinc-900 dark:text-zinc-100">Goals: </span>
                    {existingInsight.goalAnalysis}
                  </div>
                  {existingInsight.unfinishedGoalReasons && (
                    <div>
                      <span className="font-semibold text-zinc-900 dark:text-zinc-100">What slipped: </span>
                      {existingInsight.unfinishedGoalReasons}
                    </div>
                  )}
                </div>
              </div>

              {existingInsight.recommendations.length > 0 && (
                <div className="p-4 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
                  <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 mb-2">
                    Recommendations for next week
                  </h3>
                  <ul className="space-y-1.5 list-disc pl-4 text-xs">
                    {existingInsight.recommendations.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="space-y-2 text-xs">
                <p>
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100">Next week&apos;s plan: </span>
                  {existingInsight.nextWeekStrategy}
                </p>
                <p className="italic text-zinc-500 dark:text-zinc-400">{existingInsight.motivationalMessage}</p>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
