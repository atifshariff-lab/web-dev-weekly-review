import React, { useEffect, useState } from 'react';
import { Bell, Download, Mail, Trash2 } from 'lucide-react';
import type { AiTone, ThemePreference, UserProfile } from '../types';
import { COMMON_TIMEZONES } from '../lib/date';
import { exportWorkspaceBackup, resetAllLocalData, updateProfile } from '../lib/storage';
import { useTheme } from '../contexts/ThemeContext';
import { useToast } from '../contexts/ToastContext';

interface SettingsViewProps {
  profile: UserProfile;
  onRefresh: () => void;
}

export function SettingsView({ profile, onRefresh }: SettingsViewProps) {
  const { theme, setTheme } = useTheme();
  const { showToast } = useToast();

  const [displayName, setDisplayName] = useState(profile.displayName || 'Member');
  const [email, setEmail] = useState(profile.email || '');
  const [photoURL, setPhotoURL] = useState(profile.photoURL || '');
  const [timezone, setTimezone] = useState(profile.timezone || 'UTC');
  const [reminderDay, setReminderDay] = useState(profile.reminderDay || 'Sunday');
  const [reminderTime, setReminderTime] = useState(profile.reminderTime || '19:00');
  const [inAppNotifications, setInAppNotifications] = useState(profile.inAppNotifications);
  const [emailNotifications, setEmailNotifications] = useState(profile.emailNotifications);
  const [browserNotifications, setBrowserNotifications] = useState(profile.browserNotifications);
  const [followUpReminder, setFollowUpReminder] = useState(profile.followUpReminder);
  const [selectedTheme, setSelectedTheme] = useState<ThemePreference>(profile.theme || theme);
  const [aiEnabled, setAiEnabled] = useState(profile.aiEnabled);
  const [aiTone, setAiTone] = useState<AiTone>(profile.aiTone || 'analytical');

  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [automationStatus, setAutomationStatus] = useState<string>('');
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    setSelectedTheme(theme);
  }, [theme]);

  useEffect(() => {
    let active = true;
    fetch(`/api/automation/status?timezone=${encodeURIComponent(timezone)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.localDay || !data?.localTime) return;
        setAutomationStatus(
          data.smtpConfigured
            ? `Email reminders ready · Your local time: ${data.localDay} ${data.localTime}`
            : `Email reminders aren't turned on yet (in-app & browser work) · Local time: ${data.localDay} ${data.localTime}`,
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [timezone]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = displayName.trim();
    if (!trimmed) {
      setErrorMsg('Please enter a display name.');
      return;
    }
    setSaving(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      updateProfile({
        displayName: trimmed,
        email: email.trim(),
        photoURL: photoURL.trim(),
        timezone,
        reminderDay,
        reminderTime,
        inAppNotifications,
        emailNotifications,
        browserNotifications,
        followUpReminder,
        theme: selectedTheme,
        aiEnabled,
        aiTone,
      });
      setTheme(selectedTheme);
      onRefresh();
      setStatusMsg('Settings saved!');
      showToast({ message: 'Settings saved!' });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleEnableBrowserPush = async () => {
    setStatusMsg(null);
    setErrorMsg(null);
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setErrorMsg('Browser notifications are not supported in this browser.');
      return;
    }
    const permission = await Notification.requestPermission();
    if (permission === 'granted') {
      setBrowserNotifications(true);
      new Notification('Weekly Review', {
        body: 'Browser reminders are now enabled for your Sunday check-ins.',
      });
      setStatusMsg('Browser notification permission granted.');
    } else {
      setBrowserNotifications(false);
      setErrorMsg('Browser notification permission was denied.');
    }
  };

  const handleTestEmail = async () => {
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/automation/test-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), timezone, displayName }),
      });
      const data = await res.json();
      if (!res.ok || !data.delivered) {
        setErrorMsg(data.error || 'Test email failed.');
      } else {
        setStatusMsg('Test reminder email sent!');
      }
    } catch {
      setErrorMsg('Test email failed.');
    }
  };

  const handleDownloadBackup = () => {
    try {
      const data = exportWorkspaceBackup();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `weekly-review-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast({ message: 'Backup downloaded to your device.' });
    } catch {
      setErrorMsg('Failed to export backup.');
    }
  };

  const handleResetAll = () => {
    try {
      resetAllLocalData();
      setConfirmReset(false);
      onRefresh();
      showToast({ message: 'All local data has been reset.' });
    } catch {
      setErrorMsg('Failed to reset local data.');
    }
  };

  const tzOptions = COMMON_TIMEZONES.includes(timezone)
    ? COMMON_TIMEZONES
    : [timezone, ...COMMON_TIMEZONES];

  return (
    <form onSubmit={handleSave} className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
          Settings
        </h1>
        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
          Update your name, weekly reminder time, look &amp; feel, AI style, and local browser data.
        </p>
      </div>

      {statusMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-xs font-medium text-emerald-700 dark:text-emerald-300">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs font-medium text-red-700 dark:text-red-300">
          {errorMsg}
        </div>
      )}

      <section className="bg-white dark:bg-[#121817] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 sm:p-6 space-y-4">
        <h2 className="font-display text-base font-semibold text-zinc-900 dark:text-zinc-100">Profile</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Display Name
            </label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Email (Optional, for reminders)
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-sm"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Profile Picture URL (Optional)
          </label>
          <input
            type="url"
            value={photoURL}
            onChange={(e) => setPhotoURL(e.target.value)}
            placeholder="https://..."
            className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-sm"
          />
        </div>
      </section>

      <section className="bg-white dark:bg-[#121817] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="font-display text-base font-semibold text-zinc-900 dark:text-zinc-100">
            Weekly Reminder Schedule
          </h2>
          {automationStatus && (
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">{automationStatus}</p>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Timezone
            </label>
            <select
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-xs"
            >
              {tzOptions.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Reminder Day
            </label>
            <select
              value={reminderDay}
              onChange={(e) => setReminderDay(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-xs"
            >
              {['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Reminder Time
            </label>
            <input
              type="time"
              value={reminderTime}
              onChange={(e) => setReminderTime(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-xs font-mono tabular-nums"
            />
          </div>
        </div>

        <div className="space-y-2.5 pt-2 text-xs text-slate-700 dark:text-slate-300">
          <label className="flex items-center gap-2.5">
            <input
              type="checkbox"
              checked={inAppNotifications}
              onChange={(e) => setInAppNotifications(e.target.checked)}
              className="accent-teal-700 w-4 h-4"
            />
            <span>In-app Sunday reminder notifications</span>
          </label>
          <label className="flex items-center gap-2.5">
            <input
              type="checkbox"
              checked={emailNotifications}
              onChange={(e) => setEmailNotifications(e.target.checked)}
              className="accent-teal-700 w-4 h-4"
            />
            <span>Email reminders (when email is set up on the server)</span>
          </label>
          <label className="flex items-center gap-2.5">
            <input
              type="checkbox"
              checked={browserNotifications}
              onChange={(e) => setBrowserNotifications(e.target.checked)}
              className="accent-teal-700 w-4 h-4"
            />
            <span>Browser push notifications</span>
          </label>
          <label className="flex items-center gap-2.5">
            <input
              type="checkbox"
              checked={followUpReminder}
              onChange={(e) => setFollowUpReminder(e.target.checked)}
              className="accent-teal-700 w-4 h-4"
            />
            <span>Send next-day follow-up if review is still incomplete</span>
          </label>
        </div>

        <div className="flex flex-wrap gap-2 pt-2">
          <button
            type="button"
            onClick={handleEnableBrowserPush}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium hover:bg-zinc-50 dark:hover:bg-slate-800"
          >
            <Bell className="w-3.5 h-3.5" />
            <span>Enable Browser Notifications</span>
          </button>
          <button
            type="button"
            onClick={handleTestEmail}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium hover:bg-zinc-50 dark:hover:bg-slate-800"
          >
            <Mail className="w-3.5 h-3.5" />
            <span>Test Reminder Email</span>
          </button>
        </div>
      </section>

      <section className="bg-white dark:bg-[#121817] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 sm:p-6 space-y-4">
        <h2 className="font-display text-base font-semibold text-zinc-900 dark:text-zinc-100">
          Appearance &amp; AI Preferences
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Appearance (Day / Night)
            </label>
            <select
              value={selectedTheme}
              onChange={(e) => setSelectedTheme(e.target.value as ThemePreference)}
              className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-xs"
            >
              <option value="light">Day (Light)</option>
              <option value="dark">Night (Dark)</option>
              <option value="system">Match my device</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              AI Summary Tone
            </label>
            <select
              value={aiTone}
              onChange={(e) => setAiTone(e.target.value as AiTone)}
              className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-xs"
            >
              <option value="analytical">Analytical &amp; Structured</option>
              <option value="direct">Direct &amp; Pragmatic</option>
              <option value="encouraging">Encouraging &amp; Warm</option>
            </select>
          </div>
        </div>
        <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300">
          <input
            type="checkbox"
            checked={aiEnabled}
            onChange={(e) => setAiEnabled(e.target.checked)}
            className="accent-teal-700 w-4 h-4"
          />
          <span>Create an AI summary automatically when I finish a check-in</span>
        </label>
      </section>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="min-h-[42px] px-6 py-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold disabled:opacity-60"
        >
          {saving ? 'Saving...' : 'Save Settings'}
        </button>
      </div>

      <section className="bg-white dark:bg-[#121817] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 sm:p-6 space-y-4">
        <h2 className="font-display text-base font-semibold text-zinc-900 dark:text-zinc-100">Your Data</h2>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleDownloadBackup}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-semibold hover:bg-zinc-50 dark:hover:bg-slate-800"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download backup of my data</span>
          </button>

          {confirmReset ? (
            <div className="flex items-center gap-2">
              <span className="text-xs text-red-600 dark:text-red-400 font-medium">
                Erase all reviews, goals, and habits?
              </span>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleResetAll}
                className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold"
              >
                Yes, erase all
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-red-200 dark:border-red-900 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Reset All Local Data</span>
            </button>
          )}
        </div>
      </section>
    </form>
  );
}
