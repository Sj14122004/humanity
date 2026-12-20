import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Badge } from '@/components/dashboard/source-badge';
import { GlassCard } from '@/components/setup/setup-ui';
import { healthScore, type HealthGrade } from '@/features/finance/health';
import { STATUS } from '@/features/finance/insights';
import type { FinancialProfile } from '@/features/finance/profile';
import { makeStyles, useTheme, type Palette } from '@/theme/theme';

/** Grade → status colour with an icon, so it is never colour alone. */
export const gradeTone = (t: Palette, grade: HealthGrade) =>
  ({
    excellent: { color: STATUS.good, icon: '✓' },
    good: { color: STATUS.good, icon: '✓' },
    fair: { color: t.warning, icon: '!' },
    attention: { color: STATUS.critical, icon: '⚠' },
  })[grade];

/**
 * The financial health score with every factor explained, so the number is
 * never a mystery. `compact` shows the score and summary only (dashboard).
 */
export function HealthCard({ profile, compact, onPress }: { profile: FinancialProfile; compact?: boolean; onPress?: () => void }) {
  const styles = useStyles();
  const { c } = useTheme();
  const [open, setOpen] = useState<string | null>(null);
  const h = healthScore(profile);

  if (!h) {
    if (compact) return null;
    return (
      <GlassCard style={styles.card}>
        <Text style={styles.title}>Financial health score</Text>
        <Text style={styles.muted}>Add your income to get a score. Every part of it is measured against what comes in.</Text>
      </GlassCard>
    );
  }
  const tone = gradeTone(c, h.grade);

  const header = (
    <View style={styles.headRow}>
      <View style={styles.ring} accessibilityLabel={`Financial health score ${h.score} out of 100, ${h.label}`}>
        <Text style={styles.score}>{h.score}</Text>
        <Text style={styles.outOf}>/100</Text>
      </View>
      <View style={styles.flex}>
        <View style={styles.rowBetween}>
          <Text style={styles.title}>Financial health</Text>
          {!compact && <Badge source="estimate" />}
        </View>
        <Text style={[styles.grade, { color: tone.color }]}>
          {tone.icon} {h.label}
        </Text>
        <Text style={styles.muted}>{h.summary}</Text>
      </View>
    </View>
  );

  if (compact) {
    return (
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityHint="Opens the full breakdown on Insights">
        {({ pressed }) => (
          <GlassCard style={[styles.card, pressed && styles.pressed]}>
            {header}
            <Meter value={h.score} />
            <Text style={styles.link}>See what makes up your score ›</Text>
          </GlassCard>
        )}
      </Pressable>
    );
  }

  return (
    <GlassCard style={styles.card}>
      {header}
      <Meter value={h.score} />
      {h.factors.map((f) => {
        const expanded = open === f.id;
        return (
          <Pressable
            key={f.id}
            onPress={() => setOpen(expanded ? null : f.id)}
            accessibilityRole="button"
            accessibilityState={{ expanded }}
            accessibilityLabel={`${f.label}, ${f.score} out of 100, ${Math.round(f.weight * 100)}% of the score`}
            style={styles.factor}>
            <View style={styles.rowBetween}>
              <Text style={styles.factorLabel}>{f.label}</Text>
              <Text style={styles.factorScore}>
                {f.score}
                <Text style={styles.factorWeight}> /100 · {Math.round(f.weight * 100)}%</Text>
              </Text>
            </View>
            <Meter value={f.score} thin />
            {(expanded || f.score < 60) && <Text style={styles.detail}>{f.detail}</Text>}
            {expanded && f.tip && <Text style={styles.tip}>💡 {f.tip}</Text>}
          </Pressable>
        );
      })}
      <Text style={styles.hint}>
        Tap a factor for details. This is a rule of thumb from your own figures, not a credit score or financial advice.
      </Text>
    </GlassCard>
  );
}

function Meter({ value, thin }: { value: number; thin?: boolean }) {
  const styles = useStyles();
  return (
    <View style={[styles.track, thin && styles.trackThin]}>
      <View style={[styles.fill, { width: `${Math.max(2, Math.min(value, 100))}%` }]} />
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  card: { gap: 12 },
  flex: { flex: 1, gap: 2 },
  pressed: { opacity: 0.8 },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  ring: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 6,
    borderColor: c.chart('#257de0'),
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  score: { color: c.text, fontSize: 26, fontWeight: '800', letterSpacing: -0.5 },
  outOf: { color: c.muted, fontSize: 11, marginTop: 8 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  title: { color: c.text, fontSize: 17, fontWeight: '700' },
  grade: { fontSize: 15, fontWeight: '700' },
  muted: { color: c.muted, fontSize: 13, lineHeight: 18 },
  link: { color: c.text, fontSize: 14, fontWeight: '700' },
  track: { height: 8, borderRadius: 4, backgroundColor: `${c.chart('#257de0')}2e`, overflow: 'hidden' },
  trackThin: { height: 6, borderRadius: 3 },
  fill: { height: '100%', borderRadius: 4, backgroundColor: c.chart('#257de0') },
  factor: { gap: 6, paddingVertical: 4 },
  factorLabel: { color: c.text, fontSize: 15, fontWeight: '600' },
  factorScore: { color: c.text, fontSize: 14, fontWeight: '700' },
  factorWeight: { color: c.muted, fontSize: 12, fontWeight: '500' },
  detail: { color: c.muted, fontSize: 13, lineHeight: 18 },
  tip: { color: c.text, fontSize: 13, lineHeight: 18 },
  hint: { color: c.muted, fontSize: 12, lineHeight: 17 },
}));
