import { StyleSheet, View } from 'react-native';

import AppTabs from '@/components/app-tabs';
import { FloatingNemo } from '@/components/nemo/floating-nemo';
import { useSignedIn } from '@/features/auth/auth-provider';

export default function TabsLayout() {
  const { profile } = useSignedIn();
  const unread = profile.notifications.inbox.filter((i) => !i.read).length;
  return (
    <View style={styles.root}>
      <AppTabs unread={unread} />
      <FloatingNemo />
    </View>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
