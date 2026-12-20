import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/auth/auth-ui';
import { formatDay, todayIso } from '@/features/finance/ledger';
import { EXPENSE_CATEGORIES, formatMoney, type Currency, type ExpenseCategory } from '@/features/finance/profile';
import { parseBulk, type BulkRow } from '@/features/finance/quick-entry';
import { makeStyles, useTheme } from '@/theme/theme';

const PLACEHOLDER = `One expense per line, e.g.
groceries 1,250 yesterday
uber 180 on 12 Dec
2026-12-03, Netflix, 649
kal 500 ka petrol`;

/**
 * Add many expenses at once: paste lines or spreadsheet rows, or pick a CSV
 * file, then review what was read before importing.
 */
export function BulkImportSheet({
  visible,
  currency,
  onClose,
  onImport,
}: {
  visible: boolean;
  currency: Currency;
  onClose: () => void;
  onImport: (rows: BulkRow[]) => void;
}) {
  const styles = useStyles();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const [rows, setRows] = useState<BulkRow[] | null>(null);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string>();
  const dayFirst = currency !== 'USD';

  const reset = () => {
    setText('');
    setRows(null);
    setSkipped([]);
    setExcluded(new Set());
    setError(undefined);
  };
  const close = () => {
    reset();
    onClose();
  };

  const read = (source: string) => {
    const result = parseBulk(source, todayIso(), dayFirst);
    if (result.rows.length === 0) {
      setError('We couldn’t find any amounts. Put one expense per line with an amount in each.');
      return;
    }
    setError(undefined);
    setRows(result.rows);
    setSkipped(result.skipped);
    setExcluded(new Set());
  };

  const pickFile = async () => {
    const picked = await DocumentPicker.getDocumentAsync({
      type: ['text/csv', 'text/comma-separated-values', 'text/plain', 'text/tab-separated-values', 'application/vnd.ms-excel'],
      copyToCacheDirectory: true,
    });
    if (picked.canceled || !picked.assets?.[0]) return;
    try {
      const content = await new File(picked.assets[0].uri).text();
      setText(content);
      read(content);
    } catch {
      setError('We couldn’t open that file. Save it as CSV (comma-separated) and try again.');
    }
  };

  const setCategory = (id: string, category: ExpenseCategory) =>
    setRows((list) => list?.map((r) => (r.id === id ? { ...r, category, categorySure: true } : r)) ?? null);
  const cycleCategory = (r: BulkRow) => {
    const i = EXPENSE_CATEGORIES.findIndex((x) => x.id === r.category);
    setCategory(r.id, EXPENSE_CATEGORIES[(i + 1) % EXPENSE_CATEGORIES.length].id);
  };
  const toggle = (id: string) =>
    setExcluded((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const chosen = rows?.filter((r) => !excluded.has(r.id)) ?? [];
  const total = chosen.reduce((t, r) => t + r.amount, 0);

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
      <View style={styles.sheet}>
        <View style={styles.header}>
          <Text style={styles.title}>{rows ? 'Review import' : 'Import expenses'}</Text>
          <Pressable onPress={rows ? () => setRows(null) : close} hitSlop={10} accessibilityRole="button">
            <Text style={styles.cancel}>{rows ? 'Back' : 'Cancel'}</Text>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          {!rows ? (
            <>
              <Text style={styles.muted}>
                Paste from notes, WhatsApp or a spreadsheet. Dates, amounts and categories are read for you, and you can
                check everything before it’s added.
              </Text>
              <TextInput
                value={text}
                onChangeText={setText}
                placeholder={PLACEHOLDER}
                placeholderTextColor={c.placeholder}
                keyboardAppearance={c.scheme}
                multiline
                textAlignVertical="top"
                style={styles.textarea}
                accessibilityLabel="Expenses to import, one per line"
              />
              {!!error && <Text style={styles.error}>{error}</Text>}
              <Pressable onPress={pickFile} style={({ pressed }) => [styles.fileButton, pressed && styles.pressed]} accessibilityRole="button">
                <Text style={styles.fileText}>📂 Choose a CSV file</Text>
              </Pressable>
              <Text style={styles.hint}>
                For a PDF bank statement, use Settings › Bank statement instead.
              </Text>
            </>
          ) : (
            <>
              <Text style={styles.muted}>
                Found {rows.length} expense{rows.length === 1 ? '' : 's'}. Tap a category to change it, or ✕ to leave a row out.
              </Text>
              <View style={styles.list}>
                {rows.map((r, i) => {
                  const out = excluded.has(r.id);
                  const category = EXPENSE_CATEGORIES.find((x) => x.id === r.category)!;
                  return (
                    <View key={r.id} style={[styles.row, i > 0 && styles.divider, out && styles.rowOut]}>
                      <View style={styles.flex}>
                        <Text style={[styles.rowTitle, out && styles.strike]} numberOfLines={1}>
                          {r.description}
                        </Text>
                        <Pressable onPress={() => cycleCategory(r)} hitSlop={6} accessibilityRole="button" accessibilityHint="Change category">
                          <Text style={[styles.rowMeta, !r.categorySure && styles.unsure]}>
                            {category.emoji} {category.label}
                            {!r.categorySure ? ' (guess, tap to change)' : ''} · {formatDay(r.date)}
                          </Text>
                        </Pressable>
                      </View>
                      <Text style={[styles.amount, out && styles.strike]}>{formatMoney(r.amount, currency)}</Text>
                      <Pressable
                        onPress={() => toggle(r.id)}
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={out ? `Include ${r.description}` : `Leave out ${r.description}`}>
                        <Text style={styles.toggle}>{out ? '↺' : '✕'}</Text>
                      </Pressable>
                    </View>
                  );
                })}
              </View>
              {skipped.length > 0 && (
                <Text style={styles.hint}>
                  {skipped.length} line{skipped.length === 1 ? '' : 's'} had no amount and {skipped.length === 1 ? 'was' : 'were'} skipped:{' '}
                  {skipped.slice(0, 3).map((s) => `“${s.slice(0, 30)}”`).join(', ')}
                  {skipped.length > 3 ? '…' : ''}
                </Text>
              )}
            </>
          )}
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
          {!rows ? (
            <PrimaryButton label="Read expenses" onPress={() => read(text)} disabled={!text.trim()} />
          ) : (
            <PrimaryButton
              label={chosen.length ? `Import ${chosen.length} · ${formatMoney(total, currency)}` : 'Nothing to import'}
              disabled={chosen.length === 0}
              onPress={() => {
                onImport(chosen);
                reset();
              }}
            />
          )}
        </View>
      </View>
    </Modal>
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
    paddingBottom: 12,
  },
  title: { color: c.text, fontSize: 22, fontWeight: '700' },
  cancel: { color: c.text, fontSize: 16, fontWeight: '600' },
  body: { paddingHorizontal: 20, paddingBottom: 24, gap: 14 },
  flex: { flex: 1 },
  muted: { color: c.muted, fontSize: 14, lineHeight: 20 },
  hint: { color: c.muted, fontSize: 12, lineHeight: 17 },
  error: { color: c.error, fontSize: 14 },
  textarea: {
    minHeight: 200,
    padding: 14,
    borderRadius: 16,
    color: c.text,
    fontSize: 15,
    lineHeight: 22,
    backgroundColor: c.glass,
    borderWidth: 1,
    borderColor: c.glassBorder,
  },
  fileButton: {
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.glass,
    borderWidth: 1,
    borderColor: c.glassBorder,
  },
  fileText: { color: c.text, fontSize: 15, fontWeight: '600' },
  list: {
    borderRadius: 18,
    paddingHorizontal: 14,
    backgroundColor: c.paper(0.55),
    borderWidth: 1,
    borderColor: c.paper(0.9),
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  rowOut: { opacity: 0.45 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.tint(0.1) },
  rowTitle: { color: c.text, fontSize: 15, fontWeight: '500' },
  rowMeta: { color: c.muted, fontSize: 12, marginTop: 2 },
  unsure: { color: c.warning },
  strike: { textDecorationLine: 'line-through' },
  amount: { color: c.text, fontSize: 15, fontWeight: '600' },
  toggle: { color: c.muted, fontSize: 18, width: 24, textAlign: 'center' },
  footer: { paddingHorizontal: 20, paddingTop: 10 },
  pressed: { opacity: 0.75 },
}));
