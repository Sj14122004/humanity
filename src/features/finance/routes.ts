import type { Href } from 'expo-router';

import type { SectionId } from './profile';

/** Link to one setup section screen. */
export const sectionHref = (section: SectionId): Href => ({
  pathname: '/setup/[section]',
  params: { section },
});

/** The setup hub (checklist). */
export const SETUP_HUB = '/setup' as Href;

/** A conversation with Nemo; "new" starts a fresh one. */
export const nemoChat = (id: string): Href => ({ pathname: '/nemo/[id]', params: { id } });

/** The list of past conversations with Nemo. */
export const NEMO_HISTORY = '/nemo' as Href;

/** Settings (opened from the avatar on Home), and its sub-pages. */
export const SETTINGS = '/settings' as Href;
export type SettingsPage = 'profile' | 'notifications' | 'security' | 'privacy';
export const settingsPage = (page: SettingsPage) => `/account/${page}` as Href;
