import * as Notifications from 'expo-notifications';
import { useEffect, useState } from 'react';
import { Linking, Platform, Text, View } from 'react-native';

import { SettingsGroup, SettingsRow, SettingsSwitch } from '@/components/settings/settings-ui';
import { Banner, Chips, SetupScreen } from '@/components/setup/setup-ui';
import { useSignedIn } from '@/features/auth/auth-provider';
import type { NotificationPrefs } from '@/features/finance/profile';
import { permissionStatus, requestPermission, supported, type Permission } from '@/features/notifications/reminders';
import { makeStyles } from '@/theme/theme';

const TIMES = [
  { id: '9', label: 'Morning · 9:00' },
  { id: '12', label: 'Midday · 12:00' },
  { id: '18', label: 'Evening · 18:00' },
] as const;

/** Choose which reminders Nemo sends, and when. */
export default function NotificationSettingsScreen() {
  const styles = useStyles();
  const { profile, updateProfile } = useSignedIn();
  const n = profile.notifications;
  const [permission, setPermission] = useState<Permission | null>(null);
  const [tested, setTested] = useState(false);

  useEffect(() => {
    permissionStatus().then(setPermission);
  }, []);

  const set = (changes: Partial<NotificationPrefs>) =>
    updateProfile((p) => ({ ...p, notifications: { ...p.notifications, ...changes } }));

  const toggleAll = async (on: boolean) => {
    if (!on) return set({ enabled: false });
    const status = await requestPermission();
    setPermission(status);
    if (status === 'granted') set({ enabled: true });
  };

  const sendTest = async () => {
    await Notifications.scheduleNotificationAsync({
      content: { title: 'Hi from Nemo 👋', body: 'Notifications are working. Tap to open your budget.', data: { url: '/money?tab=budget' } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 5, ...(Platform.OS === 'android' ? { channelId: 'reminders' } : {}) },
    });
    setTested(true);
  };

  const blocked = permission === 'denied';
  const on = n.enabled && permission === 'granted';

  return (
    <SetupScreen
      eyebrow="Settings"
      title="Notifications"
      subtitle="Simple reminders to keep you on track. They arrive even when Nemo is closed, and open the right screen when tapped.">
      {!supported && <Banner text="Notifications are available in the iPhone and Android apps." />}
      {blocked && (
        <View style={styles.blocked}>
          <Banner tone="error" text="Notifications are turned off for Nemo in your phone’s settings." />
          <SettingsGroup>
            <SettingsRow icon="⚙️" label="Open phone settings" onPress={() => Linking.openSettings()} last />
          </SettingsGroup>
        </View>
      )}

      <SettingsGroup>
        <SettingsSwitch
          icon="🔔"
          label="Allow notifications"
          value={on}
          onChange={toggleAll}
          disabled={!supported || blocked}
          last
        />
      </SettingsGroup>

      <SettingsGroup title="Reminders">
        <SettingsSwitch
          icon="📅"
          label="Monthly budget"
          detail="On the 1st, a nudge to review this month’s budget"
          value={n.budget}
          onChange={(v) => set({ budget: v })}
          disabled={!on}
        />
        <SettingsSwitch
          icon="🎯"
          label="Savings goals"
          detail="Every Sunday, a check-in on your goals"
          value={n.goals}
          onChange={(v) => set({ goals: v })}
          disabled={!on}
        />
        <SettingsSwitch
          icon="⚠️"
          label="Spending limits"
          detail="When you reach 80% and 100% of a budget"
          value={n.spending}
          onChange={(v) => set({ spending: v })}
          disabled={!on}
        />
        <SettingsSwitch
          icon="📊"
          label="Monthly summary"
          detail="On the 28th at 18:00, your month in review"
          value={n.summary}
          onChange={(v) => set({ summary: v })}
          disabled={!on}
          last
        />
      </SettingsGroup>

      <View style={[styles.times, !on && styles.disabled]} pointerEvents={on ? 'auto' : 'none'}>
        <Text style={styles.groupTitle}>Reminder time</Text>
        <Chips options={TIMES} value={String(n.hour)} onSelect={(id) => set({ hour: Number(id) })} />
      </View>

      {on && (
        <SettingsGroup footer={tested ? 'A test notification will arrive in about 5 seconds.' : undefined}>
          <SettingsRow icon="✉️" label="Send a test notification" onPress={sendTest} last />
        </SettingsGroup>
      )}
      <Text style={styles.note}>Spending alerts are checked whenever you add an expense or change a budget.</Text>
    </SetupScreen>
  );
}

const useStyles = makeStyles((c) => ({
  blocked: { gap: 12 },
  times: { gap: 8 },
  disabled: { opacity: 0.45 },
  groupTitle: {
    color: c.muted,
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginLeft: 6,
  },
  note: { color: c.muted, fontSize: 13, lineHeight: 18, marginHorizontal: 6 },
}));
