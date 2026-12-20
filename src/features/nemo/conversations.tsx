import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';

import type { NemoMood } from '@/components/nemo/nemo';
import { useAuth } from '@/features/auth/auth-provider';
import type { FinancialProfile } from '@/features/finance/profile';
import { supabase } from '@/lib/supabase';

import { respond, type ConversationState, type Intent, type NemoAction, type PastConversation } from './brain';

export type ChatMessage = {
  id: string;
  role: 'user' | 'nemo';
  text: string;
  at: string;
  mood?: NemoMood;
  suggestions?: string[];
  actions?: NemoAction[];
};

export type Conversation = {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: ChatMessage[];
  state: ConversationState;
  topics: Intent[];
};

const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

/**
 * Ask Nemo a question. This is the one place answers come from, so a language
 * model (behind your own server) can replace the on-device engine later.
 * The short pause gives Nemo's "thinking" animation a moment to show.
 */
export async function askNemo(
  question: string,
  profile: FinancialProfile,
  conversation: Conversation,
  history: Conversation[],
) {
  const past: PastConversation[] = history
    .filter((c) => c.id !== conversation.id && c.messages.some((m) => m.role === 'user'))
    .map((c) => ({ title: c.title, topics: c.topics, updatedAt: c.updatedAt }));
  await new Promise((r) => setTimeout(r, 550 + Math.min(question.length * 8, 450)));
  return respond(question, profile, conversation.state, past);
}

type Store = {
  loaded: boolean;
  conversations: Conversation[];
  create: (opening: ChatMessage) => Conversation;
  save: (conversation: Conversation) => void;
  remove: (id: string) => void;
  removeAll: () => void;
};

const ConversationsContext = createContext<Store | null>(null);

type Row = {
  id: string;
  title: string;
  messages: ChatMessage[];
  state: ConversationState;
  topics: Intent[];
  created_at: string;
  updated_at: string;
};

const fromRow = (r: Row): Conversation => ({
  id: r.id,
  title: r.title,
  messages: r.messages,
  state: r.state,
  topics: r.topics,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

const toRow = (c: Conversation, userId: string) => ({
  id: c.id,
  user_id: userId,
  title: c.title,
  messages: c.messages,
  state: c.state,
  topics: c.topics,
  created_at: c.createdAt,
  updated_at: c.updatedAt,
});

const byRecent = (a: Conversation, b: Conversation) => b.updatedAt.localeCompare(a.updatedAt);

/** The signed-in user's conversations with Nemo, saved in the `conversations` table. */
export function ConversationsProvider({ children }: { children: ReactNode }) {
  const { state } = useAuth();
  const userId = state.status === 'signedIn' ? state.user.id : null;
  // Remembers which user the loaded list belongs to, so switching accounts reloads it.
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const loaded = !!userId && loadedFor === userId;

  useEffect(() => {
    if (!userId) return;
    let live = true;
    supabase
      .from('conversations')
      .select('id, title, messages, state, topics, created_at, updated_at')
      .order('updated_at', { ascending: false })
      .then(({ data }) => {
        if (!live) return;
        setConversations(((data as Row[] | null) ?? []).map(fromRow));
        setLoadedFor(userId);
      });
    return () => {
      live = false;
    };
  }, [userId]);

  const create = useCallback(
    (opening: ChatMessage) => {
      const now = new Date().toISOString();
      const conversation: Conversation = {
        id: newId(),
        title: 'New conversation',
        createdAt: now,
        updatedAt: now,
        messages: [opening],
        state: {},
        topics: [],
      };
      setConversations((list) => [conversation, ...list]);
      // Saved to the server by the first save() with the user's message.
      return conversation;
    },
    [],
  );

  const save = useCallback(
    (conversation: Conversation) => {
      if (!userId) return;
      setConversations((list) => [conversation, ...list.filter((c) => c.id !== conversation.id)].sort(byRecent));
      supabase
        .from('conversations')
        .upsert(toRow(conversation, userId))
        .then(() => {});
    },
    [userId],
  );

  const remove = useCallback((id: string) => {
    setConversations((list) => list.filter((c) => c.id !== id));
    supabase
      .from('conversations')
      .delete()
      .eq('id', id)
      .then(() => {});
  }, []);

  const removeAll = useCallback(() => {
    if (!userId) return;
    setConversations([]);
    supabase
      .from('conversations')
      .delete()
      .eq('user_id', userId)
      .then(() => {});
  }, [userId]);

  const value = useMemo(
    () => ({ loaded, conversations: loaded ? conversations : [], create, save, remove, removeAll }),
    [loaded, conversations, create, save, remove, removeAll],
  );
  return <ConversationsContext value={value}>{children}</ConversationsContext>;
}

export function useConversations() {
  const ctx = use(ConversationsContext);
  if (!ctx) throw new Error('useConversations must be used inside <ConversationsProvider>');
  return ctx;
}

export const message = (role: ChatMessage['role'], text: string, extra: Partial<ChatMessage> = {}): ChatMessage => ({
  id: newId(),
  role,
  text,
  at: new Date().toISOString(),
  ...extra,
});

/** A short title from the first question. */
export const titleFrom = (question: string) => {
  const t = question.trim().replace(/\s+/g, ' ');
  return t.length > 48 ? `${t.slice(0, 45)}…` : t;
};
