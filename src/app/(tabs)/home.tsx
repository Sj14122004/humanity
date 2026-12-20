import * as Haptics from 'expo-haptics';
import { router, type Href } from 'expo-router';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/avatar';
import { BADGES, Badge } from '@/components/dashboard/source-badge';
import { TrendsCard } from '@/components/dashboard/trends-card';
import { HealthCard } from '@/components/insights/health-card';
import { NemoMoment, NemoNote } from '@/components/nemo/nemo-fx';
import type { NemoMood } from '@/components/nemo/nemo';
import { GlassCard } from '@/components/setup/setup-ui';
import { SkyBackground } from '@/components/sky-background';
import { BottomTabInset } from '@/constants/theme';
import { useSignedIn } from '@/features/auth/auth-provider';
import { STATUS, insights, statementSources, type Insight, type Source } from '@/features/finance/insights';
import { budgetForMonth, formatDay, ledger, monthKey, todayIso } from '@/features/finance/ledger';
import { formatMoney, parseAmount, summarize } from '@/features/finance/profile';
import { SETTINGS, nemoChat } from '@/features/finance/routes';
import { categoryLabel } from '@/features/finance/transactions';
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
  const recent = ledger(profile).slice(0, 5);
  const goals = profile.savingsGoals.slice(0, 3);
  const tip = insights(profile, 1)[0];
  const tipMood: Record<Insight['tone'], NemoMood> = { critical: 'concerned', warning: 'thinking', tip: 'talking', good: 'happy' };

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

        {/* Nemo: today's most useful observation, and a way in */}
        <Animated.View entering={FadeInDown.delay(200).duration(500)}>
          <GlassCard style={styles.nemoCard}>
            <NemoNote
              mood={tip ? tipMood[tip.tone] : 'waving'}
              size={58}
              text={tip ? `${tip.title}. ${tip.body}` : 'Ask me anything about your money, in English, हिन्दी or Hinglish.'}
              onPress={() => router.push(nemoChat('new'))}
            />
            <View style={styles.nemoActions}>
              <Pressable
                onPress={() => router.push(nemoChat('new'))}
                style={({ pressed }) => [styles.askButton, pressed && styles.pressed]}
                accessibilityRole="button">
                <Text style={styles.askText}>💬 Ask Nemo</Text>
              </Pressable>
              <Pressable onPress={() => router.push('/insights' as Href)} hitSlop={8} accessibilityRole="button">
                <Text style={styles.link}>All insights ›</Text>
              </Pressable>
            </View>
          </GlassCard>
        </Animated.View>

        {/* Financial health score */}
        <Animated.View entering={FadeInDown.delay(220).duration(500)}>
          <HealthCard profile={profile} compact onPress={() => router.push('/insights' as Href)} />
        </Animated.View>

        {/* Recent transactions */}
        <Animated.View entering={FadeInDown.delay(240).duration(500)}>
          <GlassCard style={styles.section}>
            <View style={styles.rowBetween}>
              <Text style={styles.sectionTitle}>Recent transactions</Text>
              <Pressable onPress={() => router.push('/money?tab=expenses' as Href)} hitSlop={8} accessibilityRole="button">
                <Text style={styles.link}>See all ›</Text>
              </Pressable>
            </View>
            {recent.length === 0 ? (
              <Text style={styles.muted}>No transactions yet. Add an expense or upload a bank statement.</Text>
            ) : (
              recent.map((e, i) => {
                const info = categoryLabel(e.category);
                return (
                  <View key={`${e.source}-${e.id}`} style={[styles.txRow, i > 0 && styles.divider]}>
                    <Text style={styles.txEmoji}>{info.emoji}</Text>
                    <View style={styles.flex}>
                      <Text style={styles.txTitle} numberOfLines={1}>
                        {e.description}
                      </Text>
                      <Text style={styles.txMeta}>
                        {formatDay(e.date)} · {e.source === 'statement' ? '● From statement' : '✎ Added by you'}
                      </Text>
                    </View>
                    <Text style={styles.txAmount}>−{money(e.amount)}</Text>
                  </View>
                );
              })
            )}
          </GlassCard>
        </Animated.View>

        {/* Savings goals */}
        <Animated.View entering={FadeInDown.delay(260).duration(500)}>
          <GlassCard style={styles.section}>
            <View style={styles.rowBetween}>
              <Text style={styles.sectionTitle}>Savings goals</Text>
              <Pressable onPress={() => router.push('/money?tab=goals' as Href)} hitSlop={8} accessibilityRole="button">
                <Text style={styles.link}>{goals.length ? 'Manage ›' : 'Create one ›'}</Text>
              </Pressable>
            </View>
            {goals.length === 0 && <Text style={styles.muted}>Set a target and Nemo will track your progress.</Text>}
            {goals.map((g) => {
              const target = parseAmount(g.target);
              const saved = parseAmount(g.saved);
              const ratio = target > 0 ? Math.min(saved / target, 1) : 0;
              return (
                <View key={g.id} style={styles.goal} accessibilityLabel={`${g.name}: ${money(saved)} of ${money(target)}`}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.txTitle}>
                      {g.emoji} {g.name}
                    </Text>
                    <Text style={styles.goalPct}>{saved >= target ? '✓ Reached' : `${Math.round(ratio * 100)}%`}</Text>
                  </View>
                  <View style={styles.track}>
                    <View style={[styles.fill, { width: `${ratio * 100}%` }]} />
                  </View>
                  <Text style={styles.txMeta}>
                    {money(saved)} of {money(target)}
                  </Text>
                </View>
              );
            })}
          </GlassCard>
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
  flex: { flex: 1 },
  muted: { color: c.muted, fontSize: 14, lineHeight: 20 },
  link: { color: c.text, fontSize: 14, fontWeight: '700' },
  nemoCard: { gap: 12 },
  nemoActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  askButton: { height: 40, paddingHorizontal: 18, borderRadius: 20, backgroundColor: c.ink, justifyContent: 'center' },
  askText: { color: c.onInk, fontSize: 14, fontWeight: '700' },
  section: { gap: 10 },
  sectionTitle: { color: c.text, fontSize: 17, fontWeight: '700' },
  txRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.tint(0.1) },
  txEmoji: { fontSize: 20, width: 28, textAlign: 'center' },
  txTitle: { color: c.text, fontSize: 15, fontWeight: '500' },
  txMeta: { color: c.muted, fontSize: 12, marginTop: 2 },
  txAmount: { color: c.text, fontSize: 15, fontWeight: '600' },
  goal: { gap: 6 },
  goalPct: { color: c.text, fontSize: 13, fontWeight: '700' },
}));
