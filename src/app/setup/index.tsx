import { router, type Href } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/auth/auth-ui';
import { GlassCard, SetupScreen } from '@/components/setup/setup-ui';
import { useSignedIn } from '@/features/auth/auth-provider';
import {
  SECTIONS,
  allSectionsComplete,
  isSectionComplete,
  isSectionValid,
  nextIncompleteSection,
  type FinancialProfile,
  type SectionId,
} from '@/features/finance/profile';
import { sectionHref } from '@/features/finance/routes';
import { makeStyles } from '@/theme/theme';

/** Whether the user has started answering a section. */
function hasAnswers(p: FinancialProfile, id: SectionId) {
  switch (id) {
    case 'about':
      return !!p.ageRange || !!p.employment;
    case 'income':
      return !!p.income || !!p.primarySource || !!p.payFrequency;
    case 'expenses':
      return Object.values(p.expenses).some(Boolean);
    case 'commitments':
      return !!(p.savings || p.debt || p.debtRepayment || p.commitments);
    case 'goals':
      return p.goals.length > 0;
  }
}

function sectionStatus(p: FinancialProfile, id: SectionId) {
  if (isSectionComplete(p, id)) return { label: 'Done', done: true };
  if (p.completedSections.includes(id) && !isSectionValid(p, id)) return { label: 'Needs answers', done: false };
  return { label: hasAnswers(p, id) ? 'In progress' : 'To do', done: false };
}

/** The setup hub: a checklist of sections the user can do in any order. */
export default function SetupHub() {
  const styles = useStyles();
  const { user, profile, signOut } = useSignedIn();
  const done = SECTIONS.filter((s) => isSectionComplete(profile, s.id)).length;
  const next = nextIncompleteSection(profile);
  const editing = !!profile.completedAt;
  const statement = profile.statement;
  const firstName = (profile.name || user.name).split(' ')[0];

  return (
    <SetupScreen
      onBack={editing ? () => router.back() : undefined}
      eyebrow={`${done} of ${SECTIONS.length} done`}
      title={editing ? 'Your financial profile' : `Hi ${firstName}, let’s set up your money profile`}
      subtitle={
        editing
          ? 'Update anything that has changed. Nemo uses this to personalise your plan.'
          : 'A few quick sections. You can stop anytime: your answers are saved as you go.'
      }
      bottom={
        next ? (
          <PrimaryButton
            label={done === 0 ? 'Start' : `Continue: ${SECTIONS.find((s) => s.id === next)!.title}`}
            onPress={() => router.push(sectionHref(next))}
          />
        ) : (
          <PrimaryButton label="Review your summary" onPress={() => router.push('/setup/summary')} />
        )
      }>
      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${(done / SECTIONS.length) * 100}%` }]} />
      </View>

      <Pressable onPress={() => router.push('/setup/voice' as Href)} accessibilityRole="button" accessibilityHint="Answer the setup questions by talking to Nemo">
        {({ pressed }) => (
          <GlassCard style={[styles.statementCard, pressed && styles.pressed]}>
            <Text style={styles.rowEmoji}>🎙️</Text>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>
                Talk it through with Nemo<Text style={styles.optional}>  Voice mode</Text>
              </Text>
              <Text style={styles.rowSubtitle}>
                Nemo asks each question out loud and you just answer. Switch back to the forms any time.
              </Text>
            </View>
            <Text style={styles.chevron}>›</Text>
          </GlassCard>
        )}
      </Pressable>

      <Pressable onPress={() => router.push('/setup/statement')} accessibilityRole="button">
        {({ pressed }) => (
          <GlassCard style={[styles.statementCard, pressed && styles.pressed]}>
            <Text style={styles.rowEmoji}>📄</Text>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>
                {statement ? 'Bank statement added' : 'Upload a bank statement'}
                {!statement && <Text style={styles.optional}>  Optional</Text>}
              </Text>
              <Text style={styles.rowSubtitle}>
                {statement
                  ? `${statement.transactions.length} transactions · ${statement.appliedAt ? 'used in your answers' : 'not used yet'}`
                  : 'Fastest way: we read your PDF and fill in your income and spending for you.'}
              </Text>
            </View>
            <Text style={styles.chevron}>›</Text>
          </GlassCard>
        )}
      </Pressable>

      <GlassCard style={styles.list}>
        {SECTIONS.map((s, i) => {
          const status = sectionStatus(profile, s.id);
          return (
            <Pressable
              key={s.id}
              onPress={() => router.push(sectionHref(s.id))}
              accessibilityRole="button"
              accessibilityHint={status.label}
              style={({ pressed }) => [styles.row, i > 0 && styles.rowDivider, pressed && styles.pressed]}>
              <Text style={styles.rowEmoji}>{s.emoji}</Text>
              <View style={styles.rowText}>
                <Text style={styles.rowTitle}>{s.title}</Text>
                <Text style={styles.rowSubtitle}>{s.subtitle}</Text>
              </View>
              <View style={[styles.badge, status.done && styles.badgeDone]}>
                <Text style={[styles.badgeText, status.done && styles.badgeTextDone]}>
                  {status.done ? '✓ Done' : status.label}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </GlassCard>

      {allSectionsComplete(profile) && !editing && (
        <Text style={styles.note}>All sections done. Review your summary to finish.</Text>
      )}

      <Pressable onPress={signOut} style={styles.signOut} accessibilityRole="button" hitSlop={8}>
        <Text style={styles.signOutText}>Sign out</Text>
      </Pressable>
    </SetupScreen>
  );
}

const useStyles = makeStyles((c) => ({
  progressTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: c.paper(0.7),
    overflow: 'hidden',
    marginTop: -8,
  },
  progressFill: { height: '100%', borderRadius: 4, backgroundColor: c.ink },
  statementCard: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  list: { paddingVertical: 4, gap: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  rowDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.tint(0.1) },
  rowEmoji: { fontSize: 24, width: 32, textAlign: 'center' },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { color: c.text, fontSize: 16, fontWeight: '600' },
  rowSubtitle: { color: c.muted, fontSize: 13, lineHeight: 18 },
  optional: { color: c.muted, fontSize: 12, fontWeight: '500' },
  chevron: { color: c.muted, fontSize: 26 },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: c.paper(0.8),
  },
  badgeDone: { backgroundColor: c.ink },
  badgeText: { color: c.muted, fontSize: 12, fontWeight: '600' },
  badgeTextDone: { color: c.onInk },
  note: { color: c.muted, fontSize: 14, textAlign: 'center' },
  signOut: { alignSelf: 'center', paddingVertical: 8 },
  signOutText: { color: c.muted, fontSize: 14, fontWeight: '600' },
  pressed: { opacity: 0.8 },
}));
