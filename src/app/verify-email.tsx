import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text } from 'react-native';

import { AuthScreen, CodeField, PrimaryButton, SwitchPrompt, TextLink } from '@/components/auth/auth-ui';
import { useAuth } from '@/features/auth/auth-provider';
import { makeStyles } from '@/theme/theme';

const RESEND_AFTER = 30;

/** Step 2 of sign-up: the 6-digit code emailed to the new account. */
export default function VerifyEmailScreen() {
  const styles = useStyles();
  const { email = '' } = useLocalSearchParams<{ email: string }>();
  const { verifyEmail, resendVerification } = useAuth();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [wait, setWait] = useState(RESEND_AFTER);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const submit = async (value = code) => {
    if (value.length !== 6 || busy) return;
    setBusy(true);
    setError(undefined);
    const result = await verifyEmail(email, value);
    // On success the session starts and the app moves on to profile setup by itself.
    if (result.error) {
      setError(result.error);
      setCode('');
      setBusy(false);
    }
  };

  const resend = async () => {
    setError(undefined);
    setNotice(undefined);
    const result = await resendVerification(email);
    if (result.error) setError(result.error);
    else {
      setNotice(result.notice);
      setWait(RESEND_AFTER);
    }
  };

  return (
    <AuthScreen
      title="Check your email"
      subtitle={`We sent a 6-digit code to ${email || 'your email'}. Enter it to verify your account.`}
      footer={<SwitchPrompt question="Wrong email?" action="Start again" onPress={() => router.replace('/sign-up')} />}>
      <CodeField value={code} onChange={setCode} onComplete={submit} error={error} />
      {!!notice && !error && <Text style={styles.notice}>{notice}</Text>}
      <PrimaryButton label={busy ? 'Verifying…' : 'Verify email'} onPress={() => submit()} disabled={code.length !== 6 || busy} />
      <TextLink label={wait > 0 ? `Resend code in ${wait}s` : 'Resend code'} onPress={resend} disabled={wait > 0} />
      <Text style={styles.hint}>Can’t find it? Check spam or promotions, or wait a minute for it to arrive.</Text>
    </AuthScreen>
  );
}

const useStyles = makeStyles((c) => ({
  notice: { color: c.success, fontSize: 14, textAlign: 'center' },
  hint: { color: c.muted, fontSize: 13, textAlign: 'center', lineHeight: 18 },
}));
