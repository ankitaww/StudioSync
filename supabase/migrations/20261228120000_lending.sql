-- Studio Sync: items lent to students, and fines for damaged or lost ones. Data version 5 to 6.
-- All of it happens, or none: if any part fails, the database is left as it was.
-- Download a backup from Rules first. docs/supabase-setup.md has the steps.
begin;

do $$
begin
  if exists (select 1 from public.settings where data_version <> 5) then
    raise exception 'These records aren’t version 5, so this file has already been run or an earlier one is missing.';
  end if;
end $$;

create table public.items (
  id text primary key check (id <> ''),
  position bigint generated always as identity unique,
  name text not null check (name <> ''),
  category text not null check (category in ('Costume', 'Jewellery', 'Other')),
  -- Pieces owned. How many are out or available is worked out, never stored.
  quantity integer not null check (quantity >= 0),
  note text not null,
  replacement_cost bigint check (replacement_cost between 1 and 9007199254740991),
  retired boolean not null
);

create table public.loans (
  id text primary key check (id <> ''),
  position bigint generated always as identity unique,
  item_id text not null references public.items deferrable initially deferred,
  student_id text not null references public.students deferrable initially deferred,
  quantity integer not null check (quantity >= 1),
  lent_on date not null,
  due_on date not null,
  event_name text not null,
  check (due_on >= lent_on)
);
create index on public.loans (item_id);
create index on public.loans (student_id);

create table public.loan_returns (
  id text primary key check (id <> ''),
  position bigint generated always as identity unique,
  loan_id text not null references public.loans deferrable initially deferred,
  quantity integer not null check (quantity >= 1),
  returned_on date not null,
  condition text not null check (condition in ('good', 'damaged', 'lost')),
  note text not null,
  -- When damaged or lost pieces were fixed, found or written off.
  resolved_on date,
  written_off boolean not null,
  check (resolved_on is null or (condition <> 'good' and resolved_on >= returned_on)),
  check (not written_off or resolved_on is not null)
);
create index on public.loan_returns (loan_id);

create table public.fines (
  id text primary key check (id <> ''),
  position bigint generated always as identity unique,
  return_id text not null references public.loan_returns deferrable initially deferred,
  amount bigint not null check (amount between 1 and 9007199254740991),
  charged_on date not null,
  cancelled_on date,
  cancel_reason text not null
);
create index on public.fines (return_id);

-- The same access as every other table: the owner reads, and nobody writes directly.
do $$
declare
  t text;
begin
  foreach t in array array['items', 'loans', 'loan_returns', 'fines'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy "Only the owner reads" on public.%I for select to authenticated using ((select private.is_owner()))', t);
  end loop;
end $$;

-- The save functions again, now with the new tables. Replacing one keeps who may call it.
create or replace function private.write_rows(p_table text, p_rows jsonb) returns void
language plpgsql set search_path = ''
as $$
begin
  case p_table
    when 'students' then
      insert into public.students (id, name, phone, join_date, opening_balance, opening_credits)
      select id, name, phone, join_date, opening_balance, opening_credits from jsonb_populate_recordset(null::public.students, p_rows)
      on conflict (id) do update set name = excluded.name, phone = excluded.phone, join_date = excluded.join_date,
        opening_balance = excluded.opening_balance, opening_credits = excluded.opening_credits;
    when 'batches' then
      insert into public.batches (id, level, schedules, time, seats)
      select id, level, schedules, time, seats from jsonb_populate_recordset(null::public.batches, p_rows)
      on conflict (id) do update set level = excluded.level, schedules = excluded.schedules, time = excluded.time, seats = excluded.seats;
    when 'enrolments' then
      insert into public.enrolments (id, student_id, batch_id, start_date, end_date)
      select id, student_id, batch_id, start_date, end_date from jsonb_populate_recordset(null::public.enrolments, p_rows)
      on conflict (id) do update set student_id = excluded.student_id, batch_id = excluded.batch_id, start_date = excluded.start_date, end_date = excluded.end_date;
    when 'holidays' then
      insert into public.holidays (date, name)
      select date, name from jsonb_populate_recordset(null::public.holidays, p_rows)
      on conflict (date) do update set name = excluded.name;
    when 'sessions' then
      insert into public.sessions (id, batch_id, date, status, marked)
      select id, batch_id, date, status, marked from jsonb_populate_recordset(null::public.sessions, p_rows)
      on conflict (id) do update set status = excluded.status, marked = excluded.marked;
    when 'terms' then
      insert into public.terms (student_id, billing_month, fee, class_count, extra_class_charge, join_rule)
      select student_id, billing_month, fee, class_count, extra_class_charge, join_rule from jsonb_populate_recordset(null::public.terms, p_rows)
      on conflict (student_id, billing_month) do update set fee = excluded.fee, class_count = excluded.class_count,
        extra_class_charge = excluded.extra_class_charge, join_rule = excluded.join_rule;
    when 'attendance' then
      insert into public.attendance (session_id, student_id, kind, status, credit_key)
      select session_id, student_id, kind, status, credit_key from jsonb_populate_recordset(null::public.attendance, p_rows)
      on conflict (session_id, student_id) do update set kind = excluded.kind, status = excluded.status, credit_key = excluded.credit_key;
    when 'items' then
      insert into public.items (id, name, category, quantity, note, replacement_cost, retired)
      select id, name, category, quantity, note, replacement_cost, retired from jsonb_populate_recordset(null::public.items, p_rows)
      on conflict (id) do update set name = excluded.name, category = excluded.category, quantity = excluded.quantity, note = excluded.note,
        replacement_cost = excluded.replacement_cost, retired = excluded.retired;
    when 'loans' then
      insert into public.loans (id, item_id, student_id, quantity, lent_on, due_on, event_name)
      select id, item_id, student_id, quantity, lent_on, due_on, event_name from jsonb_populate_recordset(null::public.loans, p_rows)
      on conflict (id) do update set item_id = excluded.item_id, student_id = excluded.student_id, quantity = excluded.quantity,
        lent_on = excluded.lent_on, due_on = excluded.due_on, event_name = excluded.event_name;
    when 'loan_returns' then
      insert into public.loan_returns (id, loan_id, quantity, returned_on, condition, note, resolved_on, written_off)
      select id, loan_id, quantity, returned_on, condition, note, resolved_on, written_off from jsonb_populate_recordset(null::public.loan_returns, p_rows)
      on conflict (id) do update set loan_id = excluded.loan_id, quantity = excluded.quantity, returned_on = excluded.returned_on,
        condition = excluded.condition, note = excluded.note, resolved_on = excluded.resolved_on, written_off = excluded.written_off;
    when 'fines' then
      insert into public.fines (id, return_id, amount, charged_on, cancelled_on, cancel_reason)
      select id, return_id, amount, charged_on, cancelled_on, cancel_reason from jsonb_populate_recordset(null::public.fines, p_rows)
      on conflict (id) do update set return_id = excluded.return_id, amount = excluded.amount, charged_on = excluded.charged_on,
        cancelled_on = excluded.cancelled_on, cancel_reason = excluded.cancel_reason;
    else raise exception 'Unknown table %', p_table;
  end case;
end $$;

create or replace function private.remove_rows(p_table text, p_keys text[]) returns void
language plpgsql set search_path = ''
as $$
begin
  case p_table
    when 'students' then delete from public.students where id = any (p_keys);
    when 'batches' then delete from public.batches where id = any (p_keys);
    when 'enrolments' then delete from public.enrolments where id = any (p_keys);
    when 'holidays' then delete from public.holidays where date = any (p_keys::date[]);
    when 'sessions' then delete from public.sessions where id = any (p_keys);
    when 'terms' then delete from public.terms where student_id || '|' || billing_month = any (p_keys);
    when 'payments' then delete from public.payments where id = any (p_keys);
    when 'attendance' then delete from public.attendance where session_id || '#' || student_id = any (p_keys);
    when 'items' then delete from public.items where id = any (p_keys);
    when 'loans' then delete from public.loans where id = any (p_keys);
    when 'loan_returns' then delete from public.loan_returns where id = any (p_keys);
    when 'fines' then delete from public.fines where id = any (p_keys);
    else raise exception 'Unknown table %', p_table;
  end case;
end $$;

create or replace function private.check_whole() returns void
language plpgsql set search_path = ''
as $$
declare
  short text;
begin
  if exists (select 1 from public.students s where not exists (select 1 from public.enrolments e where e.student_id = s.id)) then
    raise exception 'A student has no batch';
  end if;
  if exists (select 1 from public.payments p, public.settings s where p.receipt_no >= s.next_receipt_no) then
    raise exception 'The receipt numbers are out of step';
  end if;
  -- Links first, so the checks below can trust them.
  set constraints all immediate;
  if exists (select 1 from public.loan_returns r join public.loans l on l.id = r.loan_id where r.returned_on < l.lent_on) then
    raise exception 'A return can’t be from before the item was lent';
  end if;
  if exists (select 1 from public.loans l where l.quantity < (select coalesce(sum(r.quantity), 0) from public.loan_returns r where r.loan_id = l.id)) then
    raise exception 'More pieces would be returned than are still out';
  end if;
  -- Out is lent less everything returned. Damaged and lost pieces stay unavailable until they are put right.
  select i.name into short from public.items i
    join (select item_id, sum(quantity) as n from public.loans group by item_id) lent on lent.item_id = i.id
    left join (select l.item_id, sum(r.quantity) as n from public.loan_returns r join public.loans l on l.id = r.loan_id
      where r.condition = 'good' or r.resolved_on is not null group by l.item_id) usable on usable.item_id = i.id
    where lent.n - coalesce(usable.n, 0) > i.quantity order by i.name limit 1;
  if short is not null then raise exception 'There aren’t enough of % for this', short; end if;
  if exists (select 1 from public.fines f join public.loan_returns r on r.id = f.return_id where r.condition = 'good') then
    raise exception 'A fine is only for something damaged or lost';
  end if;
  if exists (select 1 from public.fines where cancelled_on is null group by return_id having count(*) > 1) then
    raise exception 'There is already a fine for this';
  end if;
end $$;

create or replace function public.replace_records(p_version integer, p_revision bigint, p_data jsonb) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  now_at public.settings;
  wanted public.settings;
  t text;
  new_revision bigint;
begin
  perform private.check_caller(p_version);
  lock table public.settings in exclusive mode;
  select * into now_at from public.settings;
  if now_at.revision is distinct from p_revision then raise exception 'studio:stale'; end if;

  foreach t in array array['fines', 'loan_returns', 'loans', 'items', 'attendance', 'payments', 'terms', 'sessions', 'holidays', 'enrolments', 'batches', 'students'] loop
    execute format('delete from public.%I where true', t);
  end loop;
  foreach t in array array['students', 'batches', 'enrolments', 'holidays', 'sessions', 'terms', 'attendance', 'items', 'loans', 'loan_returns', 'fines'] loop
    perform private.write_rows(t, p_data -> t);
  end loop;
  insert into public.payments (id, student_id, amount, mode, paid_on, receipt_no, voided_on, void_reason)
  select id, student_id, amount, mode, paid_on, receipt_no, voided_on, void_reason from jsonb_populate_recordset(null::public.payments, p_data -> 'payments');

  wanted := jsonb_populate_record(null::public.settings, p_data -> 'settings');
  new_revision := coalesce(now_at.revision, 0) + 1;
  -- Updated in place, because the live signal to other devices only covers inserts and updates.
  insert into public.settings (revision, data_version, term_fee, class_count, extra_class_charge, join_rule, billing_start_month, credit_expiry_months, institute_name, next_receipt_no)
  values (new_revision, p_version, wanted.term_fee, wanted.class_count, wanted.extra_class_charge, wanted.join_rule, wanted.billing_start_month,
    wanted.credit_expiry_months, wanted.institute_name, greatest(wanted.next_receipt_no, coalesce(now_at.next_receipt_no, 1)))
  on conflict (only_one) do update set revision = excluded.revision, data_version = excluded.data_version, term_fee = excluded.term_fee,
    class_count = excluded.class_count, extra_class_charge = excluded.extra_class_charge, join_rule = excluded.join_rule,
    billing_start_month = excluded.billing_start_month, credit_expiry_months = excluded.credit_expiry_months,
    institute_name = excluded.institute_name, next_receipt_no = excluded.next_receipt_no;

  perform private.check_whole();
  return jsonb_build_object('revision', new_revision);
end $$;

-- The new revision tells open devices to load again. They then ask to be reloaded for the new version.
update public.settings set data_version = 6, revision = revision + 1 where only_one;

commit;
