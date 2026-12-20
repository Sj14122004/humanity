import * as Haptics from 'expo-haptics';
import { router, type Href } from 'expo-router';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/avatar';
import { BADGES, Badge } from '@/components/dashboard/source-badge';
import { TrendsCard } from '@/components/dashboard/trends-card';
import { NemoMoment } from '@/components/nemo/nemo-fx';
import { GlassCard } from '@/components/setup/setup-ui';
import { SkyBackground } from '@/components/sky-background';
import { BottomTabInset } from '@/constants/theme';
import { useSignedIn } from '@/features/auth/auth-provider';
import { STATUS, statementSources, type Source } from '@/features/finance/insights';
import { budgetForMonth, monthKey, todayIso } from '@/features/finance/ledger';
import { formatMoney, summarize } from '@/features/finance/profile';
import { SETTINGS } from '@/features/finance/routes';
import { makeStyles, useTheme } from '@/theme/theme';

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

/** The personal financial dashboard. */
export default function DashboardScreen() {
  const styles = useStyles();
  const { scheme, setAppearance } = useTheme();
  const insets = useSafeAreaInsets();
  const { user, profile, updateProfile } = useSignedIn();
  const s = summarize(profile);
  const money = (n: number) => formatMoney(n, profile.currency);
  const fromStatement = statementSources(profile);
  const firstName = (profile.name || user.name).split(' ')[0];

  const month = budgetForMonth(profile, monthKey(todayIso()));

  const explainLabels = () =>
    Alert.alert(
      'Where the numbers come from',
      (Object.keys(BADGES) as Source[]).map((k) => `${BADGES[k].icon}${BADGES[k].label}: ${BADGES[k].meaning}`).join('\n\n'),
    );

  const shortcuts: { icon: string; label: string; href: Href }[] = [
    { icon: '🎯', label: 'Goals', href: '/money?tab=goals' as Href },
    { icon: '🧾', label: 'Transactions', href: '/money?tab=expenses' as Href },
    { icon: '📅', label: 'Budget', href: '/money?tab=budget' as Href },
    { icon: '💬', label: 'Chats', href: '/nemo' as Href },
  ];

  return (
    <View style={styles.root}>
      <SkyBackground />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + 8, paddingBottom: insets.bottom + BottomTabInset + 24 },
        ]}
        showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.greeting}>{greeting()},</Text>
            <Text style={styles.name}>{firstName}</Text>
          </View>
          <View style={styles.headerActions}>
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                setAppearance(scheme === 'dark' ? 'light' : 'dark');
              }}
              style={({ pressed }) => [styles.modeButton, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel={scheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}>
              <Text style={styles.modeIcon}>{scheme === 'dark' ? '☀️' : '🌙'}</Text>
            </Pressable>
            <Pressable
              onPress={() => router.push(SETTINGS)}
              style={styles.avatar}
              accessibilityRole="button"
              accessibilityLabel="Open settings">
              <Avatar name={firstName} photo={profile.photo} size={46} />
            </Pressable>
          </View>
        </View>

        {/* Summary: what's left each month, and the four basics */}
        <Animated.View entering={FadeInDown.delay(80).duration(500)}>
          <GlassCard style={styles.summary}>
            <View style={styles.rowBetween}>
              <Text style={styles.cardLabel}>Available each month</Text>
              <Pressable onPress={explainLabels} hitSlop={10} accessibilityRole="button" accessibilityLabel="What the labels mean">
                <Text style={styles.info}>ⓘ</Text>
              </Pressable>
            </View>
            <Text style={[styles.hero, s.leftOver < 0 && { color: STATUS.critical }]}>{money(s.leftOver)}</Text>
            <Badge source="estimate" />
            <View style={styles.stats}>
              <Stat label="Income" value={money(s.monthlyIncome)} source={fromStatement.income ? 'statement' : 'reported'} />
              <Stat label="Expenses" value={money(s.monthlyExpenses)} source={fromStatement.expenses ? 'statement' : 'reported'} />
              <Stat label="Savings" value={money(s.savings)} source="reported" />
              <Stat label="Debt" value={money(s.debt)} source="reported" />
            </View>
            {month.budget > 0 && (
              <View style={styles.budget}>
                <View style={styles.rowBetween}>
                  <Text style={styles.budgetLabel}>This month’s budget</Text>
                  <Text style={[styles.budgetValue, month.remaining < 0 && { color: STATUS.critical }]}>
                    {month.remaining >= 0 ? `${money(month.remaining)} left` : `⚠ Over by ${money(-month.remaining)}`}
                  </Text>
                </View>
                <View style={[styles.track, month.remaining < 0 && styles.trackBad]}>
                  <View
                    style={[
                      styles.fill,
                      { width: `${Math.min(month.spent / month.budget, 1) * 100}%` },
                      month.remaining < 0 && { backgroundColor: STATUS.critical },
                    ]}
                  />
                </View>
              </View>
            )}
          </GlassCard>
        </Animated.View>

        {/* Shortcuts to everything else */}
        <Animated.View entering={FadeInDown.delay(160).duration(500)} style={styles.shortcuts}>
          {shortcuts.map((x) => (
            <Pressable
              key={x.label}
              onPress={() => router.push(x.href)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.shortcut, pressed && styles.pressed]}>
              <Text style={styles.shortcutIcon}>{x.icon}</Text>
              <Text style={styles.shortcutLabel}>{x.label}</Text>
            </Pressable>
          ))}
        </Animated.View>

        {/* Trends: totals, averages and a monthly chart */}
        <Animated.View entering={FadeInDown.delay(280).duration(500)}>
          <TrendsCard profile={profile} />
        </Animated.View>
      </ScrollView>

      <NemoMoment
        visible={!profile.nemoWelcomed}
        mood="waving"
        title={`Hi ${firstName}, I’m Nemo!`}
        message="Your workspace is ready. I’ll keep an eye on your numbers and help you plan."
        bullets={[
          '📊 Your dashboard shows what’s known and what’s estimated.',
          '💬 Ask me questions any time; I only use your own figures.',
          '🎯 Add expenses and goals on the Money tab to keep things accurate.',
        ]}
        button="Let’s go"
        onClose={() => updateProfile((p) => ({ ...p, nemoWelcomed: true }))}
      />
    </View>
  );
}

// ---- Pieces ----------------------------------------------------------------

function Stat({ label, value, source }: { label: string; value: string; source: Source }) {
  const styles = useStyles();
  const dot = source === 'statement' ? '●' : source === 'estimate' ? '≈' : '✎';
  return (
    <View style={styles.stat} accessibilityLabel={`${label} ${value}, ${BADGES[source].label}`}>
      <Text style={styles.statLabel}>
        {label} <Text style={styles.statDot}>{dot}</Text>
      </Text>
      <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.bg },
  content: { paddingHorizontal: 18, gap: 16 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  greeting: { color: c.muted, fontSize: 15 },
  name: { color: c.text, fontSize: 28, fontWeight: '700', letterSpacing: -0.5 },
  avatar: { borderRadius: 23 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  modeButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.glass,
    borderWidth: 1,
    borderColor: c.glassBorder,
  },
  modeIcon: { fontSize: 18 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  summary: { gap: 8 },
  cardLabel: { color: c.muted, fontSize: 13, fontWeight: '500' },
  info: { color: c.muted, fontSize: 18 },
  hero: { color: c.text, fontSize: 40, fontWeight: '700', letterSpacing: -1 },
  stats: {
    flexDirection: 'row',
    marginTop: 8,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: c.tint(0.15),
  },
  stat: { flex: 1, gap: 2 },
  statLabel: { color: c.muted, fontSize: 12 },
  statDot: { color: c.muted, fontSize: 10 },
  statValue: { color: c.text, fontSize: 15, fontWeight: '700' },
  budget: { gap: 6, marginTop: 8 },
  budgetLabel: { color: c.muted, fontSize: 13 },
  budgetValue: { color: c.text, fontSize: 13, fontWeight: '700' },
  track: { height: 6, borderRadius: 3, backgroundColor: `${c.chart('#257de0')}2e`, overflow: 'hidden' },
  trackBad: { backgroundColor: 'rgba(220, 60, 61, 0.18)' },
  fill: { height: '100%', borderRadius: 3, backgroundColor: c.chart('#257de0') },
  shortcuts: { flexDirection: 'row', gap: 10 },
  shortcut: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
    paddingVertical: 14,
    borderRadius: 20,
    backgroundColor: c.paper(0.62),
    borderWidth: 1,
    borderColor: c.paper(0.9),
  },
  pressed: { opacity: 0.7 },
  shortcutIcon: { fontSize: 22 },
  shortcutLabel: { color: c.text, fontSize: 12, fontWeight: '600' },
}));
