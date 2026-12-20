import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/auth/auth-ui';
import { Banner, Chips, GlassCard, SecondaryButton, SetupScreen, currencySymbol } from '@/components/setup/setup-ui';
import { PdfReader, type PdfReaderEvent } from '@/components/statement/pdf-reader';
import { TransactionEditor } from '@/components/statement/transaction-editor';
import { useSignedIn } from '@/features/auth/auth-provider';
import { formatMoney, type Transaction } from '@/features/finance/profile';
import { parseStatement } from '@/features/finance/statement-parser';
import { applyStatementToProfile, categoryLabel, summarizeTransactions } from '@/features/finance/transactions';
import { makeStyles, useTheme } from '@/theme/theme';

const MAX_BYTES = 20 * 1024 * 1024;
const READER_TIMEOUT_MS = 45_000;

const STEPS = ['Uploading file', 'Opening PDF', 'Reading pages', 'Finding transactions'] as const;

const ERRORS = {
  password:
    'This PDF is password-protected. Download an unlocked copy from your bank, or remove the password, then try again.',
  invalid: 'This file doesn’t look like a valid PDF. Try downloading the statement from your bank again.',
  library: 'We couldn’t load the PDF reader. Check your internet connection and try again.',
  unknown: 'Something went wrong while reading this PDF. Try again, or choose another file.',
  'no-text':
    'This PDF looks like a scanned image, so there’s no text we can read. Download the statement as a PDF directly from your bank’s website or app instead.',
  'no-transactions':
    'We couldn’t find any transactions in this PDF. Make sure it’s a bank statement, or skip this and answer the questions yourself.',
  'too-big': 'This file is larger than 20 MB. Try a statement covering a shorter period.',
  'not-pdf': 'Please choose a PDF file.',
  'read-failed': 'We couldn’t open that file. Try choosing it again.',
} as const;

type Phase =
  | { kind: 'idle' }
  | { kind: 'working'; step: number; page?: number; pages?: number }
  | { kind: 'error'; message: string }
  | { kind: 'review' };

type PickedFile = { name: string; size: number | null; base64: string };

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'income', label: 'Money in' },
  { id: 'expense', label: 'Money out' },
  { id: 'other', label: 'Uncategorised' },
] as const;
type Filter = (typeof FILTERS)[number]['id'];

const PAGE_SIZE = 40;

function formatSize(bytes: number | null) {
  if (!bytes) return '';
  return bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`;
}

export default function StatementScreen() {
  const { c } = useTheme();
  const styles = useStyles();
  const { profile, updateProfile } = useSignedIn();
  const statement = profile.statement;
  const [phase, setPhase] = useState<Phase>(statement ? { kind: 'review' } : { kind: 'idle' });
  const [file, setFile] = useState<PickedFile | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [shown, setShown] = useState(PAGE_SIZE);
  const [editing, setEditing] = useState<Transaction | null>(null);
  const timeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = () => {
    if (timeout.current) clearTimeout(timeout.current);
    timeout.current = null;
  };
  useEffect(() => clearTimer, []);

  // Give up if the reader goes quiet (e.g. PDF.js can't be downloaded).
  const armTimer = () => {
    clearTimer();
    timeout.current = setTimeout(() => fail(ERRORS.library), READER_TIMEOUT_MS);
  };

  const fail = (message: string) => {
    clearTimer();
    setPhase({ kind: 'error', message });
  };

  const pick = async () => {
    const result = await DocumentPicker.getDocumentAsync({
      type: 'application/pdf',
      copyToCacheDirectory: true,
    });
    if (result.canceled) return;
    const asset = result.assets[0];
    const isPdf = asset.mimeType === 'application/pdf' || asset.name.toLowerCase().endsWith('.pdf');
    setFile(null);
    if (!isPdf) return fail(ERRORS['not-pdf']);
    if (asset.size && asset.size > MAX_BYTES) return fail(ERRORS['too-big']);

    setPhase({ kind: 'working', step: 0 });
    try {
      const base64 = await new File(asset.uri).base64();
      setFile({ name: asset.name, size: asset.size ?? null, base64 });
      setPhase({ kind: 'working', step: 1 });
      armTimer();
    } catch {
      fail(ERRORS['read-failed']);
    }
  };

  const onReaderEvent = (event: PdfReaderEvent) => {
    switch (event.type) {
      case 'progress':
        armTimer();
        if (event.stage === 'reading') setPhase({ kind: 'working', step: 2, page: event.page, pages: event.pages });
        return;
      case 'preview':
        armTimer();
        setPhase({ kind: 'working', step: 2, pages: event.pages });
        return;
      case 'error':
        return fail(ERRORS[event.code]);
      case 'done': {
        clearTimer();
        setPhase({ kind: 'working', step: 3 });
        const result = parseStatement(event.pages);
        if (!result.ok) return fail(ERRORS[result.reason]);
        updateProfile((p) => ({
          ...p,
          statement: {
            fileName: file?.name ?? 'Statement.pdf',
            pageCount: event.pageCount,
            uploadedAt: new Date().toISOString(),
            transactions: result.transactions,
            appliedAt: null,
          },
        }));
        setShown(PAGE_SIZE);
        setPhase({ kind: 'review' });
      }
    }
  };

  const saveTransaction = (t: Transaction) => {
    updateProfile((p) =>
      p.statement
        ? { ...p, statement: { ...p.statement, transactions: p.statement.transactions.map((x) => (x.id === t.id ? t : x)) } }
        : p,
    );
    setEditing(null);
  };

  const apply = () => {
    updateProfile(applyStatementToProfile);
    router.back();
  };

  const remove = () => {
    updateProfile((p) => ({ ...p, statement: null }));
    setFile(null);
    setPhase({ kind: 'idle' });
  };

  const working = phase.kind === 'working';
  const reviewing = phase.kind === 'review' && !!statement;

  return (
    <SetupScreen
      eyebrow="Optional"
      title="Bank statement"
      subtitle="Upload your latest statement as a PDF. We’ll pull out your transactions and fill in your income and spending."
      bottom={
        reviewing ? (
          <PrimaryButton
            label={statement.appliedAt ? 'Update my answers with these figures' : 'Use these figures'}
            onPress={apply}
          />
        ) : phase.kind === 'idle' || phase.kind === 'error' ? (
          <>
            <PrimaryButton label={phase.kind === 'error' ? 'Choose another PDF' : 'Choose a PDF'} onPress={pick} />
            <SecondaryButton label="Skip, I’ll answer the questions" onPress={() => router.back()} />
          </>
        ) : undefined
      }>
      {phase.kind === 'idle' && (
        <GlassCard>
          <Text style={styles.cardTitle}>How it works</Text>
          {[
            'Download your latest statement (1–3 months) as a PDF from your bank’s app or website.',
            'Choose it here. Nemo reads it on this phone; the file isn’t uploaded to a server.',
            'Check the transactions we found and fix anything that’s wrong.',
          ].map((t, i) => (
            <View key={i} style={styles.howRow}>
              <Text style={styles.howNumber}>{i + 1}</Text>
              <Text style={styles.howText}>{t}</Text>
            </View>
          ))}
        </GlassCard>
      )}

      {phase.kind === 'error' && <Banner text={phase.message} tone="error" />}

      {file && phase.kind !== 'error' && (
        <GlassCard>
          <View style={styles.fileRow}>
            <Text style={styles.fileIcon}>📄</Text>
            <View style={styles.flex}>
              <Text style={styles.fileName} numberOfLines={1}>
                {file.name}
              </Text>
              <Text style={styles.fileMeta}>{formatSize(file.size)}</Text>
            </View>
          </View>
          <PdfReader base64={file.base64} onEvent={onReaderEvent} height={working ? 300 : 220} />
        </GlassCard>
      )}

      {working && (
        <GlassCard>
          {STEPS.map((label, i) => {
            const state = i < phase.step ? 'done' : i === phase.step ? 'active' : 'todo';
            const detail = i === 2 && phase.step === 2 && phase.page ? ` · page ${phase.page} of ${phase.pages}` : '';
            return (
              <View key={label} style={styles.stepRow}>
                <View style={[styles.stepDot, state === 'done' && styles.stepDone]}>
                  {state === 'done' && <Text style={styles.stepCheck}>✓</Text>}
                  {state === 'active' && <ActivityIndicator size="small" color={c.text} />}
                </View>
                <Text style={[styles.stepText, state === 'todo' && styles.stepTodo]}>
                  {label}
                  {detail}
                </Text>
              </View>
            );
          })}
        </GlassCard>
      )}

      {reviewing && (
        <Review
          transactions={statement.transactions}
          fileName={statement.fileName}
          currency={profile.currency}
          applied={!!statement.appliedAt}
          filter={filter}
          onFilter={(f) => {
            setFilter(f);
            setShown(PAGE_SIZE);
          }}
          shown={shown}
          onShowMore={() => setShown((n) => n + PAGE_SIZE)}
          onEdit={setEditing}
          onReplace={pick}
          onRemove={remove}
        />
      )}

      <TransactionEditor
        transaction={editing}
        currencySymbol={currencySymbol(profile.currency)}
        onSave={saveTransaction}
        onClose={() => setEditing(null)}
      />
    </SetupScreen>
  );
}

function Review({
  transactions,
  fileName,
  currency,
  applied,
  filter,
  onFilter,
  shown,
  onShowMore,
  onEdit,
  onReplace,
  onRemove,
}: {
  transactions: Transaction[];
  fileName: string;
  currency: Parameters<typeof formatMoney>[1];
  applied: boolean;
  filter: Filter;
  onFilter: (f: Filter) => void;
  shown: number;
  onShowMore: () => void;
  onEdit: (t: Transaction) => void;
  onReplace: () => void;
  onRemove: () => void;
}) {
  const { c } = useTheme();
  const styles = useStyles();
  const s = summarizeTransactions(transactions);
  const money = (n: number) => formatMoney(n, currency);
  const filtered = transactions.filter((t) =>
    filter === 'all'
      ? true
      : filter === 'other'
        ? t.type === 'expense' && t.category === 'other'
        : t.type === filter,
  );
  const maxCategory = Math.max(...s.categories.map((c) => c.monthly), 1);

  return (
    <>
      <Banner
        tone="success"
        text={`Found ${transactions.length} transactions in ${fileName}, covering about ${s.months} month${s.months === 1 ? '' : 's'}.${applied ? ' These figures are in your answers.' : ' Check them below, then tap “Use these figures”.'}`}
      />

      <View style={styles.statsRow}>
        <Stat label="Money in / month" value={money(s.monthlyIncome)} />
        <Stat label="Money out / month" value={money(s.monthlyExpenses)} />
      </View>
      <Stat label="Left over / month" value={money(s.monthlyNet)} wide tone={s.monthlyNet >= 0 ? 'good' : 'bad'} />

      {s.categories.length > 0 && (
        <GlassCard>
          <Text style={styles.cardTitle}>Spending by category</Text>
          {s.categories.map((c) => (
            <View key={c.id} style={styles.catRow}>
              <Text style={styles.catEmoji}>{c.emoji}</Text>
              <View style={styles.flex}>
                <View style={styles.catHeader}>
                  <Text style={styles.catLabel}>{c.label}</Text>
                  <Text style={styles.catValue}>{money(c.monthly)}/mo</Text>
                </View>
                <View style={styles.barTrack}>
                  <View style={[styles.barFill, { width: `${(c.monthly / maxCategory) * 100}%` }]} />
                </View>
              </View>
            </View>
          ))}
        </GlassCard>
      )}

      <View style={styles.listHeader}>
        <Text style={styles.cardTitle}>Transactions</Text>
        <Text style={styles.tapHint}>Tap one to fix it</Text>
      </View>
      <Chips options={FILTERS} value={filter} onSelect={onFilter} />

      <GlassCard style={styles.txList}>
        {filtered.length === 0 && <Text style={styles.empty}>Nothing here.</Text>}
        {filtered.slice(0, shown).map((t, i) => {
          const cat = categoryLabel(t.category);
          return (
            <Pressable
              key={t.id}
              onPress={() => onEdit(t)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.txRow, i > 0 && styles.txDivider, t.excluded && styles.txExcluded, pressed && styles.pressed]}>
              <Text style={styles.txEmoji}>{t.type === 'income' ? '💰' : cat.emoji}</Text>
              <View style={styles.flex}>
                <Text style={styles.txDesc} numberOfLines={1}>
                  {t.description}
                </Text>
                <Text style={styles.txMeta}>
                  {t.date} · {t.excluded ? 'Left out' : cat.label}
                </Text>
              </View>
              <Text style={[styles.txAmount, t.type === 'income' && { color: c.success }]}>
                {t.type === 'income' ? '+' : '−'}
                {formatMoney(t.amount, currency)}
              </Text>
            </Pressable>
          );
        })}
        {filtered.length > shown && (
          <Pressable onPress={onShowMore} style={styles.more} accessibilityRole="button">
            <Text style={styles.moreText}>Show more ({filtered.length - shown} left)</Text>
          </Pressable>
        )}
      </GlassCard>

      <View style={styles.actionsRow}>
        <Pressable onPress={onReplace} hitSlop={8} accessibilityRole="button">
          <Text style={styles.link}>Upload a different PDF</Text>
        </Pressable>
        <Pressable onPress={onRemove} hitSlop={8} accessibilityRole="button">
          <Text style={[styles.link, { color: c.error }]}>Remove statement</Text>
        </Pressable>
      </View>
    </>
  );
}

function Stat({ label, value, wide, tone }: { label: string; value: string; wide?: boolean; tone?: 'good' | 'bad' }) {
  const { c } = useTheme();
  const styles = useStyles();
  return (
    <GlassCard style={[styles.stat, wide && styles.statWide]}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={[styles.statValue, tone === 'bad' && { color: c.error }, tone === 'good' && { color: c.success }]}>
        {value}
      </Text>
    </GlassCard>
  );
}

const useStyles = makeStyles((c) => ({
  flex: { flex: 1 },
  cardTitle: { color: c.text, fontSize: 17, fontWeight: '700' },
  howRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  howNumber: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: c.ink,
    color: c.onInk,
    textAlign: 'center',
    lineHeight: 26,
    fontWeight: '700',
    overflow: 'hidden',
  },
  howText: { flex: 1, color: c.text, fontSize: 15, lineHeight: 21 },
  fileRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  fileIcon: { fontSize: 28 },
  fileName: { color: c.text, fontSize: 15, fontWeight: '600' },
  fileMeta: { color: c.muted, fontSize: 13 },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 32 },
  stepDot: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: c.paper(0.8),
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDone: { backgroundColor: c.ink },
  stepCheck: { color: c.onInk, fontWeight: '700' },
  stepText: { color: c.text, fontSize: 15, fontWeight: '500' },
  stepTodo: { color: c.muted },
  statsRow: { flexDirection: 'row', gap: 12 },
  stat: { flex: 1, gap: 4 },
  statWide: { flex: 0 },
  statLabel: { color: c.muted, fontSize: 13 },
  statValue: { color: c.text, fontSize: 20, fontWeight: '700' },
  catRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  catEmoji: { fontSize: 20, width: 28, textAlign: 'center' },
  catHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  catLabel: { color: c.text, fontSize: 14, fontWeight: '500' },
  catValue: { color: c.text, fontSize: 14, fontWeight: '600' },
  barTrack: { height: 6, borderRadius: 3, backgroundColor: c.tint(0.08), overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 3, backgroundColor: c.ink },
  listHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  tapHint: { color: c.muted, fontSize: 13 },
  txList: { paddingVertical: 4, gap: 0 },
  txRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  txDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.tint(0.1) },
  txExcluded: { opacity: 0.45 },
  txEmoji: { fontSize: 20, width: 28, textAlign: 'center' },
  txDesc: { color: c.text, fontSize: 15, fontWeight: '500' },
  txMeta: { color: c.muted, fontSize: 12, marginTop: 2 },
  txAmount: { color: c.text, fontSize: 15, fontWeight: '600' },
  empty: { color: c.muted, fontSize: 14, paddingVertical: 12, textAlign: 'center' },
  more: { paddingVertical: 14, alignItems: 'center' },
  moreText: { color: c.text, fontSize: 14, fontWeight: '600' },
  actionsRow: { flexDirection: 'row', justifyContent: 'space-between' },
  link: { color: c.text, fontSize: 14, fontWeight: '600' },
  pressed: { opacity: 0.7 },
}));
