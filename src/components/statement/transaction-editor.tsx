import { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AuthField, PrimaryButton } from '@/components/auth/auth-ui';
import { Chips, MoneyField, Question } from '@/components/setup/setup-ui';
import { INCOME_SOURCES, parseAmount, type Transaction, type TransactionCategory } from '@/features/finance/profile';
import { EXPENSE_TRANSACTION_CATEGORIES } from '@/features/finance/transactions';
import { makeStyles } from '@/theme/theme';

const DIRECTIONS = [
  { id: 'income', label: 'Money in' },
  { id: 'expense', label: 'Money out' },
] as const;

/** Bottom sheet to correct one extracted transaction. */
export function TransactionEditor({
  transaction,
  currencySymbol,
  onSave,
  onClose,
}: {
  transaction: Transaction | null;
  currencySymbol: string;
  onSave: (t: Transaction) => void;
  onClose: () => void;
}) {
  return (
    <Modal visible={!!transaction} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      {transaction && (
        <EditorBody key={transaction.id} transaction={transaction} currencySymbol={currencySymbol} onSave={onSave} onClose={onClose} />
      )}
    </Modal>
  );
}

function EditorBody({
  transaction,
  currencySymbol,
  onSave,
  onClose,
}: {
  transaction: Transaction;
  currencySymbol: string;
  onSave: (t: Transaction) => void;
  onClose: () => void;
}) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState(transaction);
  const [amount, setAmount] = useState(String(transaction.amount));

  const categories = draft.type === 'income' ? INCOME_SOURCES : EXPENSE_TRANSACTION_CATEGORIES;
  const setType = (type: Transaction['type']) =>
    setDraft((d) => ({ ...d, type, category: 'other' as TransactionCategory }));

  return (
    <View style={styles.sheet}>
      <View style={styles.header}>
        <Text style={styles.title}>Edit transaction</Text>
        <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button">
          <Text style={styles.cancel}>Cancel</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <Text style={styles.date}>{draft.date}</Text>
        <AuthField
          label="Description"
          value={draft.description}
          onChangeText={(description) => setDraft((d) => ({ ...d, description }))}
        />
        <Question label="Amount">
          <MoneyField value={amount} onChange={setAmount} currency={currencySymbol} />
        </Question>
        <Question label="Direction">
          <Chips options={DIRECTIONS} value={draft.type} onSelect={setType} />
        </Question>
        <Question label={draft.type === 'income' ? 'Income source' : 'Category'}>
          <Chips
            options={categories}
            value={draft.category as string}
            onSelect={(category) => setDraft((d) => ({ ...d, category: category as TransactionCategory }))}
          />
        </Question>
        <Question label="Include in my summary?" hint="Leave out transfers between your own accounts or one-off items.">
          <Chips
            options={[
              { id: 'yes', label: 'Include' },
              { id: 'no', label: 'Leave out' },
            ]}
            value={draft.excluded ? 'no' : 'yes'}
            onSelect={(v) => setDraft((d) => ({ ...d, excluded: v === 'no' }))}
          />
        </Question>
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        <PrimaryButton
          label="Save changes"
          disabled={parseAmount(amount) <= 0 || !draft.description.trim()}
          onPress={() => onSave({ ...draft, amount: parseAmount(amount), description: draft.description.trim() })}
        />
      </View>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  sheet: { flex: 1, backgroundColor: c.bg },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 8,
  },
  title: { color: c.text, fontSize: 20, fontWeight: '700' },
  cancel: { color: c.text, fontSize: 16, fontWeight: '600' },
  body: { padding: 20, gap: 20 },
  date: { color: c.muted, fontSize: 14 },
  footer: { paddingHorizontal: 20, paddingTop: 12 },
}));
