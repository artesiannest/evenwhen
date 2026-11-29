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
