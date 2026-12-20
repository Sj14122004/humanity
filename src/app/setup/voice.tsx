import * as Haptics from 'expo-haptics';
import { router, type Href } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, type ScrollViewInstance, Text, TextInput, View } from 'react-native';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Nemo, type NemoMood } from '@/components/nemo/nemo';
import { SpeechBubble } from '@/components/nemo/nemo-fx';
import { SkyBackground } from '@/components/sky-background';
import { useSignedIn } from '@/features/auth/auth-provider';
import { allSectionsComplete, type FinancialProfile } from '@/features/finance/profile';
import { COMMANDS, VOICE_STEPS, finishSections, nextStep } from '@/features/onboarding/voice-script';
import { useVoice, type VoiceLang } from '@/features/speech/use-voice';
import { makeStyles, useTheme } from '@/theme/theme';

const LANGS: { id: VoiceLang; label: string }[] = [
  { id: 'en-IN', label: 'English (India)' },
  { id: 'en-US', label: 'English (US)' },
  { id: 'hi-IN', label: 'हिन्दी / Hinglish' },
];

type LogItem = { id: number; question: string; answer: string; recap: string };

/**
 * Voice-mode onboarding: Nemo asks each setup question out loud and the user
 * answers by speaking (or typing, or tapping a suggestion). Answers fill the
 * same profile as the manual forms; "back", "skip" and "repeat" work anytime.
 */
export default function VoiceSetupScreen() {
  const styles = useStyles();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { profile, updateProfile } = useSignedIn();
  // Kept in a ref too, so answers given right after an update see the latest profile.
  const latest = useRef(profile);
  useEffect(() => {
    latest.current = profile;
  }, [profile]);

  const [index, setIndex] = useState(() => nextStep(profile, 0));
  const [history, setHistory] = useState<number[]>([]);
  const [log, setLog] = useState<LogItem[]>([]);
  const [mood, setMood] = useState<NemoMood>('waving');
  const [say, setSay] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const [soundOn, setSoundOn] = useState(true);
  const [lang, setLang] = useState<VoiceLang>(profile.currency === 'USD' ? 'en-US' : 'en-IN');
  const scroll = useRef<ScrollViewInstance>(null);
  const logId = useRef(0);

  const done = index >= VOICE_STEPS.length;
  const step = done ? null : VOICE_STEPS[index];
  const question = step ? step.ask(profile) : '';
  const shown = say ?? question;

  const handleAnswer = useRef<(text: string) => void>(() => {});
  const voice = useVoice({ onFinal: (text) => handleAnswer.current(text) });
  const { speak, listen, canListen } = voice;

  /** Say something; in hands-free mode, start listening when Nemo finishes. */
  const talk = useCallback(
    (text: string, thenListen: boolean) => {
      setMood('talking');
      if (!soundOn) {
        setMood('listening');
        return;
      }
      speak(text, lang.startsWith('hi') ? 'hi-IN' : lang, () => {
        setMood('listening');
        if (thenListen && canListen) listen(lang);
      });
    },
    [soundOn, speak, lang, canListen, listen],
  );

  // Ask each new question.
  useEffect(() => {
    if (done) return;
    talk(VOICE_STEPS[index].ask(latest.current), true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, done]);

  const goTo = (from: number, p: FinancialProfile) => {
    const next = nextStep(p, from);
    setSay(null);
    setHistory((h) => [...h, index]);
    setIndex(next);
    if (next >= VOICE_STEPS.length) finish(p);
  };

  const finish = (p: FinancialProfile) => {
    updateProfile((cur) => finishSections(cur));
    setMood('excited');
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const msg = `All done, ${p.name.split(' ')[0] || 'friend'}! I’ve filled in your profile. Have a quick look and change anything that’s off.`;
    setSay(msg);
    if (soundOn) speak(msg, lang.startsWith('hi') ? 'hi-IN' : lang);
  };

  const answer = (raw: string) => {
    const text = raw.trim();
    if (!text || !step) return;
    setTyped('');
    voice.clearError();
    const p = latest.current;

    if (COMMANDS.repeat.test(text)) return talk(question, true);
    if (COMMANDS.back.test(text)) {
      const prev = history[history.length - 1];
      if (prev === undefined) return talk('This is the first question. ' + question, true);
      setHistory((h) => h.slice(0, -1));
      setLog((l) => l.slice(0, -1));
      setSay(null);
      setIndex(prev);
      return;
    }
    if (COMMANDS.skip.test(text)) {
      if (!step.optional) {
        const msg = `I need this one to set up your ${step.section === 'about' ? 'profile' : step.section}. ${step.hint}`;
        setSay(msg);
        setMood('concerned');
        return talk(msg, true);
      }
      setLog((l) => [...l, { id: ++logId.current, question, answer: text, recap: 'Skipped' }]);
      return goTo(index + 1, p);
    }

    setMood('thinking');
    const understood = step.understand(text, p);
    if (!understood) {
      const msg = `Sorry, I didn’t quite get that. ${step.hint}`;
      setSay(msg);
      setMood('concerned');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      return talk(msg, true);
    }
    const merged = { ...p, ...understood.patch };
    updateProfile((cur) => ({ ...cur, ...understood.patch }));
    latest.current = merged;
    Haptics.selectionAsync();
    setLog((l) => [...l, { id: ++logId.current, question, answer: text, recap: understood.recap }]);
    setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 60);
    goTo(index + 1, merged);
  };

  // The recogniser calls back through this ref, so it always runs the latest answer().
  useEffect(() => {
    handleAnswer.current = answer;
  });

  const progress = Math.min(index, VOICE_STEPS.length) / VOICE_STEPS.length;
  const status = voice.listening ? 'Listening…' : voice.speaking ? 'Speaking…' : done ? 'Finished' : canListen ? 'Tap the mic to answer' : 'Type or tap an answer';

  return (
    <View style={styles.root}>
      <SkyBackground />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[styles.header, { paddingTop: insets.top + 6 }]}>
          <Pressable onPress={() => router.back()} style={styles.iconButton} accessibilityRole="button" accessibilityLabel="Back to setup">
            <Text style={styles.iconText}>‹</Text>
          </Pressable>
          <View style={styles.flex}>
            <Text style={styles.title}>Set up by voice</Text>
            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${progress * 100}%` }]} />
            </View>
          </View>
          <Pressable
            onPress={() => {
              if (soundOn) voice.stopSpeaking();
              setSoundOn((s) => !s);
            }}
            style={styles.iconButton}
            accessibilityRole="switch"
            accessibilityState={{ checked: soundOn }}
            accessibilityLabel="Read questions aloud">
            <Text style={styles.iconSmall}>{soundOn ? '🔊' : '🔇'}</Text>
          </Pressable>
        </View>

        <ScrollView ref={scroll} style={styles.flex} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          {/* Answers so far */}
          {log.slice(-4).map((item) => (
            <Animated.View key={item.id} entering={FadeInUp.duration(250)} style={styles.logRow}>
              <Text style={styles.logAnswer} numberOfLines={1}>
                “{item.answer}”
              </Text>
              <Text style={styles.logRecap}>✓ {item.recap}</Text>
            </Animated.View>
          ))}

          <View style={styles.nemoRow}>
            <Nemo mood={voice.listening ? 'listening' : mood} size={96} />
            <View style={styles.flex}>
              <SpeechBubble key={shown} text={shown} />
            </View>
          </View>
          <Text style={styles.status}>{status}</Text>

          {!done && step && (
            <Animated.View key={step.id} entering={FadeInDown.duration(300)} style={styles.answers}>
              <Text style={styles.hint}>{step.hint}</Text>
              {!!voice.partial && <Text style={styles.partial}>“{voice.partial}”</Text>}
              {!!voice.error && <Text style={styles.error}>{voice.error}</Text>}
              {(step.choices?.(profile).length ?? 0) > 0 && (
                <View style={styles.choices}>
                  {step.choices!(profile).map((choice) => (
                    <Pressable
                      key={choice}
                      onPress={() => answer(choice)}
                      style={({ pressed }) => [styles.choice, pressed && styles.pressed]}
                      accessibilityRole="button">
                      <Text style={styles.choiceText}>{choice}</Text>
                    </Pressable>
                  ))}
                </View>
              )}
              <View style={styles.commands}>
                {history.length > 0 && <Command label="‹ Back" onPress={() => answer('back')} />}
                <Command label="↻ Repeat" onPress={() => answer('repeat')} />
                {step.optional && <Command label="Skip ›" onPress={() => answer('skip')} />}
              </View>
            </Animated.View>
          )}

          {done && (
            <Animated.View entering={FadeInDown.duration(400)} style={styles.answers}>
              <Pressable
                onPress={() => router.replace((allSectionsComplete(latest.current) ? '/setup/summary' : '/setup') as Href)}
                style={({ pressed }) => [styles.primary, pressed && styles.pressed]}
                accessibilityRole="button">
                <Text style={styles.primaryText}>Review my profile</Text>
              </Pressable>
            </Animated.View>
          )}

          {canListen && !done && (
            <View style={styles.langRow}>
              {LANGS.map((l) => (
                <Pressable
                  key={l.id}
                  onPress={() => setLang(l.id)}
                  style={[styles.lang, lang === l.id && styles.langOn]}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: lang === l.id }}>
                  <Text style={[styles.langText, lang === l.id && styles.langTextOn]}>{l.label}</Text>
                </Pressable>
              ))}
            </View>
          )}
          {!canListen && !done && (
            <Text style={styles.note}>
              Voice input needs the full app build. Here, type your answers or use your keyboard’s 🎤 dictation key. Nemo
              still reads each question aloud.
            </Text>
          )}
        </ScrollView>

        {!done && (
          <View style={[styles.inputBar, { paddingBottom: insets.bottom + 10 }]}>
            <TextInput
              value={typed}
              onChangeText={setTyped}
              placeholder="Type your answer…"
              placeholderTextColor={c.placeholder}
              keyboardAppearance={c.scheme}
              returnKeyType="send"
              onSubmitEditing={() => answer(typed)}
              onFocus={() => voice.stopSpeaking()}
              style={styles.input}
              accessibilityLabel="Your answer"
            />
            {canListen ? (
              <Pressable
                onPress={() => (voice.listening ? voice.stopListening() : listen(lang))}
                style={({ pressed }) => [styles.mic, voice.listening && styles.micOn, pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityLabel={voice.listening ? 'Stop listening' : 'Answer by voice'}>
                <Text style={styles.micIcon}>{voice.listening ? '■' : '🎤'}</Text>
              </Pressable>
            ) : (
              <Pressable
                onPress={() => answer(typed)}
                disabled={!typed.trim()}
                style={({ pressed }) => [styles.mic, !typed.trim() && styles.disabled, pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityLabel="Send answer">
                <Text style={styles.sendIcon}>↑</Text>
              </Pressable>
            )}
          </View>
        )}
      </KeyboardAvoidingView>
    </View>
  );
}

function Command({ label, onPress }: { label: string; onPress: () => void }) {
  const styles = useStyles();
  return (
    <Pressable onPress={onPress} hitSlop={8} accessibilityRole="button">
      <Text style={styles.command}>{label}</Text>
    </Pressable>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.bg },
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 8 },
  iconButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.glass,
    borderWidth: 1,
    borderColor: c.glassBorder,
  },
  iconText: { color: c.text, fontSize: 28, marginTop: -3 },
  iconSmall: { fontSize: 18 },
  title: { color: c.text, fontSize: 18, fontWeight: '700', marginBottom: 6 },
  progressTrack: { height: 6, borderRadius: 3, backgroundColor: c.paper(0.7), overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 3, backgroundColor: c.ink },
  body: { paddingHorizontal: 18, paddingTop: 8, paddingBottom: 24, gap: 14 },
  logRow: {
    alignSelf: 'flex-end',
    maxWidth: '85%',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
    backgroundColor: c.paper(0.55),
    gap: 2,
  },
  logAnswer: { color: c.muted, fontSize: 13, fontStyle: 'italic' },
  logRecap: { color: c.text, fontSize: 13, fontWeight: '600' },
  nemoRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 },
  status: { color: c.muted, fontSize: 13, textAlign: 'center' },
  answers: { gap: 12 },
  hint: { color: c.muted, fontSize: 13, textAlign: 'center' },
  partial: { color: c.text, fontSize: 17, fontWeight: '600', textAlign: 'center' },
  error: { color: c.error, fontSize: 13, textAlign: 'center' },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  choice: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 18,
    backgroundColor: c.glass,
    borderWidth: 1,
    borderColor: c.glassBorder,
  },
  choiceText: { color: c.text, fontSize: 14, fontWeight: '600' },
  commands: { flexDirection: 'row', justifyContent: 'center', gap: 22 },
  command: { color: c.muted, fontSize: 14, fontWeight: '700' },
  langRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6, marginTop: 8 },
  lang: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, backgroundColor: c.paper(0.5) },
  langOn: { backgroundColor: c.ink },
  langText: { color: c.muted, fontSize: 12, fontWeight: '600' },
  langTextOn: { color: c.onInk },
  note: { color: c.muted, fontSize: 12, lineHeight: 17, textAlign: 'center' },
  primary: { height: 54, borderRadius: 27, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: c.onInk, fontSize: 17, fontWeight: '600' },
  inputBar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 10 },
  input: {
    flex: 1,
    height: 50,
    paddingHorizontal: 18,
    borderRadius: 25,
    color: c.text,
    fontSize: 16,
    backgroundColor: c.glass,
    borderWidth: 1,
    borderColor: c.glassBorder,
  },
  mic: { width: 56, height: 56, borderRadius: 28, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center' },
  micOn: { backgroundColor: '#dc3c3d' },
  micIcon: { fontSize: 22, color: c.onInk },
  sendIcon: { fontSize: 22, color: c.onInk, fontWeight: '800' },
  disabled: { opacity: 0.35 },
  pressed: { opacity: 0.8 },
}));
