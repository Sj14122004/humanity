import * as Haptics from 'expo-haptics';
import type { ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { GlassCard } from '@/components/setup/setup-ui';
import { makeStyles, useTheme } from '@/theme/theme';

/** A titled group of settings rows on a glass card. */
export function SettingsGroup({ title, footer, children }: { title?: string; footer?: string; children: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.group}>
      {!!title && <Text style={styles.groupTitle}>{title}</Text>}
      <GlassCard style={styles.card}>{children}</GlassCard>
      {!!footer && <Text style={styles.footer}>{footer}</Text>}
    </View>
  );
}

type RowProps = {
  icon: string;
  label: string;
  detail?: string;
  value?: string;
  onPress?: () => void;
  destructive?: boolean;
  last?: boolean;
};

/** One tappable settings row: icon, label, optional detail and value, chevron. */
export function SettingsRow({ icon, label, detail, value, onPress, destructive, last }: RowProps) {
  const { c } = useTheme();
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={[label, value, detail].filter(Boolean).join(', ')}
      style={({ pressed }) => [styles.row, !last && styles.divider, pressed && styles.pressed]}>
      <View style={[styles.icon, destructive && styles.iconDestructive]}>
        <Text style={styles.iconText}>{icon}</Text>
      </View>
      <View style={styles.flex}>
        <Text style={[styles.label, destructive && { color: c.error }]}>{label}</Text>
        {!!detail && <Text style={styles.detail}>{detail}</Text>}
      </View>
      {!!value && <Text style={styles.value}>{value}</Text>}
      {!!onPress && !destructive && <Text style={styles.chevron}>›</Text>}
    </Pressable>
  );
}

/** A settings row with an on/off switch. */
export function SettingsSwitch({
  icon,
  label,
  detail,
  value,
  onChange,
  disabled,
  last,
}: {
  icon: string;
  label: string;
  detail?: string;
  value: boolean;
  onChange: (on: boolean) => void;
  disabled?: boolean;
  last?: boolean;
}) {
  const styles = useStyles();
  const { c } = useTheme();
  return (
    <View style={[styles.row, !last && styles.divider, disabled && styles.disabled]}>
      <View style={styles.icon}>
        <Text style={styles.iconText}>{icon}</Text>
      </View>
      <View style={styles.flex}>
        <Text style={styles.label}>{label}</Text>
        {!!detail && <Text style={styles.detail}>{detail}</Text>}
      </View>
      <Switch
        value={value}
        onValueChange={(v) => {
          Haptics.selectionAsync();
          onChange(v);
        }}
        disabled={disabled}
        accessibilityLabel={label}
        trackColor={{ false: c.switchOff, true: c.ink }}
        thumbColor={Platform.OS === 'android' ? c.surface : undefined}
        ios_backgroundColor={c.switchOff}
      />
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  flex: { flex: 1 },
  group: { gap: 8 },
  groupTitle: {
    color: c.muted,
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginLeft: 6,
  },
  card: { paddingVertical: 2, paddingHorizontal: 14 },
  footer: { color: c.muted, fontSize: 13, lineHeight: 18, marginHorizontal: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, minHeight: 56 },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.tint(0.12) },
  pressed: { opacity: 0.6 },
  disabled: { opacity: 0.45 },
  icon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: c.paper(0.85),
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconDestructive: { backgroundColor: 'rgba(209, 57, 58, 0.12)' },
  iconText: { fontSize: 17 },
  label: { color: c.text, fontSize: 16, fontWeight: '500' },
  detail: { color: c.muted, fontSize: 13, lineHeight: 18, marginTop: 2 },
  value: { color: c.muted, fontSize: 15 },
  chevron: { color: c.muted, fontSize: 24, lineHeight: 26, marginLeft: 2 },
}));

/** A row of mutually exclusive options, e.g. System / Light / Dark. */
export function SettingsSegmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly { id: T; label: string; icon?: string }[];
  value: T;
  onChange: (id: T) => void;
}) {
  const styles = useSegmentStyles();
  return (
    <View style={styles.wrap} accessibilityRole="radiogroup">
      {options.map((o) => {
        const on = o.id === value;
        return (
          <Pressable
            key={o.id}
            onPress={() => {
              Haptics.selectionAsync();
              onChange(o.id);
            }}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            style={[styles.item, on && styles.on]}>
            {!!o.icon && <Text style={styles.icon}>{o.icon}</Text>}
            <Text style={[styles.label, on && styles.labelOn]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const useSegmentStyles = makeStyles((c) => ({
  wrap: { flexDirection: 'row', backgroundColor: c.tint(0.06), borderRadius: 16, padding: 4, marginVertical: 10 },
  item: { flex: 1, alignItems: 'center', gap: 4, paddingVertical: 10, borderRadius: 12 },
  on: {
    backgroundColor: c.surface,
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
  },
  icon: { fontSize: 18 },
  label: { color: c.muted, fontSize: 13, fontWeight: '600' },
  labelOn: { color: c.text },
}));
