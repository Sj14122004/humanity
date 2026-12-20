import { router } from 'expo-router';
import { Alert, Pressable, Text, View } from 'react-native';
import Animated, { FadeInDown, LinearTransition } from 'react-native-reanimated';

import { PrimaryButton } from '@/components/auth/auth-ui';
import { Nemo } from '@/components/nemo/nemo';
import { SpeechBubble } from '@/components/nemo/nemo-fx';
import { GlassCard, SetupScreen } from '@/components/setup/setup-ui';
import { nemoChat } from '@/features/finance/routes';
import { useConversations } from '@/features/nemo/conversations';
import { makeStyles } from '@/theme/theme';

function when(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const sameDay = d.toDateString() === today.toDateString();
  return sameDay
    ? d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
    : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

/** Past conversations with Nemo: continue, delete, or start a new one. */
export default function ConversationsScreen() {
  const styles = useStyles();
  const { conversations, loaded, remove } = useConversations();
  const confirmDelete = (id: string, title: string) =>
    Alert.alert('Delete conversation?', `“${title}” will be removed from this device.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => remove(id) },
    ]);

  return (
    <SetupScreen
      title="Chat with Nemo"
      subtitle="Ask about your money. Nemo answers from your profile and transactions."
      bottom={<PrimaryButton label="New conversation" onPress={() => router.push(nemoChat('new'))} />}>
      <View style={styles.hero}>
        <Nemo mood={conversations.length ? 'happy' : 'waving'} size={96} />
        <View style={styles.flex}>
          <SpeechBubble
            text={
              conversations.length
                ? 'Pick up where we left off, or start something new.'
                : 'Hi! Ask me anything about your spending, budget, savings or goals.'
            }
          />
        </View>
      </View>

      {loaded && conversations.length === 0 && (
        <Text style={styles.empty}>No conversations yet. Start one below.</Text>
      )}

      {conversations.map((c, i) => {
        const last = c.messages[c.messages.length - 1];
        return (
          <Animated.View key={c.id} entering={FadeInDown.delay(i * 50)} layout={LinearTransition}>
            <Pressable
              onPress={() => router.push(nemoChat(c.id))}
              onLongPress={() => confirmDelete(c.id, c.title)}
              accessibilityRole="button"
              accessibilityHint="Opens this conversation. Long press to delete.">
              {({ pressed }) => (
                <GlassCard style={[styles.row, pressed && styles.pressed]}>
                  <View style={styles.flex}>
                    <View style={styles.titleRow}>
                      <Text style={styles.title} numberOfLines={1}>
                        {c.title}
                      </Text>
                      <Text style={styles.date}>{when(c.updatedAt)}</Text>
                    </View>
                    <Text style={styles.preview} numberOfLines={2}>
                      {last?.role === 'nemo' ? 'Nemo: ' : 'You: '}
                      {last?.text}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => confirmDelete(c.id, c.title)}
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel={`Delete ${c.title}`}>
                    <Text style={styles.delete}>🗑</Text>
                  </Pressable>
                </GlassCard>
              )}
            </Pressable>
          </Animated.View>
        );
      })}
    </SetupScreen>
  );
}

const useStyles = makeStyles((c) => ({
  flex: { flex: 1 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  empty: { color: c.muted, fontSize: 14, textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  title: { flex: 1, color: c.text, fontSize: 16, fontWeight: '600' },
  date: { color: c.muted, fontSize: 12 },
  preview: { color: c.muted, fontSize: 14, lineHeight: 19, marginTop: 4 },
  delete: { fontSize: 18 },
  pressed: { opacity: 0.8 },
}));
