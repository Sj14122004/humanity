import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text } from 'react-native';

import { AuthField, AuthScreen, CodeField, PrimaryButton, SwitchPrompt, TextLink, isEmail } from '@/components/auth/auth-ui';
import { useAuth } from '@/features/auth/auth-provider';
import { makeStyles } from '@/theme/theme';

const MIN_PASSWORD = 8;
const RESEND_AFTER = 30;

/**
 * Forgot password: 1) email → a 6-digit code is sent; 2) code + new password.
 * A correct code signs the user in with the new password.
 */
export default function ForgotPasswordScreen() {
  const styles = useStyles();
  const params = useLocalSearchParams<{ email?: string }>();
  const { requestPasswordReset, resetPassword } = useAuth();
  const [step, setStep] = useState<'email' | 'reset'>('email');
  const [email, setEmail] = useState(params.email ?? '');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const sendCode = async () => {
    setSubmitted(true);
    setError(undefined);
    if (!isEmail(email) || busy) return;
    setBusy(true);
    const result = await requestPasswordReset(email);
    setBusy(false);
    if (result.error) return setError(result.error);
    setNotice(result.notice);
    setWait(RESEND_AFTER);
    setSubmitted(false);
    setStep('reset');
  };

  const errors = {
    code: code.length !== 6 ? 'Enter the 6-digit code.' : undefined,
    password: password.length < MIN_PASSWORD ? `Use at least ${MIN_PASSWORD} characters.` : undefined,
    confirm: confirm !== password ? 'The passwords don’t match.' : undefined,
  };

  const reset = async () => {
    setSubmitted(true);
    setError(undefined);
    if (errors.code || errors.password || errors.confirm || busy) return;
    setBusy(true);
    const result = await resetPassword(email, code, password);
    // On success the user is signed in and the app moves on by itself.
    if (result.error) {
      setError(result.error);
      setBusy(false);
    }
  };

  const footer = <SwitchPrompt question="Remembered it?" action="Sign In" onPress={() => router.replace('/sign-in')} />;

  if (step === 'email') {
    return (
      <AuthScreen title="Forgot password?" subtitle="Enter your account’s email and we’ll send you a code to reset it." footer={footer}>
        <AuthField
          label="Email"
          value={email}
          onChangeText={setEmail}
          placeholder="you@example.com"
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          textContentType="emailAddress"
          returnKeyType="go"
          onSubmitEditing={sendCode}
          error={submitted && !isEmail(email) ? 'Enter a valid email address.' : undefined}
        />
        {!!error && <Text style={styles.error}>{error}</Text>}
        <PrimaryButton label={busy ? 'Sending…' : 'Send reset code'} onPress={sendCode} disabled={!email || busy} />
      </AuthScreen>
    );
  }

  return (
    <AuthScreen title="Reset your password" subtitle={`Enter the code sent to ${email} and choose a new password.`} footer={footer}>
      <CodeField value={code} onChange={setCode} error={submitted ? errors.code : undefined} />
      <AuthField
        label="New password"
        value={password}
        onChangeText={setPassword}
        placeholder={`At least ${MIN_PASSWORD} characters`}
        secure
        autoComplete="new-password"
        textContentType="newPassword"
        error={submitted ? errors.password : undefined}
      />
      <AuthField
        label="Confirm new password"
        value={confirm}
        onChangeText={setConfirm}
        placeholder="Type it again"
        secure
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="go"
        onSubmitEditing={reset}
        error={submitted ? errors.confirm : undefined}
      />
      {!!error && <Text style={styles.error}>{error}</Text>}
      {!!notice && !error && <Text style={styles.notice}>{notice}</Text>}
      <PrimaryButton label={busy ? 'Saving…' : 'Set new password'} onPress={reset} disabled={busy} />
      <TextLink label={wait > 0 ? `Resend code in ${wait}s` : 'Resend code'} onPress={sendCode} disabled={wait > 0 || busy} />
    </AuthScreen>
  );
}

const useStyles = makeStyles((c) => ({
  error: { color: c.error, fontSize: 14, textAlign: 'center' },
  notice: { color: c.success, fontSize: 14, textAlign: 'center' },
}));
