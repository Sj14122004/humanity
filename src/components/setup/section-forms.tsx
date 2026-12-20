import { StyleSheet, Text, View } from 'react-native';

import { AuthField } from '@/components/auth/auth-ui';
import {
  AGE_RANGES,
  CURRENCIES,
  EMPLOYMENT,
  EXPENSE_CATEGORIES,
  CHALLENGES,
  GOALS,
  HAS_OCCUPATION,
  INCOME_SOURCES,
  PAY_FREQUENCIES,
  formatMoney,
  parseAmount,
  summarize,
  type FinancialProfile,
  type IncomePeriod,
  type SectionId,
} from '@/features/finance/profile';

import { Banner, Chips, GlassCard, MoneyField, Question, currencySymbol } from './setup-ui';
import { makeStyles } from '@/theme/theme';

type FormProps = {
  profile: FinancialProfile;
  update: (patch: Partial<FinancialProfile>) => void;
};

const toggle = <T,>(list: readonly T[], item: T) =>
  list.includes(item) ? list.filter((x) => x !== item) : [...list, item];

const statementNote = (p: FinancialProfile) =>
  p.statement?.appliedAt
    ? 'Pre-filled from your bank statement. Change anything that doesn’t look right.'
    : null;

function AboutForm({ profile: p, update }: FormProps) {
  return (
    <>
      <AuthField
        label="What should we call you?"
        value={p.name}
        onChangeText={(name) => update({ name })}
        placeholder="Your name"
        autoCapitalize="words"
        autoComplete="name"
      />
      <Question label="How old are you?">
        <Chips options={AGE_RANGES} value={p.ageRange} onSelect={(ageRange) => update({ ageRange })} />
      </Question>
      <Question label="What’s your work situation?">
        <Chips
          columns={1}
          options={EMPLOYMENT}
          value={p.employment}
          onSelect={(employment) => update({ employment })}
        />
      </Question>
      {p.employment && HAS_OCCUPATION.includes(p.employment) && (
        <AuthField
          label="What do you do? (optional)"
          value={p.occupation}
          onChangeText={(occupation) => update({ occupation })}
          placeholder="e.g. Nurse, Designer, Shop owner"
          autoCapitalize="sentences"
        />
      )}
    </>
  );
}

const PERIODS = [
  { id: 'monthly', label: 'Per month' },
  { id: 'annual', label: 'Per year' },
] as const;

function IncomeForm({ profile: p, update }: FormProps) {
  const note = statementNote(p);
  const symbol = currencySymbol(p.currency);
  const additional = INCOME_SOURCES.filter((s) => s.id !== p.primarySource);
  return (
    <>
      {p.incomes.length > 0 && (
        <Banner text="Your income is now managed on the Money tab, under Income. Changing the amount here won’t affect your figures." />
      )}
      {note && <Banner text={note} tone="success" />}
      <Question label="Currency">
        <Chips options={CURRENCIES} value={p.currency} onSelect={(currency) => update({ currency })} />
      </Question>
      <Question label="How much do you earn after tax?" hint="A rough figure is fine. Enter 0 if you have no income right now.">
        <MoneyField value={p.income} onChange={(income) => update({ income })} currency={symbol} />
        <Chips<IncomePeriod>
          options={PERIODS}
          value={p.incomePeriod}
          onSelect={(incomePeriod) => update({ incomePeriod })}
        />
      </Question>
      <Question label="Where does most of it come from?">
        <Chips
          options={INCOME_SOURCES}
          value={p.primarySource}
          onSelect={(primarySource) =>
            update({
              primarySource,
              additionalSources: p.additionalSources.filter((s) => s !== primarySource),
            })
          }
        />
      </Question>
      <Question label="Any other income?" hint="Pick all that apply, or skip.">
        <Chips
          options={additional}
          values={p.additionalSources}
          onSelect={(s) => update({ additionalSources: toggle(p.additionalSources, s) })}
        />
      </Question>
      <Question label="How often are you paid?">
        <Chips options={PAY_FREQUENCIES} value={p.payFrequency} onSelect={(payFrequency) => update({ payFrequency })} />
      </Question>
    </>
  );
}

function ExpensesForm({ profile: p, update }: FormProps) {
  const styles = useStyles();
  const note = statementNote(p);
  const symbol = currencySymbol(p.currency);
  const total = summarize(p).monthlyExpenses;
  return (
    <>
      <Banner text={note ?? 'Rough monthly amounts are fine. Leave anything that doesn’t apply blank.'} tone={note ? 'success' : 'info'} />
      <GlassCard>
        {EXPENSE_CATEGORIES.map((c) => (
          <MoneyField
            key={c.id}
            label={c.label}
            emoji={c.emoji}
            currency={symbol}
            value={p.expenses[c.id]}
            onChange={(value) => update({ expenses: { ...p.expenses, [c.id]: value } })}
          />
        ))}
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>Total per month</Text>
          <Text style={styles.totalValue}>{formatMoney(total, p.currency)}</Text>
        </View>
      </GlassCard>
    </>
  );
}

function CommitmentsForm({ profile: p, update }: FormProps) {
  const symbol = currencySymbol(p.currency);
  const hasDebt = parseAmount(p.debt) > 0;
  return (
    <>
      <Question label="How much do you have in savings?" hint="Cash savings and easy-access accounts.">
        <MoneyField value={p.savings} onChange={(savings) => update({ savings })} currency={symbol} />
      </Question>
      <Question label="How much do you owe in total?" hint="Loans, credit cards, buy-now-pay-later. Not your mortgage. Enter 0 if none.">
        <MoneyField value={p.debt} onChange={(debt) => update({ debt })} currency={symbol} />
      </Question>
      {(hasDebt || !!p.debtRepayment) && (
        <Question label="How much do you repay each month?">
          <MoneyField value={p.debtRepayment} onChange={(debtRepayment) => update({ debtRepayment })} currency={symbol} />
        </Question>
      )}
      <Question
        label="Any other regular commitments?"
        hint="Monthly amounts like insurance, school fees or supporting family.">
        <MoneyField value={p.commitments} onChange={(commitments) => update({ commitments })} currency={symbol} />
        {!!p.commitments && (
          <AuthField
            label="What are they? (optional)"
            value={p.commitmentsNote}
            onChangeText={(commitmentsNote) => update({ commitmentsNote })}
            placeholder="e.g. Life insurance, sending money home"
          />
        )}
      </Question>
    </>
  );
}

function GoalsForm({ profile: p, update }: FormProps) {
  const symbol = currencySymbol(p.currency);
  return (
    <>
      <Question label="What do you want to achieve?" hint="Pick as many as you like.">
        <Chips columns={1} options={GOALS} values={p.goals} onSelect={(g) => update({ goals: toggle(p.goals, g) })} />
      </Question>
      <Question label="What feels hardest right now?" hint="Optional. Helps Nemo focus its tips.">
        <Chips
          columns={1}
          options={CHALLENGES}
          values={p.challenges}
          onSelect={(c) => update({ challenges: toggle(p.challenges, c) })}
        />
      </Question>
      {p.goals.includes('major-purchase') && (
        <GlassCard>
          <AuthField
            label="What are you saving for?"
            value={p.purchaseWhat}
            onChangeText={(purchaseWhat) => update({ purchaseWhat })}
            placeholder="e.g. A car, a home deposit, a wedding"
          />
          <Question label="How much do you need? (optional)">
            <MoneyField value={p.purchaseTarget} onChange={(purchaseTarget) => update({ purchaseTarget })} currency={symbol} />
          </Question>
        </GlassCard>
      )}
    </>
  );
}

export const SECTION_FORMS: Record<SectionId, (props: FormProps) => React.JSX.Element> = {
  about: AboutForm,
  income: IncomeForm,
  expenses: ExpensesForm,
  commitments: CommitmentsForm,
  goals: GoalsForm,
};

/** What's missing from a section, for the hint under the button. */
export const SECTION_REQUIREMENTS: Record<SectionId, string> = {
  about: 'Add your name, age range and work situation to continue.',
  income: 'Add your income amount, main source and pay frequency to continue.',
  expenses: '',
  commitments: '',
  goals: 'Pick at least one goal to continue.',
};

const useStyles = makeStyles((c) => ({
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: c.tint(0.12),
  },
  totalLabel: { color: c.text, fontSize: 15, fontWeight: '600' },
  totalValue: { color: c.text, fontSize: 17, fontWeight: '700' },
}));
