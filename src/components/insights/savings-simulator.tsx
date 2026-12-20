import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Badge } from '@/components/dashboard/source-badge';
import { Chips, GlassCard } from '@/components/setup/setup-ui';
import { formatMoney, summarize, type FinancialProfile } from '@/features/finance/profile';
import { defaultMonthly, flexibleSpending, formatDuration, simulate } from '@/features/finance/simulator';
import { makeStyles, useTheme } from '@/theme/theme';

const CUTS = [
  { id: '0', label: 'No cut' },
  { id: '0.1', label: '10%' },
  { id: '0.2', label: '20%' },
  { id: '0.3', label: '30%' },
] as const;
const RETURNS = [
  { id: '0', label: '0%' },
  { id: '0.04', label: '4%' },
  { id: '0.07', label: '7%' },
  { id: '0.1', label: '10%' },
] as const;
const HORIZONS = [
  { id: '12', label: '1 year' },
  { id: '36', label: '3 years' },
  { id: '60', label: '5 years' },
  { id: '120', label: '10 years' },
] as const;

// Fixed series colours from the app's validated categorical palette.
const DEPOSIT = '#257de0';
const GROWTH = '#f47230';

/** A "nice" step for the +/− buttons: about 5% of income, rounded. */
function stepFor(income: number) {
  const raw = Math.max(income * 0.05, 10);
  const mag = 10 ** Math.floor(Math.log10(raw));
  return Math.round(raw / mag) * mag;
}

/**
 * Interactive "what if": change the monthly amount, trim flexible spending,
 * pick a yearly return and a horizon, and see the balance grow year by year.
 */
export function SavingsSimulator({ profile }: { profile: FinancialProfile }) {
  const styles = useStyles();
  const { c } = useTheme();
  const s = summarize(profile);
  const money = (n: number) => formatMoney(n, profile.currency);
  const step = stepFor(s.monthlyIncome);
  const [monthly, setMonthly] = useState(() => defaultMonthly(profile));
  const [cut, setCut] = useState<(typeof CUTS)[number]['id']>('0');
  const [ret, setRet] = useState<(typeof RETURNS)[number]['id']>('0');
  const [horizon, setHorizon] = useState<(typeof HORIZONS)[number]['id']>('36');
  const months = Number(horizon);
  const sim = simulate(profile, { monthly, cut: Number(cut), annualReturn: Number(ret), months });
  const flexible = flexibleSpending(profile);

  // One bar per year (or per quarter for 1 year), split into saved vs growth.
  const every = months <= 12 ? 3 : 12;
  const bars = sim.points.filter((p) => p.month > 0 && p.month % every === 0);
  const max = Math.max(...bars.map((b) => b.balance), 1);
  const [selected, setSelected] = useState<number | null>(null);
  const shown = bars.find((b) => b.month === selected) ?? bars[bars.length - 1];

  const bump = (dir: 1 | -1) => {
    Haptics.selectionAsync();
    setMonthly((m) => Math.max(0, Math.round((m + dir * step) / step) * step));
  };

  const over = s.monthlyIncome > 0 && monthly > Math.max(s.leftOver, 0) + sim.fromCut;

  return (
    <GlassCard style={styles.card}>
      <View style={styles.rowBetween}>
        <Text style={styles.title}>Savings simulator</Text>
        <Badge source="estimate" />
      </View>
      <Text style={styles.muted}>Try different amounts and see where your savings could be.</Text>

      <Text style={styles.label}>Save each month</Text>
      <View style={styles.stepper}>
        <Pressable onPress={() => bump(-1)} style={styles.stepButton} accessibilityRole="button" accessibilityLabel={`Save ${money(step)} less`}>
          <Text style={styles.stepText}>−</Text>
        </Pressable>
        <View style={styles.flexCenter} accessibilityLiveRegion="polite">
          <Text style={styles.amount}>{money(monthly)}</Text>
          <Text style={styles.hint}>
            {s.leftOver > 0 ? `You have about ${money(s.leftOver)} left over each month` : 'Your costs use all your income right now'}
          </Text>
        </View>
        <Pressable onPress={() => bump(1)} style={styles.stepButton} accessibilityRole="button" accessibilityLabel={`Save ${money(step)} more`}>
          <Text style={styles.stepText}>+</Text>
        </Pressable>
      </View>

      {flexible > 0 && (
        <>
          <Text style={styles.label}>Also trim flexible spending ({money(flexible)}/month)</Text>
          <Chips options={CUTS} value={cut} onSelect={setCut} />
        </>
      )}
      <Text style={styles.label}>Yearly return</Text>
      <Chips options={RETURNS} value={ret} onSelect={setRet} />
      <Text style={styles.label}>How long</Text>
      <Chips options={HORIZONS} value={horizon} onSelect={(h) => {
        setHorizon(h);
        setSelected(null);
      }} />

      {/* Result */}
      <View style={styles.result}>
        <Text style={styles.label}>
          {selected !== null ? `After ${formatDuration(shown.month)}` : `In ${formatDuration(months)} you could have`}
        </Text>
        <Text style={styles.big}>{money(shown.balance)}</Text>
        <Text style={styles.muted}>
          {money(shown.deposited)} put in (including {money(s.savings)} saved today)
          {shown.balance - shown.deposited > 0.5 ? ` + ${money(shown.balance - shown.deposited)} growth` : ''}.
          {sim.fromCut > 0 ? ` The spending cut adds ${money(sim.fromCut)} a month.` : ''}
        </Text>
      </View>

      {/* Chart: stacked bars, saved (blue) + growth (orange) */}
      <View
        style={styles.chart}
        accessibilityLabel={`Savings over time: ${bars.map((b) => `${formatDuration(b.month)}: ${money(b.balance)}`).join(', ')}`}>
        {bars.map((b) => {
          const active = shown.month === b.month;
          const growth = Math.max(b.balance - b.deposited, 0);
          return (
            <Pressable
              key={b.month}
              onPress={() => setSelected(active && selected !== null ? null : b.month)}
              style={styles.barSlot}
              accessibilityRole="button"
              accessibilityLabel={`${formatDuration(b.month)}: ${money(b.balance)}`}>
              <View style={[styles.bar, { height: `${(b.balance / max) * 100}%`, opacity: active ? 1 : 0.55 }]}>
                {growth > 0 && <View style={[styles.segTop, { flex: growth, backgroundColor: c.chart(GROWTH) }]} />}
                <View style={[styles.segBottom, { flex: Math.max(b.deposited, 0.0001), backgroundColor: c.chart(DEPOSIT) }]} />
              </View>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.axis}>
        <Text style={styles.axisText}>{every === 3 ? '3 mo' : '1 yr'}</Text>
        <Text style={styles.axisText}>{formatDuration(months)}</Text>
      </View>
      <View style={styles.legend}>
        <View style={styles.legendItem}>
          <View style={[styles.swatch, { backgroundColor: c.chart(DEPOSIT) }]} />
          <Text style={styles.legendText}>Saved</Text>
        </View>
        {Number(ret) > 0 && (
          <View style={styles.legendItem}>
            <View style={[styles.swatch, { backgroundColor: c.chart(GROWTH) }]} />
            <Text style={styles.legendText}>Growth</Text>
          </View>
        )}
        <Text style={styles.legendHint}>Tap a bar for its total</Text>
      </View>

      {/* Milestones */}
      <View style={styles.milestones}>
        {sim.safetyNetMonth !== null && s.outgoing > 0 && (
          <Text style={styles.milestone}>
            🛟 {sim.safetyNetMonth === 0 ? 'You already have a 3-month safety net.' : `3-month safety net (${money(s.outgoing * 3)}) in ${formatDuration(sim.safetyNetMonth)}`}
          </Text>
        )}
        {sim.goals.map((g) => (
          <Text key={g.id} style={styles.milestone}>
            {g.emoji} {g.name}: {g.month ? `about ${formatDuration(g.month)} if this all goes to it` : 'out of reach at this amount'}
          </Text>
        ))}
      </View>
      {over && (
        <Text style={styles.warn}>
          ! That’s more than you have left over each month, so you’d need to spend less elsewhere to manage it.
        </Text>
      )}
      <Text style={styles.hint}>Returns are never guaranteed; real investments go up and down.</Text>
    </GlassCard>
  );
}

const useStyles = makeStyles((c) => ({
  card: { gap: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  title: { color: c.text, fontSize: 17, fontWeight: '700' },
  muted: { color: c.muted, fontSize: 13, lineHeight: 18 },
  hint: { color: c.muted, fontSize: 12, lineHeight: 16, textAlign: 'center' },
  label: { color: c.text, fontSize: 14, fontWeight: '600', marginTop: 4 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stepButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.ink,
  },
  stepText: { color: c.onInk, fontSize: 24, fontWeight: '600', marginTop: -2 },
  flexCenter: { flex: 1, alignItems: 'center', gap: 2 },
  amount: { color: c.text, fontSize: 26, fontWeight: '800', letterSpacing: -0.5 },
  result: { gap: 2, marginTop: 6 },
  big: { color: c.text, fontSize: 32, fontWeight: '800', letterSpacing: -0.5 },
  chart: { flexDirection: 'row', alignItems: 'flex-end', height: 120, gap: 6, marginTop: 4 },
  barSlot: { flex: 1, height: '100%', justifyContent: 'flex-end' },
  bar: { width: '100%', minHeight: 4, gap: 2, borderTopLeftRadius: 4, borderTopRightRadius: 4, overflow: 'hidden' },
  segTop: { width: '100%' },
  segBottom: { width: '100%' },
  axis: { flexDirection: 'row', justifyContent: 'space-between' },
  axisText: { color: c.muted, fontSize: 11 },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 14, flexWrap: 'wrap' },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 10, height: 10, borderRadius: 3 },
  legendText: { color: c.text, fontSize: 12 },
  legendHint: { color: c.muted, fontSize: 12, marginLeft: 'auto' },
  milestones: { gap: 6, marginTop: 4 },
  milestone: { color: c.text, fontSize: 14, lineHeight: 20 },
  warn: { color: c.warning, fontSize: 13, lineHeight: 18 },
}));
