import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';

import { friendlyError, supabase } from '@/lib/supabase';

// On web, the sign-in popup lands back on /auth/callback; this closes it.
WebBrowser.maybeCompleteAuthSession();

export type OAuthResult = { error?: string; cancelled?: boolean };

/** Where Google sends the user back to: the app's own URL (mobile://, exp:// or the web origin). */
export const oauthRedirect = () => Linking.createURL('auth/callback');

/** Reads `?code=` (PKCE) or `#access_token=…` (implicit) from the callback URL. */
function paramsFrom(url: string) {
  const out: Record<string, string> = {};
  const parts = [url.split('?')[1]?.split('#')[0], url.split('#')[1]].filter(Boolean) as string[];
  for (const part of parts) {
    for (const pair of part.split('&')) {
      const [k, v = ''] = pair.split('=');
      if (k) out[decodeURIComponent(k)] = decodeURIComponent(v.replace(/\+/g, ' '));
    }
  }
  return out;
}

/** Turns the callback URL into a Supabase session. */
export async function completeOAuth(url: string): Promise<OAuthResult> {
  const p = paramsFrom(url);
  if (p.error || p.error_description) return { error: p.error_description || p.error };
  if (p.code) {
    const { error } = await supabase.auth.exchangeCodeForSession(p.code);
    return error ? { error: friendlyError(error, 'Couldn’t finish signing in with Google.') } : {};
  }
  if (p.access_token && p.refresh_token) {
    const { error } = await supabase.auth.setSession({ access_token: p.access_token, refresh_token: p.refresh_token });
    return error ? { error: friendlyError(error, 'Couldn’t finish signing in with Google.') } : {};
  }
  return { error: 'Google didn’t send back a sign-in. Please try again.' };
}

/**
 * Sign in (or sign up) with Google in the system browser. The app's auth
 * listener picks up the new session, so callers only need to show errors.
 */
export async function signInWithGoogle(): Promise<OAuthResult> {
  const redirectTo = oauthRedirect();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo, skipBrowserRedirect: true, queryParams: { prompt: 'select_account' } },
  });
  if (error || !data.url) {
    return {
      error: /not enabled|unsupported provider/i.test(error?.message ?? '')
        ? 'Google sign-in isn’t set up on the server yet. Use email for now.'
        : friendlyError(error, 'Couldn’t open Google sign-in.'),
    };
  }
  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type === 'success') return completeOAuth(result.url);
  return { cancelled: true };
}
