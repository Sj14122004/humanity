import { Text, View } from 'react-native';

import type { Source } from '@/features/finance/insights';
import { makeStyles } from '@/theme/theme';

export const BADGES: Record<Source, { label: string; icon: string; meaning: string }> = {
  statement: { label: 'From statement', icon: '● ', meaning: 'your bank statement' },
  tracked: { label: 'Tracked', icon: '● ', meaning: 'expenses you added + your statement' },
  reported: { label: 'You told us', icon: '✎ ', meaning: 'your own answers' },
  estimate: { label: 'Estimate', icon: '≈ ', meaning: 'calculated by Nemo' },
};

/** Shows where a number comes from: real statement data, the user's answers, or a calculation. */
export function Badge({ source }: { source: Source }) {
  const styles = useStyles();
  const solid = source === 'statement' || source === 'tracked';
  return (
    <View style={[styles.badge, solid && styles.badgeSolid, source === 'estimate' && styles.badgeEstimate]}>
      <Text style={[styles.badgeText, solid && styles.badgeTextSolid]}>
        {BADGES[source].icon}
        {BADGES[source].label}
      </Text>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: c.tint(0.18),
    backgroundColor: c.paper(0.7),
  },
  badgeSolid: { backgroundColor: c.ink, borderColor: c.ink },
  badgeEstimate: { borderStyle: 'dashed', borderColor: c.tint(0.35), backgroundColor: 'transparent' },
  badgeText: { color: c.text, fontSize: 11, fontWeight: '600' },
  badgeTextSolid: { color: c.onInk },
}));
