create or replace function public.leave_reading_group(p_group_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_owner_id uuid;
  v_next_owner_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  select group_row.owner_id into v_owner_id
  from public.reading_groups as group_row
  where group_row.id = p_group_id
  for update;

  if not found then
    raise exception 'Reading group not found';
  end if;

  if not exists (
    select 1 from public.reading_group_members as member_row
    where member_row.group_id = p_group_id and member_row.user_id = v_user_id
  ) then
    raise exception 'Group membership required';
  end if;

  if v_owner_id = v_user_id then
    select member_row.user_id into v_next_owner_id
    from public.reading_group_members as member_row
    where member_row.group_id = p_group_id and member_row.user_id <> v_user_id
    order by member_row.joined_at asc
    limit 1;

    if v_next_owner_id is null then
      delete from public.reading_groups where id = p_group_id;
      return;
    end if;

    update public.reading_groups set owner_id = v_next_owner_id where id = p_group_id;
    update public.reading_group_members set role = 'admin'
    where group_id = p_group_id and user_id = v_next_owner_id;
  end if;

  delete from public.reading_group_members
  where group_id = p_group_id and user_id = v_user_id;
end;
$$;

revoke execute on function public.leave_reading_group(uuid) from public, anon;
grant execute on function public.leave_reading_group(uuid) to authenticated;
