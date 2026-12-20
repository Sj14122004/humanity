-- Nemo: each user's financial profile and conversations with Nemo.
-- Row-level security means a signed-in user can only read and change their own rows.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null default '',
  -- The whole financial profile (answers, statement transactions, expenses,
  -- budgets, goals, notification settings), as the app uses it.
  data jsonb not null default '{}'::jsonb,
  setup_completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.conversations (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  messages jsonb not null default '[]'::jsonb,
  state jsonb not null default '{}'::jsonb,
  topics text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index conversations_user_updated on public.conversations (user_id, updated_at desc);

alter table public.profiles enable row level security;
alter table public.conversations enable row level security;

create policy "Own profile: read" on public.profiles for select to authenticated using ((select auth.uid()) = id);
create policy "Own profile: create" on public.profiles for insert to authenticated with check ((select auth.uid()) = id);
create policy "Own profile: update" on public.profiles for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

create policy "Own conversations: read" on public.conversations for select to authenticated using ((select auth.uid()) = user_id);
create policy "Own conversations: create" on public.conversations for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Own conversations: update" on public.conversations for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Own conversations: delete" on public.conversations for delete to authenticated using ((select auth.uid()) = user_id);

-- Lets a signed-in user delete their own account (profile and chats go with it).
create function public.delete_my_account()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from auth.users where id = (select auth.uid());
$$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
