-- Studio Sync: tables, checks and who can read them.
-- The checks mirror src/data/validate.ts. Checks that span rows are in the save functions, in the next file.

create schema private;
revoke all on schema private from public;

-- The only place the owner's user ID is kept. One row at most.
create table private.owner (
  only_one boolean primary key default true check (only_one),
  user_id uuid not null references auth.users (id)
);
revoke all on private.owner from public;

create function private.is_owner() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from private.owner where user_id = (select auth.uid())) $$;

-- Dated weekdays, in order, at least two days each: [{"from": "2027-01-01", "days": [1, 3]}]
create function private.good_schedules(s jsonb) returns boolean
language plpgsql immutable set search_path = ''
as $$
declare
  item jsonb;
  previous text := '';
begin
  if jsonb_typeof(s) <> 'array' or jsonb_array_length(s) = 0 then return false; end if;
  for item in select value from jsonb_array_elements(s) loop
    if jsonb_typeof(item) <> 'object' or coalesce(item ->> 'from', '') !~ '^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$' then return false; end if;
    if (item ->> 'from') collate "C" <= previous collate "C" then return false; end if;
    previous := item ->> 'from';
    if jsonb_typeof(item -> 'days') is distinct from 'array' then return false; end if;
    if exists (select 1 from jsonb_array_elements(item -> 'days') d where d.value::text !~ '^[0-6]$') then return false; end if;
    if (select count(distinct d.value) from jsonb_array_elements(item -> 'days') d) < 2 then return false; end if;
  end loop;
  return true;
end $$;

-- `position` keeps the order rows were added in, which loading in pages relies on.
-- Links are checked once a whole save is in, so the order of writes inside it doesn't matter.

create table public.settings (
  only_one boolean primary key default true check (only_one),
  -- Goes up with every save. A save based on an older revision is refused.
  revision bigint not null default 1,
  -- DATA_VERSION in src/data/migrate.ts.
  data_version integer not null,
  term_fee bigint not null check (term_fee between 0 and 9007199254740991),
  class_count integer not null check (class_count >= 1),
  extra_class_charge bigint not null check (extra_class_charge between 0 and 9007199254740991),
  join_rule text not null check (join_rule in ('part', 'full')),
  billing_start_month text not null check (billing_start_month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  credit_expiry_months integer,
  institute_name text not null,
  -- Only the save functions change this, and it never goes down.
  next_receipt_no bigint not null check (next_receipt_no >= 1)
);

create table public.students (
  id text primary key check (id <> ''),
  position bigint generated always as identity unique,
  name text not null check (name <> ''),
  phone text not null,
  join_date date not null,
  opening_balance bigint not null check (opening_balance between 0 and 9007199254740991),
  opening_credits integer not null check (opening_credits between 0 and 99)
);

create table public.batches (
  id text primary key check (id <> ''),
  position bigint generated always as identity unique,
  level text not null check (level in ('Beginners', 'Intermediate', 'Advanced')),
  schedules jsonb not null check (private.good_schedules(schedules)),
  time text not null check (time ~ '^([01]\d|2[0-3]):[0-5]\d$'),
  seats integer not null check (seats >= 1)
);

create table public.enrolments (
  id text primary key check (id <> ''),
  position bigint generated always as identity unique,
  student_id text not null references public.students deferrable initially deferred,
  batch_id text not null references public.batches deferrable initially deferred,
  start_date date not null,
  end_date date
);
create index on public.enrolments (student_id);
create index on public.enrolments (batch_id);

create table public.holidays (
  date date primary key,
  position bigint generated always as identity unique,
  name text not null
);

create table public.sessions (
  id text primary key,
  position bigint generated always as identity unique,
  batch_id text not null references public.batches deferrable initially deferred,
  date date not null,
  status text not null check (status in ('scheduled', 'cancelled')),
  marked boolean not null,
  unique (batch_id, date),
  check (id = batch_id || '|' || lpad(extract(year from date)::text, 4, '0') || '-' || lpad(extract(month from date)::text, 2, '0') || '-' || lpad(extract(day from date)::text, 2, '0'))
);

create table public.terms (
  student_id text not null references public.students deferrable initially deferred,
  billing_month text not null check (billing_month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  position bigint generated always as identity unique,
  fee bigint not null check (fee between 0 and 9007199254740991),
  class_count integer not null check (class_count >= 1),
  extra_class_charge bigint not null check (extra_class_charge between 0 and 9007199254740991),
  join_rule text not null check (join_rule in ('part', 'full')),
  primary key (student_id, billing_month)
);

create table public.payments (
  id text primary key check (id <> ''),
  position bigint generated always as identity unique,
  student_id text not null references public.students deferrable initially deferred,
  amount bigint not null check (amount between 1 and 9007199254740991),
  mode text not null check (mode in ('UPI', 'Cash')),
  paid_on date not null,
  receipt_no bigint not null unique check (receipt_no >= 1),
  voided_on date,
  void_reason text not null
);
create index on public.payments (student_id);

create table public.attendance (
  session_id text not null references public.sessions deferrable initially deferred,
  student_id text not null references public.students deferrable initially deferred,
  position bigint generated always as identity unique,
  kind text not null check (kind in ('regular', 'visit')),
  status text not null check (status in ('present', 'absent')),
  credit_key text check (credit_key <> ''),
  primary key (session_id, student_id),
  -- A credit is used once. Checked at the end of a save, because credits can move between visits.
  unique (student_id, credit_key) deferrable initially deferred
);

-- The owner can read. Nobody can write directly, so no save can skip the functions in the next file.
do $$
declare
  t text;
begin
  foreach t in array array['settings', 'students', 'batches', 'enrolments', 'holidays', 'sessions', 'terms', 'payments', 'attendance'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy "Only the owner reads" on public.%I for select to authenticated using ((select private.is_owner()))', t);
  end loop;
end $$;

alter table private.owner enable row level security;
revoke all on all functions in schema private from public;
grant usage on schema private to authenticated;
grant execute on function private.is_owner() to authenticated;
