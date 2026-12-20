import { router, type Href } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { Badge } from '@/components/dashboard/source-badge';
import { HealthCard } from '@/components/insights/health-card';
import { SavingsSimulator } from '@/components/insights/savings-simulator';
import { GlassCard, SetupScreen } from '@/components/setup/setup-ui';
import { useSignedIn } from '@/features/auth/auth-provider';
import { CATEGORY_COLORS, STATUS, budget, insights, statementSources, type Insight } from '@/features/finance/insights';
import { formatMoney, summarize } from '@/features/finance/profile';
import { nemoChat } from '@/features/finance/routes';
import { makeStyles, useTheme, type Palette } from '@/theme/theme';

const tones = (t: Palette): Record<Insight['tone'], { icon: string; color: string }> => ({
  critical: { icon: '⚠', color: STATUS.critical },
  warning: { icon: '!', color: t.warning },
  tip: { icon: '💡', color: t.text },
  good: { icon: '✓', color: STATUS.good },
});

/** Nemo's observations, the monthly spending plan and a suggested budget. */
export default function InsightsScreen() {
  const styles = useStyles();
  const theme = useTheme().c;
  const TONES = tones(theme);
  const { profile } = useSignedIn();
  const s = summarize(profile);
  const money = (n: number) => formatMoney(n, profile.currency);
  const fromStatement = statementSources(profile);
  const all = insights(profile, 20);
  const spending = s.expensesByCategory.filter((c) => c.amount > 0).sort((a, b) => b.amount - a.amount);

  return (
    <SetupScreen tab title="Insights" subtitle="Your health score, what Nemo notices, where your money goes, and what-if plans.">
      {/* Health score, with every factor explained */}
      <HealthCard profile={profile} />

      {/* Insights */}
      <GlassCard style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.cardTitle}>Nemo’s insights</Text>
          <Badge source="estimate" />
        </View>
        {all.length === 0 && <Text style={styles.muted}>Add more details to your profile to get insights.</Text>}
        {all.map((i) => {
          const tone = TONES[i.tone];
          return (
            <View key={i.id} style={styles.insight}>
              <Text style={[styles.insightIcon, { color: tone.color }]}>{tone.icon}</Text>
              <View style={styles.flex}>
                <Text style={styles.insightTitle}>{i.title}</Text>
                <Text style={styles.insightBody}>{i.body}</Text>
              </View>
            </View>
          );
        })}
        <Pressable onPress={() => router.push(nemoChat('new'))} accessibilityRole="button">
          <Text style={styles.link}>Talk it through with Nemo ›</Text>
        </Pressable>
      </GlassCard>

      {/* Monthly plan by category */}
      <GlassCard style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.cardTitle}>Where your money goes</Text>
          <Badge source={fromStatement.expenses ? 'statement' : 'reported'} />
        </View>
        <Text style={styles.muted}>Your usual monthly costs, by category.</Text>
        {spending.length === 0 ? (
          <Text style={styles.muted}>No expenses added yet.</Text>
        ) : (
          <>
            <View style={styles.segBar} accessibilityLabel={spending.map((c) => `${c.label} ${money(c.amount)}`).join(', ')}>
              {spending.map((c) => (
                <View key={c.id} style={[styles.segment, { flex: c.amount, backgroundColor: theme.chart(CATEGORY_COLORS[c.id]) }]} />
              ))}
            </View>
            {spending.map((c) => (
              <View key={c.id} style={styles.catRow}>
                <View style={[styles.swatch, { backgroundColor: theme.chart(CATEGORY_COLORS[c.id]) }]} />
                <Text style={styles.catLabel}>{c.label}</Text>
                <Text style={styles.catShare}>{Math.round((c.amount / s.monthlyExpenses) * 100)}%</Text>
                <Text style={styles.catValue}>{money(c.amount)}</Text>
              </View>
            ))}
          </>
        )}
      </GlassCard>

      {/* What if: savings simulator */}
      <SavingsSimulator profile={profile} />

      {/* Suggested budget */}
      {s.monthlyIncome > 0 && (
        <GlassCard style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.cardTitle}>Suggested budget</Text>
            <Badge source="estimate" />
          </View>
          <Text style={styles.muted}>A simple 50 / 30 / 20 split of your income.</Text>
          {budget(profile).map((b) => {
            const ratio = b.limit > 0 ? b.actual / b.limit : 0;
            const bad = b.kind === 'max' ? ratio > 1 : ratio < 1;
            const status = b.kind === 'max' ? (ratio > 1 ? 'Over' : 'On track') : ratio >= 1 ? 'On track' : 'Below target';
            return (
              <View key={b.id} style={styles.meter}>
                <View style={styles.rowBetween}>
                  <Text style={styles.meterLabel}>{b.label}</Text>
                  <Text style={[styles.meterStatus, bad && { color: STATUS.critical }]}>
                    {bad ? '⚠ ' : ''}
                    {status}
                  </Text>
                </View>
                <View style={[styles.meterTrack, bad && styles.meterTrackBad]}>
                  <View
                    style={[
                      styles.meterFill,
                      { width: `${Math.max(0, Math.min(ratio, 1)) * 100}%` },
                      bad && { backgroundColor: STATUS.critical },
                    ]}
                  />
                </View>
                <View style={styles.rowBetween}>
                  <Text style={styles.meterHint}>{b.hint}</Text>
                  <Text style={styles.meterValue}>
                    {money(b.actual)} of {money(b.limit)}
                  </Text>
                </View>
              </View>
            );
          })}
          <Pressable onPress={() => router.push('/money?tab=budget' as Href)} accessibilityRole="button">
            <Text style={styles.link}>Set your own budget ›</Text>
          </Pressable>
        </GlassCard>
      )}
    </SetupScreen>
  );
}

const useStyles = makeStyles((c) => ({
  flex: { flex: 1 },
  card: { gap: 12 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  cardTitle: { color: c.text, fontSize: 17, fontWeight: '700' },
  muted: { color: c.muted, fontSize: 14, lineHeight: 20 },
  link: { color: c.text, fontSize: 14, fontWeight: '700' },
  insight: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  insightIcon: { fontSize: 16, width: 22, textAlign: 'center', fontWeight: '800', marginTop: 1 },
  insightTitle: { color: c.text, fontSize: 15, fontWeight: '600' },
  insightBody: { color: c.muted, fontSize: 14, lineHeight: 20, marginTop: 2 },
  segBar: { flexDirection: 'row', height: 8, gap: 2, borderRadius: 4, overflow: 'hidden', marginVertical: 4 },
  segment: { height: '100%' },
  catRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 26 },
  swatch: { width: 10, height: 10, borderRadius: 3 },
  catLabel: { flex: 1, color: c.text, fontSize: 14 },
  catShare: { color: c.muted, fontSize: 13, width: 40, textAlign: 'right' },
  catValue: { color: c.text, fontSize: 14, fontWeight: '600', minWidth: 76, textAlign: 'right' },
  meter: { gap: 6 },
  meterLabel: { color: c.text, fontSize: 15, fontWeight: '600' },
  meterStatus: { color: c.text, fontSize: 13, fontWeight: '600' },
  meterTrack: { height: 8, borderRadius: 4, backgroundColor: `${c.chart('#257de0')}2e`, overflow: 'hidden' },
  meterTrackBad: { backgroundColor: 'rgba(220, 60, 61, 0.18)' },
  meterFill: { height: '100%', borderRadius: 4, backgroundColor: c.chart('#257de0') },
  meterHint: { color: c.muted, fontSize: 12, flexShrink: 1 },
  meterValue: { color: c.text, fontSize: 12, fontWeight: '600' },
}));
