import { router } from 'expo-router';
import { useRef, useState, type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  type TextInputInstance,
  type TextInputProps,
} from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SkyBackground } from '@/components/sky-background';
import { makeStyles, useTheme } from '@/theme/theme';

/** Sky background, back button, keyboard handling and a scrollable column. */
export function AuthScreen({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer: ReactNode;
}) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.root}>
      <SkyBackground />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={[
            styles.scroll,
            { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 20 },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <Pressable
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
            style={({ pressed }) => [styles.back, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            hitSlop={8}>
            <Text style={styles.backIcon}>‹</Text>
          </Pressable>

          <Animated.View entering={FadeInDown.duration(600)}>
            <Text style={styles.title}>{title}</Text>
            <Text style={styles.subtitle}>{subtitle}</Text>
          </Animated.View>

          <Animated.View entering={FadeInDown.delay(120).duration(600)} style={styles.card}>
            {children}
          </Animated.View>

          <View style={styles.flex} />
          <Animated.View entering={FadeInDown.delay(240).duration(600)} style={styles.footer}>
            {footer}
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

/** Labeled glass text field with an optional error and show/hide for passwords. */
export function AuthField({
  label,
  error,
  secure,
  ...input
}: TextInputProps & { label: string; error?: string; secure?: boolean }) {
  const styles = useStyles();
  const { c } = useTheme();
  const [hidden, setHidden] = useState(true);
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View style={[styles.inputWrap, focused && styles.inputFocused, !!error && styles.inputError]}>
        <TextInput
          {...input}
          secureTextEntry={secure && hidden}
          placeholderTextColor={c.placeholder}
          keyboardAppearance={c.scheme}
          style={styles.input}
          onFocus={(e) => {
            setFocused(true);
            input.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            input.onBlur?.(e);
          }}
        />
        {secure && (
          <Pressable
            onPress={() => setHidden((h) => !h)}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'Show password' : 'Hide password'}>
            <Text style={styles.toggle}>{hidden ? 'Show' : 'Hide'}</Text>
          </Pressable>
        )}
      </View>
      {!!error && <Text style={styles.error}>{error}</Text>}
    </View>
  );
}

/** Black pill button. */
export function PrimaryButton({
  label,
  onPress,
  disabled,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      style={({ pressed }) => [styles.primary, disabled && styles.disabled, pressed && styles.pressed]}>
      <Text style={styles.primaryText}>{label}</Text>
    </Pressable>
  );
}

/** "Question? Action" line at the bottom of auth screens. */
export function SwitchPrompt({ question, action, onPress }: { question: string; action: string; onPress: () => void }) {
  const styles = useStyles();
  return (
    <Text style={styles.prompt}>
      {question}{' '}
      <Text style={styles.promptAction} onPress={onPress} accessibilityRole="link">
        {action}
      </Text>
    </Text>
  );
}

/**
 * A one-time code: six boxes over one hidden input, so paste and the
 * keyboard's "from Messages / Mail" autofill both work.
 */
export function CodeField({
  value,
  onChange,
  length = 6,
  error,
  onComplete,
}: {
  value: string;
  onChange: (code: string) => void;
  length?: number;
  error?: string;
  onComplete?: (code: string) => void;
}) {
  const styles = useStyles();
  const { c } = useTheme();
  const input = useRef<TextInputInstance>(null);
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.field}>
      <Pressable onPress={() => input.current?.focus()} style={styles.codeRow} accessibilityLabel={`Verification code, ${value.length} of ${length} digits`}>
        {Array.from({ length }, (_, i) => {
          const active = focused && (i === value.length || (i === length - 1 && value.length === length));
          return (
            <View key={i} style={[styles.codeBox, active && styles.inputFocused, !!error && styles.inputError]}>
              <Text style={styles.codeDigit}>{value[i] ?? ''}</Text>
            </View>
          );
        })}
      </Pressable>
      <TextInput
        ref={input}
        value={value}
        onChangeText={(t) => {
          const code = t.replace(/\D/g, '').slice(0, length);
          onChange(code);
          if (code.length === length) onComplete?.(code);
        }}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        maxLength={length}
        autoFocus
        keyboardAppearance={c.scheme}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={styles.hiddenInput}
        caretHidden
      />
      {!!error && <Text style={styles.error}>{error}</Text>}
    </View>
  );
}

/** "Continue with Google": white pill with the Google "G". */
export function GoogleButton({ onPress, busy, label = 'Continue with Google' }: { onPress: () => void; busy?: boolean; label?: string }) {
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      accessibilityState={{ disabled: busy, busy }}
      style={({ pressed }) => [styles.google, busy && styles.disabled, pressed && styles.pressed]}>
      <Text style={styles.googleG}>
        <Text style={{ color: '#4285F4' }}>G</Text>
      </Text>
      <Text style={styles.googleText}>{busy ? 'Opening Google…' : label}</Text>
    </Pressable>
  );
}

/** A thin line with a word in the middle, e.g. "or". */
export function OrDivider({ label = 'or' }: { label?: string }) {
  const styles = useStyles();
  return (
    <View style={styles.dividerRow} accessibilityElementsHidden>
      <View style={styles.dividerLine} />
      <Text style={styles.dividerText}>{label}</Text>
      <View style={styles.dividerLine} />
    </View>
  );
}

/** A small text button, e.g. "Forgot password?" or "Resend code". */
export function TextLink({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  const styles = useStyles();
  return (
    <Pressable onPress={onPress} disabled={disabled} hitSlop={8} accessibilityRole="button" accessibilityState={{ disabled }}>
      <Text style={[styles.link, disabled && styles.linkDisabled]}>{label}</Text>
    </Pressable>
  );
}

export const isEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

const useStyles = makeStyles((c) => ({
  root: {
    flex: 1,
    backgroundColor: c.bg,
  },
  flex: {
    flex: 1,
  },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: 22,
  },
  back: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: c.glass,
    borderWidth: 1,
    borderColor: c.glassBorder,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 28,
  },
  backIcon: {
    color: c.text,
    fontSize: 30,
    lineHeight: 32,
    marginTop: -3,
    marginLeft: -2,
  },
  title: {
    color: c.text,
    fontSize: 32,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  subtitle: {
    marginTop: 8,
    color: c.muted,
    fontSize: 15,
    lineHeight: 22,
  },
  card: {
    marginTop: 28,
    padding: 18,
    gap: 16,
    borderRadius: 28,
    backgroundColor: c.paper(0.42),
    borderWidth: 1,
    borderColor: c.paper(0.85),
  },
  field: {
    gap: 8,
  },
  label: {
    color: c.text,
    fontSize: 14,
    fontWeight: '600',
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 54,
    paddingHorizontal: 16,
    borderRadius: 16,
    backgroundColor: c.glass,
    borderWidth: 1,
    borderColor: c.glassBorder,
  },
  inputFocused: {
    borderColor: c.text,
  },
  inputError: {
    borderColor: c.error,
  },
  input: {
    flex: 1,
    height: '100%',
    color: c.text,
    fontSize: 16,
  },
  toggle: {
    color: c.text,
    fontSize: 14,
    fontWeight: '600',
    marginLeft: 12,
  },
  error: {
    color: c.error,
    fontSize: 13,
  },
  primary: {
    height: 56,
    borderRadius: 28,
    backgroundColor: c.ink,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  primaryText: {
    color: c.onInk,
    fontSize: 17,
    fontWeight: '600',
  },
  disabled: {
    opacity: 0.35,
  },
  pressed: {
    opacity: 0.85,
    transform: [{ scale: 0.98 }],
  },
  footer: {
    alignItems: 'center',
    paddingTop: 24,
  },
  prompt: {
    color: c.muted,
    fontSize: 14,
  },
  promptAction: {
    color: c.text,
    fontWeight: '700',
  },
  codeRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  codeBox: {
    flex: 1,
    height: 58,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.glass,
    borderWidth: 1,
    borderColor: c.glassBorder,
  },
  codeDigit: { color: c.text, fontSize: 24, fontWeight: '700' },
  hiddenInput: { position: 'absolute', width: 1, height: 1, opacity: 0 },
  google: {
    height: 56,
    borderRadius: 28,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.12)',
  },
  googleG: { fontSize: 20, fontWeight: '800' },
  googleText: { color: '#1f1f1f', fontSize: 16, fontWeight: '600' },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dividerLine: { flex: 1, height: 1, backgroundColor: c.tint(0.15) },
  dividerText: { color: c.muted, fontSize: 13 },
  link: { color: c.text, fontSize: 14, fontWeight: '700', textAlign: 'center' },
  linkDisabled: { color: c.muted, fontWeight: '500' },
}));
