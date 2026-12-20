import type { Session } from '@supabase/supabase-js';
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { DEFAULT_NOTIFICATIONS, emptyProfile, seedManagedData, type FinancialProfile } from '@/features/finance/profile';
import { friendlyError, supabase } from '@/lib/supabase';

import { signInWithGoogle as googleSignIn } from './google';

/**
 * Accounts, sign-in session and each user's financial profile, stored in
 * Supabase (Auth for accounts, the `profiles` table for the financial profile).
 * Screens only use the `useAuth()` API below.
 */

export type User = {
  id: string;
  name: string;
  email: string;
  /** False for people who only ever signed in with Google: they have no password to check. */
  hasPassword: boolean;
};

type AuthState =
  | { status: 'loading' }
  | { status: 'signedOut' }
  | { status: 'signedIn'; user: User; profile: FinancialProfile };

export type AuthResult = {
  error?: string;
  notice?: string;
  /** The account exists but its email isn't verified yet: ask for the code sent to this address. */
  verifyEmail?: string;
  /** The user closed the Google window. */
  cancelled?: boolean;
};

type AuthContextValue = {
  state: AuthState;
  signUp: (name: string, email: string, password: string) => Promise<AuthResult>;
  signIn: (email: string, password: string) => Promise<AuthResult>;
  signInWithGoogle: () => Promise<AuthResult>;
  /** Confirms a new account with the 6-digit code from the verification email. */
  verifyEmail: (email: string, code: string) => Promise<AuthResult>;
  resendVerification: (email: string) => Promise<AuthResult>;
  /** Emails a 6-digit password reset code. */
  requestPasswordReset: (email: string) => Promise<AuthResult>;
  /** Checks the reset code, signs in and sets the new password. */
  resetPassword: (email: string, code: string, password: string) => Promise<AuthResult>;
  signOut: () => Promise<void>;
  /** Updates the signed-in user's profile and saves it. */
  updateProfile: (update: (profile: FinancialProfile) => FinancialProfile) => void;
  /** Changes the account's name and/or email. */
  updateAccount: (changes: { name: string; email: string }) => Promise<AuthResult>;
  changePassword: (current: string, next: string) => Promise<AuthResult>;
  /** Emails a 6-digit code to prove it's really you (for Google users, or a forgotten password). */
  sendSecurityCode: () => Promise<AuthResult>;
  /** Checks the emailed code, then sets a new password (also lets Google users sign in by email). */
  setPasswordWithCode: (code: string, next: string) => Promise<AuthResult>;
  /** Removes the account and everything saved for it, confirmed by the password or an emailed code. */
  deleteAccount: (proof: { password: string } | { code: string }) => Promise<AuthResult>;
};

const userFrom = (session: Session): User => {
  const meta = session.user.user_metadata ?? {};
  return {
    id: session.user.id,
    email: session.user.email ?? '',
    // Google gives "full_name" / "name"; email sign-up stores "name".
    name: ((meta.name ?? meta.full_name) as string | undefined) ?? '',
    hasPassword: !!session.user.identities?.some((i) => i.provider === 'email') || meta.has_password === true,
  };
};

async function loadProfile(user: User): Promise<FinancialProfile> {
  const { data, error } = await supabase.from('profiles').select('data').eq('id', user.id).maybeSingle();
  if (error) throw error;
  // Merge over defaults so profiles saved by older versions get any new fields.
  const saved = (data?.data as Partial<FinancialProfile>) ?? {};
  return seedManagedData({
    ...emptyProfile(user.name),
    ...saved,
    notifications: { ...DEFAULT_NOTIFICATIONS, ...saved.notifications },
  });
}

function saveProfile(userId: string, profile: FinancialProfile) {
  return supabase.from('profiles').upsert({
    id: userId,
    name: profile.name,
    data: profile,
    setup_completed_at: profile.completedAt,
    updated_at: new Date().toISOString(),
  });
}

const normalizeEmail = (email: string) => email.trim().toLowerCase();
const isWrongPassword = (message: string) => /invalid login/i.test(message);
const codeError = (message: string, fallback: string) =>
  /expired|invalid|not found|token/i.test(message)
    ? 'That code is wrong or has expired. Check the latest email, or send a new code.'
    : friendlyError({ message }, fallback);

// ---- Provider --------------------------------------------------------------

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading' });

  // Follow the Supabase session (restored on launch, signed in/out, token refresh).
  useEffect(() => {
    let live = true;
    const apply = async (session: Session | null) => {
      if (!session) {
        if (live) setState({ status: 'signedOut' });
        return;
      }
      const user = userFrom(session);
      let profile: FinancialProfile;
      try {
        profile = await loadProfile(user);
      } catch {
        profile = seedManagedData(emptyProfile(user.name));
      }
      if (!live) return;
      setState((cur) =>
        // A token refresh for the same user keeps the in-memory profile.
        cur.status === 'signedIn' && cur.user.id === user.id ? { ...cur, user } : { status: 'signedIn', user, profile },
      );
    };
    supabase.auth.getSession().then(({ data }) => apply(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'INITIAL_SESSION') return;
      // Run outside the auth callback, as Supabase recommends.
      setTimeout(() => apply(session), 0);
    });
    return () => {
      live = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const signUp = useCallback(async (name: string, email: string, password: string): Promise<AuthResult> => {
    const { data, error } = await supabase.auth.signUp({
      email: normalizeEmail(email),
      password,
      options: { data: { name: name.trim() } },
    });
    if (error) {
      return {
        error: /already registered|exists/i.test(error.message)
          ? 'An account with this email already exists. Try signing in.'
          : friendlyError(error, 'Couldn’t create your account.'),
      };
    }
    // Supabase returns a user with no identities when the email is already registered.
    if (data.user && data.user.identities?.length === 0) {
      return { error: 'An account with this email already exists. Try signing in.' };
    }
    // Email confirmation is on: a 6-digit code was emailed.
    if (!data.session) return { verifyEmail: normalizeEmail(email) };
    return {};
  }, []);

  const verifyEmail = useCallback(async (email: string, code: string): Promise<AuthResult> => {
    const { error } = await supabase.auth.verifyOtp({ email: normalizeEmail(email), token: code.trim(), type: 'email' });
    return error ? { error: codeError(error.message, 'Couldn’t verify your email.') } : {};
  }, []);

  const resendVerification = useCallback(async (email: string): Promise<AuthResult> => {
    const { error } = await supabase.auth.resend({ type: 'signup', email: normalizeEmail(email) });
    if (error) {
      return {
        error: /security purposes|rate|seconds/i.test(error.message)
          ? 'Please wait a few seconds before asking for another code.'
          : friendlyError(error, 'Couldn’t send a new code.'),
      };
    }
    return { notice: 'A new code is on its way.' };
  }, []);

  const requestPasswordReset = useCallback(async (email: string): Promise<AuthResult> => {
    const { error } = await supabase.auth.resetPasswordForEmail(normalizeEmail(email));
    if (error) {
      return {
        error: /security purposes|rate|seconds/i.test(error.message)
          ? 'Please wait a few seconds before asking for another code.'
          : friendlyError(error, 'Couldn’t send a reset code.'),
      };
    }
    // Same answer whether or not the account exists, so emails can't be probed.
    return { notice: 'If an account uses this email, a reset code is on its way.' };
  }, []);

  const resetPassword = useCallback(async (email: string, code: string, password: string): Promise<AuthResult> => {
    const { error } = await supabase.auth.verifyOtp({ email: normalizeEmail(email), token: code.trim(), type: 'recovery' });
    if (error) return { error: codeError(error.message, 'Couldn’t check the code.') };
    const { error: updateError } = await supabase.auth.updateUser({ password });
    if (updateError) {
      return {
        error: /different from the old|same password/i.test(updateError.message)
          ? 'Choose a password different from your old one.'
          : friendlyError(updateError, 'Couldn’t set the new password.'),
      };
    }
    return {};
  }, []);

  const signInWithGoogle = useCallback(async (): Promise<AuthResult> => googleSignIn(), []);

  const signIn = useCallback(async (email: string, password: string): Promise<AuthResult> => {
    const { error } = await supabase.auth.signInWithPassword({ email: normalizeEmail(email), password });
    if (error && /not confirmed/i.test(error.message)) {
      // Send a fresh code and ask for it.
      await supabase.auth.resend({ type: 'signup', email: normalizeEmail(email) });
      return { verifyEmail: normalizeEmail(email) };
    }
    if (error) {
      return {
        error: isWrongPassword(error.message)
          ? 'That email and password don’t match an account.'
          : friendlyError(error, 'Couldn’t sign in.'),
      };
    }
    return {};
  }, []);

  // Save profile changes, batching quick edits (like typing) into one write.
  const pending = useRef<{ userId: string; profile: FinancialProfile } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    const next = pending.current;
    pending.current = null;
    if (next) saveProfile(next.userId, next.profile).then(
      () => {},
      () => {},
    );
  }, []);
  useEffect(() => flush, [flush]);

  const signOut = useCallback(async () => {
    flush();
    await supabase.auth.signOut();
    setState({ status: 'signedOut' });
  }, [flush]);

  const updateProfile = useCallback(
    (update: (profile: FinancialProfile) => FinancialProfile) => {
      setState((current) => {
        if (current.status !== 'signedIn') return current;
        const profile = update(current.profile);
        pending.current = { userId: current.user.id, profile };
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(flush, 600);
        return { ...current, profile };
      });
    },
    [flush],
  );

  const currentEmail = state.status === 'signedIn' ? state.user.email : '';

  const updateAccount = useCallback(
    async (changes: { name: string; email: string }): Promise<AuthResult> => {
      const email = normalizeEmail(changes.email);
      const name = changes.name.trim();
      const { data, error } = await supabase.auth.updateUser({
        ...(email !== currentEmail ? { email } : {}),
        data: { name },
      });
      if (error) {
        return {
          error: /already|exists/i.test(error.message)
            ? 'Another account already uses this email.'
            : friendlyError(error, 'Couldn’t update your account.'),
        };
      }
      setState((cur) =>
        cur.status === 'signedIn'
          ? { ...cur, user: { ...cur.user, name, email: data.user.email ?? cur.user.email } }
          : cur,
      );
      if (email !== currentEmail && data.user.email !== email) {
        return { notice: 'Check your new email address to confirm the change.' };
      }
      return {};
    },
    [currentEmail],
  );

  /** Confirms the password by signing in again with it. */
  const checkPassword = useCallback(
    async (password: string) => {
      const { error } = await supabase.auth.signInWithPassword({ email: currentEmail, password });
      if (!error) return null;
      return isWrongPassword(error.message) ? 'That password isn’t right.' : friendlyError(error, 'Couldn’t check your password.');
    },
    [currentEmail],
  );

  const changePassword = useCallback(
    async (current: string, next: string): Promise<AuthResult> => {
      const wrong = await checkPassword(current);
      if (wrong) return { error: wrong };
      const { error } = await supabase.auth.updateUser({ password: next, data: { has_password: true } });
      return error ? { error: friendlyError(error, 'Couldn’t change your password.') } : {};
    },
    [checkPassword],
  );

  const sendSecurityCode = useCallback(async (): Promise<AuthResult> => {
    const { error } = await supabase.auth.signInWithOtp({ email: currentEmail, options: { shouldCreateUser: false } });
    if (error) {
      return {
        error: /security purposes|rate|seconds/i.test(error.message)
          ? 'Please wait a few seconds before asking for another code.'
          : friendlyError(error, 'Couldn’t send a code.'),
      };
    }
    return { notice: `We sent a 6-digit code to ${currentEmail}.` };
  }, [currentEmail]);

  /** A correct code signs the same user in again, which counts as a fresh login. */
  const checkCode = useCallback(
    async (code: string) => {
      const { error } = await supabase.auth.verifyOtp({ email: currentEmail, token: code.trim(), type: 'email' });
      return error ? codeError(error.message, 'Couldn’t check the code.') : null;
    },
    [currentEmail],
  );

  const setPasswordWithCode = useCallback(
    async (code: string, next: string): Promise<AuthResult> => {
      const wrong = await checkCode(code);
      if (wrong) return { error: wrong };
      const { error } = await supabase.auth.updateUser({ password: next, data: { has_password: true } });
      if (error) {
        return {
          error: /different from the old|same password/i.test(error.message)
            ? 'Choose a password different from your old one.'
            : friendlyError(error, 'Couldn’t set your password.'),
        };
      }
      setState((cur) => (cur.status === 'signedIn' ? { ...cur, user: { ...cur.user, hasPassword: true } } : cur));
      return {};
    },
    [checkCode],
  );

  const deleteAccount = useCallback(
    async (proof: { password: string } | { code: string }): Promise<AuthResult> => {
      const wrong = 'code' in proof ? await checkCode(proof.code) : await checkPassword(proof.password);
      if (wrong) return { error: wrong };
      if (timer.current) clearTimeout(timer.current);
      pending.current = null;
      const { error } = await supabase.rpc('delete_my_account');
      if (error) return { error: friendlyError(error, 'Couldn’t delete your account.') };
      await supabase.auth.signOut({ scope: 'local' });
      setState({ status: 'signedOut' });
      return {};
    },
    [checkPassword, checkCode],
  );

  const value = useMemo(
    () => ({
      state,
      signUp,
      signIn,
      signInWithGoogle,
      verifyEmail,
      resendVerification,
      requestPasswordReset,
      resetPassword,
      signOut,
      updateProfile,
      updateAccount,
      changePassword,
      sendSecurityCode,
      setPasswordWithCode,
      deleteAccount,
    }),
    [state, signUp, signIn, signInWithGoogle, verifyEmail, resendVerification, requestPasswordReset, resetPassword, signOut, updateProfile, updateAccount, changePassword, sendSecurityCode, setPasswordWithCode, deleteAccount],
  );
  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth() {
  const ctx = use(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

/** The signed-in user and their profile. Only use on screens behind sign-in. */
export function useSignedIn() {
  const { state, ...actions } = useAuth();
  if (state.status !== 'signedIn') throw new Error('useSignedIn used while signed out');
  return { user: state.user, profile: state.profile, ...actions };
}
