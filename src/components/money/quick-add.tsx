import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { formatDay, todayIso } from '@/features/finance/ledger';
import { EXPENSE_CATEGORIES, formatMoney, type Currency } from '@/features/finance/profile';
import { parseExpenseText, soundsLikeIncome, type ParsedExpense } from '@/features/finance/quick-entry';
import { makeStyles, useTheme } from '@/theme/theme';

const EXAMPLES = ['lunch 250 yesterday', 'uber 180', 'kal 500 ka petrol', 'Netflix 649 on 3 Dec'];

/**
 * Type an expense in plain words ("coffee 120 yesterday") and see how it will
 * be read before adding it. Works in English, Hinglish and Hindi.
 */
export function QuickAdd({
  currency,
  onAdd,
  onImport,
}: {
  currency: Currency;
  onAdd: (parsed: ParsedExpense) => void;
  onImport: () => void;
}) {
  const styles = useStyles();
  const { c } = useTheme();
  const [text, setText] = useState('');
  const [tried, setTried] = useState(false);
  const dayFirst = currency !== 'USD';
  const parsed = text.trim() ? parseExpenseText(text, todayIso(), dayFirst) : null;
  const example = EXAMPLES[new Date().getDate() % EXAMPLES.length];

  const submit = () => {
    setTried(true);
    if (!parsed) return;
    onAdd(parsed);
    setText('');
    setTried(false);
  };

  const category = parsed ? EXPENSE_CATEGORIES.find((x) => x.id === parsed.category)! : null;
  const day = parsed ? (parsed.date === todayIso() ? 'Today' : formatDay(parsed.date)) : '';

  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <Text style={styles.icon}>✍️</Text>
        <TextInput
          value={text}
          onChangeText={(t) => {
            setText(t);
            setTried(false);
          }}
          placeholder={`Quick add: “${example}”`}
          placeholderTextColor={c.placeholder}
          keyboardAppearance={c.scheme}
          returnKeyType="done"
          onSubmitEditing={submit}
          style={styles.input}
          accessibilityLabel="Quick add an expense in your own words"
        />
        <Pressable
          onPress={submit}
          disabled={!parsed}
          style={({ pressed }) => [styles.add, !parsed && styles.addDisabled, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel="Add this expense">
          <Text style={styles.addText}>Add</Text>
        </Pressable>
      </View>
      {parsed && category ? (
        <Text style={styles.preview} accessibilityLiveRegion="polite">
          {formatMoney(parsed.amount, currency)} · {category.emoji} {category.label} · {day} · “{parsed.description}”
          {!parsed.categorySure ? '  (tap the entry later to change the category)' : ''}
        </Text>
      ) : text.trim() && tried ? (
        <Text style={styles.error}>
          {soundsLikeIncome(text) ? 'That sounds like income. Add it on the Income tab.' : 'Add an amount, e.g. “coffee 120”.'}
        </Text>
      ) : (
        <Pressable onPress={onImport} hitSlop={6} accessibilityRole="button">
          <Text style={styles.importLink}>Have many? Paste a list or import a CSV ›</Text>
        </Pressable>
      )}
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  card: {
    gap: 8,
    padding: 12,
    borderRadius: 20,
    backgroundColor: c.paper(0.62),
    borderWidth: 1,
    borderColor: c.paper(0.9),
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  icon: { fontSize: 18 },
  input: { flex: 1, height: 42, color: c.text, fontSize: 15 },
  add: { height: 36, paddingHorizontal: 16, borderRadius: 18, backgroundColor: c.ink, justifyContent: 'center' },
  addDisabled: { opacity: 0.3 },
  addText: { color: c.onInk, fontSize: 14, fontWeight: '700' },
  preview: { color: c.text, fontSize: 13, lineHeight: 18, paddingHorizontal: 4 },
  error: { color: c.error, fontSize: 13, paddingHorizontal: 4 },
  importLink: { color: c.muted, fontSize: 13, fontWeight: '600', paddingHorizontal: 4 },
  pressed: { opacity: 0.75 },
}));
