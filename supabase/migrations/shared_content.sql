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
