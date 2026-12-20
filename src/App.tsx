import React, { useCallback, useEffect, useState } from 'react';
import type {
  AchievementBadge,
  AiInsight,
  AppNotification,
  Goal,
  Habit,
  HabitLog,
  JournalEntry,
  NavSection,
  UserProfile,
  WeeklyReview,
} from './types';
import { getWeekBounds } from './lib/date';
import {
  addNotification,
  evaluateAchievements,
  getOrInitProfile,
  listAchievements,
  listGoals,
  listHabitLogs,
  listHabits,
  listInsights,
  listJournalEntries,
  listNotifications,
  listReviews,
  markNotificationRead,
  updateProfile,
} from './lib/storage';
import { ThemeProvider } from './contexts/ThemeContext';
import { ToastProvider } from './contexts/ToastContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppShell } from './components/AppShell';
import { QuickAddModal } from './components/QuickAddModal';
import { DashboardView } from './components/DashboardView';
import { ReviewView } from './components/ReviewView';
import { CalendarView } from './components/CalendarView';
import { GoalsView } from './components/GoalsView';
import { HabitsView } from './components/HabitsView';
import { AnalyticsView } from './components/AnalyticsView';
import { ReportsView } from './components/ReportsView';
import { SettingsView } from './components/SettingsView';

function WorkspaceApp() {
  const [section, setSection] = useState<NavSection>('dashboard');
  const [selectedWeekStart, setSelectedWeekStart] = useState<string>(() => getWeekBounds().weekStart);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [reviews, setReviews] = useState<WeeklyReview[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [habitLogs, setHabitLogs] = useState<HabitLog[]>([]);
  const [insights, setInsights] = useState<AiInsight[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>([]);
  const [badges, setBadges] = useState<AchievementBadge[]>([]);

  const loadWorkspace = useCallback(() => {
    try {
      setLoadError(null);
      const prof = getOrInitProfile();
      const revs = listReviews();
      const gls = listGoals();
      const hbs = listHabits();
      const logs = listHabitLogs();
      const ins = listInsights();
      const jrnl = listJournalEntries();

      evaluateAchievements({ reviews: revs, goals: gls, habitLogs: logs });
      const bdg = listAchievements();

      if (prof.inAppNotifications) {
        const tz = prof.timezone || 'UTC';
        const bounds = getWeekBounds(new Date(), tz);
        const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: tz }).format(new Date());
        const currentReview = revs.find((r) => r.weekStart === bounds.weekStart);
        if (weekday === prof.reminderDay && currentReview?.status !== 'completed') {
          addNotification({
            weekStart: bounds.weekStart,
            type: 'weekly_reminder',
            title: 'Time for your weekly check-in',
            message: 'Take 5 minutes to log your wins, roadblocks, and top 3 goals for next week.',
          });
        }
      }

      const notifs = listNotifications();

      setProfile(prof);
      setReviews(revs);
      setGoals(gls);
      setHabits(hbs);
      setHabitLogs(logs);
      setInsights(ins);
      setNotifications(notifs);
      setJournalEntries(jrnl);
      setBadges(bdg);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load workspace data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const handleNavigate = useCallback((next: NavSection, weekStart?: string) => {
    if (weekStart) setSelectedWeekStart(weekStart);
    setSection(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleMarkNotificationRead = useCallback((id: string) => {
    markNotificationRead(id);
    setNotifications(listNotifications());
  }, []);

  const handleThemeSaved = useCallback((next: 'light' | 'dark') => {
    const updated = updateProfile({ theme: next });
    setProfile(updated);
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f6f6f3] dark:bg-[#0b0f0e] text-sm text-zinc-500">
        Loading workspace...
      </div>
    );
  }

  if (loadError || !profile) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f6f6f3] dark:bg-[#0b0f0e] p-6">
        <div className="max-w-md w-full bg-white dark:bg-[#121817] border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 text-center space-y-4">
          <h1 className="font-display text-lg font-semibold">Unable to load workspace data.</h1>
          <p className="text-xs text-zinc-500">
            {loadError || 'Unable to initialize local workspace. Please ensure browser storage is enabled and refresh.'}
          </p>
          <button
            type="button"
            onClick={loadWorkspace}
            className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <AppShell
      activeSection={section}
      onNavigate={(s) => handleNavigate(s)}
      profile={profile}
      onThemeSaved={handleThemeSaved}
      notifications={notifications}
      onMarkNotificationRead={handleMarkNotificationRead}
      onOpenQuickAdd={() => setQuickAddOpen(true)}
    >
      {section === 'dashboard' && (
        <DashboardView
          profile={profile}
          reviews={reviews}
          goals={goals}
          habits={habits}
          habitLogs={habitLogs}
          insights={insights}
          journalEntries={journalEntries}
          badges={badges}
          onNavigate={handleNavigate}
          onRefresh={loadWorkspace}
        />
      )}
      {section === 'review' && (
        <ReviewView
          profile={profile}
          selectedWeekStart={selectedWeekStart}
          onSelectWeek={setSelectedWeekStart}
          reviews={reviews}
          goals={goals}
          habits={habits}
          habitLogs={habitLogs}
          insights={insights}
          onRefresh={loadWorkspace}
        />
      )}
      {section === 'calendar' && (
        <CalendarView
          profile={profile}
          reviews={reviews}
          goals={goals}
          habits={habits}
          habitLogs={habitLogs}
          insights={insights}
          onOpenWeek={(ws) => handleNavigate('review', ws)}
          onNavigate={(s) => handleNavigate(s)}
        />
      )}
      {section === 'goals' && (
        <GoalsView profile={profile} goals={goals} onRefresh={loadWorkspace} />
      )}
      {section === 'habits' && (
        <HabitsView
          profile={profile}
          habits={habits}
          habitLogs={habitLogs}
          onRefresh={loadWorkspace}
        />
      )}
      {section === 'analytics' && (
        <AnalyticsView
          profile={profile}
          reviews={reviews}
          goals={goals}
          habits={habits}
          habitLogs={habitLogs}
          badges={badges}
          onRefresh={loadWorkspace}
          onNavigate={(s) => handleNavigate(s)}
        />
      )}
      {section === 'reports' && (
        <ReportsView
          profile={profile}
          reviews={reviews}
          goals={goals}
          habitLogs={habitLogs}
          insights={insights}
        />
      )}
      {section === 'settings' && (
        <SettingsView profile={profile} onRefresh={loadWorkspace} />
      )}

      <QuickAddModal
        open={quickAddOpen}
        onClose={() => setQuickAddOpen(false)}
        profile={profile}
        onNavigate={(s) => handleNavigate(s)}
        onRefresh={loadWorkspace}
      />
    </AppShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <ToastProvider>
          <WorkspaceApp />
        </ToastProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
