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
begin;

alter table public.games add column if not exists cover_path text;
alter table public.games alter column cover_url drop not null;
alter table public.games drop constraint if exists games_has_cover;
alter table public.games add constraint games_has_cover
  check (cover_url is not null or cover_path is not null);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('game-covers', 'game-covers', false, 5242880,
        array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists game_covers_read on storage.objects;
create policy game_covers_read on storage.objects for select to authenticated
  using (bucket_id = 'game-covers' and public.is_member());

drop policy if exists game_covers_create on storage.objects;
create policy game_covers_create on storage.objects for insert to authenticated
  with check (bucket_id = 'game-covers' and public.is_creator());

drop policy if exists game_covers_delete on storage.objects;
create policy game_covers_delete on storage.objects for delete to authenticated
  using (bucket_id = 'game-covers' and public.is_creator());

commit;
