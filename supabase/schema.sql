-- Run once in your own Supabase SQL editor. Disable public sign-ups in Auth settings.
create table public.profiles(id uuid primary key references auth.users on delete cascade,role text not null check(role in ('creator','recipient')));
create table public.entries(id uuid primary key,user_id uuid not null references auth.users on delete cascade,kind text not null check(kind in ('check','journal')),text text not null check(length(trim(text)) between 1 and 4000),mood text,shared boolean not null default false,photo_path text,created_at timestamptz not null default now(),check(kind='check' or (not shared and photo_path is null)),check(photo_path is null or photo_path=user_id::text||'/'||id::text||'.jpg'));
create table public.letters(id uuid primary key default gen_random_uuid(),title text not null,body text not null,created_at timestamptz default now());
create table public.knowledge(id bigint generated always as identity primary key,source text not null,topics text not null,note text not null,search tsvector generated always as (to_tsvector('simple',topics||' '||note)) stored);
create index knowledge_search on public.knowledge using gin(search);
alter table public.profiles enable row level security;
alter table public.entries enable row level security;
alter table public.letters enable row level security;
alter table public.knowledge enable row level security;
create function public.is_creator() returns boolean language sql stable security definer set search_path='' as $$select exists(select 1 from public.profiles where id=auth.uid() and role='creator')$$;
create function public.is_member() returns boolean language sql stable security definer set search_path='' as $$select exists(select 1 from public.profiles where id=auth.uid())$$;
revoke all on function public.is_creator() from public; grant execute on function public.is_creator() to authenticated;
revoke all on function public.is_member() from public; grant execute on function public.is_member() to authenticated;
create policy own_profile on public.profiles for select to authenticated using(id=auth.uid());
create policy see_entries on public.entries for select to authenticated using(user_id=auth.uid() or (shared and public.is_creator()));
create policy add_entries on public.entries for insert to authenticated with check(user_id=auth.uid() and public.is_member() and (photo_path is null or exists(select 1 from storage.objects where bucket_id='moments' and name=photo_path and owner_id=auth.uid()::text)));
create policy delete_entries on public.entries for delete to authenticated using(user_id=auth.uid());
create policy read_letters on public.letters for select to authenticated using(public.is_creator() or exists(select 1 from public.entries e where e.user_id=auth.uid() and e.kind='check' and e.photo_path is not null));
create policy write_letters on public.letters for insert to authenticated with check(public.is_creator());
create policy read_knowledge on public.knowledge for select to authenticated using(public.is_member());
create function public.find_knowledge(query_text text) returns table(source text,note text) language sql stable security invoker as $$select k.source,k.note from public.knowledge k where k.search @@ websearch_to_tsquery('simple',query_text) order by ts_rank(k.search,websearch_to_tsquery('simple',query_text)) desc limit 4$$;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('moments','moments',false,3000000,array['image/jpeg']);
create policy own_photos_insert on storage.objects for insert to authenticated with check(bucket_id='moments' and (storage.foldername(name))[1]=auth.uid()::text and public.is_member());
create policy own_photos_read on storage.objects for select to authenticated using(bucket_id='moments' and ((storage.foldername(name))[1]=auth.uid()::text or (public.is_creator() and exists(select 1 from public.entries e where e.photo_path=name and e.shared))));
create policy own_photos_delete on storage.objects for delete to authenticated using(bucket_id='moments' and (storage.foldername(name))[1]=auth.uid()::text);
create table public.ai_usage(user_id uuid references auth.users on delete cascade, day date, calls integer not null default 0,primary key(user_id,day));
alter table public.ai_usage enable row level security;
create function public.take_ai_quota() returns boolean language plpgsql security definer set search_path='' as $$declare n integer;begin if not public.is_member() then return false;end if;insert into public.ai_usage(user_id,day,calls) values(auth.uid(),current_date,1) on conflict(user_id,day) do update set calls=public.ai_usage.calls+1 where public.ai_usage.calls<30 returning calls into n;return n is not null;end$$;
revoke all on function public.take_ai_quota() from public; grant execute on function public.take_ai_quota() to authenticated;
insert into public.letters(title,body) values ('For an ordinary day','Even the quietest moments of your life are worth remembering. I hope you find a little joy in the ordinary today.'),('Just because','There does not have to be a special occasion to remind someone they matter.'),('Before you sleep','May tonight be gentle with your thoughts.');

-- First-login letter account-level acknowledgement.
alter table public.profiles add column if not exists first_letter_seen_at timestamptz;
create or replace function public.acknowledge_first_letter()
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then return false; end if;
 update public.profiles set first_letter_seen_at=coalesce(first_letter_seen_at,now())
 where id=auth.uid() and role='recipient';
 return found;
end;
$$;
revoke all on function public.acknowledge_first_letter() from public;
grant execute on function public.acknowledge_first_letter() to authenticated;
-- Explicit recipient-controlled sharing only. Existing private entries stay private.
create or replace function public.set_moment_sharing(entry_id uuid,share_with_creator boolean)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not exists(select 1 from public.profiles where id=auth.uid() and role='recipient') then return false; end if;
 update public.entries set shared=share_with_creator where id=entry_id and user_id=auth.uid() and kind='check';
 return found;
end;
$$;
revoke all on function public.set_moment_sharing(uuid,boolean) from public;
grant execute on function public.set_moment_sharing(uuid,boolean) to authenticated;
create table if not exists public.shared_notes(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users on delete cascade,
 kind text not null check(kind in ('diary','chat','note')),
 body text not null check(length(trim(body)) between 1 and 4000),
 created_at timestamptz not null default now()
);
alter table public.shared_notes enable row level security;
drop policy if exists shared_notes_read on public.shared_notes;
create policy shared_notes_read on public.shared_notes for select to authenticated using(user_id=auth.uid() or public.is_creator());
drop policy if exists shared_notes_send on public.shared_notes;
create policy shared_notes_send on public.shared_notes for insert to authenticated with check(user_id=auth.uid() and exists(select 1 from public.profiles where id=auth.uid() and role='recipient'));
drop policy if exists shared_notes_revoke on public.shared_notes;
create policy shared_notes_revoke on public.shared_notes for delete to authenticated using(user_id=auth.uid());
revoke all on public.shared_notes from anon;
grant select,insert,delete on public.shared_notes to authenticated;
-- Creator-managed published content. Never grants write access to recipient entries.
create table if not exists public.message_overrides(
 collection text not null check(collection in ('open','joys','moods','letters','sections')),
 category text not null check(length(category) between 1 and 120),
 slot integer not null check(slot>=0 and slot<=1000000),
 title text not null check(length(trim(title)) between 1 and 200),
 body text not null check(length(trim(body)) between 1 and 5000),
 hidden boolean not null default false,
 updated_at timestamptz not null default now(),
 primary key(collection,category,slot)
);
alter table public.message_overrides enable row level security;
drop policy if exists message_overrides_read on public.message_overrides;
create policy message_overrides_read on public.message_overrides for select to authenticated using(public.is_member());
drop policy if exists message_overrides_create on public.message_overrides;
create policy message_overrides_create on public.message_overrides for insert to authenticated with check(public.is_creator());
drop policy if exists message_overrides_edit on public.message_overrides;
create policy message_overrides_edit on public.message_overrides for update to authenticated using(public.is_creator()) with check(public.is_creator());
drop policy if exists message_overrides_delete on public.message_overrides;
create policy message_overrides_delete on public.message_overrides for delete to authenticated using(public.is_creator());
revoke all on public.message_overrides from anon;
grant select,insert,update,delete on public.message_overrides to authenticated;
drop policy if exists letters_update_creator on public.letters;
create policy letters_update_creator on public.letters for update to authenticated using(public.is_creator()) with check(public.is_creator());
drop policy if exists letters_delete_creator on public.letters;
create policy letters_delete_creator on public.letters for delete to authenticated using(public.is_creator());
grant select,insert,update,delete on public.letters to authenticated;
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
