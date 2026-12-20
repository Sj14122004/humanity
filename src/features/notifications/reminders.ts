import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { budgetForMonth, monthKey, todayIso } from '@/features/finance/ledger';
import { formatMoney, parseAmount, type FinancialProfile, type TransactionCategory } from '@/features/finance/profile';
import { categoryLabel } from '@/features/finance/transactions';

/**
 * Local reminders, scheduled on the phone (iPhone and Android). They fire even
 * when the app is closed, and each carries the screen to open when tapped.
 * Texts only state figures the user has recorded.
 */

export const supported = Platform.OS === 'ios' || Platform.OS === 'android';
const CHANNEL = 'reminders';

// Show reminders as banners while the app is open too.
if (supported) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

export type Permission = 'granted' | 'denied' | 'undetermined';

export async function permissionStatus(): Promise<Permission> {
  if (!supported) return 'denied';
  const { status } = await Notifications.getPermissionsAsync();
  return status;
}

/** Asks the phone for permission (Android 13+ and iOS show a system prompt). */
export async function requestPermission(): Promise<Permission> {
  if (!supported) return 'denied';
  await ensureChannel();
  const current = await Notifications.getPermissionsAsync();
  if (current.status === 'granted' || !current.canAskAgain) return current.status;
  const { status } = await Notifications.requestPermissionsAsync();
  return status;
}

/** Android needs a channel before anything can be shown. */
async function ensureChannel() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: 'Reminders and alerts',
    // Re-exported from the package's types module, which the lint resolver doesn't follow.
    // eslint-disable-next-line import/namespace
    importance: Notifications.AndroidImportance.DEFAULT,
  });
}

/** The parts of the profile the schedule depends on (re-sync when this changes). */
export function scheduleKey(p: FinancialProfile) {
  const n = p.notifications;
  const openGoals = p.savingsGoals.filter((g) => parseAmount(g.saved) < parseAmount(g.target)).length;
  return JSON.stringify([n.enabled, n.budget, n.goals, n.summary, n.hour, openGoals, !!p.completedAt]);
}

/** Replaces all scheduled reminders with ones matching the user's preferences. */
export async function syncReminders(p: FinancialProfile) {
  if (!supported) return;
  await Notifications.cancelAllScheduledNotificationsAsync();
  const n = p.notifications;
  if (!n.enabled || !p.completedAt || (await permissionStatus()) !== 'granted') return;
  await ensureChannel();
  const channelId = CHANNEL;
  const T = Notifications.SchedulableTriggerInputTypes;

  if (n.budget) {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'New month, fresh budget',
        body: 'Take a minute to check this month’s budget with Nemo.',
        data: { url: '/money?tab=budget' },
      },
      trigger: { type: T.MONTHLY, day: 1, hour: n.hour, minute: 0, channelId },
    });
  }

  const openGoals = p.savingsGoals.filter((g) => parseAmount(g.saved) < parseAmount(g.target));
  if (n.goals && openGoals.length > 0) {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Savings check-in',
        body:
          openGoals.length === 1
            ? `How is “${openGoals[0].name}” going? Add anything you’ve put aside this week.`
            : `You have ${openGoals.length} savings goals. Add anything you’ve put aside this week.`,
        data: { url: '/money?tab=goals' },
      },
      // Weekday 1 is Sunday on both platforms.
      trigger: { type: T.WEEKLY, weekday: 1, hour: n.hour, minute: 0, channelId },
    });
  }

  if (n.summary) {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Your month in review',
        body: 'See where your money went this month and what’s left.',
        data: { url: '/home' },
      },
      // The 28th exists in every month.
      trigger: { type: T.MONTHLY, day: 28, hour: 18, minute: 0, channelId },
    });
  }
}

/**
 * Spending alerts: when this month's spending reaches 80% or 100% of the
 * overall budget or a category budget. Returns the alert ids it sent, so each
 * one is only sent once a month.
 */
export type Alert = { id: string; title: string; body: string; url: string };

export async function sendSpendingAlerts(p: FinancialProfile): Promise<Alert[]> {
  const n = p.notifications;
  if (!supported || !n.enabled || !n.spending) return [];
  const key = monthKey(todayIso());
  const month = budgetForMonth(p, key);
  const money = (v: number) => formatMoney(v, p.currency);

  const lines = [
    { id: 'overall', name: 'your monthly budget', spent: month.spent, budget: month.budget },
    ...month.categories.map((c) => ({ id: c.id, name: categoryLabel(c.id as TransactionCategory), spent: c.spent, budget: c.budget })),
  ];
  const due: Alert[] = [];
  for (const l of lines) {
    if (l.budget <= 0) continue;
    const level = l.spent >= l.budget ? 100 : l.spent >= l.budget * 0.8 ? 80 : 0;
    if (!level) continue;
    const id = `${key}:${l.id}:${level}`;
    if (n.alerted.includes(id)) continue;
    // Reaching 100% makes the 80% alert pointless.
    if (level === 80 && n.alerted.includes(`${key}:${l.id}:100`)) continue;
    due.push({
      id,
      title: level === 100 ? 'Budget reached' : 'Nearing your budget',
      body:
        level === 100
          ? `You’ve spent ${money(l.spent)} of ${money(l.budget)} on ${l.name} this month.`
          : `${money(l.spent)} of ${money(l.budget)} on ${l.name} so far: ${money(l.budget - l.spent)} left.`,
      url: '/money?tab=budget',
    });
  }
  if (due.length === 0 || (await permissionStatus()) !== 'granted') return due;
  await ensureChannel();
  for (const d of due) {
    await Notifications.scheduleNotificationAsync({
      identifier: d.id,
      content: { title: d.title, body: d.body, data: { url: d.url } },
      trigger: Platform.OS === 'android' ? { channelId: CHANNEL } : null,
    });
  }
  return due;
}
