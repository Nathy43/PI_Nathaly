create table if not exists public.book_loans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  book_id text not null,
  book_title text not null,
  borrowed_at timestamptz not null default now(),
  returned_at timestamptz,
  started_at timestamptz,
  last_position text,
  current_page integer not null default 1 check (current_page >= 1),
  total_pages integer not null default 1 check (total_pages >= 1),
  progress_percent numeric(5,2) not null default 0 check (progress_percent >= 0 and progress_percent <= 100),
  updated_at timestamptz not null default now()
);

create unique index if not exists book_loans_one_active_copy
  on public.book_loans (user_id, book_id)
  where returned_at is null;

create index if not exists book_loans_user_active
  on public.book_loans (user_id, borrowed_at desc)
  where returned_at is null;

alter table public.book_loans enable row level security;
grant select, insert, update on public.book_loans to authenticated;

drop policy if exists "Users can read their own book loans" on public.book_loans;
create policy "Users can read their own book loans"
  on public.book_loans for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can borrow books for themselves" on public.book_loans;
create policy "Users can borrow books for themselves"
  on public.book_loans for insert to authenticated
  with check ((select auth.uid()) = user_id and returned_at is null);

drop policy if exists "Users can update their own book loans" on public.book_loans;
create policy "Users can update their own book loans"
  on public.book_loans for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

insert into storage.buckets (id, name, public)
values ('book-content', 'book-content', false)
on conflict (id) do update set public = false;

drop policy if exists "Borrowers can read active book files" on storage.objects;
create policy "Borrowers can read active book files"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'book-content'
    and exists (
      select 1
      from public.book_loans loan
      where loan.user_id = (select auth.uid())
        and loan.book_id = (storage.foldername(name))[1]
        and loan.returned_at is null
    )
  );
