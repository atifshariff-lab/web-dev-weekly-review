export type NavSection =
  | 'dashboard'
  | 'review'
  | 'calendar'
  | 'goals'
  | 'habits'
  | 'analytics'
  | 'reports'
  | 'settings';

export type NavGroup = 'home' | 'checkin' | 'goals' | 'habits' | 'progress' | 'settings';

export type ThemePreference = 'light' | 'dark' | 'system';
export type AiTone = 'analytical' | 'direct' | 'encouraging';
export type ReviewStatus = 'draft' | 'completed' | 'skipped';
export type GoalPriority = 'high' | 'medium' | 'low';
export type GoalStatus = 'pending' | 'in_progress' | 'completed' | 'carried_forward';
export type MoodValue = 'energized' | 'focused' | 'calm' | 'neutral' | 'tired' | 'stressed';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  timezone: string;
  reminderDay: string;
  reminderTime: string;
  inAppNotifications: boolean;
  emailNotifications: boolean;
  browserNotifications: boolean;
  followUpReminder: boolean;
  theme: ThemePreference;
  aiEnabled: boolean;
  aiTone: AiTone;
  createdAt: string;
  updatedAt: string;
}

export interface WeeklyReview {
  id: string;
  userId: string;
  weekStart: string;
  weekEnd: string;
  status: ReviewStatus;
  wentWell: string;
  achievements: string[];
  achievementTags: string[];
  slipped: string;
  unfinishedTasks: string[];
  obstacles: string[];
  distractions: string[];
  improvementNotes: string;
  weeklyRating: number;
  mood: MoodValue;
  energyLevel: number;
  biggestAchievement: string;
  biggestLesson: string;
  oneThingToImprove: string;
  productivityScore: number;
  createdAt: string;
  updatedAt: string;
}

export interface GoalMilestone {
  id: string;
  title: string;
  completed: boolean;
}

export interface Goal {
  id: string;
  userId: string;
  weekStart: string;
  slotIndex: number;
  title: string;
  description: string;
  priority: GoalPriority;
  category: string;
  deadline: string;
  measurableTarget: string;
  longTermObjective: string;
  status: GoalStatus;
  progress: number;
  milestones: GoalMilestone[];
  carriedFromGoalId?: string;
  carriedToWeekStart?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Habit {
  id: string;
  userId: string;
  name: string;
  description: string;
  category: string;
  targetDaysPerWeek: number;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface HabitLog {
  id: string;
  userId: string;
  habitId: string;
  date: string;
  completed: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AiInsight {
  id: string;
  userId: string;
  weekStart: string;
  weeklySummary: string;
  achievements: string[];
  improvementAreas: string[];
  recurringObstacles: string[];
  productivityObservations: string;
  goalAnalysis: string;
  habitObservations: string;
  unfinishedGoalReasons: string;
  recommendations: string[];
  nextWeekStrategy: string;
  motivationalMessage: string;
  modelUsed: string;
  createdAt: string;
  updatedAt: string;
}

export interface CoachMessage {
  id: string;
  userId: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  updatedAt: string;
}

export interface AppNotification {
  id: string;
  userId: string;
  weekStart: string;
  type: 'weekly_reminder' | 'follow_up' | 'insight_ready' | 'milestone';
  title: string;
  message: string;
  channel: 'in_app' | 'browser' | 'email';
  deliveryStatus: 'delivered' | 'pending' | 'failed';
  read: boolean;
  retryCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface JournalEntry {
  id: string;
  userId: string;
  weekStart: string;
  content: string;
  tag: string;
  createdAt: string;
  updatedAt: string;
}

export interface AchievementBadge {
  id: string;
  userId: string;
  badgeKey: string;
  title: string;
  description: string;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceStore {
  profile: UserProfile | null;
  weeklyReviews: Record<string, WeeklyReview>;
  goals: Record<string, Goal>;
  habits: Record<string, Habit>;
  habitLogs: Record<string, HabitLog>;
  aiInsights: Record<string, AiInsight>;
  coachMessages: Record<string, CoachMessage>;
  notifications: Record<string, AppNotification>;
  journalEntries: Record<string, JournalEntry>;
  achievements: Record<string, AchievementBadge>;
}
