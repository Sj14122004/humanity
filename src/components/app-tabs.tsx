import { NativeTabs } from 'expo-router/native-tabs';

import { useTheme } from '@/theme/theme';

/** Main navigation: SF Symbols on iPhone, Material icons on Android. */
export default function AppTabs({ unread }: { unread: number }) {
  const { c, scheme } = useTheme();
  const dark = scheme === 'dark';

  return (
    <NativeTabs
      backgroundColor={dark ? '#0b1220' : '#ffffff'}
      indicatorColor={c.tint(0.1)}
      blurEffect={dark ? 'systemChromeMaterialDark' : 'systemChromeMaterialLight'}
      tintColor={c.text}
      iconColor={{ default: c.muted, selected: c.text }}
      labelStyle={{ default: { color: c.muted }, selected: { color: c.text } }}>
      <NativeTabs.Trigger name="home">
        <NativeTabs.Trigger.Label>Home</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'house', selected: 'house.fill' }} md="home" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="money">
        <NativeTabs.Trigger.Label>Money</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'wallet.pass', selected: 'wallet.pass.fill' }} md="account_balance_wallet" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="insights">
        <NativeTabs.Trigger.Label>Insights</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'lightbulb', selected: 'lightbulb.fill' }} md="lightbulb" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="notifications">
        <NativeTabs.Trigger.Label>Alerts</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'bell', selected: 'bell.fill' }} md="notifications" />
        <NativeTabs.Trigger.Badge hidden={unread === 0}>{unread > 9 ? '9+' : String(unread)}</NativeTabs.Trigger.Badge>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
