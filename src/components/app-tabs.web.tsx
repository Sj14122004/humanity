import { TabList, TabSlot, Tabs, TabTrigger, type TabTriggerSlotProps } from 'expo-router/ui';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { BottomTabInset } from '@/constants/theme';
import { useTheme } from '@/theme/theme';

type IconName = 'home' | 'money' | 'insights' | 'alerts';

/** Outline icons (24×24), matching the native tab bar's symbols. */
const ICONS: Record<IconName, string> = {
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  money: 'M3 7a2 2 0 0 1 2-2h13v4M3 7v11a2 2 0 0 0 2 2h15V9H5a2 2 0 0 1-2-2zM16 14.5h.01',
  insights: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.4 1 1.1 1 1.8V16h5v-.3c0-.7.4-1.4 1-1.8A6 6 0 0 0 12 3z',
  alerts: 'M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10.3 20a2 2 0 0 0 3.4 0',
};

/** Main navigation on the web: a bottom tab bar like the phone app's. */
export default function AppTabs({ unread }: { unread: number }) {
  const { scheme } = useTheme();
  const dark = scheme === 'dark';
  return (
    <Tabs style={styles.root}>
      <TabSlot style={styles.slot} />
      <TabList
        style={[
          styles.bar,
          {
            backgroundColor: dark ? 'rgba(11,18,32,0.92)' : 'rgba(255,255,255,0.92)',
            borderTopColor: dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)',
          },
        ]}>
        <TabTrigger name="home" href="/home" asChild>
          <TabButton icon="home" label="Home" />
        </TabTrigger>
        <TabTrigger name="money" href="/money" asChild>
          <TabButton icon="money" label="Money" />
        </TabTrigger>
        <TabTrigger name="insights" href="/insights" asChild>
          <TabButton icon="insights" label="Insights" />
        </TabTrigger>
        <TabTrigger name="notifications" href="/notifications" asChild>
          <TabButton icon="alerts" label="Alerts" badge={unread} />
        </TabTrigger>
      </TabList>
    </Tabs>
  );
}

type TabButtonProps = Omit<TabTriggerSlotProps, 'ref'> &
  Pick<ComponentProps<typeof Pressable>, 'ref'> & { icon: IconName; label: string; badge?: number };

function TabButton({ icon, label, badge = 0, isFocused, ...props }: TabButtonProps) {
  const { c } = useTheme();
  const color = isFocused ? c.text : c.muted;
  return (
    <Pressable {...props} accessibilityRole="tab" accessibilityLabel={badge ? `${label}, ${badge} unread` : label} style={styles.tab}>
      <View style={[styles.pill, isFocused && { backgroundColor: c.tint(0.1) }]}>
        <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={isFocused ? 2.2 : 1.8} strokeLinecap="round" strokeLinejoin="round">
          <Path d={ICONS[icon]} />
        </Svg>
        {badge > 0 && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{badge > 9 ? '9+' : badge}</Text>
          </View>
        )}
      </View>
      <Text style={[styles.label, { color, fontWeight: isFocused ? '700' : '500' }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  slot: { flex: 1 },
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: BottomTabInset,
    flexDirection: 'row',
    justifyContent: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    backdropFilter: 'blur(16px)',
  },
  tab: { flex: 1, maxWidth: 160, alignItems: 'center', justifyContent: 'center', gap: 2 },
  pill: { paddingHorizontal: 18, paddingVertical: 4, borderRadius: 16 },
  label: { fontSize: 12 },
  badge: {
    position: 'absolute',
    top: 0,
    right: 8,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    backgroundColor: '#e5484d',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: '#fff', fontSize: 11, fontWeight: '700' },
});
