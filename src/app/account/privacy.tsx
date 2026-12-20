import { Text } from 'react-native';

import { GlassCard, SetupScreen } from '@/components/setup/setup-ui';
import { makeStyles } from '@/theme/theme';

const SECTIONS = [
  {
    icon: '☁️',
    title: 'Stored in your account',
    body: 'Your financial profile, transactions, budgets, goals and conversations with Nemo are saved to your Nemo account. Only you can read them: the database checks it’s you on every request.',
  },
  {
    icon: '🔑',
    title: 'Your password',
    body: 'Your password is never stored in readable form. The server keeps a salted, one-way hash of it, used only to check it when you sign in.',
  },
  {
    icon: '📄',
    title: 'Bank statements',
    body: 'Statements are read on your phone and the PDF is never uploaded. Nemo saves only the transactions it found, which you can review and edit.',
  },
  {
    icon: '💬',
    title: 'How Nemo answers',
    body: 'Nemo answers from your own figures and says when something isn’t known. It does not invent numbers. Its answers are guidance, not professional financial advice.',
  },
  {
    icon: '🔔',
    title: 'Notifications',
    body: 'Reminders are scheduled on your phone. You can turn each one off, or all of them, in Settings → Notifications.',
  },
  {
    icon: '🗑',
    title: 'Deleting your data',
    body: 'Delete single conversations or all of them in Settings → Nemo. Delete your account in Settings → Login and security to permanently remove everything.',
  },
];

/** Plain-language privacy information. */
export default function PrivacyScreen() {
  const styles = useStyles();
  return (
    <SetupScreen eyebrow="Settings" title="Privacy" subtitle="What Nemo keeps, where, and how to remove it.">
      {SECTIONS.map((s) => (
        <GlassCard key={s.title} style={styles.card}>
          <Text style={styles.title}>
            {s.icon}  {s.title}
          </Text>
          <Text style={styles.body}>{s.body}</Text>
        </GlassCard>
      ))}
    </SetupScreen>
  );
}

const useStyles = makeStyles((c) => ({
  card: { gap: 6 },
  title: { color: c.text, fontSize: 16, fontWeight: '700' },
  body: { color: c.muted, fontSize: 15, lineHeight: 21 },
}));
