import * as Notifications from 'expo-notifications';
import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { FadeInDown, LinearTransition } from 'react-native-reanimated';

import { Nemo } from '@/components/nemo/nemo';
import { SpeechBubble } from '@/components/nemo/nemo-fx';
import { SettingsGroup, SettingsRow } from '@/components/settings/settings-ui';
import { GlassCard, SetupScreen } from '@/components/setup/setup-ui';
import { useSignedIn } from '@/features/auth/auth-provider';
import type { InboxItem } from '@/features/finance/profile';
import { settingsPage } from '@/features/finance/routes';
import { supported } from '@/features/notifications/reminders';
import { makeStyles } from '@/theme/theme';

type Upcoming = { id: string; title: string; when: string };

function when(iso: string) {
  const d = new Date(iso);
  const mins = Math.round((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min ago`;
  if (mins < 60 * 24 && d.getDate() === new Date().getDate()) {
    return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  }
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

/** Describes a repeating trigger in words, e.g. "Every Sunday at 9:00". */
function describe(trigger: Notifications.NotificationTrigger | null): string {
  const t = trigger as { type?: string; day?: number; weekday?: number; hour?: number; minute?: number } | null;
  if (!t) return '';
  const time = t.hour !== undefined ? ` at ${t.hour}:${String(t.minute ?? 0).padStart(2, '0')}` : '';
  if (t.type === 'weekly' && t.weekday) {
    const day = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][t.weekday - 1];
    return `Every ${day}${time}`;
  }
  if (t.type === 'monthly' && t.day) return `Monthly on the ${t.day}${t.day === 1 ? 'st' : 'th'}${time}`;
  if (t.type === 'daily') return `Every day${time}`;
  return '';
}

/** The Alerts tab: notifications Nemo has sent, and what's scheduled next. */
export default function AlertsScreen() {
  const styles = useStyles();
  const { profile, updateProfile } = useSignedIn();
  const n = profile.notifications;
  const [upcoming, setUpcoming] = useState<Upcoming[]>([]);

  // Refresh the schedule and mark everything as seen when the tab is opened.
  useFocusEffect(
    useCallback(() => {
      if (supported) {
        Notifications.getAllScheduledNotificationsAsync()
          .then((list) =>
            setUpcoming(
              list
                .map((r) => ({ id: r.identifier, title: r.content.title ?? 'Reminder', when: describe(r.trigger) }))
                .filter((r) => r.when),
            ),
          )
          .catch(() => setUpcoming([]));
      }
      return () =>
        updateProfile((p) =>
          p.notifications.inbox.some((i) => !i.read)
            ? {
                ...p,
                notifications: { ...p.notifications, inbox: p.notifications.inbox.map((i) => ({ ...i, read: true })) },
              }
            : p,
        );
    }, [updateProfile]),
  );

  const open = (item: InboxItem) => {
    if (item.url) router.push(item.url as Href);
  };
  const clear = () => updateProfile((p) => ({ ...p, notifications: { ...p.notifications, inbox: [] } }));

  return (
    <SetupScreen tab title="Alerts" subtitle="Reminders and spending alerts from Nemo.">
      {!n.enabled && (
        <GlassCard style={styles.prompt}>
          <Text style={styles.promptTitle}>🔔 Turn on reminders</Text>
          <Text style={styles.muted}>
            Get a nudge for your monthly budget, savings goals and spending limits, even when Nemo is closed.
          </Text>
          <Pressable onPress={() => router.push(settingsPage('notifications'))} accessibilityRole="button">
            <Text style={styles.link}>Choose reminders ›</Text>
          </Pressable>
        </GlassCard>
      )}

      {n.inbox.length === 0 ? (
        <View style={styles.empty}>
          <Nemo mood="happy" size={90} />
          <View style={styles.flex}>
            <SpeechBubble text="All quiet! I’ll let you know here when something needs your attention." />
          </View>
        </View>
      ) : (
        <View style={styles.list}>
          <View style={styles.listHead}>
            <Text style={styles.groupTitle}>Recent</Text>
            <Pressable onPress={clear} hitSlop={8} accessibilityRole="button">
              <Text style={styles.clear}>Clear all</Text>
            </Pressable>
          </View>
          {n.inbox.map((item, i) => (
            <Animated.View key={item.id} entering={FadeInDown.delay(i * 40)} layout={LinearTransition}>
              <Pressable
                onPress={() => open(item)}
                disabled={!item.url}
                accessibilityRole={item.url ? 'button' : undefined}
                accessibilityLabel={`${item.read ? '' : 'New. '}${item.title}. ${item.body}`}>
                {({ pressed }) => (
                  <GlassCard style={[styles.item, pressed && styles.pressed]}>
                    <View style={[styles.dot, item.read && styles.dotRead]} />
                    <View style={styles.flex}>
                      <View style={styles.itemTop}>
                        <Text style={styles.itemTitle} numberOfLines={1}>
                          {item.title}
                        </Text>
                        <Text style={styles.time}>{when(item.at)}</Text>
                      </View>
                      <Text style={styles.itemBody}>{item.body}</Text>
                    </View>
                    {!!item.url && <Text style={styles.chevron}>›</Text>}
                  </GlassCard>
                )}
              </Pressable>
            </Animated.View>
          ))}
        </View>
      )}

      {n.enabled && upcoming.length > 0 && (
        <SettingsGroup title="Coming up">
          {upcoming.map((u, i) => (
            <SettingsRow key={u.id} icon="⏰" label={u.title} detail={u.when} last={i === upcoming.length - 1} />
          ))}
        </SettingsGroup>
      )}

      <SettingsGroup>
        <SettingsRow
          icon="⚙️"
          label="Notification preferences"
          value={n.enabled ? 'On' : 'Off'}
          onPress={() => router.push(settingsPage('notifications'))}
          last
        />
      </SettingsGroup>
    </SetupScreen>
  );
}

const useStyles = makeStyles((c) => ({
  flex: { flex: 1 },
  muted: { color: c.muted, fontSize: 14, lineHeight: 20 },
  link: { color: c.text, fontSize: 15, fontWeight: '700' },
  prompt: { gap: 8 },
  promptTitle: { color: c.text, fontSize: 16, fontWeight: '700' },
  empty: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  list: { gap: 10 },
  listHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  groupTitle: {
    color: c.muted,
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginLeft: 6,
  },
  clear: { color: c.muted, fontSize: 14, fontWeight: '600' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pressed: { opacity: 0.75 },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: c.chart('#257de0') },
  dotRead: { backgroundColor: 'transparent' },
  itemTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  itemTitle: { flex: 1, color: c.text, fontSize: 15, fontWeight: '700' },
  time: { color: c.muted, fontSize: 12 },
  itemBody: { color: c.muted, fontSize: 14, lineHeight: 19, marginTop: 3 },
  chevron: { color: c.muted, fontSize: 22 },
}));
