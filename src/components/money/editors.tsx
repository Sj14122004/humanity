import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useState, type ReactNode } from 'react';
import { Alert, Modal, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AuthField, PrimaryButton } from '@/components/auth/auth-ui';
import { Chips, MoneyField, Question, currencySymbol } from '@/components/setup/setup-ui';
import { formatDay, fromIsoDate, toIsoDate, todayIso } from '@/features/finance/ledger';
import {
  EXPENSE_CATEGORIES,
  INCOME_FREQUENCIES,
  INCOME_SOURCES,
  formatMoney,
  monthlyAmount,
  newId,
  parseAmount,
  type Currency,
  type ExpenseEntry,
  type IncomeStream,
  type SavingsGoal,
} from '@/features/finance/profile';
import { makeStyles, useTheme } from '@/theme/theme';

// ---- Shared sheet ----------------------------------------------------------

/** A page sheet with a title, Cancel, scrolling body, Save and optional Delete. */
function Sheet({
  visible,
  title,
  onClose,
  children,
  saveLabel = 'Save',
  canSave,
  onSave,
  onDelete,
  deleteLabel = 'Delete',
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  saveLabel?: string;
  canSave: boolean;
  onSave: () => void;
  onDelete?: () => void;
  deleteLabel?: string;
}) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const confirmDelete = () =>
    Alert.alert(`${deleteLabel}?`, 'You can undo this for a few seconds afterwards.', [
      { text: 'Cancel', style: 'cancel' },
      { text: deleteLabel, style: 'destructive', onPress: onDelete },
    ]);
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={styles.sheet}>
        <View style={styles.header}>
          <Text style={styles.title}>{title}</Text>
          <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button">
            <Text style={styles.cancel}>Cancel</Text>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
        <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
          <PrimaryButton label={saveLabel} onPress={onSave} disabled={!canSave} />
          {onDelete && (
            <Pressable onPress={confirmDelete} style={styles.delete} accessibilityRole="button">
              <Text style={styles.deleteText}>{deleteLabel}</Text>
            </Pressable>
          )}
        </View>
      </View>
    </Modal>
  );
}

/** Date input: the native compact picker on iOS, a dialog on Android. */
export function DateField({ value, onChange }: { value: string; onChange: (iso: string) => void }) {
  const styles = useStyles();
  const { scheme } = useTheme();
  const date = fromIsoDate(value);
  if (Platform.OS === 'ios') {
    return (
      <DateTimePicker
        value={date}
        mode="date"
        display="compact"
        themeVariant={scheme}
        maximumDate={new Date(2100, 0, 1)}
        onChange={(_, d) => d && onChange(toIsoDate(d))}
        style={styles.iosDate}
      />
    );
  }
  return (
    <Pressable
      style={styles.dateButton}
      accessibilityRole="button"
      onPress={() =>
        DateTimePickerAndroid.open({ value: date, mode: 'date', onChange: (_, d) => d && onChange(toIsoDate(d)) })
      }>
      <Text style={styles.dateText}>{formatDay(value)}</Text>
    </Pressable>
  );
}

// ---- Income ------------------------------------------------------------------

export function IncomeEditor({
  income,
  currency,
  onSave,
  onDelete,
  onClose,
}: {
  /** null = closed; a stream with an empty id = new. */
  income: IncomeStream | null;
  currency: Currency;
  onSave: (stream: IncomeStream) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}) {
  return (
    <>{income && <IncomeForm key={income.id || 'new'} {...{ income, currency, onSave, onDelete, onClose }} />}</>
  );
}

function IncomeForm({
  income,
  currency,
  onSave,
  onDelete,
  onClose,
}: {
  income: IncomeStream;
  currency: Currency;
  onSave: (stream: IncomeStream) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}) {
  const styles = useStyles();
  const [draft, setDraft] = useState(income);
  const isNew = !income.id;
  const monthly = monthlyAmount(draft);
  return (
    <Sheet
      visible
      title={isNew ? 'Add income' : 'Edit income'}
      onClose={onClose}
      canSave={parseAmount(draft.amount) > 0}
      onSave={() =>
        onSave({
          ...draft,
          id: draft.id || newId(),
          name: draft.name.trim() || INCOME_SOURCES.find((s) => s.id === draft.source)!.label,
        })
      }
      onDelete={isNew ? undefined : () => onDelete(income.id)}
      deleteLabel="Remove income">
      <Question label="Amount per payment">
        <MoneyField
          value={draft.amount}
          onChange={(amount) => setDraft((d) => ({ ...d, amount }))}
          currency={currencySymbol(currency)}
        />
      </Question>
      <Question label="How often?">
        <Chips
          options={INCOME_FREQUENCIES}
          value={draft.frequency}
          onSelect={(frequency) => setDraft((d) => ({ ...d, frequency }))}
        />
      </Question>
      {monthly > 0 && draft.frequency !== 'monthly' && (
        <Text style={styles.note}>That’s about {formatMoney(monthly, currency)} a month.</Text>
      )}
      <Question label="Source">
        <Chips options={INCOME_SOURCES} value={draft.source} onSelect={(source) => setDraft((d) => ({ ...d, source }))} />
      </Question>
      <AuthField
        label="Name (optional)"
        value={draft.name}
        onChangeText={(name) => setDraft((d) => ({ ...d, name }))}
        placeholder="e.g. Acme Ltd salary"
      />
    </Sheet>
  );
}

export const newIncome = (): IncomeStream => ({
  id: '',
  name: '',
  amount: '',
  source: 'salary',
  frequency: 'monthly',
});

// ---- Expense -----------------------------------------------------------------

export function ExpenseEditor({
  expense,
  currency,
  onSave,
  onDelete,
  onClose,
}: {
  expense: ExpenseEntry | null;
  currency: Currency;
  onSave: (entry: ExpenseEntry) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}) {
  return (
    <>{expense && <ExpenseForm key={expense.id || 'new'} {...{ expense, currency, onSave, onDelete, onClose }} />}</>
  );
}

function ExpenseForm({
  expense,
  currency,
  onSave,
  onDelete,
  onClose,
}: {
  expense: ExpenseEntry;
  currency: Currency;
  onSave: (entry: ExpenseEntry) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(expense);
  const isNew = !expense.id;
  return (
    <Sheet
      visible
      title={isNew ? 'Add expense' : 'Edit expense'}
      onClose={onClose}
      canSave={parseAmount(draft.amount) > 0}
      onSave={() =>
        onSave({
          ...draft,
          id: draft.id || newId(),
          description: draft.description.trim() || EXPENSE_CATEGORIES.find((c) => c.id === draft.category)!.label,
        })
      }
      onDelete={isNew ? undefined : () => onDelete(expense.id)}
      deleteLabel="Remove expense">
      <Question label="Amount">
        <MoneyField
          value={draft.amount}
          onChange={(amount) => setDraft((d) => ({ ...d, amount }))}
          currency={currencySymbol(currency)}
        />
      </Question>
      <Question label="Category">
        <Chips
          options={EXPENSE_CATEGORIES}
          value={draft.category}
          onSelect={(category) => setDraft((d) => ({ ...d, category }))}
        />
      </Question>
      <Question label="Date">
        <DateField value={draft.date} onChange={(date) => setDraft((d) => ({ ...d, date }))} />
      </Question>
      <AuthField
        label="Description"
        value={draft.description}
        onChangeText={(description) => setDraft((d) => ({ ...d, description }))}
        placeholder="e.g. Weekly shop at Tesco"
      />
    </Sheet>
  );
}

export const newExpense = (): ExpenseEntry => ({
  id: '',
  amount: '',
  category: 'groceries',
  date: todayIso(),
  description: '',
});

// ---- Savings goal ------------------------------------------------------------

const GOAL_EMOJIS = ['🛟', '🏡', '🚗', '✈️', '🎓', '💍', '💻', '🎁', '🌱', '💰'];

export function GoalEditor({
  goal,
  currency,
  onSave,
  onDelete,
  onClose,
}: {
  goal: SavingsGoal | null;
  currency: Currency;
  onSave: (goal: SavingsGoal) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}) {
  return <>{goal && <GoalForm key={goal.id || 'new'} {...{ goal, currency, onSave, onDelete, onClose }} />}</>;
}

function GoalForm({
  goal,
  currency,
  onSave,
  onDelete,
  onClose,
}: {
  goal: SavingsGoal;
  currency: Currency;
  onSave: (goal: SavingsGoal) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}) {
  const styles = useStyles();
  const [draft, setDraft] = useState(goal);
  const isNew = !goal.id;
  const symbol = currencySymbol(currency);
  return (
    <Sheet
      visible
      title={isNew ? 'New savings goal' : 'Edit goal'}
      onClose={onClose}
      canSave={!!draft.name.trim() && parseAmount(draft.target) > 0}
      onSave={() => onSave({ ...draft, id: draft.id || newId(), name: draft.name.trim() })}
      onDelete={isNew ? undefined : () => onDelete(goal.id)}
      deleteLabel="Delete goal">
      <AuthField
        label="What are you saving for?"
        value={draft.name}
        onChangeText={(name) => setDraft((d) => ({ ...d, name }))}
        placeholder="e.g. Holiday, New laptop"
      />
      <Question label="Icon">
        <View style={styles.emojis}>
          {GOAL_EMOJIS.map((e) => (
            <Pressable
              key={e}
              onPress={() => setDraft((d) => ({ ...d, emoji: e }))}
              style={[styles.emoji, draft.emoji === e && styles.emojiSelected]}
              accessibilityRole="radio"
              accessibilityState={{ checked: draft.emoji === e }}>
              <Text style={styles.emojiText}>{e}</Text>
            </Pressable>
          ))}
        </View>
      </Question>
      <Question label="Target amount">
        <MoneyField value={draft.target} onChange={(target) => setDraft((d) => ({ ...d, target }))} currency={symbol} />
      </Question>
      <Question label="Already saved">
        <MoneyField value={draft.saved} onChange={(saved) => setDraft((d) => ({ ...d, saved }))} currency={symbol} />
      </Question>
      <Question label="Target date (optional)">
        {draft.targetDate ? (
          <View style={styles.dateRow}>
            <DateField value={draft.targetDate} onChange={(targetDate) => setDraft((d) => ({ ...d, targetDate }))} />
            <Pressable onPress={() => setDraft((d) => ({ ...d, targetDate: null }))} hitSlop={8}>
              <Text style={styles.link}>Remove date</Text>
            </Pressable>
          </View>
        ) : (
          <Pressable
            onPress={() => {
              const d = new Date();
              d.setFullYear(d.getFullYear() + 1);
              setDraft((g) => ({ ...g, targetDate: toIsoDate(d) }));
            }}
            hitSlop={8}>
            <Text style={styles.link}>+ Add a target date</Text>
          </Pressable>
        )}
      </Question>
    </Sheet>
  );
}

export const newGoal = (): SavingsGoal => ({
  id: '',
  name: '',
  emoji: '💰',
  target: '',
  saved: '0',
  targetDate: null,
});

/** Quick "add money to this goal" sheet. Negative not allowed; use Edit to correct. */
export function AddToGoalSheet({
  goal,
  currency,
  onAdd,
  onClose,
}: {
  goal: SavingsGoal | null;
  currency: Currency;
  onAdd: (goal: SavingsGoal, amount: number) => void;
  onClose: () => void;
}) {
  const styles = useStyles();
  const [amount, setAmount] = useState('');
  if (!goal) return null;
  return (
    <Sheet
      visible
      title={`Add to ${goal.name}`}
      onClose={() => {
        setAmount('');
        onClose();
      }}
      saveLabel="Add money"
      canSave={parseAmount(amount) > 0}
      onSave={() => {
        onAdd(goal, parseAmount(amount));
        setAmount('');
      }}>
      <Text style={styles.note}>
        {formatMoney(parseAmount(goal.saved), currency)} saved of {formatMoney(parseAmount(goal.target), currency)}
      </Text>
      <MoneyField value={amount} onChange={setAmount} currency={currencySymbol(currency)} />
    </Sheet>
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
  footer: { paddingHorizontal: 20, paddingTop: 12, gap: 6 },
  delete: { alignItems: 'center', paddingVertical: 12 },
  deleteText: { color: c.error, fontSize: 16, fontWeight: '600' },
  note: { color: c.muted, fontSize: 14, lineHeight: 20 },
  iosDate: { alignSelf: 'flex-start' },
  dateButton: {
    alignSelf: 'flex-start',
    paddingHorizontal: 16,
    height: 48,
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: c.glass,
    borderWidth: 1,
    borderColor: c.glassBorder,
  },
  dateText: { color: c.text, fontSize: 16, fontWeight: '600' },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  link: { color: c.text, fontSize: 15, fontWeight: '600' },
  emojis: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  emoji: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.glass,
    borderWidth: 1,
    borderColor: c.glassBorder,
  },
  emojiSelected: { borderColor: c.ink, borderWidth: 2 },
  emojiText: { fontSize: 22 },
}));
