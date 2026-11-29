-- Run once on the existing Even When project; safe to repeat.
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
