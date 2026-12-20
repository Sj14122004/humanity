import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Text } from 'react-native';

import { AuthField, CodeField, PrimaryButton, TextLink } from '@/components/auth/auth-ui';
import { SettingsGroup, SettingsRow } from '@/components/settings/settings-ui';
import { Banner, GlassCard, SetupScreen } from '@/components/setup/setup-ui';
import { useSignedIn } from '@/features/auth/auth-provider';
import { makeStyles } from '@/theme/theme';

const MIN_PASSWORD = 8;
const RESEND_AFTER = 30;

/** Seconds until another code may be requested. */
function useCountdown() {
  const [wait, setWait] = useState(0);
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);
  return [wait, () => setWait(RESEND_AFTER)] as const;
}

/**
 * Password and account deletion. People who signed in with Google have no
 * password, so they confirm it's them with a code emailed to their address
 * instead, and can add a password to also sign in by email.
 */
export default function SecurityScreen() {
  const styles = useStyles();
  const { user, changePassword, sendSecurityCode, setPasswordWithCode, deleteAccount } = useSignedIn();

  // ---- Password ----
  // "code": prove it's you by email (no password yet, or forgot the current one).
  const [mode, setMode] = useState<'password' | 'code'>(user.hasPassword ? 'password' : 'code');
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [code, setCode] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [wait, startWait] = useCountdown();

  const errors = {
    next: next.length < MIN_PASSWORD ? `Use at least ${MIN_PASSWORD} characters.` : undefined,
    confirm: confirm !== next ? 'The passwords don’t match.' : undefined,
    code: code.length !== 6 ? 'Enter the 6-digit code.' : undefined,
  };

  const reset = () => {
    setCurrent('');
    setNext('');
    setConfirm('');
    setCode('');
    setCodeSent(false);
    setSubmitted(false);
    setNotice(null);
  };

  const sendCode = async () => {
    setError(null);
    setDone(null);
    setBusy(true);
    const result = await sendSecurityCode();
    setBusy(false);
    if (result.error) return setError(result.error);
    setNotice(result.notice ?? null);
    setCodeSent(true);
    startWait();
  };

  const save = async () => {
    setSubmitted(true);
    setError(null);
    setDone(null);
    if (errors.next || errors.confirm || (mode === 'code' && errors.code)) return;
    setBusy(true);
    const hadPassword = user.hasPassword;
    const result = mode === 'password' ? await changePassword(current, next) : await setPasswordWithCode(code, next);
    setBusy(false);
    if (result.error) return setError(result.error);
    reset();
    setMode('password');
    setDone(hadPassword ? 'Password changed.' : `Password set. You can now also sign in with ${user.email} and this password.`);
  };

  // ---- Delete account ----
  const [deleting, setDeleting] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteCode, setDeleteCode] = useState('');
  const [deleteCodeSent, setDeleteCodeSent] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteNotice, setDeleteNotice] = useState<string | null>(null);
  const [deleteWait, startDeleteWait] = useCountdown();
  const deleteByCode = !user.hasPassword;

  const sendDeleteCode = async () => {
    setDeleteError(null);
    const result = await sendSecurityCode();
    if (result.error) return setDeleteError(result.error);
    setDeleteNotice(result.notice ?? null);
    setDeleteCodeSent(true);
    startDeleteWait();
  };

  const confirmDelete = () => {
    if (deleteByCode ? deleteCode.length !== 6 : !deletePassword) {
      return setDeleteError(deleteByCode ? 'Enter the 6-digit code from your email.' : 'Enter your password.');
    }
    Alert.alert(
      'Delete your account?',
      'Your profile, transactions, goals and conversations will be permanently deleted.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete account',
          style: 'destructive',
          onPress: async () => {
            const result = await deleteAccount(deleteByCode ? { code: deleteCode } : { password: deletePassword });
            if (result.error) setDeleteError(result.error);
            else router.replace('/');
          },
        },
      ],
    );
  };

  const passwordFields = (
    <>
      <AuthField
        label={user.hasPassword ? 'New password' : 'Password'}
        value={next}
        onChangeText={setNext}
        secure
        autoComplete="new-password"
        textContentType="newPassword"
        placeholder={`At least ${MIN_PASSWORD} characters`}
        error={submitted ? errors.next : undefined}
      />
      <AuthField
        label="Confirm password"
        value={confirm}
        onChangeText={setConfirm}
        secure
        autoComplete="new-password"
        textContentType="newPassword"
        placeholder="Type it again"
        returnKeyType="go"
        onSubmitEditing={save}
        error={submitted ? errors.confirm : undefined}
      />
    </>
  );

  return (
    <SetupScreen eyebrow="Settings" title="Login and security">
      <SettingsGroup
        title={user.hasPassword ? 'Change password' : 'Set a password'}
        footer={
          user.hasPassword
            ? undefined
            : `You sign in with Google. Adding a password lets you also sign in with ${user.email}. Google sign-in keeps working.`
        }>
        <GlassCard style={styles.form}>
          {!!done && <Banner tone="success" text={done} />}
          {!!error && <Banner tone="error" text={error} />}

          {mode === 'password' ? (
            <>
              <AuthField
                label="Current password"
                value={current}
                onChangeText={setCurrent}
                secure
                autoComplete="current-password"
                textContentType="password"
              />
              {passwordFields}
              <PrimaryButton label={busy ? 'Saving…' : 'Change password'} onPress={save} disabled={busy || !current} />
              <TextLink
                label="Forgot your current password? Use an email code"
                onPress={() => {
                  reset();
                  setError(null);
                  setMode('code');
                }}
              />
            </>
          ) : !codeSent ? (
            <>
              <Text style={styles.body}>
                {user.hasPassword
                  ? `We’ll email a 6-digit code to ${user.email} to confirm it’s you.`
                  : `To keep your account safe, we’ll first email a 6-digit code to ${user.email}.`}
              </Text>
              <PrimaryButton label={busy ? 'Sending…' : 'Email me a code'} onPress={sendCode} disabled={busy} />
              {user.hasPassword && (
                <TextLink
                  label="I remember my password"
                  onPress={() => {
                    reset();
                    setError(null);
                    setMode('password');
                  }}
                />
              )}
            </>
          ) : (
            <>
              {!!notice && !error && <Text style={styles.notice}>{notice}</Text>}
              <CodeField value={code} onChange={setCode} error={submitted ? errors.code : undefined} />
              {passwordFields}
              <PrimaryButton
                label={busy ? 'Saving…' : user.hasPassword ? 'Change password' : 'Set password'}
                onPress={save}
                disabled={busy}
              />
              <TextLink label={wait > 0 ? `Resend code in ${wait}s` : 'Resend code'} onPress={sendCode} disabled={wait > 0 || busy} />
            </>
          )}
        </GlassCard>
      </SettingsGroup>

      <SettingsGroup title="Delete account" footer="Your account, profile and conversations are permanently deleted. This can’t be undone.">
        {!deleting ? (
          <SettingsRow icon="⚠️" label="Delete my account" destructive onPress={() => setDeleting(true)} last />
        ) : (
          <GlassCard style={styles.form}>
            {!!deleteError && <Banner tone="error" text={deleteError} />}
            {!deleteByCode ? (
              <>
                <Text style={styles.warn}>Enter your password to confirm.</Text>
                <AuthField label="Password" value={deletePassword} onChangeText={setDeletePassword} secure />
              </>
            ) : !deleteCodeSent ? (
              <>
                <Text style={styles.warn}>To confirm it’s you, we’ll email a 6-digit code to {user.email}.</Text>
                <PrimaryButton label="Email me a code" onPress={sendDeleteCode} />
              </>
            ) : (
              <>
                {!!deleteNotice && !deleteError && <Text style={styles.notice}>{deleteNotice}</Text>}
                <CodeField value={deleteCode} onChange={setDeleteCode} />
                <TextLink
                  label={deleteWait > 0 ? `Resend code in ${deleteWait}s` : 'Resend code'}
                  onPress={sendDeleteCode}
                  disabled={deleteWait > 0}
                />
              </>
            )}
            {(!deleteByCode || deleteCodeSent) && (
              <SettingsRow icon="🗑" label="Delete account permanently" destructive onPress={confirmDelete} last />
            )}
          </GlassCard>
        )}
      </SettingsGroup>
    </SetupScreen>
  );
}

const useStyles = makeStyles((c) => ({
  form: { gap: 14 },
  body: { color: c.text, fontSize: 15, lineHeight: 21 },
  warn: { color: c.text, fontSize: 15, lineHeight: 21 },
  notice: { color: c.success, fontSize: 14, textAlign: 'center' },
}));
