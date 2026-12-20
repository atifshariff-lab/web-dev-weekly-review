import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Bell,
  ClipboardCheck,
  Command,
  Home,
  Moon,
  Plus,
  Repeat,
  Settings,
  Sun,
  Target,
  X,
} from 'lucide-react';
import type { AppNotification, NavGroup, NavSection, UserProfile } from '../types';
import { useTheme } from '../contexts/ThemeContext';
import { useToast } from '../contexts/ToastContext';

function getNavGroup(section: NavSection): NavGroup {
  switch (section) {
    case 'dashboard':
      return 'home';
    case 'review':
    case 'calendar':
      return 'checkin';
    case 'goals':
      return 'goals';
    case 'habits':
      return 'habits';
    case 'analytics':
    case 'reports':
      return 'progress';
    case 'settings':
      return 'settings';
  }
}

const TOP_NAV: Array<{
  group: NavGroup;
  target: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { group: 'home', target: 'dashboard', label: 'Home', icon: Home },
  { group: 'checkin', target: 'review', label: 'Check-In', icon: ClipboardCheck },
  { group: 'goals', target: 'goals', label: 'Goals', icon: Target },
  { group: 'habits', target: 'habits', label: 'Habits', icon: Repeat },
  { group: 'progress', target: 'analytics', label: 'Progress', icon: BarChart3 },
];

interface AppShellProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  profile: UserProfile;
  onThemeSaved: (next: 'light' | 'dark') => void;
  notifications: AppNotification[];
  onMarkNotificationRead: (id: string) => void;
  onOpenQuickAdd: () => void;
  children: React.ReactNode;
}

export function AppShell({
  activeSection,
  onNavigate,
  profile,
  onThemeSaved,
  notifications,
  onMarkNotificationRead,
  onOpenQuickAdd,
  children,
}: AppShellProps) {
  const { resolvedTheme, setTheme } = useTheme();
  const { showToast } = useToast();
  const [remindersOpen, setRemindersOpen] = useState(false);

  const activeGroup = getNavGroup(activeSection);
  const unreadCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onOpenQuickAdd();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onOpenQuickAdd]);

  const toggleTheme = () => {
    const next = resolvedTheme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    onThemeSaved(next);
    showToast({ message: next === 'dark' ? 'Night mode turned on.' : 'Day mode turned on.' });
  };

  const navigate = (section: NavSection) => {
    onNavigate(section);
    setRemindersOpen(false);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#f6f6f3] dark:bg-[#0b0f0e] text-zinc-900 dark:text-zinc-100">
      <header className="no-print sticky top-0 z-30 h-16 bg-white/90 dark:bg-[#101614]/90 backdrop-blur-md border-b border-zinc-200/80 dark:border-zinc-800/80">
        <div className="max-w-[1200px] mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => navigate('dashboard')}
            className="font-display text-lg font-bold tracking-tight text-zinc-900 dark:text-zinc-100 whitespace-nowrap shrink-0"
          >
            Weekly Review
          </button>

          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-7">
            {TOP_NAV.map((item) => {
              const isActive = activeGroup === item.group;
              return (
                <button
                  key={item.group}
                  type="button"
                  onClick={() => navigate(item.target)}
                  className={`relative py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'text-teal-700 dark:text-teal-400'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  {item.label}
                  <span
                    className={`absolute inset-x-0 -bottom-[17px] h-0.5 rounded-full transition-all duration-200 ${
                      isActive ? 'bg-teal-700 dark:bg-teal-400 opacity-100' : 'opacity-0'
                    }`}
                  />
                </button>
              );
            })}
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={onOpenQuickAdd}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-zinc-950 text-xs font-semibold transition-all active:scale-[0.98] whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Quick Add</span>
            </button>
          </div>
        </div>
      </header>

      <div className="no-print max-w-[1200px] w-full mx-auto px-4 sm:px-6 lg:px-8 pt-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2 min-w-0">
          {activeGroup === 'checkin' && (
            <div className="flex items-center gap-1 p-1 bg-zinc-200/60 dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => navigate('review')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  activeSection === 'review'
                    ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                This Week
              </button>
              <button
                type="button"
                onClick={() => navigate('calendar')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  activeSection === 'calendar'
                    ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                Past Weeks
              </button>
            </div>
          )}

          {activeGroup === 'progress' && (
            <div className="flex items-center gap-1 p-1 bg-zinc-200/60 dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => navigate('analytics')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  activeSection === 'analytics'
                    ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                Charts
              </button>
              <button
                type="button"
                onClick={() => navigate('reports')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  activeSection === 'reports'
                    ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                Print &amp; Downloads
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0 ml-auto">
          <button
            type="button"
            onClick={onOpenQuickAdd}
            title="Open quick menu (Ctrl+K)"
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121817] text-xs text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors"
          >
            <Command className="w-3 h-3" />
            <span className="font-mono text-[11px]">K</span>
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setRemindersOpen((v) => !v)}
              aria-label="Reminders"
              className="relative p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121817] text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-teal-700 dark:bg-teal-400 text-white dark:text-zinc-950 text-[10px] font-mono tabular-nums flex items-center justify-center font-semibold">
                  {unreadCount}
                </span>
              )}
            </button>
            {remindersOpen && (
              <div className="absolute right-0 mt-2 w-80 max-w-[90vw] bg-white dark:bg-[#121817] border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-xl p-4 z-40">
                <div className="flex items-center justify-between pb-2.5 border-b border-zinc-200 dark:border-zinc-800">
                  <span className="text-xs font-semibold">Reminders</span>
                  <button
                    type="button"
                    onClick={() => setRemindersOpen(false)}
                    aria-label="Close reminders"
                    className="p-1 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="mt-2 max-h-72 overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800">
                  {notifications.length === 0 ? (
                    <p className="py-6 text-center text-xs text-zinc-500">
                      Next reminder: {profile.reminderDay || 'Sunday'} at {profile.reminderTime || '19:00'}.
                    </p>
                  ) : (
                    notifications.map((n) => (
                      <div key={n.id} className="py-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="text-xs font-medium">{n.title}</div>
                          {!n.read && (
                            <button
                              type="button"
                              onClick={() => onMarkNotificationRead(n.id)}
                              className="text-[11px] font-medium text-teal-700 dark:text-teal-400 hover:underline shrink-0"
                            >
                              Got it
                            </button>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">{n.message}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={resolvedTheme === 'dark' ? 'Switch to day mode' : 'Switch to night mode'}
            className="p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121817] text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors"
          >
            {resolvedTheme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => navigate('settings')}
            aria-label="Settings"
            className={`p-2 rounded-lg border transition-colors ${
              activeGroup === 'settings'
                ? 'border-teal-700 dark:border-teal-400 bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-400'
                : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121817] text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>

      <main className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-24 md:pb-12">
        {children}
      </main>

      <footer className="no-print hidden md:block border-t border-zinc-200/80 dark:border-zinc-800/80 py-6">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between text-xs text-zinc-500">
          <span>Weekly Review · Saved privately on this device</span>
          <div className="flex items-center gap-5">
            <button type="button" onClick={() => navigate('calendar')} className="hover:text-zinc-900 dark:hover:text-zinc-100">
              Past Weeks
            </button>
            <button type="button" onClick={() => navigate('reports')} className="hover:text-zinc-900 dark:hover:text-zinc-100">
              Exports
            </button>
            <button type="button" onClick={() => navigate('settings')} className="hover:text-zinc-900 dark:hover:text-zinc-100">
              Settings
            </button>
          </div>
        </div>
      </footer>

      <nav
        aria-label="Mobile navigation"
        className="no-print md:hidden fixed bottom-0 inset-x-0 z-30 h-16 bg-white/95 dark:bg-[#101614]/95 backdrop-blur-md border-t border-zinc-200 dark:border-zinc-800 grid grid-cols-5 items-center"
      >
        {TOP_NAV.map((item) => {
          const Icon = item.icon;
          const isActive = activeGroup === item.group;
          return (
            <button
              key={item.group}
              type="button"
              onClick={() => navigate(item.target)}
              className={`flex flex-col items-center justify-center gap-1 h-full text-[11px] font-medium transition-colors ${
                isActive ? 'text-teal-700 dark:text-teal-400' : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="truncate max-w-full px-1">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
