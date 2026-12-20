import Constants from 'expo-constants';
import { router, type Href } from 'expo-router';
import { Alert, Pressable, Text, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { SettingsGroup, SettingsRow, SettingsSegmented } from '@/components/settings/settings-ui';
import { GlassCard, SetupScreen } from '@/components/setup/setup-ui';
import { useSignedIn } from '@/features/auth/auth-provider';
import { NEMO_HISTORY, SETUP_HUB, settingsPage } from '@/features/finance/routes';
import { useConversations } from '@/features/nemo/conversations';
import { makeStyles, useTheme } from '@/theme/theme';

/** Everything about the account and app, in one place. */
export default function SettingsScreen() {
  const styles = useStyles();
  const { user, profile, signOut, updateProfile } = useSignedIn();
  const { conversations, removeAll } = useConversations();
  const { appearance, setAppearance } = useTheme();
  const name = profile.name || user.name;
  const n = profile.notifications;
  const reminders = [n.budget && 'budget', n.goals && 'goals', n.spending && 'spending', n.summary && 'summary'].filter(
    Boolean,
  ).length;

  const confirmDeleteChats = () =>
    Alert.alert(
      'Delete all conversations?',
      `All ${conversations.length} conversations with Nemo will be permanently deleted. This can’t be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete all', style: 'destructive', onPress: removeAll },
      ],
    );

  const confirmSignOut = () =>
    Alert.alert('Log out?', 'Your data is saved to your account. Sign in again to pick up where you left off.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Log out', style: 'destructive', onPress: signOut },
    ]);

  return (
    <SetupScreen title="Settings">
      {/* Profile */}
      <Pressable
        onPress={() => router.push(settingsPage('profile'))}
        accessibilityRole="button"
        accessibilityLabel={`${name}, ${user.email}. Edit profile`}>
        {({ pressed }) => (
          <GlassCard style={[styles.profile, pressed && styles.pressed]}>
            <Avatar name={name} photo={profile.photo} size={52} />
            <View style={styles.flex}>
              <Text style={styles.name} numberOfLines={1}>
                {name}
              </Text>
              <Text style={styles.email} numberOfLines={1}>
                {user.email}
              </Text>
            </View>
            <Text style={styles.chevron}>›</Text>
          </GlassCard>
        )}
      </Pressable>

      <SettingsGroup title="Appearance" footer="System follows your phone’s light or dark setting.">
        <SettingsSegmented
          options={[
            { id: 'system', label: 'System', icon: '📱' },
            { id: 'light', label: 'Light', icon: '☀️' },
            { id: 'dark', label: 'Dark', icon: '🌙' },
          ]}
          value={appearance}
          onChange={setAppearance}
        />
      </SettingsGroup>

      <SettingsGroup title="Your finances">
        <SettingsRow
          icon="🧾"
          label="Financial profile"
          detail="Income, expenses, commitments and goals"
          onPress={() => router.push(SETUP_HUB)}
        />
        <SettingsRow
          icon="📄"
          label="Bank statement"
          detail={profile.statement ? profile.statement.fileName : 'Not uploaded'}
          onPress={() => router.push('/setup/statement' as Href)}
          last
        />
      </SettingsGroup>

      <SettingsGroup title="Notifications">
        <SettingsRow
          icon="🔔"
          label="Reminders and alerts"
          value={n.enabled ? `On · ${reminders}` : 'Off'}
          onPress={() => router.push(settingsPage('notifications'))}
          last
        />
      </SettingsGroup>

      <SettingsGroup
        title="Nemo’s language"
        footer="“Auto” replies in the language you write in: English, हिन्दी or Hinglish.">
        <SettingsSegmented
          options={[
            { id: 'auto', label: 'Auto', icon: '✨' },
            { id: 'en', label: 'English', icon: '🇬🇧' },
            { id: 'hi', label: 'हिन्दी', icon: '🇮🇳' },
            { id: 'hinglish', label: 'Hinglish', icon: '💬' },
          ]}
          value={profile.language ?? 'auto'}
          onChange={(language) => updateProfile((p) => ({ ...p, language }))}
        />
      </SettingsGroup>

      <SettingsGroup title="Nemo" footer="Conversations are saved to your account.">
        <SettingsRow
          icon="💬"
          label="Conversation history"
          value={`${conversations.length}`}
          onPress={() => router.push(NEMO_HISTORY)}
          last={conversations.length === 0}
        />
        {conversations.length > 0 && (
          <SettingsRow icon="🗑" label="Delete all conversations" destructive onPress={confirmDeleteChats} last />
        )}
      </SettingsGroup>

      <SettingsGroup title="Account">
        <SettingsRow
          icon="🔐"
          label="Login and security"
          detail="Change password, delete account"
          onPress={() => router.push(settingsPage('security'))}
        />
        <SettingsRow
          icon="🛡"
          label="Privacy"
          detail="What Nemo stores and where"
          onPress={() => router.push(settingsPage('privacy'))}
          last
        />
      </SettingsGroup>

      <SettingsGroup>
        <SettingsRow icon="↩︎" label="Log out" destructive onPress={confirmSignOut} last />
      </SettingsGroup>

      <Text style={styles.version}>Nemo {Constants.expoConfig?.version ?? ''}</Text>
    </SetupScreen>
  );
}

const useStyles = makeStyles((c) => ({
  flex: { flex: 1 },
  profile: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  pressed: { opacity: 0.7 },
  name: { color: c.text, fontSize: 18, fontWeight: '700' },
  email: { color: c.muted, fontSize: 14, marginTop: 2 },
  chevron: { color: c.muted, fontSize: 26 },
  version: { color: c.muted, fontSize: 12, textAlign: 'center' },
}));
