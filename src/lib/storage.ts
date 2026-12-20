import type {
  AchievementBadge,
  AiInsight,
  AppNotification,
  CoachMessage,
  Goal,
  GoalMilestone,
  GoalPriority,
  GoalStatus,
  Habit,
  HabitLog,
  JournalEntry,
  UserProfile,
  WeeklyReview,
  WorkspaceStore,
} from '../types';
import { addDays, getBrowserTimezone, getWeekBounds, isValidDateStr } from './date';

export const LOCAL_UID = 'local-user';
const STORE_KEY = 'weekly_review_workspace_v1';

function emptyStore(): WorkspaceStore {
  return {
    profile: null,
    weeklyReviews: {},
    goals: {},
    habits: {},
    habitLogs: {},
    aiInsights: {},
    coachMessages: {},
    notifications: {},
    journalEntries: {},
    achievements: {},
  };
}

function nowIso(): string {
  return new Date().toISOString();
}

function sanitizeId(raw: string, fallback = 'item'): string {
  const clean = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return clean || fallback;
}

function sanitizeStringArray(arr: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .map((item) => String(item ?? '').trim().slice(0, maxLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

function readStore(): WorkspaceStore {
  if (typeof window === 'undefined') return emptyStore();
  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    if (!raw) return emptyStore();
    const parsed = JSON.parse(raw) as Partial<WorkspaceStore>;
    return {
      profile: parsed.profile ?? null,
      weeklyReviews: parsed.weeklyReviews ?? {},
      goals: parsed.goals ?? {},
      habits: parsed.habits ?? {},
      habitLogs: parsed.habitLogs ?? {},
      aiInsights: parsed.aiInsights ?? {},
      coachMessages: parsed.coachMessages ?? {},
      notifications: parsed.notifications ?? {},
      journalEntries: parsed.journalEntries ?? {},
      achievements: parsed.achievements ?? {},
    };
  } catch {
    return emptyStore();
  }
}

function writeStore(store: WorkspaceStore): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(STORE_KEY, JSON.stringify(store));
}

function sortByField<T>(items: T[], key: keyof T, direction: 'asc' | 'desc', limit: number): T[] {
  const copy = [...items].sort((a, b) => {
    const av = String(a[key] ?? '');
    const bv = String(b[key] ?? '');
    return direction === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
  });
  return copy.slice(0, limit);
}

export function getOrInitProfile(): UserProfile {
  const store = readStore();
  if (store.profile) return store.profile;
  const ts = nowIso();
  const profile: UserProfile = {
    uid: LOCAL_UID,
    email: '',
    displayName: 'Member',
    photoURL: '',
    timezone: getBrowserTimezone(),
    reminderDay: 'Sunday',
    reminderTime: '19:00',
    inAppNotifications: true,
    emailNotifications: false,
    browserNotifications: false,
    followUpReminder: true,
    theme: 'light',
    aiEnabled: true,
    aiTone: 'analytical',
    createdAt: ts,
    updatedAt: ts,
  };
  store.profile = profile;
  writeStore(store);
  return profile;
}

export function updateProfile(patch: Partial<UserProfile>): UserProfile {
  const store = readStore();
  const current = store.profile ?? getOrInitProfile();
  const updated: UserProfile = {
    ...current,
    ...patch,
    uid: current.uid,
    updatedAt: nowIso(),
  };
  store.profile = updated;
  writeStore(store);
  return updated;
}

export function listReviews(): WeeklyReview[] {
  const store = readStore();
  return sortByField(Object.values(store.weeklyReviews), 'weekStart', 'desc', 104);
}

export function saveReview(review: Omit<WeeklyReview, 'id' | 'userId' | 'createdAt' | 'updatedAt'>): WeeklyReview {
  if (!isValidDateStr(review.weekStart)) {
    throw new Error('Week start date must be in YYYY-MM-DD format.');
  }
  const store = readStore();
  const existing = store.weeklyReviews[review.weekStart];
  const ts = nowIso();
  const saved: WeeklyReview = {
    ...review,
    id: review.weekStart,
    userId: LOCAL_UID,
    wentWell: (review.wentWell || '').slice(0, 5000),
    slipped: (review.slipped || '').slice(0, 5000),
    improvementNotes: (review.improvementNotes || '').slice(0, 3000),
    biggestAchievement: (review.biggestAchievement || '').slice(0, 500),
    biggestLesson: (review.biggestLesson || '').slice(0, 500),
    oneThingToImprove: (review.oneThingToImprove || '').slice(0, 500),
    achievements: sanitizeStringArray(review.achievements, 20, 300),
    achievementTags: sanitizeStringArray(review.achievementTags, 15, 60),
    unfinishedTasks: sanitizeStringArray(review.unfinishedTasks, 20, 300),
    obstacles: sanitizeStringArray(review.obstacles, 20, 300),
    distractions: sanitizeStringArray(review.distractions, 20, 300),
    weeklyRating: Math.max(1, Math.min(10, Math.round(review.weeklyRating || 7))),
    energyLevel: Math.max(1, Math.min(10, Math.round(review.energyLevel || 7))),
    productivityScore: Math.max(0, Math.min(100, Math.round(review.productivityScore || 0))),
    createdAt: existing?.createdAt ?? ts,
    updatedAt: ts,
  };
  store.weeklyReviews[saved.id] = saved;
  writeStore(store);
  return saved;
}

export function listGoals(): Goal[] {
  const store = readStore();
  return sortByField(Object.values(store.goals), 'weekStart', 'desc', 250);
}

export function saveGoal(input: {
  id?: string;
  weekStart: string;
  slotIndex?: number;
  title: string;
  description?: string;
  priority?: GoalPriority;
  category?: string;
  deadline?: string;
  measurableTarget?: string;
  longTermObjective?: string;
  status?: GoalStatus;
  progress?: number;
  milestones?: GoalMilestone[];
}): Goal {
  const title = (input.title || '').trim().slice(0, 200);
  if (!title) throw new Error('Goal name cannot be empty.');
  const store = readStore();
  const id = sanitizeId(input.id || `goal_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
  const existing = store.goals[id];
  const ts = nowIso();
  const status: GoalStatus = input.status ?? existing?.status ?? 'pending';
  const progress =
    status === 'completed'
      ? 100
      : typeof input.progress === 'number'
      ? Math.max(0, Math.min(100, Math.round(input.progress)))
      : existing?.progress ?? 0;

  const saved: Goal = {
    id,
    userId: LOCAL_UID,
    weekStart: isValidDateStr(input.weekStart) ? input.weekStart : getWeekBounds().weekStart,
    slotIndex: typeof input.slotIndex === 'number' ? input.slotIndex : existing?.slotIndex ?? 0,
    title,
    description: (input.description ?? existing?.description ?? '').slice(0, 2000),
    priority: input.priority ?? existing?.priority ?? 'medium',
    category: (input.category ?? existing?.category ?? 'General').trim().slice(0, 60) || 'General',
    deadline: input.deadline && isValidDateStr(input.deadline) ? input.deadline : addDays(input.weekStart, 6),
    measurableTarget: (input.measurableTarget ?? existing?.measurableTarget ?? '').slice(0, 300),
    longTermObjective: (input.longTermObjective ?? existing?.longTermObjective ?? '').slice(0, 200),
    status,
    progress,
    milestones: (input.milestones ?? existing?.milestones ?? []).slice(0, 15).map((m) => ({
      id: sanitizeId(m.id || `m_${Math.random().toString(36).slice(2, 7)}`),
      title: String(m.title || '').trim().slice(0, 200),
      completed: Boolean(m.completed),
    })),
    carriedFromGoalId: existing?.carriedFromGoalId,
    carriedToWeekStart: existing?.carriedToWeekStart,
    createdAt: existing?.createdAt ?? ts,
    updatedAt: ts,
  };
  store.goals[id] = saved;
  writeStore(store);
  return saved;
}

export function deleteGoal(id: string): Goal | null {
  const store = readStore();
  const removed = store.goals[id] ?? null;
  if (removed) {
    delete store.goals[id];
    writeStore(store);
  }
  return removed;
}

export function restoreGoal(goal: Goal): void {
  const store = readStore();
  store.goals[goal.id] = goal;
  writeStore(store);
}

export function carryGoalForward(
  goal: Goal,
  targetWeekStart: string,
  overrides?: { measurableTarget?: string; priority?: GoalPriority; description?: string },
): string {
  const store = readStore();
  const ts = nowIso();
  const newId = sanitizeId(`goal_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  if (store.goals[goal.id]) {
    store.goals[goal.id] = {
      ...store.goals[goal.id],
      status: 'carried_forward',
      carriedToWeekStart: targetWeekStart,
      updatedAt: ts,
    };
  }
  store.goals[newId] = {
    id: newId,
    userId: LOCAL_UID,
    weekStart: targetWeekStart,
    slotIndex: goal.slotIndex,
    title: goal.title,
    description: (overrides?.description ?? goal.description ?? '').slice(0, 2000),
    priority: overrides?.priority ?? goal.priority,
    category: goal.category || 'General',
    deadline: addDays(targetWeekStart, 6),
    measurableTarget: (overrides?.measurableTarget ?? goal.measurableTarget ?? '').slice(0, 300),
    longTermObjective: goal.longTermObjective ?? '',
    status: 'pending',
    progress: goal.progress < 100 ? Math.max(0, Math.min(100, Math.round(goal.progress))) : 0,
    milestones: (goal.milestones || []).map((m) => ({ ...m })),
    carriedFromGoalId: goal.id,
    createdAt: ts,
    updatedAt: ts,
  };
  writeStore(store);
  return newId;
}

export function listHabits(): Habit[] {
  const store = readStore();
  return Object.values(store.habits).slice(0, 50);
}

export function saveHabit(input: {
  id?: string;
  name: string;
  description?: string;
  category?: string;
  targetDaysPerWeek?: number;
  archived?: boolean;
}): Habit {
  const name = (input.name || '').trim().slice(0, 120);
  if (!name) throw new Error('Habit name cannot be empty.');
  const store = readStore();
  const id = sanitizeId(input.id || `habit_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
  const existing = store.habits[id];
  const ts = nowIso();
  const saved: Habit = {
    id,
    userId: LOCAL_UID,
    name,
    description: (input.description ?? existing?.description ?? '').slice(0, 500),
    category: (input.category ?? existing?.category ?? 'Daily').trim().slice(0, 60) || 'Daily',
    targetDaysPerWeek: Math.max(1, Math.min(7, Math.round(input.targetDaysPerWeek ?? existing?.targetDaysPerWeek ?? 5))),
    archived: Boolean(input.archived ?? existing?.archived ?? false),
    createdAt: existing?.createdAt ?? ts,
    updatedAt: ts,
  };
  store.habits[id] = saved;
  writeStore(store);
  return saved;
}

export function deleteHabit(id: string): { habit: Habit; logs: HabitLog[] } | null {
  const store = readStore();
  const habit = store.habits[id];
  if (!habit) return null;
  const logs = Object.values(store.habitLogs).filter((l) => l.habitId === id);
  delete store.habits[id];
  for (const log of logs) {
    delete store.habitLogs[log.id];
  }
  writeStore(store);
  return { habit, logs };
}

export function restoreHabit(habit: Habit, logs: HabitLog[]): void {
  const store = readStore();
  store.habits[habit.id] = habit;
  for (const log of logs) {
    store.habitLogs[log.id] = log;
  }
  writeStore(store);
}

export function listHabitLogs(): HabitLog[] {
  const store = readStore();
  return sortByField(Object.values(store.habitLogs), 'date', 'desc', 600);
}

export function setHabitLog(habitId: string, date: string, completed: boolean): void {
  if (!isValidDateStr(date)) throw new Error('Habit log date must be YYYY-MM-DD.');
  const store = readStore();
  const key = sanitizeId(`${habitId}_${date}`);
  const existing = store.habitLogs[key];
  const ts = nowIso();
  store.habitLogs[key] = {
    id: key,
    userId: LOCAL_UID,
    habitId,
    date,
    completed: Boolean(completed),
    createdAt: existing?.createdAt ?? ts,
    updatedAt: ts,
  };
  writeStore(store);
}

export function listInsights(): AiInsight[] {
  const store = readStore();
  return sortByField(Object.values(store.aiInsights), 'weekStart', 'desc', 52);
}

export function saveInsight(insight: Omit<AiInsight, 'id' | 'userId' | 'createdAt' | 'updatedAt'>): AiInsight {
  if (!isValidDateStr(insight.weekStart)) {
    throw new Error('Insight weekStart must be YYYY-MM-DD.');
  }
  const store = readStore();
  const existing = store.aiInsights[insight.weekStart];
  const ts = nowIso();
  const saved: AiInsight = {
    ...insight,
    id: insight.weekStart,
    userId: LOCAL_UID,
    achievements: sanitizeStringArray(insight.achievements, 15, 400),
    improvementAreas: sanitizeStringArray(insight.improvementAreas, 15, 400),
    recurringObstacles: sanitizeStringArray(insight.recurringObstacles, 15, 400),
    recommendations: sanitizeStringArray(insight.recommendations, 10, 500),
    createdAt: existing?.createdAt ?? ts,
    updatedAt: ts,
  };
  store.aiInsights[saved.id] = saved;
  writeStore(store);
  return saved;
}

export function listCoachMessages(): CoachMessage[] {
  const store = readStore();
  return sortByField(Object.values(store.coachMessages), 'createdAt', 'asc', 120);
}

export function addCoachMessage(role: 'user' | 'assistant', content: string): CoachMessage {
  const trimmed = content.trim().slice(0, 12000);
  if (!trimmed) throw new Error('Message cannot be empty.');
  const store = readStore();
  const id = sanitizeId(`msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const ts = nowIso();
  const saved: CoachMessage = {
    id,
    userId: LOCAL_UID,
    role,
    content: trimmed,
    createdAt: ts,
    updatedAt: ts,
  };
  store.coachMessages[id] = saved;
  writeStore(store);
  return saved;
}

export function clearCoachMessages(): void {
  const store = readStore();
  store.coachMessages = {};
  writeStore(store);
}

export function listNotifications(): AppNotification[] {
  const store = readStore();
  return sortByField(Object.values(store.notifications), 'createdAt', 'desc', 50);
}

export function addNotification(input: {
  id?: string;
  weekStart: string;
  type: AppNotification['type'];
  title: string;
  message: string;
  channel?: AppNotification['channel'];
}): boolean {
  const store = readStore();
  const id = sanitizeId(input.id || `notif_${input.weekStart}_${input.type}`);
  if (store.notifications[id]) return false;
  const ts = nowIso();
  store.notifications[id] = {
    id,
    userId: LOCAL_UID,
    weekStart: input.weekStart,
    type: input.type,
    title: input.title.slice(0, 200),
    message: input.message.slice(0, 1000),
    channel: input.channel ?? 'in_app',
    deliveryStatus: 'delivered',
    read: false,
    retryCount: 0,
    createdAt: ts,
    updatedAt: ts,
  };
  writeStore(store);
  return true;
}

export function markNotificationRead(id: string): void {
  const store = readStore();
  if (store.notifications[id]) {
    store.notifications[id] = {
      ...store.notifications[id],
      read: true,
      updatedAt: nowIso(),
    };
    writeStore(store);
  }
}

export function listJournalEntries(): JournalEntry[] {
  const store = readStore();
  return sortByField(Object.values(store.journalEntries), 'createdAt', 'desc', 60);
}

export function addJournalEntry(weekStart: string, content: string, tag = 'Reflection'): JournalEntry {
  const trimmed = content.trim().slice(0, 4000);
  if (!trimmed) throw new Error('Note cannot be empty.');
  const store = readStore();
  const id = sanitizeId(`jrnl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
  const ts = nowIso();
  const saved: JournalEntry = {
    id,
    userId: LOCAL_UID,
    weekStart: isValidDateStr(weekStart) ? weekStart : getWeekBounds().weekStart,
    content: trimmed,
    tag: tag.slice(0, 60),
    createdAt: ts,
    updatedAt: ts,
  };
  store.journalEntries[id] = saved;
  writeStore(store);
  return saved;
}

export function listAchievements(): AchievementBadge[] {
  const store = readStore();
  return Object.values(store.achievements).slice(0, 30);
}

export function evaluateAchievements(params: {
  reviews: WeeklyReview[];
  goals: Goal[];
  habitLogs: HabitLog[];
}): AchievementBadge[] {
  const store = readStore();
  const existingKeys = new Set(Object.values(store.achievements).map((b) => b.badgeKey));
  const completedReviews = params.reviews.filter((r) => r.status === 'completed');
  const completedGoals = params.goals.filter((g) => g.status === 'completed');
  const completedLogs = params.habitLogs.filter((l) => l.completed);

  const candidates: Array<{ badgeKey: string; title: string; description: string }> = [];
  if (completedReviews.length >= 1) {
    candidates.push({
      badgeKey: 'first_review',
      title: 'First Sunday Reflection',
      description: 'Completed your first structured weekly review.',
    });
  }
  if (completedReviews.length >= 4) {
    candidates.push({
      badgeKey: 'four_reviews',
      title: 'Monthly Rhythm',
      description: 'Completed 4 weekly reviews.',
    });
  }
  if (completedGoals.length >= 3) {
    candidates.push({
      badgeKey: 'three_goals',
      title: 'Top 3 Finisher',
      description: 'Completed 3 weekly goals.',
    });
  }
  if (completedGoals.length >= 10) {
    candidates.push({
      badgeKey: 'ten_goals',
      title: 'Execution Momentum',
      description: 'Completed 10 weekly goals across your review cycles.',
    });
  }
  if (completedLogs.length >= 14) {
    candidates.push({
      badgeKey: 'habit_14',
      title: 'Steady Cadence',
      description: 'Logged 14 daily habit completions.',
    });
  }

  const ts = nowIso();
  let changed = false;
  for (const c of candidates) {
    if (!existingKeys.has(c.badgeKey)) {
      store.achievements[c.badgeKey] = {
        id: c.badgeKey,
        userId: LOCAL_UID,
        badgeKey: c.badgeKey,
        title: c.title,
        description: c.description,
        createdAt: ts,
        updatedAt: ts,
      };
      changed = true;
    }
  }
  if (changed) writeStore(store);
  return Object.values(store.achievements);
}

export function calculateReviewStreak(reviews: WeeklyReview[], timezone = 'UTC'): {
  currentStreak: number;
  longestStreak: number;
} {
  const completedWeeks = new Set(reviews.filter((r) => r.status === 'completed').map((r) => r.weekStart));
  if (completedWeeks.size === 0) return { currentStreak: 0, longestStreak: 0 };

  const { weekStart, prevWeekStart } = getWeekBounds(new Date(), timezone);
  let cursor = completedWeeks.has(weekStart) ? weekStart : completedWeeks.has(prevWeekStart) ? prevWeekStart : '';
  let currentStreak = 0;
  while (cursor && completedWeeks.has(cursor)) {
    currentStreak += 1;
    cursor = addDays(cursor, -7);
  }

  const sorted = Array.from(completedWeeks).sort();
  let longestStreak = 0;
  let running = 0;
  let expectedNext = '';
  for (const ws of sorted) {
    if (ws === expectedNext) {
      running += 1;
    } else {
      running = 1;
    }
    if (running > longestStreak) longestStreak = running;
    expectedNext = addDays(ws, 7);
  }
  return { currentStreak, longestStreak };
}

export function exportWorkspaceBackup() {
  const store = readStore();
  return {
    exportedAt: nowIso(),
    profile: store.profile,
    weeklyReviews: Object.values(store.weeklyReviews),
    goals: Object.values(store.goals),
    habits: Object.values(store.habits),
    habitLogs: Object.values(store.habitLogs),
    aiInsights: Object.values(store.aiInsights),
    coachMessages: Object.values(store.coachMessages),
    journalEntries: Object.values(store.journalEntries),
    achievements: Object.values(store.achievements),
  };
}

export function resetAllLocalData(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(STORE_KEY);
}
