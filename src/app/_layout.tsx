import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { AuthProvider, useAuth } from '@/features/auth/auth-provider';
import { ConversationsProvider } from '@/features/nemo/conversations';
import { NotificationsManager } from '@/features/notifications/notifications-manager';
import { AppThemeProvider, useTheme } from '@/theme/theme';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <AppThemeProvider>
        <Themed>
          <AuthProvider>
            <ConversationsProvider>
              <RootNavigator />
            </ConversationsProvider>
          </AuthProvider>
        </Themed>
      </AppThemeProvider>
    </GestureHandlerRootView>
  );
}

/** Navigation colours and the status bar follow the app's light/dark setting. */
function Themed({ children }: { children: ReactNode }) {
  const { c, scheme } = useTheme();
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  return (
    <ThemeProvider value={{ ...base, colors: { ...base.colors, background: c.bg, card: c.bg, text: c.text } }}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      {children}
    </ThemeProvider>
  );
}

/**
 * Which screens exist depends on sign-in state; Expo Router sends the user to
 * the first allowed screen whenever the state changes.
 */
function RootNavigator() {
  const { state } = useAuth();
  // Keep the splash screen up until the saved session has been checked.
  if (state.status === 'loading') return null;

  const signedIn = state.status === 'signedIn';
  const setupDone = signedIn && !!state.profile.completedAt;

  return (
    <>
      <AnimatedSplashOverlay />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="index" />
          <Stack.Screen name="sign-in" />
          <Stack.Screen name="sign-up" />
          <Stack.Screen name="verify-email" />
          <Stack.Screen name="forgot-password" />
        </Stack.Protected>
        <Stack.Screen name="auth/callback" />
        <Stack.Protected guard={setupDone}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="nemo" />
        </Stack.Protected>
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="setup" />
        </Stack.Protected>
        <Stack.Protected guard={setupDone}>
          <Stack.Screen name="settings" />
          <Stack.Screen name="account" />
        </Stack.Protected>
      </Stack>
      <NotificationsManager />
    </>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
