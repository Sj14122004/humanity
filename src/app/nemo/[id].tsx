import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, { FadeIn, FadeInLeft, FadeInRight, FadeInUp, LinearTransition } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AmbientBubbles, Bob, Hop, SendButton } from '@/components/nemo/chat-motion';
import { Nemo, type NemoMood } from '@/components/nemo/nemo';
import { ThinkingDots, useTypewriter } from '@/components/nemo/nemo-fx';
import { SkyBackground } from '@/components/sky-background';
import { useSignedIn } from '@/features/auth/auth-provider';
import { nemoChat } from '@/features/finance/routes';
import { opening } from '@/features/nemo/brain';
import {
  askNemo,
  message,
  titleFrom,
  useConversations,
  type ChatMessage,
  type Conversation,
} from '@/features/nemo/conversations';
import { useVoice } from '@/features/speech/use-voice';
import { makeStyles, useTheme } from '@/theme/theme';

/** A conversation with Nemo. `id` is "new" for a fresh one (saved on first message). */
export default function ChatScreen() {
  const styles = useStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { loaded } = useConversations();
  if (!loaded) return <View style={styles.root} />;
  // Keyed so "＋ New conversation" from inside a chat starts fresh.
  return <Chat key={id} routeId={id} />;
}

function Chat({ routeId }: { routeId: string }) {
  const styles = useStyles();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { profile } = useSignedIn();
  const { conversations, create, save } = useConversations();
  const scroll = useRef<ScrollViewInstance>(null);

  // A brand-new conversation starts with Nemo's opening, which mentions past topics.
  const [draft] = useState<Conversation | null>(() => {
    if (routeId !== 'new') return null;
    const past = conversations
      .filter((c) => c.messages.some((m) => m.role === 'user'))
      .map((c) => ({ title: c.title, topics: c.topics, updatedAt: c.updatedAt }));
    const o = opening(profile, past);
    const now = new Date().toISOString();
    return {
      id: '',
      title: 'New conversation',
      createdAt: now,
      updatedAt: now,
      messages: [message('nemo', o.text, { mood: o.mood, suggestions: o.suggestions })],
      state: {},
      topics: [],
    };
  });
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [mood, setMood] = useState<NemoMood>(routeId === 'new' ? 'waving' : 'happy');
  const [fresh, setFresh] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  // Bumped on each reply so Nemo hops.
  const [hops, setHops] = useState(0);
  const moodTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Speak a question: the final transcript fills the box so it can be checked before sending.
  const voice = useVoice({ onFinal: (text) => setInput((cur) => (cur.trim() ? `${cur.trim()} ${text}` : text)) });
  const voiceLang = profile.language === 'hi' ? 'hi-IN' : profile.currency === 'USD' ? 'en-US' : 'en-IN';

  useEffect(
    () => () => {
      if (moodTimer.current) clearTimeout(moodTimer.current);
    },
    [],
  );

  const activeId = createdId ?? routeId;
  const stored = conversations.find((c) => c.id === activeId);
  const conversation = stored ?? draft;
  const messages = conversation?.messages ?? [];
  const lastNemo = [...messages].reverse().find((m) => m.role === 'nemo');

  const send = async (text: string) => {
    const question = text.trim();
    if (!question || busy || !conversation) return;
    setInput('');
    setBusy(true);
    setMood('thinking');

    // Save the question (creating the conversation on the first message).
    let current: Conversation = {
      ...conversation,
      title: conversation.messages.some((m) => m.role === 'user') ? conversation.title : titleFrom(question),
      messages: [...conversation.messages, message('user', question)],
      updatedAt: new Date().toISOString(),
    };
    if (!conversation.id) {
      const created = create(current.messages[0]);
      current = { ...current, id: created.id, createdAt: created.createdAt };
      setCreatedId(created.id);
    }
    save(current);
    setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);

    const reply = await askNemo(question, profile, current, conversations);
    const nemoMessage = message('nemo', reply.text, {
      mood: reply.mood,
      suggestions: reply.suggestions,
      actions: reply.actions,
    });
    save({
      ...current,
      messages: [...current.messages, nemoMessage],
      state: reply.state,
      topics: reply.intent === 'unknown' ? current.topics : [...new Set([reply.intent, ...current.topics])].slice(0, 6),
      updatedAt: new Date().toISOString(),
    });
    setFresh(nemoMessage.id);
    setBusy(false);
    setHops((h) => h + 1);
    Haptics.selectionAsync();

    // Talk while the reply types out, then settle into the reply's mood.
    setMood('talking');
    if (moodTimer.current) clearTimeout(moodTimer.current);
    moodTimer.current = setTimeout(() => setMood(reply.mood), Math.min(reply.text.length * 9 + 300, 4500));
    setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 80);
  };

  const headerMood: NemoMood = busy ? 'thinking' : focused || voice.listening ? 'listening' : mood;
  const status = busy ? 'Thinking…' : voice.listening ? 'Listening… speak now' : focused ? 'Listening…' : 'Your money companion';

  return (
    <View style={styles.root}>
      <SkyBackground />
      <AmbientBubbles />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[styles.header, { paddingTop: insets.top + 6 }]}>
          <Pressable onPress={() => router.back()} style={styles.iconButton} accessibilityRole="button" accessibilityLabel="Back">
            <Text style={styles.iconText}>‹</Text>
          </Pressable>
          <View style={styles.headerNemo}>
            <Hop trigger={hops}>
              <Nemo mood={headerMood} size={84} />
            </Hop>
            <Text style={styles.name}>Nemo</Text>
            <Text style={styles.status}>{status}</Text>
          </View>
          <Pressable
            onPress={() => router.replace(nemoChat('new'))}
            style={styles.iconButton}
            accessibilityRole="button"
            accessibilityLabel="New conversation">
            <Text style={styles.newText}>＋</Text>
          </Pressable>
        </View>

        <ScrollView
          ref={scroll}
          style={styles.flex}
          contentContainerStyle={styles.messages}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}>
          <Text style={styles.disclaimer}>
            Nemo only uses your profile and transactions, and says when something isn’t known. It’s guidance, not
            professional financial advice.
          </Text>
          {!conversation && <Text style={styles.disclaimer}>This conversation was deleted. Start a new one with ＋.</Text>}
          {messages.map((m) => (
            <Bubble
              key={m.id}
              message={m}
              typing={m.id === fresh}
              isLatestNemo={m.id === lastNemo?.id && !busy}
              onSuggestion={send}
            />
          ))}
          {busy && (
            <Animated.View entering={FadeInLeft.springify().damping(16)} style={styles.nemoRow}>
              <Nemo mood="thinking" size={36} />
              <Bob active>
                <View style={[styles.bubble, styles.nemoBubble, styles.thinkingBubble]}>
                  <ThinkingDots />
                </View>
              </Bob>
            </Animated.View>
          )}
        </ScrollView>

        <View style={[styles.inputBar, { paddingBottom: insets.bottom + 10 }]}>
          {voice.canListen && (
            <Pressable
              onPress={() => (voice.listening ? voice.stopListening() : voice.listen(voiceLang))}
              style={[styles.micButton, voice.listening && styles.micOn]}
              accessibilityRole="button"
              accessibilityLabel={voice.listening ? 'Stop listening' : 'Ask by voice'}>
              <Text style={styles.micIcon}>{voice.listening ? '■' : '🎤'}</Text>
            </Pressable>
          )}
          <TextInput
            value={voice.listening && voice.partial ? voice.partial : input}
            onChangeText={setInput}
            placeholder="Ask Nemo… English, हिन्दी or Hinglish"
            placeholderTextColor={c.placeholder}
            keyboardAppearance={c.scheme}
            style={styles.input}
            multiline
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onSubmitEditing={() => send(input)}
            submitBehavior="submit"
            returnKeyType="send"
            accessibilityLabel="Message to Nemo"
          />
          <SendButton enabled={!!input.trim() && !busy} onPress={() => send(input)} />
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

function Bubble({
  message: m,
  typing,
  isLatestNemo,
  onSuggestion,
}: {
  message: ChatMessage;
  typing: boolean;
  isLatestNemo: boolean;
  onSuggestion: (text: string) => void;
}) {
  const styles = useStyles();
  const { shown, done } = useTypewriter(typing ? m.text : '', 14);
  const text = typing ? shown : m.text;
  const showExtras = m.role === 'nemo' && isLatestNemo && (!typing || done);

  if (m.role === 'user') {
    return (
      <Animated.View
        entering={FadeInRight.springify().damping(15)}
        layout={LinearTransition.springify().damping(18)}
        style={[styles.bubble, styles.userBubble]}>
        <Text style={styles.userText}>{m.text}</Text>
      </Animated.View>
    );
  }
  return (
    <Animated.View layout={LinearTransition.springify().damping(18)} style={styles.nemoGroup}>
      <View style={styles.nemoRow}>
        {/* Only the latest reply gets a live Nemo; earlier ones keep the space. */}
        {isLatestNemo ? <Nemo mood={typing && !done ? 'talking' : (m.mood ?? 'happy')} size={36} /> : <View style={styles.avatarSpace} />}
        <Animated.View entering={FadeInLeft.springify().damping(15)} style={[styles.bubble, styles.nemoBubble]}>
          <Text style={styles.nemoText} accessibilityLabel={m.text}>
            {text}
          </Text>
        </Animated.View>
      </View>
      {showExtras && !!m.actions?.length && (
        <View style={styles.chips}>
          {m.actions.map((a, i) => (
            <Animated.View key={a.label} entering={FadeInUp.delay(80 + i * 90).springify().damping(13)}>
              <Pressable onPress={() => router.push(a.href)} style={styles.action} accessibilityRole="button">
                <Text style={styles.actionText}>{a.label} ›</Text>
              </Pressable>
            </Animated.View>
          ))}
        </View>
      )}
      {showExtras && !!m.suggestions?.length && (
        <View style={styles.chips}>
          {m.suggestions.map((s, i) => (
            <Animated.View key={s} entering={FadeInUp.delay(200 + i * 90).springify().damping(13)}>
              <Pressable
                onPress={() => onSuggestion(s)}
                style={({ pressed }) => [styles.suggestion, pressed && styles.pressed]}
                accessibilityRole="button">
                <Text style={styles.suggestionText}>{s}</Text>
              </Pressable>
            </Animated.View>
          ))}
        </View>
      )}
    </Animated.View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.bg },
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 6,
  },
  headerNemo: { alignItems: 'center' },
  name: { color: c.text, fontSize: 17, fontWeight: '700', marginTop: -4 },
  status: { color: c.muted, fontSize: 12 },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: c.glass,
    borderWidth: 1,
    borderColor: c.glassBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconText: { color: c.text, fontSize: 30, lineHeight: 32, marginTop: -3, marginLeft: -2 },
  newText: { color: c.text, fontSize: 22, fontWeight: '600' },
  messages: { paddingHorizontal: 16, paddingBottom: 16, gap: 10 },
  disclaimer: { color: c.muted, fontSize: 12, textAlign: 'center', marginVertical: 6, lineHeight: 17 },
  bubble: { maxWidth: '86%', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 10 },
  userBubble: { alignSelf: 'flex-end', backgroundColor: c.ink, borderBottomRightRadius: 6 },
  nemoBubble: { alignSelf: 'flex-start', flexShrink: 1, backgroundColor: c.surface, borderBottomLeftRadius: 6 },
  userText: { color: c.onInk, fontSize: 15, lineHeight: 21 },
  nemoText: { color: c.text, fontSize: 15, lineHeight: 22 },
  nemoGroup: { gap: 8 },
  nemoRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  avatarSpace: { width: 36 },
  thinkingBubble: { maxWidth: undefined },
  pressed: { opacity: 0.7, transform: [{ scale: 0.97 }] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingLeft: 42 },
  suggestion: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: c.glass,
    borderWidth: 1,
    borderColor: c.glassBorder,
  },
  suggestionText: { color: c.text, fontSize: 14 },
  action: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16, backgroundColor: c.accent },
  actionText: { color: c.onInk, fontSize: 14, fontWeight: '600' },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
    paddingHorizontal: 14,
    paddingTop: 10,
    backgroundColor: c.bar,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: c.tint(0.08),
  },
  input: {
    flex: 1,
    minHeight: 46,
    maxHeight: 120,
    borderRadius: 23,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
    backgroundColor: c.surface,
    color: c.text,
    fontSize: 16,
  },
  micButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.glass,
    borderWidth: 1,
    borderColor: c.glassBorder,
  },
  micOn: { backgroundColor: '#dc3c3d', borderColor: '#dc3c3d' },
  micIcon: { fontSize: 18, color: c.text },
}));
