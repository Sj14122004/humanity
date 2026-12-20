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
  TextLink,
  isEmail,
} from '@/components/auth/auth-ui';
import { useAuth } from '@/features/auth/auth-provider';
import { makeStyles } from '@/theme/theme';

export default function SignInScreen() {
  const styles = useStyles();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [authError, setAuthError] = useState<string>();
  const { signIn, signInWithGoogle } = useAuth();
  const [googleBusy, setGoogleBusy] = useState(false);

  const google = async () => {
    setAuthError(undefined);
    setGoogleBusy(true);
    const result = await signInWithGoogle();
    setGoogleBusy(false);
    if (result.error) setAuthError(result.error);
  };

  const errors = {
    email: !isEmail(email) ? 'Enter a valid email address.' : undefined,
    password: password.length === 0 ? 'Enter your password.' : undefined,
  };
  const canSubmit = email.length > 0 && password.length > 0;

  const onSubmit = async () => {
    setSubmitted(true);
    setAuthError(undefined);
    if (errors.email || errors.password || busy) return;
    setBusy(true);
    const result = await signIn(email, password);
    // On success the app moves on to setup or the workspace by itself.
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
      title="Welcome back"
      subtitle="Sign in to see your money, insights and goals."
      footer={
        <SwitchPrompt
          question="Don't have an account?"
          action="Sign Up"
          onPress={() => router.replace('/sign-up')}
        />
      }>
      <GoogleButton onPress={google} busy={googleBusy} />
      <OrDivider />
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
        placeholder="Your password"
        secure
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={onSubmit}
        error={submitted ? errors.password : undefined}
      />
      {!!authError && <Text style={styles.authError}>{authError}</Text>}
      <PrimaryButton label={busy ? 'Signing in…' : 'Sign In'} onPress={onSubmit} disabled={!canSubmit || busy} />
      <TextLink
        label="Forgot password?"
        onPress={() =>
          router.push(`/forgot-password${isEmail(email) ? `?email=${encodeURIComponent(email.trim())}` : ''}` as Href)
        }
      />
    </AuthScreen>
  );
}

const useStyles = makeStyles((c) => ({
  authError: {
    color: c.error,
    fontSize: 14,
    textAlign: 'center',
  },
}));
