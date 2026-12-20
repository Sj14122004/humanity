import * as Haptics from 'expo-haptics';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  AddToGoalSheet,
  ExpenseEditor,
  GoalEditor,
  IncomeEditor,
  newExpense,
  newGoal,
  newIncome,
} from '@/components/money/editors';
import { BulkImportSheet } from '@/components/money/bulk-import';
import { QuickAdd } from '@/components/money/quick-add';
import { NemoMoment } from '@/components/nemo/nemo-fx';
import { Chips, GlassCard, MoneyField, SecondaryButton, currencySymbol } from '@/components/setup/setup-ui';
import { SkyBackground } from '@/components/sky-background';
import { TransactionEditor } from '@/components/statement/transaction-editor';
import { UndoToast, type UndoItem } from '@/components/ui/undo-toast';
import { BottomTabInset } from '@/constants/theme';
import { useSignedIn } from '@/features/auth/auth-provider';
import { CATEGORY_COLORS, STATUS } from '@/features/finance/insights';
import {
  PERIODS,
  budgetForMonth,
  formatDay,
  formatMonth,
  inPeriod,
  ledger,
  monthKey,
  monthsWithData,
  sum,
  todayIso,
  totalsByCategory,
  type LedgerCategory,
  type LedgerEntry,
  type Period,
} from '@/features/finance/ledger';
import {
  EXPENSE_CATEGORIES,
  INCOME_FREQUENCIES,
  INCOME_SOURCES,
  formatMoney,
  monthlyAmount,
  parseAmount,
  summarize,
  type ExpenseEntry,
  type FinancialProfile,
  type IncomeStream,
  type SavingsGoal,
  type Transaction,
} from '@/features/finance/profile';
import { parseExpenseText, toEntry, type ParsedExpense } from '@/features/finance/quick-entry';
import { categoryLabel } from '@/features/finance/transactions';
import { makeStyles, useTheme, type Palette } from '@/theme/theme';

const TABS = [
  { id: 'expenses', label: 'Expenses' },
  { id: 'income', label: 'Income' },
  { id: 'budget', label: 'Budget' },
  { id: 'goals', label: 'Goals' },
] as const;
type Tab = (typeof TABS)[number]['id'];

const colorFor = (t: Palette, cat: LedgerCategory) => t.chart(cat === 'debt' ? '#4b5563' : CATEGORY_COLORS[cat]);

/** Manage income, expenses, budgets and savings goals. */
export default function MoneyScreen() {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { profile, updateProfile } = useSignedIn();
  // Notifications and links can open a section with ?tab=budget, ?tab=goals, …
  // and Nemo can hand over an expense to add with ?add=<what the user wrote>.
  const { tab: requested, add } = useLocalSearchParams<{ tab?: string; add?: string }>();
  const asTab = (t?: string): Tab | null => (TABS.some((x) => x.id === t) ? (t as Tab) : null);
  const [tab, setTab] = useState<Tab>(asTab(requested) ?? 'expenses');
  const [lastRequested, setLastRequested] = useState(requested);
  if (requested !== lastRequested) {
    setLastRequested(requested);
    const next = asTab(requested);
    if (next) setTab(next);
  }

  // Open editors (null = closed).
  const [income, setIncome] = useState<IncomeStream | null>(null);
  const [expense, setExpense] = useState<ExpenseEntry | null>(null);
  const [transaction, setTransaction] = useState<Transaction | null>(null);
  const [goal, setGoal] = useState<SavingsGoal | null>(null);
  const [addingTo, setAddingTo] = useState<SavingsGoal | null>(null);
  // Nemo's encouragement when a goal passes halfway or is reached.
  const [cheer, setCheer] = useState<{ goal: SavingsGoal; reached: boolean } | null>(null);

  const update = (fn: (p: FinancialProfile) => FinancialProfile) => updateProfile(fn);

  // Every change here can be undone for a few seconds: keep what the lists
  // looked like before, and put them back on Undo.
  const [undo, setUndo] = useState<UndoItem | null>(null);
  const undoCount = useRef(0);
  const change = (message: string, fn: (p: FinancialProfile) => FinancialProfile) => {
    const before = {
      incomes: profile.incomes,
      expenseLog: profile.expenseLog,
      savingsGoals: profile.savingsGoals,
      statement: profile.statement,
    };
    update(fn);
    undoCount.current += 1;
    setUndo({ id: undoCount.current, message, undo: () => update((p) => ({ ...p, ...before })) });
  };
  const hideUndo = useCallback(() => setUndo(null), []);
  const money = (n: number) => formatMoney(n, profile.currency);

  // An expense handed over by Nemo: open it in the editor to confirm.
  const [lastAdd, setLastAdd] = useState<string | undefined>(undefined);
  if (add && add !== lastAdd) {
    setLastAdd(add);
    const parsed = parseExpenseText(add, todayIso(), profile.currency !== 'USD');
    if (parsed) {
      setTab('expenses');
      setExpense({ ...toEntry(parsed), id: '' });
    }
  }
  const [importing, setImporting] = useState(false);

  const quickAdd = (parsed: ParsedExpense) => {
    const entry = toEntry(parsed);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    change(`Added ${money(parsed.amount)} · ${categoryLabel(parsed.category).label}`, (p) => ({
      ...p,
      expenseLog: [...p.expenseLog, entry],
    }));
  };
  const upsert = <T extends { id: string }>(list: T[], item: T) =>
    list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item];

  const addLabel = { expenses: 'Add expense', income: 'Add income', budget: null, goals: 'New goal' }[tab];
  const onAdd = () => {
    if (tab === 'expenses') setExpense(newExpense());
    if (tab === 'income') setIncome(newIncome());
    if (tab === 'goals') setGoal(newGoal());
  };

  return (
    <View style={styles.root}>
      <SkyBackground />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + 8, paddingBottom: insets.bottom + BottomTabInset + 24 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={styles.title}>Money</Text>
          {addLabel && (
            <Pressable onPress={onAdd} style={styles.addButton} accessibilityRole="button">
              <Text style={styles.addText}>+ {addLabel}</Text>
            </Pressable>
          )}
        </View>
        <Segmented value={tab} onChange={setTab} />

        {tab === 'expenses' && (
          <ExpensesView
            profile={profile}
            onOpen={(entry) => {
              if (entry.source === 'manual') setExpense(profile.expenseLog.find((e) => e.id === entry.id) ?? null);
              else setTransaction(profile.statement?.transactions.find((t) => t.id === entry.id) ?? null);
            }}
            onAdd={() => setExpense(newExpense())}
            onQuickAdd={quickAdd}
            onImport={() => setImporting(true)}
          />
        )}
        {tab === 'income' && <IncomeView profile={profile} onOpen={setIncome} onAdd={() => setIncome(newIncome())} />}
        {tab === 'budget' && <BudgetView profile={profile} update={update} />}
        {tab === 'goals' && (
          <GoalsView profile={profile} onEdit={setGoal} onAddMoney={setAddingTo} onAdd={() => setGoal(newGoal())} />
        )}
      </ScrollView>

      <IncomeEditor
        income={income}
        currency={profile.currency}
        onClose={() => setIncome(null)}
        onSave={(s) => {
          const isNew = !profile.incomes.some((x) => x.id === s.id);
          change(isNew ? `Added ${s.name}` : `Updated ${s.name}`, (p) => ({ ...p, incomes: upsert(p.incomes, s) }));
          setIncome(null);
        }}
        onDelete={(id) => {
          change('Income removed', (p) => ({ ...p, incomes: p.incomes.filter((x) => x.id !== id) }));
          setIncome(null);
        }}
      />
      <ExpenseEditor
        expense={expense}
        currency={profile.currency}
        onClose={() => setExpense(null)}
        onSave={(e) => {
          const isNew = !profile.expenseLog.some((x) => x.id === e.id);
          change(isNew ? `Added ${money(parseAmount(e.amount))} · ${categoryLabel(e.category).label}` : 'Expense updated', (p) => ({
            ...p,
            expenseLog: upsert(p.expenseLog, e),
          }));
          setExpense(null);
        }}
        onDelete={(id) => {
          change('Expense removed', (p) => ({ ...p, expenseLog: p.expenseLog.filter((x) => x.id !== id) }));
          setExpense(null);
        }}
      />
      <TransactionEditor
        transaction={transaction}
        currencySymbol={currencySymbol(profile.currency)}
        onClose={() => setTransaction(null)}
        onSave={(t) => {
          change('Transaction updated', (p) =>
            p.statement
              ? { ...p, statement: { ...p.statement, transactions: p.statement.transactions.map((x) => (x.id === t.id ? t : x)) } }
              : p,
          );
          setTransaction(null);
        }}
      />
      <GoalEditor
        goal={goal}
        currency={profile.currency}
        onClose={() => setGoal(null)}
        onSave={(g) => {
          const isNew = !profile.savingsGoals.some((x) => x.id === g.id);
          change(isNew ? `Goal “${g.name}” created` : `Goal “${g.name}” updated`, (p) => ({ ...p, savingsGoals: upsert(p.savingsGoals, g) }));
          setGoal(null);
        }}
        onDelete={(id) => {
          change('Goal deleted', (p) => ({ ...p, savingsGoals: p.savingsGoals.filter((x) => x.id !== id) }));
          setGoal(null);
        }}
      />
      <AddToGoalSheet
        goal={addingTo}
        currency={profile.currency}
        onClose={() => setAddingTo(null)}
        onAdd={(g, amount) => {
          const target = parseAmount(g.target);
          const before = parseAmount(g.saved);
          const after = Math.round((before + amount) * 100) / 100;
          const milestone =
            target > 0 && before < target && after >= target
              ? { goal: { ...g, saved: String(after) }, reached: true }
              : target > 0 && before < target / 2 && after >= target / 2
                ? { goal: { ...g, saved: String(after) }, reached: false }
                : null;
          // Wait for the sheet to close; iOS shows one modal at a time.
          if (milestone) {
            setTimeout(() => {
              setCheer(milestone);
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            }, 450);
          }
          change(`Added ${money(amount)} to ${g.name}`, (p) => ({
            ...p,
            savingsGoals: p.savingsGoals.map((x) =>
              x.id === g.id ? { ...x, saved: String(Math.round((parseAmount(x.saved) + amount) * 100) / 100) } : x,
            ),
          }));
          setAddingTo(null);
        }}
      />
      <BulkImportSheet
        visible={importing}
        currency={profile.currency}
        onClose={() => setImporting(false)}
        onImport={(rows) => {
          const entries = rows.map(toEntry);
          const total = rows.reduce((t, r) => t + r.amount, 0);
          change(`Imported ${entries.length} expense${entries.length === 1 ? '' : 's'} · ${money(total)}`, (p) => ({
            ...p,
            expenseLog: [...p.expenseLog, ...entries],
          }));
          setImporting(false);
          setTab('expenses');
        }}
      />
      <UndoToast item={undo} onDone={hideUndo} bottom={insets.bottom + BottomTabInset + 12} />
      <NemoMoment
        visible={!!cheer}
        mood={cheer?.reached ? 'excited' : 'happy'}
        confetti={!!cheer?.reached}
        title={cheer?.reached ? `Goal reached! ${cheer.goal.emoji}` : `Halfway there! ${cheer?.goal.emoji ?? ''}`}
        message={
          cheer
            ? cheer.reached
              ? `You saved ${formatMoney(parseAmount(cheer.goal.saved), profile.currency)} for ${cheer.goal.name}. You set a target and you hit it. Well done!`
              : `${formatMoney(parseAmount(cheer.goal.saved), profile.currency)} of ${formatMoney(parseAmount(cheer.goal.target), profile.currency)} saved for ${cheer.goal.name}. Keep it going!`
            : ''
        }
        button={cheer?.reached ? 'Celebrate 🎉' : 'Keep going'}
        onClose={() => setCheer(null)}
      />
    </View>
  );
}

function Segmented({ value, onChange }: { value: Tab; onChange: (t: Tab) => void }) {
  const styles = useStyles();
  return (
    <View style={styles.segmented} accessibilityRole="tablist">
      {TABS.map((t) => (
        <Pressable
          key={t.id}
          onPress={() => onChange(t.id)}
          style={[styles.segment, value === t.id && styles.segmentActive]}
          accessibilityRole="tab"
          accessibilityState={{ selected: value === t.id }}>
          <Text style={[styles.segmentText, value === t.id && styles.segmentTextActive]}>{t.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

// ---- Expenses ----------------------------------------------------------------

/** Matches a search against the description, category, amount and date. */
function matches(e: LedgerEntry, query: string) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const amount = q.replace(/[^\d.]/g, '');
  return (
    e.description.toLowerCase().includes(q) ||
    categoryLabel(e.category).label.toLowerCase().includes(q) ||
    (amount.length > 0 && /^[\d.,\s₹$€£¥]+$/.test(q) && String(Math.round(e.amount)).startsWith(amount.split('.')[0])) ||
    formatDay(e.date).toLowerCase().includes(q)
  );
}

function ExpensesView({
  profile,
  onOpen,
  onAdd,
  onQuickAdd,
  onImport,
}: {
  profile: FinancialProfile;
  onOpen: (entry: LedgerEntry) => void;
  onAdd: () => void;
  onQuickAdd: (parsed: ParsedExpense) => void;
  onImport: () => void;
}) {
  const styles = useStyles();
  const theme = useTheme().c;
  const [period, setPeriod] = useState<Period>('this-month');
  const [category, setCategory] = useState<LedgerCategory | null>(null);
  const [query, setQuery] = useState('');
  const money = (n: number) => formatMoney(n, profile.currency);
  const searching = query.trim().length > 0;

  // Searching looks through everything ever recorded, not just the period.
  const all = searching ? ledger(profile).filter((e) => matches(e, query)) : inPeriod(ledger(profile), period);
  const totals = totalsByCategory(all);
  const total = sum(all);
  const shown = category ? all.filter((e) => e.category === category) : all;
  const estimate = summarize(profile).monthlyExpenses;

  // Group the list by day.
  const days = new Map<string, LedgerEntry[]>();
  for (const e of shown) days.set(e.date, [...(days.get(e.date) ?? []), e]);

  return (
    <>
      <QuickAdd currency={profile.currency} onAdd={onQuickAdd} onImport={onImport} />

      <View style={styles.search}>
        <Text style={styles.searchIcon}>🔍</Text>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search transactions, categories or amounts"
          placeholderTextColor={theme.placeholder}
          keyboardAppearance={theme.scheme}
          returnKeyType="search"
          autoCorrect={false}
          style={styles.searchInput}
          accessibilityLabel="Search transactions"
        />
        {searching && (
          <Pressable onPress={() => setQuery('')} hitSlop={10} accessibilityRole="button" accessibilityLabel="Clear search">
            <Text style={styles.clear}>✕</Text>
          </Pressable>
        )}
      </View>

      {!searching && <Chips options={PERIODS} value={period} onSelect={setPeriod} />}

      <GlassCard>
        <Text style={styles.label}>
          {searching
            ? `${all.length} result${all.length === 1 ? '' : 's'} for “${query.trim()}” · all time`
            : `Spent · ${PERIODS.find((p) => p.id === period)!.label.toLowerCase()}`}
        </Text>
        <Text style={styles.big}>{money(total)}</Text>
        {!searching && (period === 'this-month' || period === 'last-month') && estimate > 0 && (
          <Text style={styles.muted}>Your usual monthly spending estimate is {money(estimate)}.</Text>
        )}
        {totals.length > 0 && (
          <>
            <View style={styles.segBar}>
              {totals.map((c) => (
                <View key={c.id} style={{ flex: c.total, backgroundColor: colorFor(theme, c.id) }} />
              ))}
            </View>
            {totals.map((c) => {
              const info = categoryLabel(c.id);
              const active = category === c.id;
              return (
                <Pressable
                  key={c.id}
                  onPress={() => setCategory(active ? null : c.id)}
                  style={[styles.catRow, active && styles.catRowActive]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityHint="Show only this category">
                  <View style={[styles.swatch, { backgroundColor: colorFor(theme, c.id) }]} />
                  <Text style={styles.catLabel}>{info.label}</Text>
                  <Text style={styles.catShare}>{Math.round((c.total / total) * 100)}%</Text>
                  <Text style={styles.catValue}>{money(c.total)}</Text>
                </Pressable>
              );
            })}
            <Text style={styles.hint}>
              {category ? 'Tap the category again to show all.' : 'Tap a category to filter the list.'}
            </Text>
          </>
        )}
      </GlassCard>

      {shown.length === 0 ? (
        <GlassCard>
          <Text style={styles.muted}>{searching ? 'Nothing matches your search.' : 'No expenses in this period yet.'}</Text>
          {!searching && <SecondaryButton label="Add an expense" onPress={onAdd} />}
        </GlassCard>
      ) : (
        [...days.entries()].map(([day, entries]) => (
          <View key={day} style={styles.dayGroup}>
            <Text style={styles.dayLabel}>{formatDay(day)}</Text>
            <GlassCard style={styles.list}>
              {entries.map((e, i) => {
                const info = categoryLabel(e.category);
                return (
                  <Pressable
                    key={`${e.source}-${e.id}`}
                    onPress={() => onOpen(e)}
                    style={({ pressed }) => [styles.row, i > 0 && styles.divider, pressed && styles.pressed]}
                    accessibilityRole="button"
                    accessibilityHint="Edit this expense">
                    <Text style={styles.rowEmoji}>{info.emoji}</Text>
                    <View style={styles.flex}>
                      <Text style={styles.rowTitle} numberOfLines={1}>
                        {e.description}
                      </Text>
                      <Text style={styles.rowMeta}>
                        {info.label} · {e.source === 'statement' ? 'From statement' : 'Added by you'}
                      </Text>
                    </View>
                    <Text style={styles.amount}>−{money(e.amount)}</Text>
                  </Pressable>
                );
              })}
            </GlassCard>
          </View>
        ))
      )}
    </>
  );
}

// ---- Income ------------------------------------------------------------------

function IncomeView({
  profile,
  onOpen,
  onAdd,
}: {
  profile: FinancialProfile;
  onOpen: (s: IncomeStream) => void;
  onAdd: () => void;
}) {
  const { c } = useTheme();
  const styles = useStyles();
  const money = (n: number) => formatMoney(n, profile.currency);
  const total = summarize(profile).monthlyIncome;
  return (
    <>
      <GlassCard>
        <Text style={styles.label}>Total income per month</Text>
        <Text style={styles.big}>{money(total)}</Text>
        <Text style={styles.muted}>Added up from your income sources below. Your dashboard and budget use this figure.</Text>
      </GlassCard>
      {profile.incomes.length === 0 ? (
        <GlassCard>
          <Text style={styles.muted}>No income sources yet. Add your salary or any other money coming in.</Text>
          <SecondaryButton label="Add income" onPress={onAdd} />
        </GlassCard>
      ) : (
        <GlassCard style={styles.list}>
          {profile.incomes.map((s, i) => {
            const source = INCOME_SOURCES.find((x) => x.id === s.source)!;
            const freq = INCOME_FREQUENCIES.find((x) => x.id === s.frequency)!;
            return (
              <Pressable
                key={s.id}
                onPress={() => onOpen(s)}
                style={({ pressed }) => [styles.row, i > 0 && styles.divider, pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityHint="Edit or remove this income">
                <Text style={styles.rowEmoji}>{source.emoji}</Text>
                <View style={styles.flex}>
                  <Text style={styles.rowTitle}>{s.name}</Text>
                  <Text style={styles.rowMeta}>
                    {money(parseAmount(s.amount))} · {freq.label}
                  </Text>
                </View>
                <View style={styles.right}>
                  <Text style={[styles.amount, { color: c.success }]}>{money(monthlyAmount(s))}</Text>
                  <Text style={styles.rowMeta}>per month</Text>
                </View>
              </Pressable>
            );
          })}
        </GlassCard>
      )}
    </>
  );
}

// ---- Budget ------------------------------------------------------------------

function BudgetView({
  profile,
  update,
}: {
  profile: FinancialProfile;
  update: (fn: (p: FinancialProfile) => FinancialProfile) => void;
}) {
  const styles = useStyles();
  const [editing, setEditing] = useState(false);
  const months = monthsWithData(ledger(profile));
  const [month, setMonth] = useState(monthKey(todayIso()));
  const money = (n: number) => formatMoney(n, profile.currency);
  const b = budgetForMonth(profile, month);
  const index = months.indexOf(month);
  const symbol = currencySymbol(profile.currency);
  const hasBudget = b.budget > 0;

  const useEstimates = () =>
    update((p) => ({ ...p, monthlyBudget: '', categoryBudgets: { ...p.expenses } }));

  if (editing) {
    return (
      <>
        <GlassCard>
          <Text style={styles.cardTitle}>Monthly budget</Text>
          <Text style={styles.muted}>
            Set an overall limit, budgets per category, or both. Leave the overall blank to use the total of your
            categories.
          </Text>
          <MoneyField
            value={profile.monthlyBudget}
            onChange={(monthlyBudget) => update((p) => ({ ...p, monthlyBudget }))}
            currency={symbol}
            placeholder={String(Math.round(b.categories.reduce((t, c) => t + c.budget, 0)) || 0)}
          />
          <SecondaryButton label="Fill categories from my monthly estimates" onPress={useEstimates} />
        </GlassCard>
        <GlassCard>
          <Text style={styles.cardTitle}>Category budgets</Text>
          {EXPENSE_CATEGORIES.map((c) => (
            <MoneyField
              key={c.id}
              label={c.label}
              emoji={c.emoji}
              currency={symbol}
              value={profile.categoryBudgets[c.id] ?? ''}
              onChange={(value) => update((p) => ({ ...p, categoryBudgets: { ...p.categoryBudgets, [c.id]: value } }))}
            />
          ))}
        </GlassCard>
        <Pressable onPress={() => setEditing(false)} style={styles.doneButton} accessibilityRole="button">
          <Text style={styles.doneText}>Done</Text>
        </Pressable>
      </>
    );
  }

  return (
    <>
      <View style={styles.monthRow}>
        <Pressable
          onPress={() => setMonth(months[index + 1])}
          disabled={index >= months.length - 1}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Previous month">
          <Text style={[styles.arrow, index >= months.length - 1 && styles.disabled]}>‹</Text>
        </Pressable>
        <Text style={styles.month}>{formatMonth(month)}</Text>
        <Pressable
          onPress={() => setMonth(months[index - 1])}
          disabled={index <= 0}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Next month">
          <Text style={[styles.arrow, index <= 0 && styles.disabled]}>›</Text>
        </Pressable>
      </View>

      <GlassCard>
        {hasBudget ? (
          <>
            <View style={styles.rowBetween}>
              <View>
                <Text style={styles.label}>{b.remaining >= 0 ? 'Left to spend' : 'Over budget by'}</Text>
                <Text style={[styles.big, b.remaining < 0 && { color: STATUS.critical }]}>
                  {money(Math.abs(b.remaining))}
                </Text>
              </View>
              <View style={styles.right}>
                <Text style={styles.label}>Spent</Text>
                <Text style={styles.cardTitle}>{money(b.spent)}</Text>
                <Text style={styles.rowMeta}>of {money(b.budget)}</Text>
              </View>
            </View>
            <Meter ratio={b.spent / b.budget} over={b.spent > b.budget} />
            {!b.budgetIsOverall && <Text style={styles.hint}>Budget is the total of your category budgets.</Text>}
          </>
        ) : (
          <>
            <Text style={styles.cardTitle}>No budget yet</Text>
            <Text style={styles.muted}>
              Spent {money(b.spent)} this month. Set a budget to see how much you have left.
            </Text>
          </>
        )}
        <SecondaryButton label={hasBudget ? 'Edit budgets' : 'Set a budget'} onPress={() => setEditing(true)} />
      </GlassCard>

      <GlassCard>
        <Text style={styles.cardTitle}>By category</Text>
        {b.categories.filter((c) => c.budget > 0 || c.spent > 0).length === 0 && (
          <Text style={styles.muted}>No spending or category budgets this month.</Text>
        )}
        {b.categories
          .filter((c) => c.budget > 0 || c.spent > 0)
          .map((c) => {
            const info = categoryLabel(c.id as LedgerCategory);
            const over = c.budget > 0 && c.spent > c.budget;
            return (
              <View key={c.id} style={styles.budgetRow}>
                <View style={styles.rowBetween}>
                  <Text style={styles.rowTitle}>
                    {info.emoji} {info.label}
                  </Text>
                  <Text style={[styles.budgetStatus, over && { color: STATUS.critical }]}>
                    {c.budget === 0
                      ? 'No budget'
                      : over
                        ? `⚠ Over by ${money(c.spent - c.budget)}`
                        : `${money(c.remaining)} left`}
                  </Text>
                </View>
                {c.budget > 0 && <Meter ratio={c.spent / c.budget} over={over} />}
                <Text style={styles.rowMeta}>
                  Spent {money(c.spent)}
                  {c.budget > 0 ? ` of ${money(c.budget)}` : ''}
                </Text>
              </View>
            );
          })}
        {b.debt > 0 && <Text style={styles.hint}>Also {money(b.debt)} in debt repayments this month.</Text>}
        <Text style={styles.hint}>Spending includes expenses you added and your bank statement.</Text>
      </GlassCard>
    </>
  );
}

function Meter({ ratio, over }: { ratio: number; over?: boolean }) {
  const styles = useStyles();
  return (
    <View style={[styles.track, over && styles.trackOver]}>
      <View
        style={[
          styles.fill,
          { width: `${Math.max(0, Math.min(ratio, 1)) * 100}%` },
          over && { backgroundColor: STATUS.critical },
        ]}
      />
    </View>
  );
}

// ---- Goals -------------------------------------------------------------------

function monthsUntil(iso: string) {
  const now = new Date();
  const [y, m] = iso.split('-').map(Number);
  return Math.max(0, (y - now.getFullYear()) * 12 + (m - 1 - now.getMonth()));
}

function GoalsView({
  profile,
  onEdit,
  onAddMoney,
  onAdd,
}: {
  profile: FinancialProfile;
  onEdit: (g: SavingsGoal) => void;
  onAddMoney: (g: SavingsGoal) => void;
  onAdd: () => void;
}) {
  const styles = useStyles();
  const money = (n: number) => formatMoney(n, profile.currency);
  const leftOver = summarize(profile).leftOver;
  const totalSaved = profile.savingsGoals.reduce((t, g) => t + parseAmount(g.saved), 0);

  return (
    <>
      <GlassCard>
        <Text style={styles.label}>Saved towards goals</Text>
        <Text style={styles.big}>{money(totalSaved)}</Text>
        <Text style={styles.muted}>
          {leftOver > 0
            ? `You have about ${money(leftOver)} left over each month to put towards these.`
            : 'Free up some money each month to start growing these.'}
        </Text>
      </GlassCard>
      {profile.savingsGoals.length === 0 && (
        <GlassCard>
          <Text style={styles.muted}>No savings goals yet.</Text>
          <SecondaryButton label="Create a goal" onPress={onAdd} />
        </GlassCard>
      )}
      {profile.savingsGoals.map((g) => {
        const target = parseAmount(g.target);
        const saved = parseAmount(g.saved);
        const ratio = target > 0 ? saved / target : 0;
        const done = saved >= target;
        const months = g.targetDate ? monthsUntil(g.targetDate) : null;
        const perMonth = months !== null && !done ? (target - saved) / Math.max(months, 1) : null;
        return (
          <GlassCard key={g.id}>
            <View style={styles.rowBetween}>
              <Text style={styles.cardTitle}>
                {g.emoji} {g.name}
              </Text>
              <Text style={styles.budgetStatus}>{done ? '✓ Reached' : `${Math.round(ratio * 100)}%`}</Text>
            </View>
            <Meter ratio={ratio} />
            <Text style={styles.rowMeta}>
              {money(saved)} of {money(target)}
              {!done ? ` · ${money(target - saved)} to go` : ''}
            </Text>
            {perMonth !== null && g.targetDate && (
              <Text style={styles.muted}>
                Save {money(perMonth)} a month to reach it by {formatDay(g.targetDate)}.
                {leftOver > 0 && perMonth > leftOver ? ' That’s more than you have left over each month.' : ''}
              </Text>
            )}
            {perMonth === null && !done && leftOver > 0 && (
              <Text style={styles.muted}>
                At {money(leftOver)} a month you’d get there in about {Math.ceil((target - saved) / leftOver)} months.
              </Text>
            )}
            <View style={styles.goalActions}>
              <Action label="+ Add money" onPress={() => onAddMoney(g)} primary />
              <Action label="Edit" onPress={() => onEdit(g)} />
            </View>
          </GlassCard>
        );
      })}
    </>
  );
}

function Action({ label, onPress, primary }: { label: string; onPress: () => void; primary?: boolean }): ReactNode {
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.action, primary && styles.actionPrimary, pressed && styles.pressed]}
      accessibilityRole="button">
      <Text style={[styles.actionText, primary && styles.actionTextPrimary]}>{label}</Text>
    </Pressable>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.bg },
  flex: { flex: 1 },
  content: { paddingHorizontal: 18, gap: 14 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { color: c.text, fontSize: 30, fontWeight: '700', letterSpacing: -0.5 },
  addButton: { backgroundColor: c.ink, paddingHorizontal: 14, height: 38, borderRadius: 19, justifyContent: 'center' },
  addText: { color: c.onInk, fontSize: 14, fontWeight: '600' },
  segmented: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 16,
    backgroundColor: c.paper(0.55),
    borderWidth: 1,
    borderColor: c.paper(0.9),
  },
  segment: { flex: 1, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  segmentActive: { backgroundColor: c.ink },
  segmentText: { color: c.text, fontSize: 14, fontWeight: '600' },
  segmentTextActive: { color: c.onInk },
  label: { color: c.muted, fontSize: 13, fontWeight: '500' },
  big: { color: c.text, fontSize: 32, fontWeight: '700', letterSpacing: -0.5 },
  muted: { color: c.muted, fontSize: 14, lineHeight: 20 },
  hint: { color: c.muted, fontSize: 12 },
  cardTitle: { color: c.text, fontSize: 17, fontWeight: '700' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  right: { alignItems: 'flex-end' },
  segBar: { flexDirection: 'row', height: 8, gap: 2, borderRadius: 4, overflow: 'hidden', marginVertical: 4 },
  catRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 34, paddingHorizontal: 6, borderRadius: 10 },
  catRowActive: { backgroundColor: c.tint(0.07) },
  swatch: { width: 10, height: 10, borderRadius: 3 },
  catLabel: { flex: 1, color: c.text, fontSize: 14 },
  catShare: { color: c.muted, fontSize: 13, width: 40, textAlign: 'right' },
  catValue: { color: c.text, fontSize: 14, fontWeight: '600', minWidth: 76, textAlign: 'right' },
  dayGroup: { gap: 6 },
  dayLabel: { color: c.muted, fontSize: 13, fontWeight: '600', marginLeft: 4 },
  list: { paddingVertical: 4, gap: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.tint(0.1) },
  rowEmoji: { fontSize: 20, width: 28, textAlign: 'center' },
  rowTitle: { color: c.text, fontSize: 15, fontWeight: '500' },
  rowMeta: { color: c.muted, fontSize: 12, marginTop: 2 },
  amount: { color: c.text, fontSize: 15, fontWeight: '600' },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8 },
  arrow: { color: c.text, fontSize: 30, paddingHorizontal: 8 },
  disabled: { opacity: 0.25 },
  month: { color: c.text, fontSize: 17, fontWeight: '700' },
  track: { height: 8, borderRadius: 4, backgroundColor: `${c.chart('#257de0')}2e`, overflow: 'hidden' },
  trackOver: { backgroundColor: 'rgba(220, 60, 61, 0.18)' },
  fill: { height: '100%', borderRadius: 4, backgroundColor: c.chart('#257de0') },
  budgetRow: { gap: 6, paddingVertical: 4 },
  budgetStatus: { color: c.text, fontSize: 13, fontWeight: '600' },
  doneButton: { height: 54, borderRadius: 27, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center' },
  doneText: { color: c.onInk, fontSize: 17, fontWeight: '600' },
  goalActions: { flexDirection: 'row', gap: 10 },
  action: {
    flex: 1,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.glass,
    borderWidth: 1,
    borderColor: c.glassBorder,
  },
  actionPrimary: { backgroundColor: c.ink, borderColor: c.ink },
  actionText: { color: c.text, fontSize: 14, fontWeight: '600' },
  actionTextPrimary: { color: c.onInk },
  pressed: { opacity: 0.75 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 46,
    paddingHorizontal: 14,
    borderRadius: 23,
    backgroundColor: c.paper(0.55),
    borderWidth: 1,
    borderColor: c.paper(0.9),
  },
  searchIcon: { fontSize: 14 },
  searchInput: { flex: 1, height: '100%', color: c.text, fontSize: 15 },
  clear: { color: c.muted, fontSize: 16 },
}));
