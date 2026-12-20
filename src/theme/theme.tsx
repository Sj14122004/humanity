import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, use, useEffect, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, useColorScheme } from 'react-native';

/**
 * Light and dark themes. Every screen takes its colours from here, so the
 * whole app switches together. Light mode keeps the original misty-sky look;
 * dark mode is the same scene at night.
 */

export type Scheme = 'light' | 'dark';
export type Appearance = 'system' | Scheme;

export type Palette = {
  scheme: Scheme;
  /** Screen background behind the sky. */
  bg: string;
  text: string;
  muted: string;
  placeholder: string;
  /** Frosted glass cards. */
  glass: string;
  glassBorder: string;
  card: string;
  /** Solid surfaces: inputs, chat bubbles, selected toggles. */
  surface: string;
  /** The strong button colour (black in light mode, white in dark), and text on it. */
  ink: string;
  onInk: string;
  error: string;
  success: string;
  warning: string;
  /** Accent for links, meters and selection. */
  accent: string;
  overlay: string;
  /** A light "paper" tint at the given opacity (white in light mode, slate in dark). */
  paper: (alpha: number) => string;
  /** An "ink" tint at the given opacity, for hairlines and tracks. */
  tint: (alpha: number) => string;
  /** Bars pinned to the bottom (chat input, setup buttons). */
  bar: string;
  errorBg: string;
  successBg: string;
  switchOff: string;
  /** A chart colour stepped for this theme (validated light and dark slots). */
  chart: (lightHex: string) => string;
};

// Validated categorical slots: light value -> dark value (dataviz reference palette).
const CHART_DARK: Record<string, string> = {
  '#257de0': '#338ced',
  '#f47230': '#e76624',
  '#00b894': '#00a888',
  '#f2a600': '#d28e05',
  '#ee7fac': '#e24d8b',
  '#008a17': '#0aac23',
  '#6a4ce2': '#9887ef',
  '#ec4647': '#eb6263',
  '#9aa3ad': '#7d8794',
  '#4b5563': '#8a94a3',
};

export const LIGHT: Palette = {
  scheme: 'light',
  bg: '#dde6e9',
  text: '#0b0f19',
  muted: '#5b6672',
  placeholder: '#98a2ad',
  glass: 'rgba(255, 255, 255, 0.62)',
  glassBorder: 'rgba(255, 255, 255, 0.9)',
  card: 'rgba(255, 255, 255, 0.5)',
  surface: '#ffffff',
  ink: '#000000',
  onInk: '#ffffff',
  error: '#d1393a',
  success: '#1f8a4c',
  warning: '#b97f00',
  accent: '#3a6bff',
  overlay: 'rgba(11, 22, 64, 0.45)',
  paper: (a) => `rgba(255, 255, 255, ${a})`,
  tint: (a) => `rgba(11, 15, 25, ${a})`,
  bar: 'rgba(240, 245, 247, 0.92)',
  errorBg: 'rgba(255, 228, 228, 0.85)',
  successBg: 'rgba(222, 247, 232, 0.85)',
  switchOff: '#c9d2d9',
  chart: (hex) => hex,
};

export const DARK: Palette = {
  scheme: 'dark',
  bg: '#060b16',
  text: '#eef2f7',
  muted: '#9aa6b4',
  placeholder: '#6c7887',
  glass: 'rgba(24, 33, 50, 0.72)',
  glassBorder: 'rgba(255, 255, 255, 0.10)',
  card: 'rgba(255, 255, 255, 0.06)',
  surface: '#1a2335',
  ink: '#f2f5f9',
  onInk: '#0b0f19',
  error: '#ff6b6b',
  success: '#45d17a',
  warning: '#f2b33d',
  accent: '#6f95ff',
  overlay: 'rgba(0, 0, 0, 0.6)',
  // Translucent whites become translucent slate, so glass stays glass at night.
  paper: (a) => (a >= 0.99 ? '#1a2335' : `rgba(36, 48, 70, ${Math.min(0.95, a * 0.9)})`),
  tint: (a) => `rgba(255, 255, 255, ${a})`,
  bar: 'rgba(8, 13, 24, 0.94)',
  errorBg: 'rgba(255, 107, 107, 0.16)',
  successBg: 'rgba(69, 209, 122, 0.16)',
  switchOff: '#3a4558',
  chart: (hex) => CHART_DARK[hex.toLowerCase()] ?? hex,
};

const KEY = 'nemo.appearance.v1';

type ThemeValue = { c: Palette; scheme: Scheme; appearance: Appearance; setAppearance: (a: Appearance) => void };

const ThemeContext = createContext<ThemeValue>({ c: LIGHT, scheme: 'light', appearance: 'system', setAppearance: () => {} });

export function AppThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [appearance, setAppearanceState] = useState<Appearance>('system');

  useEffect(() => {
    AsyncStorage.getItem(KEY).then((v) => {
      if (v === 'light' || v === 'dark' || v === 'system') setAppearanceState(v);
    });
  }, []);

  const scheme: Scheme = appearance === 'system' ? (system === 'dark' ? 'dark' : 'light') : appearance;
  const value = useMemo<ThemeValue>(
    () => ({
      c: scheme === 'dark' ? DARK : LIGHT,
      scheme,
      appearance,
      setAppearance: (a) => {
        setAppearanceState(a);
        AsyncStorage.setItem(KEY, a).catch(() => {});
      },
    }),
    [scheme, appearance],
  );
  return <ThemeContext value={value}>{children}</ThemeContext>;
}

export const useTheme = () => use(ThemeContext);

/**
 * Styles that depend on the theme. Use like StyleSheet.create, then call the
 * returned hook inside the component: `const styles = useStyles();`.
 */
// Mirrors StyleSheet.create's own signature, so style values keep their literal types.
type Styles = Parameters<typeof StyleSheet.create>[0];
export function makeStyles<S extends Styles>(build: (c: Palette) => S & Styles) {
  const sheets: Record<Scheme, Readonly<S>> = { light: StyleSheet.create(build(LIGHT)), dark: StyleSheet.create(build(DARK)) };
  return function useStyles(): Readonly<S> {
    return sheets[useTheme().scheme];
  };
}
