alter table public.book_loans
  add column if not exists current_chapter integer not null default 0;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'book_loans_current_chapter_nonnegative'
      and conrelid = 'public.book_loans'::regclass
  ) then
    alter table public.book_loans
      add constraint book_loans_current_chapter_nonnegative check (current_chapter >= 0);
  end if;
end;
$$;

create table if not exists public.reading_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 50),
  description text not null default '' check (char_length(description) <= 300),
  cover_book_id text not null,
  book_id text not null,
  book_title text not null,
  book_author text not null,
  owner_id uuid not null references auth.users(id) on delete cascade,
  invite_code text not null unique,
  is_public boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.reading_group_members (
  group_id uuid not null references public.reading_groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('admin', 'member')),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create table if not exists public.reading_group_messages (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.reading_groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 1000),
  chapter_number integer check (chapter_number is null or chapter_number >= 1),
  created_at timestamptz not null default now()
);

create index if not exists reading_group_members_user_idx
  on public.reading_group_members (user_id, joined_at desc);
create index if not exists reading_group_messages_group_created_idx
  on public.reading_group_messages (group_id, created_at desc);
create index if not exists reading_groups_public_created_idx
  on public.reading_groups (created_at desc) where is_public;

alter table public.reading_groups enable row level security;
alter table public.reading_group_members enable row level security;
alter table public.reading_group_messages enable row level security;

revoke all on public.reading_groups from anon, authenticated;
revoke all on public.reading_group_members from anon, authenticated;
revoke all on public.reading_group_messages from anon, authenticated;
grant select on public.reading_groups, public.reading_group_members to authenticated;
grant select, insert on public.reading_group_messages to authenticated;

create or replace function public.is_reading_group_member(p_group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.reading_group_members as member_row
    where member_row.group_id = p_group_id
      and member_row.user_id = (select auth.uid())
  );
$$;

create or replace function public.current_reading_group_chapter(p_group_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select loan.current_chapter
    from public.reading_groups as group_row
    join public.reading_group_members as member_row
      on member_row.group_id = group_row.id
     and member_row.user_id = (select auth.uid())
    join public.book_loans as loan
      on loan.user_id = member_row.user_id
     and loan.book_id = group_row.book_id
     and loan.returned_at is null
    where group_row.id = p_group_id
    order by loan.updated_at desc
    limit 1
  ), 0);
$$;

create or replace function public.create_reading_group(
  p_name text,
  p_description text,
  p_cover_book_id text,
  p_book_id text,
  p_book_title text,
  p_book_author text,
  p_is_public boolean default false
)
returns public.reading_groups
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_group public.reading_groups;
  v_code text;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;
  if char_length(trim(coalesce(p_name, ''))) not between 2 and 50 then
    raise exception 'Group name must have between 2 and 50 characters';
  end if;
  if char_length(coalesce(p_description, '')) > 300 then
    raise exception 'Description must have at most 300 characters';
  end if;
  if nullif(trim(coalesce(p_cover_book_id, '')), '') is null
     or nullif(trim(coalesce(p_book_id, '')), '') is null
     or nullif(trim(coalesce(p_book_title, '')), '') is null
     or nullif(trim(coalesce(p_book_author, '')), '') is null then
    raise exception 'Select a book and a cover from the catalog';
  end if;

  loop
    v_code := upper(substr(replace(pg_catalog.gen_random_uuid()::text, '-', ''), 1, 10));
    exit when not exists (select 1 from public.reading_groups where invite_code = v_code);
  end loop;

  insert into public.reading_groups (
    name, description, cover_book_id, book_id, book_title, book_author,
    owner_id, invite_code, is_public
  ) values (
    trim(p_name), trim(coalesce(p_description, '')), trim(p_cover_book_id),
    trim(p_book_id), trim(p_book_title), trim(p_book_author),
    v_user_id, v_code, coalesce(p_is_public, false)
  ) returning * into v_group;

  insert into public.reading_group_members (group_id, user_id, role)
  values (v_group.id, v_user_id, 'admin');

  return v_group;
end;
$$;

create or replace function public.join_reading_group(p_invite_code text)
returns public.reading_groups
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_group public.reading_groups;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;
  select * into v_group
  from public.reading_groups as group_row
  where group_row.invite_code = upper(trim(coalesce(p_invite_code, '')));
  if not found then
    raise exception 'Invite code not found';
  end if;
  insert into public.reading_group_members (group_id, user_id, role)
  values (v_group.id, v_user_id, 'member')
  on conflict (group_id, user_id) do nothing;
  return v_group;
end;
$$;

create or replace function public.join_public_reading_group(p_group_id uuid)
returns public.reading_groups
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_group public.reading_groups;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;
  select * into v_group
  from public.reading_groups as group_row
  where group_row.id = p_group_id and group_row.is_public;
  if not found then
    raise exception 'Public group not found';
  end if;
  insert into public.reading_group_members (group_id, user_id, role)
  values (v_group.id, v_user_id, 'member')
  on conflict (group_id, user_id) do nothing;
  return v_group;
end;
$$;

create or replace function public.get_my_reading_groups()
returns table (
  group_id uuid,
  name text,
  description text,
  cover_book_id text,
  book_id text,
  book_title text,
  book_author text,
  is_public boolean,
  owner_id uuid,
  created_at timestamptz,
  member_count bigint,
  current_chapter integer,
  current_page integer,
  total_pages integer,
  progress_percent numeric
)
language sql
stable
security definer
set search_path = ''
as $$
  select group_row.id, group_row.name, group_row.description,
         group_row.cover_book_id, group_row.book_id, group_row.book_title,
         group_row.book_author, group_row.is_public, group_row.owner_id,
         group_row.created_at, count(all_members.user_id),
         coalesce(loan.current_chapter, 0), coalesce(loan.current_page, 0),
         coalesce(loan.total_pages, 0), coalesce(loan.progress_percent, 0)
  from public.reading_group_members as my_membership
  join public.reading_groups as group_row on group_row.id = my_membership.group_id
  left join public.reading_group_members as all_members on all_members.group_id = group_row.id
  left join public.book_loans as loan
    on loan.user_id = (select auth.uid())
   and loan.book_id = group_row.book_id
   and loan.returned_at is null
  where my_membership.user_id = (select auth.uid())
  group by group_row.id, loan.current_chapter, loan.current_page,
           loan.total_pages, loan.progress_percent
  order by group_row.created_at desc;
$$;

create or replace function public.list_public_reading_groups()
returns table (
  group_id uuid,
  name text,
  description text,
  cover_book_id text,
  book_id text,
  book_title text,
  book_author text,
  created_at timestamptz,
  member_count bigint,
  is_member boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select group_row.id, group_row.name, group_row.description,
         group_row.cover_book_id, group_row.book_id, group_row.book_title,
         group_row.book_author, group_row.created_at, count(member_row.user_id),
         bool_or(member_row.user_id = (select auth.uid()))
  from public.reading_groups as group_row
  left join public.reading_group_members as member_row on member_row.group_id = group_row.id
  where group_row.is_public
  group by group_row.id
  order by group_row.created_at desc;
$$;

create or replace function public.get_reading_group_members(p_group_id uuid)
returns table (
  user_id uuid,
  display_name text,
  role text,
  joined_at timestamptz,
  current_chapter integer,
  current_page integer,
  total_pages integer,
  progress_percent numeric
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_reading_group_member(p_group_id) then
    raise exception 'Group membership required';
  end if;
  return query
  select member_row.user_id,
         coalesce(nullif(trim(profile.full_name), ''), 'Membro'),
         member_row.role, member_row.joined_at,
         loan.current_chapter, loan.current_page, loan.total_pages,
         loan.progress_percent
  from public.reading_group_members as member_row
  left join public.profiles as profile on profile.id = member_row.user_id
  left join public.book_loans as loan
    on loan.user_id = member_row.user_id
   and loan.book_id = (select group_row.book_id from public.reading_groups as group_row where group_row.id = p_group_id)
   and loan.returned_at is null
  where member_row.group_id = p_group_id
  order by member_row.role desc, member_row.joined_at asc;
end;
$$;

create policy "Members can read their groups"
  on public.reading_groups for select to authenticated
  using (public.is_reading_group_member(id));

create policy "Members can read their membership roster"
  on public.reading_group_members for select to authenticated
  using (public.is_reading_group_member(group_id));

create policy "Members can read non-spoiler group messages"
  on public.reading_group_messages for select to authenticated
  using (
    public.is_reading_group_member(group_id)
    and (
      chapter_number is null
      or chapter_number <= public.current_reading_group_chapter(group_id)
    )
  );

create policy "Members can send group messages up to their chapter"
  on public.reading_group_messages for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and public.is_reading_group_member(group_id)
    and (
      chapter_number is null
      or chapter_number <= public.current_reading_group_chapter(group_id)
    )
  );

revoke execute on function public.is_reading_group_member(uuid) from public, anon;
revoke execute on function public.current_reading_group_chapter(uuid) from public, anon;
revoke execute on function public.create_reading_group(text, text, text, text, text, text, boolean) from public, anon;
revoke execute on function public.join_reading_group(text) from public, anon;
revoke execute on function public.join_public_reading_group(uuid) from public, anon;
revoke execute on function public.get_my_reading_groups() from public, anon;
revoke execute on function public.list_public_reading_groups() from public, anon;
revoke execute on function public.get_reading_group_members(uuid) from public, anon;
grant execute on function public.is_reading_group_member(uuid) to authenticated;
grant execute on function public.current_reading_group_chapter(uuid) to authenticated;
grant execute on function public.create_reading_group(text, text, text, text, text, text, boolean) to authenticated;
grant execute on function public.join_reading_group(text) to authenticated;
grant execute on function public.join_public_reading_group(uuid) to authenticated;
grant execute on function public.get_my_reading_groups() to authenticated;
grant execute on function public.list_public_reading_groups() to authenticated;
grant execute on function public.get_reading_group_members(uuid) to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'reading_group_messages'
    ) then
      alter publication supabase_realtime add table public.reading_group_messages;
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'book_loans'
    ) then
      alter publication supabase_realtime add table public.book_loans;
    end if;
  end if;
end;
$$;
