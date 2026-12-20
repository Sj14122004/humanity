import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Svg, { Line, Path, Rect, Text as SvgText } from 'react-native-svg';

import { Badge } from '@/components/dashboard/source-badge';
import { GlassCard } from '@/components/setup/setup-ui';
import { CATEGORY_COLORS, STATUS, type Source } from '@/features/finance/insights';
import type { LedgerCategory } from '@/features/finance/ledger';
import { formatMoney, type FinancialProfile } from '@/features/finance/profile';
import { RANGES, compactMoney, trends, type MonthPoint, type RangeId } from '@/features/finance/trends';
import { makeStyles, useTheme, type Palette } from '@/theme/theme';

// Fixed series colours (validated categorical slots 1 and 2); never reassigned.
const SERIES = { earned: '#257de0', spent: '#f47230' } as const;

const VIEWS = [
  { id: 'spent', label: 'Spending' },
  { id: 'earned', label: 'Income' },
  { id: 'both', label: 'Both' },
] as const;
type View_ = (typeof VIEWS)[number]['id'];

const colorFor = (t: Palette, cat: LedgerCategory) => t.chart(cat === 'debt' ? '#4b5563' : CATEGORY_COLORS[cat]);

/** Spending and income over time: headline figures, a monthly bar chart and top categories. */
export function TrendsCard({ profile }: { profile: FinancialProfile }) {
  const styles = useStyles();
  const theme = useTheme().c;
  const [view, setView] = useState<View_>('spent');
  const [range, setRange] = useState<RangeId>('6');
  const [selected, setSelected] = useState<string | null>(null);
  const t = trends(profile, range);
  const money = (n: number) => formatMoney(n, profile.currency);
  const point = t.series.find((m) => m.key === selected) ?? null;
  const empty = t.transactions === 0 && t.earningMonths === 0;

  const tiles: { label: string; value: string; note?: string; source: Source; tone?: string }[] =
    view === 'spent'
      ? [
          { label: 'Total spending', value: money(t.totalSpent), source: 'tracked' },
          {
            label: 'Average / month',
            value: money(t.avgSpent),
            note: `over ${t.spendingMonths} month${t.spendingMonths === 1 ? '' : 's'} with records`,
            source: 'estimate',
          },
          {
            label: 'Highest month',
            value: t.highest ? money(t.highest.spent) : '—',
            note: t.highest?.label,
            source: 'tracked',
          },
          {
            label: 'Daily average',
            value: t.dailyThisMonth === null ? '—' : money(t.dailyThisMonth),
            note: 'this month so far',
            source: 'estimate',
          },
        ]
      : view === 'earned'
        ? [
            { label: 'Total earned', value: money(t.totalEarned), source: 'statement' },
            {
              label: 'Average / month',
              value: t.earningMonths ? money(t.avgEarned) : '—',
              note: `over ${t.earningMonths} month${t.earningMonths === 1 ? '' : 's'} with records`,
              source: 'estimate',
            },
            { label: 'Expected / month', value: money(t.expectedIncome), note: 'from your income', source: 'estimate' },
            { label: 'Months recorded', value: String(t.earningMonths), note: `of ${range}`, source: 'statement' },
          ]
        : [
            { label: 'Total spending', value: money(t.totalSpent), source: 'tracked' },
            { label: 'Total earned', value: money(t.totalEarned), source: 'statement' },
            {
              label: t.net >= 0 ? 'Saved' : 'Overspent',
              value: t.netMonths ? money(Math.abs(t.net)) : '—',
              note: t.netMonths ? `in ${t.netMonths} month${t.netMonths === 1 ? '' : 's'} with both` : 'needs income records',
              source: 'estimate',
              tone: t.netMonths ? (t.net >= 0 ? STATUS.good : STATUS.critical) : undefined,
            },
            {
              label: 'Kept of income',
              value: t.netMonths && t.totalEarned > 0 ? `${Math.round((t.net / bothEarned(t.series)) * 100)}%` : '—',
              note: 'earned minus spent',
              source: 'estimate',
            },
          ];

  return (
    <GlassCard style={styles.card}>
      <View style={styles.headRow}>
        <Text style={styles.title}>Trends</Text>
        <Toggle options={RANGES} value={range} onChange={(r) => {
          setRange(r);
          setSelected(null);
        }} small />
      </View>
      <Toggle options={VIEWS} value={view} onChange={(v) => {
          setView(v);
          setSelected(null);
        }} />

      {empty ? (
        <View style={styles.empty}>
          <Text style={styles.muted}>
            No recorded spending or income yet. Add expenses on the Money tab or upload a bank statement to see your
            trends.
          </Text>
          <Pressable onPress={() => router.push('/money')} accessibilityRole="button">
            <Text style={styles.link}>Add an expense ›</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <View style={styles.tiles}>
            {tiles.map((tile) => (
              <View key={tile.label} style={styles.tile}>
                <Text style={styles.tileLabel}>{tile.label}</Text>
                <Text style={[styles.tileValue, tile.tone && { color: tile.tone }]} numberOfLines={1} adjustsFontSizeToFit>
                  {tile.value}
                </Text>
                {!!tile.note && <Text style={styles.tileNote}>{tile.note}</Text>}
                <Badge source={tile.source} />
              </View>
            ))}
          </View>

          {view === 'both' && (
            <View style={styles.legend}>
              <LegendItem color={theme.chart(SERIES.earned)} label="Earned" />
              <LegendItem color={theme.chart(SERIES.spent)} label="Spent" />
            </View>
          )}

          <BarChart
            series={t.series}
            view={view}
            expected={view !== 'spent' ? t.expectedIncome : 0}
            currency={profile.currency}
            selected={selected}
            onSelect={(k) => setSelected((cur) => (cur === k ? null : k))}
          />

          <Text style={styles.detail} accessibilityLiveRegion="polite">
            {point ? detailFor(point, view, money) : 'Tap a month to see its figures.'}
          </Text>

          {view !== 'earned' && t.categories.length > 0 && (
            <View style={styles.cats}>
              <Text style={styles.subTitle}>Where it went · {RANGES.find((r) => r.id === range)?.label}</Text>
              {t.categories.slice(0, 5).map((c) => {
                const share = t.totalSpent > 0 ? c.total / t.totalSpent : 0;
                return (
                  <View key={c.id} style={styles.catRow}>
                    <View style={styles.catTop}>
                      <Text style={styles.catLabel} numberOfLines={1}>
                        {c.emoji} {c.label}
                      </Text>
                      <Text style={styles.catShare}>{Math.round(share * 100)}%</Text>
                      <Text style={styles.catValue}>{money(c.total)}</Text>
                    </View>
                    <View style={styles.track}>
                      <View style={[styles.fill, { width: `${Math.max(share * 100, 2)}%`, backgroundColor: colorFor(theme, c.id) }]} />
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </>
      )}
    </GlassCard>
  );
}

const bothEarned = (series: MonthPoint[]) =>
  series.filter((m) => m.hasSpending && m.hasEarning).reduce((t, m) => t + m.earned, 0) || 1;

function detailFor(m: MonthPoint, view: View_, money: (n: number) => string) {
  const spent = m.hasSpending ? `spent ${money(m.spent)}` : 'no spending recorded';
  const earned = m.hasEarning ? `earned ${money(m.earned)}` : 'no income recorded';
  if (view === 'spent') return `${m.label}: ${spent}`;
  if (view === 'earned') return `${m.label}: ${earned}`;
  const net = m.hasSpending && m.hasEarning ? ` · ${m.earned >= m.spent ? 'kept' : 'short'} ${money(Math.abs(m.earned - m.spent))}` : '';
  return `${m.label}: ${earned}, ${spent}${net}`;
}

// ---- Chart -------------------------------------------------------------------

const HEIGHT = 180;
const AXIS = 46; // room for y labels
const BOTTOM = 22; // room for month labels
const TOP = 10;

/** Rounded top corners only, anchored to the baseline. */
function barPath(x: number, y: number, w: number, h: number) {
  const r = Math.min(4, w / 2, h);
  return `M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h} Z`;
}

/** A "nice" axis maximum: 1, 2, 2.5 or 5 × 10ⁿ above the value. */
function niceMax(v: number) {
  if (v <= 0) return 100;
  const p = 10 ** Math.floor(Math.log10(v));
  return ([1, 2, 2.5, 5, 10].find((m) => m * p >= v) ?? 10) * p;
}

function BarChart({
  series,
  view,
  expected,
  currency,
  selected,
  onSelect,
}: {
  series: MonthPoint[];
  view: View_;
  expected: number;
  currency: string;
  selected: string | null;
  onSelect: (key: string) => void;
}) {
  const { c } = useTheme();
  const [width, setWidth] = useState(0);
  const keys = view === 'both' ? (['earned', 'spent'] as const) : ([view] as const);
  const max = niceMax(Math.max(expected, ...series.flatMap((m) => keys.map((k) => m[k]))));
  const plotW = Math.max(width - AXIS, 0);
  const plotH = HEIGHT - TOP - BOTTOM;
  const slot = series.length ? plotW / series.length : 0;
  const barW = Math.min(view === 'both' ? 12 : 22, (slot * 0.7) / keys.length);
  const y = (v: number) => TOP + plotH - (v / max) * plotH;
  const ticks = [0, max / 2, max];

  const summary = series
    .map((m) => `${m.label} ${keys.map((k) => `${k} ${Math.round(m[k])}`).join(', ')}`)
    .join('; ');

  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} accessibilityLabel={`Monthly chart. ${summary}`}>
      {width > 0 && (
        <Svg width={width} height={HEIGHT}>
          {ticks.map((v) => (
            <Line key={v} x1={AXIS} x2={width} y1={y(v)} y2={y(v)} stroke={c.tint(0.1)} strokeWidth={1} />
          ))}
          {ticks.map((v) => (
            <SvgText key={`l${v}`} x={AXIS - 6} y={y(v) + 4} fontSize={10} fill={c.muted} textAnchor="end">
              {compactMoney(v, currency)}
            </SvgText>
          ))}

          {series.map((m, i) => {
            const x0 = AXIS + i * slot;
            const groupW = barW * keys.length + (keys.length - 1) * 2;
            const start = x0 + (slot - groupW) / 2;
            const dim = selected !== null && selected !== m.key;
            return keys.map((k, j) => {
              const v = m[k];
              const has = k === 'spent' ? m.hasSpending : m.hasEarning;
              if (!has || v <= 0) return null;
              const h = Math.max(plotH - (y(v) - TOP), 2);
              return (
                <Path
                  key={`${m.key}-${k}`}
                  d={barPath(start + j * (barW + 2), TOP + plotH - h, barW, h)}
                  fill={c.chart(SERIES[k])}
                  opacity={dim ? 0.35 : 1}
                />
              );
            });
          })}

          {expected > 0 && (
            <>
              <Line
                x1={AXIS}
                x2={width}
                y1={y(expected)}
                y2={y(expected)}
                stroke={c.text}
                strokeWidth={1.5}
                strokeDasharray="4 4"
                opacity={0.6}
              />
              <SvgText x={width - 2} y={y(expected) - 5} fontSize={10} fill={c.text} textAnchor="end">
                ≈ Expected income
              </SvgText>
            </>
          )}

          {series.map((m, i) => (
            <SvgText
              key={`x${m.key}`}
              x={AXIS + i * slot + slot / 2}
              y={HEIGHT - 6}
              fontSize={10}
              fontWeight={selected === m.key ? '700' : '400'}
              fill={selected === m.key ? c.text : c.muted}
              textAnchor="middle">
              {series.length > 6 && i % 2 === 1 && selected !== m.key ? '' : m.label}
            </SvgText>
          ))}

          {/* Tap targets: the whole column, bigger than the bars. */}
          {series.map((m, i) => (
            <Rect
              key={`hit${m.key}`}
              x={AXIS + i * slot}
              y={0}
              width={slot}
              height={HEIGHT}
              fill="transparent"
              onPress={() => onSelect(m.key)}
            />
          ))}
        </Svg>
      )}
    </View>
  );
}

// ---- Bits --------------------------------------------------------------------

function Toggle<T extends string>({
  options,
  value,
  onChange,
  small,
}: {
  options: readonly { id: T; label: string }[];
  value: T;
  onChange: (id: T) => void;
  small?: boolean;
}) {
  const styles = useStyles();
  return (
    <View style={[styles.toggle, small && styles.toggleSmall]} accessibilityRole="tablist">
      {options.map((o) => {
        const on = o.id === value;
        return (
          <Pressable
            key={o.id}
            onPress={() => {
              Haptics.selectionAsync();
              onChange(o.id);
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            style={[styles.toggleItem, small && styles.toggleItemSmall, on && styles.toggleOn]}>
            <Text style={[styles.toggleText, small && styles.toggleTextSmall, on && styles.toggleTextOn]}>
              {small ? o.label.replace(' months', 'M') : o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function LegendItem({ color, label }: { color: string; label: string }) {
  const styles = useStyles();
  return (
    <View style={styles.legendItem}>
      <View style={[styles.swatch, { backgroundColor: color }]} />
      <Text style={styles.legendText}>{label}</Text>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  card: { gap: 14 },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { color: c.text, fontSize: 17, fontWeight: '700' },
  subTitle: { color: c.text, fontSize: 15, fontWeight: '600' },
  muted: { color: c.muted, fontSize: 14, lineHeight: 20 },
  link: { color: c.text, fontSize: 15, fontWeight: '700' },
  empty: { gap: 10 },
  toggle: {
    flexDirection: 'row',
    backgroundColor: c.tint(0.06),
    borderRadius: 14,
    padding: 3,
  },
  toggleSmall: { borderRadius: 12 },
  toggleItem: { flex: 1, paddingVertical: 8, borderRadius: 11, alignItems: 'center' },
  toggleItemSmall: { flex: 0, paddingVertical: 5, paddingHorizontal: 10, borderRadius: 9 },
  toggleOn: { backgroundColor: c.surface, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 4, shadowOffset: { width: 0, height: 1 } },
  toggleText: { color: c.muted, fontSize: 14, fontWeight: '600' },
  toggleTextSmall: { fontSize: 12 },
  toggleTextOn: { color: c.text },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: {
    width: '47%',
    flexGrow: 1,
    gap: 4,
    padding: 12,
    borderRadius: 16,
    backgroundColor: c.paper(0.55),
  },
  tileLabel: { color: c.muted, fontSize: 12, fontWeight: '500' },
  tileValue: { color: c.text, fontSize: 20, fontWeight: '700' },
  tileNote: { color: c.muted, fontSize: 11 },
  legend: { flexDirection: 'row', gap: 16 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 10, height: 10, borderRadius: 3 },
  legendText: { color: c.text, fontSize: 13 },
  detail: { color: c.text, fontSize: 13, textAlign: 'center', minHeight: 18 },
  cats: { gap: 10 },
  catRow: { gap: 5 },
  catTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  catLabel: { flex: 1, color: c.text, fontSize: 14 },
  catShare: { color: c.muted, fontSize: 13 },
  catValue: { color: c.text, fontSize: 14, fontWeight: '600', minWidth: 72, textAlign: 'right' },
  track: { height: 6, borderRadius: 3, backgroundColor: c.tint(0.08), overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 3 },
}));
