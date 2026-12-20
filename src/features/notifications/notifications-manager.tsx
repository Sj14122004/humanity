import * as Notifications from 'expo-notifications';
import { router, type Href } from 'expo-router';
import { useEffect, useRef } from 'react';

import { useAuth } from '@/features/auth/auth-provider';
import type { FinancialProfile, InboxItem } from '@/features/finance/profile';

import { scheduleKey, sendSpendingAlerts, supported, syncReminders } from './reminders';

type Update = (fn: (p: FinancialProfile) => FinancialProfile) => void;

/** Adds items to the in-app inbox (newest first), skipping ones already there. */
export function addToInbox(update: Update, items: Omit<InboxItem, 'read'>[]) {
  if (items.length === 0) return;
  update((p) => {
    const known = new Set(p.notifications.inbox.map((i) => i.id));
    const fresh = items.filter((i) => !known.has(i.id)).map((i) => ({ ...i, read: false }));
    if (fresh.length === 0) return p;
    const inbox = [...fresh, ...p.notifications.inbox].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 50);
    return { ...p, notifications: { ...p.notifications, inbox } };
  });
}

const fromNotification = (n: Notifications.Notification): Omit<InboxItem, 'read'> => {
  const url = n.request.content.data?.url;
  return {
    id: n.request.identifier,
    title: n.request.content.title ?? 'Nemo',
    body: n.request.content.body ?? '',
    url: typeof url === 'string' ? url : null,
    at: new Date(n.date || Date.now()).toISOString(),
  };
};

/**
 * Keeps scheduled reminders in step with the profile, sends spending alerts as
 * expenses are recorded, keeps the Alerts inbox filled, and opens the right
 * screen when a notification is tapped (including when it launched the app).
 */
export function NotificationsManager() {
  if (!supported) return null;
  return <Manager />;
}

function Manager() {
  const { state, updateProfile } = useAuth();
  const profile = state.status === 'signedIn' ? state.profile : null;
  const ready = !!profile?.completedAt;

  // Re-schedule only when something the schedule depends on changes.
  const key = profile ? scheduleKey(profile) : null;
  const latest = useRef(profile);
  useEffect(() => {
    latest.current = profile;
  });
  useEffect(() => {
    if (key === null && state.status === 'signedOut') {
      Notifications.cancelAllScheduledNotificationsAsync().catch(() => {});
      return;
    }
    if (latest.current) syncReminders(latest.current).catch(() => {});
  }, [key, state.status]);

  // Spending alerts whenever recorded spending or budgets change. They always
  // go to the in-app inbox, and to the phone when notifications are allowed.
  useEffect(() => {
    if (!profile || !ready) return;
    let live = true;
    sendSpendingAlerts(profile)
      .then((due) => {
        const fresh = due.filter((d) => !profile.notifications.alerted.includes(d.id));
        if (!live || fresh.length === 0) return;
        const now = new Date().toISOString();
        updateProfile((p) => ({
          ...p,
          notifications: {
            ...p.notifications,
            alerted: [...p.notifications.alerted, ...fresh.map((d) => d.id)].slice(-60),
          },
        }));
        addToInbox(
          updateProfile,
          fresh.map((d) => ({ id: d.id, title: d.title, body: d.body, url: d.url, at: now })),
        );
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [profile, ready, updateProfile]);

  // Notifications that arrive while the app is open, or that are still in the
  // phone's notification list from while it was closed, go into the inbox.
  useEffect(() => {
    if (!ready) return;
    Notifications.getPresentedNotificationsAsync()
      .then((list) => addToInbox(updateProfile, list.map(fromNotification)))
      .catch(() => {});
    const sub = Notifications.addNotificationReceivedListener((n) => addToInbox(updateProfile, [fromNotification(n)]));
    return () => sub.remove();
  }, [ready, updateProfile]);

  // Tapping a notification opens its screen.
  const response = Notifications.useLastNotificationResponse();
  const handled = useRef<string | null>(null);
  useEffect(() => {
    if (!response || !ready) return;
    const id = response.notification.request.identifier;
    if (handled.current === id || response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    handled.current = id;
    const item = fromNotification(response.notification);
    addToInbox(updateProfile, [item]);
    updateProfile((p) => ({
      ...p,
      notifications: {
        ...p.notifications,
        inbox: p.notifications.inbox.map((i) => (i.id === id ? { ...i, read: true } : i)),
      },
    }));
    if (item.url?.startsWith('/')) {
      const url = item.url;
      // Let the navigator mount first when the tap launched the app.
      setTimeout(() => router.push(url as Href), 0);
    }
    Notifications.clearLastNotificationResponseAsync().catch(() => {});
  }, [response, ready, updateProfile]);

  return null;
}
