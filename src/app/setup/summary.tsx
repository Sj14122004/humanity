import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/auth/auth-ui';
import { Banner, GlassCard, SetupScreen } from '@/components/setup/setup-ui';
import { useSignedIn } from '@/features/auth/auth-provider';
import {
  AGE_RANGES,
  EMPLOYMENT,
  GOALS,
  INCOME_SOURCES,
  PAY_FREQUENCIES,
  SECTIONS,
  allSectionsComplete,
  formatMoney,
  parseAmount,
  seedManagedData,
  summarize,
  type SectionId,
} from '@/features/finance/profile';
import { sectionHref } from '@/features/finance/routes';
import { makeStyles, useTheme } from '@/theme/theme';

const labelOf = <T extends string>(list: readonly { id: T; label: string }[], id: T | null) =>
  list.find((x) => x.id === id)?.label ?? '—';

/** The combined financial profile: questions + statement. Finishing opens the workspace. */
export default function SummaryScreen() {
  const { c } = useTheme();
  const styles = useStyles();
  const { profile, updateProfile } = useSignedIn();
  const [finishing, setFinishing] = useState(false);
  const s = summarize(profile);
  const money = (n: number) => formatMoney(n, profile.currency);
  const complete = allSectionsComplete(profile);
  const missing = SECTIONS.filter((x) => !profile.completedSections.includes(x.id));

  // Once the profile is marked complete, the workspace becomes available.
  useEffect(() => {
    if (finishing && profile.completedAt) router.replace('/home');
  }, [finishing, profile.completedAt]);

  const finish = () => {
    setFinishing(true);
    updateProfile((p) => seedManagedData({ ...p, completedAt: p.completedAt ?? new Date().toISOString() }));
  };

  const maxCategory = Math.max(...s.expensesByCategory.map((c) => c.amount), 1);
  const spending = s.expensesByCategory.filter((c) => c.amount > 0).sort((a, b) => b.amount - a.amount);

  return (
    <SetupScreen
      eyebrow="Summary"
      title="Your money at a glance"
      subtitle="Here’s what Nemo understood. Tap Edit on anything that’s not right."
      bottom={
        <PrimaryButton
          label={profile.completedAt ? 'Done' : 'Finish and open my workspace'}
          onPress={profile.completedAt ? () => router.back() : finish}
          disabled={!complete || finishing}
        />
      }>
      {!complete && (
        <Banner
          tone="error"
          text={`A few sections still need answers: ${missing.map((m) => m.title).join(', ') || 'see below'}.`}
        />
      )}

      <View style={styles.statsRow}>
        <Stat label="Income / month" value={money(s.monthlyIncome)} />
        <Stat label="Going out / month" value={money(s.outgoing)} />
      </View>
      <GlassCard style={styles.highlight}>
        <Text style={styles.statLabel}>Left over each month</Text>
        <Text style={[styles.bigValue, { color: s.leftOver >= 0 ? c.success : c.error }]}>{money(s.leftOver)}</Text>
        <Text style={styles.note}>
          {s.monthlyIncome <= 0
            ? 'Add your income to see how much is left over.'
            : s.leftOver >= 0
              ? `That’s ${Math.round(s.savingsRate * 100)}% of your income you could save or invest.`
              : 'You’re spending more than you earn. Nemo will help you find where to cut back.'}
        </Text>
      </GlassCard>

      <Section title="About you" id="about">
        <Line label="Name" value={profile.name || '—'} />
        <Line label="Age" value={labelOf(AGE_RANGES, profile.ageRange)} />
        <Line label="Work" value={labelOf(EMPLOYMENT, profile.employment)} />
        {!!profile.occupation && <Line label="Occupation" value={profile.occupation} />}
      </Section>

      <Section title="Income" id="income">
        <Line label="Monthly income" value={money(s.monthlyIncome)} />
        <Line label="Main source" value={labelOf(INCOME_SOURCES, profile.primarySource)} />
        {profile.additionalSources.length > 0 && (
          <Line
            label="Also from"
            value={profile.additionalSources.map((x) => labelOf(INCOME_SOURCES, x)).join(', ')}
          />
        )}
        <Line label="Paid" value={labelOf(PAY_FREQUENCIES, profile.payFrequency)} />
      </Section>

      <Section title="Monthly expenses" id="expenses">
        {spending.length === 0 && <Text style={styles.note}>No expenses added.</Text>}
        {spending.map((c) => (
          <View key={c.id} style={styles.catRow}>
            <Text style={styles.catEmoji}>{c.emoji}</Text>
            <View style={styles.flex}>
              <View style={styles.catHeader}>
                <Text style={styles.lineLabel}>{c.label}</Text>
                <Text style={styles.lineValue}>{money(c.amount)}</Text>
              </View>
              <View style={styles.barTrack}>
                <View style={[styles.barFill, { width: `${(c.amount / maxCategory) * 100}%` }]} />
              </View>
            </View>
          </View>
        ))}
        {spending.length > 0 && <Line label="Total" value={money(s.monthlyExpenses)} bold />}
      </Section>

      <Section title="Savings & debt" id="commitments">
        <Line label="Savings" value={money(s.savings)} />
        <Line label="Debt owed" value={money(s.debt)} />
        <Line label="Debt repayments / month" value={money(s.debtRepayment)} />
        <Line
          label="Other commitments / month"
          value={`${money(s.commitments)}${profile.commitmentsNote ? ` (${profile.commitmentsNote})` : ''}`}
        />
      </Section>

      <Section title="Goals" id="goals">
        {profile.goals.length === 0 && <Text style={styles.note}>No goals picked yet.</Text>}
        {profile.goals.map((g) => {
          const goal = GOALS.find((x) => x.id === g)!;
          const purchase =
            g === 'major-purchase' && (profile.purchaseWhat || profile.purchaseTarget)
              ? ` — ${profile.purchaseWhat || 'target'}${profile.purchaseTarget ? `: ${money(parseAmount(profile.purchaseTarget))}` : ''}`
              : '';
          return (
            <Text key={g} style={styles.goal}>
              {goal.emoji} {goal.label}
              {purchase}
            </Text>
          );
        })}
      </Section>

      {profile.statement && (
        <Text style={styles.note}>
          Includes figures from {profile.statement.fileName} ({profile.statement.transactions.length} transactions)
          {profile.statement.appliedAt ? '.' : ', not used yet.'}
        </Text>
      )}
    </SetupScreen>
  );
}

function Section({ title, id, children }: { title: string; id: SectionId; children: React.ReactNode }) {
  const styles = useStyles();
  return (
    <GlassCard>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>{title}</Text>
        <Pressable onPress={() => router.push(sectionHref(id))} hitSlop={10} accessibilityRole="button">
          <Text style={styles.edit}>Edit</Text>
        </Pressable>
      </View>
      {children}
    </GlassCard>
  );
}

function Line({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  const styles = useStyles();
  return (
    <View style={styles.line}>
      <Text style={[styles.lineLabel, bold && styles.bold]}>{label}</Text>
      <Text style={[styles.lineValue, bold && styles.bold]}>{value}</Text>
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  const styles = useStyles();
  return (
    <GlassCard style={styles.stat}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
    </GlassCard>
  );
}

const useStyles = makeStyles((c) => ({
  flex: { flex: 1 },
  statsRow: { flexDirection: 'row', gap: 12 },
  stat: { flex: 1, gap: 4 },
  statLabel: { color: c.muted, fontSize: 13 },
  statValue: { color: c.text, fontSize: 20, fontWeight: '700' },
  highlight: { gap: 4 },
  bigValue: { fontSize: 32, fontWeight: '700', letterSpacing: -0.5 },
  note: { color: c.muted, fontSize: 14, lineHeight: 20 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { color: c.text, fontSize: 17, fontWeight: '700' },
  edit: { color: c.text, fontSize: 14, fontWeight: '600', textDecorationLine: 'underline' },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  lineLabel: { color: c.muted, fontSize: 15, flexShrink: 1 },
  lineValue: { color: c.text, fontSize: 15, fontWeight: '600', flexShrink: 1, textAlign: 'right' },
  bold: { color: c.text, fontWeight: '700' },
  catRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  catEmoji: { fontSize: 18, width: 26, textAlign: 'center' },
  catHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  barTrack: { height: 6, borderRadius: 3, backgroundColor: c.tint(0.08), overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 3, backgroundColor: c.ink },
  goal: { color: c.text, fontSize: 15, lineHeight: 22 },
}));
