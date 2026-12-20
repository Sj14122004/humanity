import { Redirect } from 'expo-router';

/**
 * Google sends the user back to this URL. The sign-in itself is finished by
 * `signInWithGoogle` (or, on web, by the popup closing), so this screen only
 * hands over to whichever screen fits the new sign-in state.
 */
export default function AuthCallback() {
  return <Redirect href="/" />;
}
