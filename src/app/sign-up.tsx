import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';

import {
  AuthField,
  AuthScreen,
  GoogleButton,
  OrDivider,
  PrimaryButton,
  SwitchPrompt,
  isEmail,
} from '@/components/auth/auth-ui';
import { useAuth } from '@/features/auth/auth-provider';
import { makeStyles } from '@/theme/theme';

const MIN_PASSWORD = 8;

export default function SignUpScreen() {
  const styles = useStyles();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [authError, setAuthError] = useState<string>();
  const { signUp, signInWithGoogle } = useAuth();
  const [googleBusy, setGoogleBusy] = useState(false);

  const google = async () => {
    setAuthError(undefined);
    setGoogleBusy(true);
    const result = await signInWithGoogle();
    setGoogleBusy(false);
    if (result.error) setAuthError(result.error);
  };

  const errors = {
    name: name.trim().length === 0 ? 'Enter your name.' : undefined,
    email: !isEmail(email) ? 'Enter a valid email address.' : undefined,
    password:
      password.length < MIN_PASSWORD ? `Use at least ${MIN_PASSWORD} characters.` : undefined,
  };
  const canSubmit = name.length > 0 && email.length > 0 && password.length > 0;

  const onSubmit = async () => {
    setSubmitted(true);
    setAuthError(undefined);
    if (errors.name || errors.email || errors.password || busy) return;
    setBusy(true);
    const result = await signUp(name, email, password);
    // With a session the app moves on to profile setup by itself;
    // otherwise the account needs the code we just emailed.
    if (result.verifyEmail) {
      setBusy(false);
      router.push(`/verify-email?email=${encodeURIComponent(result.verifyEmail)}` as Href);
    } else if (result.error) {
      setAuthError(result.error);
      setBusy(false);
    }
  };

  return (
    <AuthScreen
      title="Create your account"
      subtitle="Let Nemo budget, invest and save for you on autopilot."
      footer={
        <SwitchPrompt
          question="Already have an account?"
          action="Sign In"
          onPress={() => router.replace('/sign-in')}
        />
      }>
      <GoogleButton onPress={google} busy={googleBusy} label="Sign up with Google" />
      <OrDivider label="or use your email" />
      <AuthField
        label="Full name"
        value={name}
        onChangeText={setName}
        placeholder="Your name"
        autoCapitalize="words"
        autoComplete="name"
        textContentType="name"
        returnKeyType="next"
        error={submitted ? errors.name : undefined}
      />
      <AuthField
        label="Email"
        value={email}
        onChangeText={setEmail}
        placeholder="you@example.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        textContentType="emailAddress"
        returnKeyType="next"
        error={submitted ? errors.email : undefined}
      />
      <AuthField
        label="Password"
        value={password}
        onChangeText={setPassword}
        placeholder={`At least ${MIN_PASSWORD} characters`}
        secure
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="go"
        onSubmitEditing={onSubmit}
        error={submitted ? errors.password : undefined}
      />
      {!!authError && <Text style={styles.authError}>{authError}</Text>}
      <PrimaryButton
        label={busy ? 'Creating account…' : 'Create Account'}
        onPress={onSubmit}
        disabled={!canSubmit || busy}
      />
      <Text style={styles.hint}>We’ll email you a 6-digit code to verify your address.</Text>
    </AuthScreen>
  );
}

const useStyles = makeStyles((c) => ({
  authError: {
    color: c.error,
    fontSize: 14,
    textAlign: 'center',
  },
  hint: { color: c.muted, fontSize: 13, textAlign: 'center' },
}));
