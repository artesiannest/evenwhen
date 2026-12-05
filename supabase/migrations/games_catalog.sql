begin;

create table if not exists public.games (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  cover_url text not null check (char_length(cover_url) <= 2048 and cover_url ~ '^https://[^[:space:]]+'),
  game_url text not null check (char_length(game_url) <= 2048 and game_url ~ '^https://[^[:space:]]+'),
  created_at timestamptz not null default now()
);

alter table public.games enable row level security;
revoke all on public.games from public, anon;
grant select, insert, update, delete on public.games to authenticated;

drop policy if exists games_read on public.games;
create policy games_read on public.games for select to authenticated using (public.is_member());

drop policy if exists games_create on public.games;
create policy games_create on public.games for insert to authenticated with check (public.is_creator());

drop policy if exists games_edit on public.games;
create policy games_edit on public.games for update to authenticated using (public.is_creator()) with check (public.is_creator());

drop policy if exists games_delete on public.games;
create policy games_delete on public.games for delete to authenticated using (public.is_creator());

commit;
