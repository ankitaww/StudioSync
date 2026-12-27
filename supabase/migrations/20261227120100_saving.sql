-- Studio Sync: the only ways to write. Each call is one transaction: all of it happens, or none.
-- Messages starting with "studio:" are codes the app reads. See src/data/supabase.ts.

create function private.check_caller(p_version integer) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  saved integer;
begin
  if not private.is_owner() then raise exception 'studio:not_owner'; end if;
  select data_version into saved from public.settings;
  if saved <> p_version then raise exception 'studio:version'; end if;
end $$;

-- Writes every table except payments, which need receipt numbers.
create function private.write_rows(p_table text, p_rows jsonb) returns void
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
    else raise exception 'Unknown table %', p_table;
  end case;
end $$;

-- Keys as src/data/repository.ts builds them.
create function private.remove_rows(p_table text, p_keys text[]) returns void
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
    else raise exception 'Unknown table %', p_table;
  end case;
end $$;

create function private.check_whole() returns void
language plpgsql set search_path = ''
as $$
begin
  if exists (select 1 from public.students s where not exists (select 1 from public.enrolments e where e.student_id = s.id)) then
    raise exception 'A student has no batch';
  end if;
  if exists (select 1 from public.payments p, public.settings s where p.receipt_no >= s.next_receipt_no) then
    raise exception 'The receipt numbers are out of step';
  end if;
  set constraints all immediate;
end $$;

-- Saves one change. Returns the new revision, and the receipt number given to each new payment.
create function public.commit_changes(p_version integer, p_revision bigint, p_changes jsonb) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  now_at public.settings;
  wanted public.settings;
  part jsonb;
  item jsonb;
  pay public.payments;
  next_no bigint;
  given jsonb := '{}';
begin
  perform private.check_caller(p_version);
  -- Saves wait here for each other, so two can't use one revision or one receipt number.
  select * into now_at from public.settings for update;
  if not found or now_at.revision <> p_revision then raise exception 'studio:stale'; end if;
  next_no := now_at.next_receipt_no;

  for part in select value from jsonb_array_elements(p_changes -> 'tables') loop
    perform private.remove_rows(part ->> 'table', array(select jsonb_array_elements_text(part -> 'remove')));
  end loop;

  for part in select value from jsonb_array_elements(p_changes -> 'tables') loop
    if part ->> 'table' <> 'payments' then
      perform private.write_rows(part ->> 'table', part -> 'upsert');
      continue;
    end if;
    for item in select e.value from jsonb_array_elements(part -> 'upsert') with ordinality e order by e.ordinality loop
      pay := jsonb_populate_record(null::public.payments, item);
      -- A receipt keeps its number for good, whatever the app sends.
      update public.payments set student_id = pay.student_id, amount = pay.amount, mode = pay.mode, paid_on = pay.paid_on,
        voided_on = pay.voided_on, void_reason = pay.void_reason where id = pay.id;
      if not found then
        insert into public.payments (id, student_id, amount, mode, paid_on, receipt_no, voided_on, void_reason)
        values (pay.id, pay.student_id, pay.amount, pay.mode, pay.paid_on, next_no, pay.voided_on, pay.void_reason);
        given := given || jsonb_build_object(pay.id, next_no);
        next_no := next_no + 1;
      end if;
    end loop;
  end loop;

  wanted := now_at;
  if jsonb_typeof(p_changes -> 'settings') = 'object' then
    wanted := jsonb_populate_record(now_at, p_changes -> 'settings');
  end if;
  if wanted.billing_start_month <> now_at.billing_start_month
    and (exists (select 1 from public.payments) or exists (select 1 from public.sessions where marked)) then
    raise exception 'The billing start can’t change once a payment or a marked class is recorded.';
  end if;
  update public.settings set
    term_fee = wanted.term_fee, class_count = wanted.class_count, extra_class_charge = wanted.extra_class_charge, join_rule = wanted.join_rule,
    billing_start_month = wanted.billing_start_month, credit_expiry_months = wanted.credit_expiry_months, institute_name = wanted.institute_name,
    next_receipt_no = next_no, revision = now_at.revision + 1
  where only_one;

  perform private.check_whole();
  return jsonb_build_object('revision', now_at.revision + 1, 'receipts', given);
end $$;

-- Swaps in a whole set of records. p_revision is null when the database is expected to be empty.
create function public.replace_records(p_version integer, p_revision bigint, p_data jsonb) returns jsonb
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

  foreach t in array array['attendance', 'payments', 'terms', 'sessions', 'holidays', 'enrolments', 'batches', 'students'] loop
    execute format('delete from public.%I where true', t);
  end loop;
  foreach t in array array['students', 'batches', 'enrolments', 'holidays', 'sessions', 'terms', 'attendance'] loop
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

-- Lets the app tell "no records yet" from "not your records".
create function public.am_owner() returns boolean
language sql stable set search_path = ''
as $$ select private.is_owner() $$;

revoke all on all functions in schema private from public;
grant execute on function private.is_owner() to authenticated;
revoke all on function public.commit_changes(integer, bigint, jsonb), public.replace_records(integer, bigint, jsonb), public.am_owner() from public, anon, authenticated;
grant execute on function public.commit_changes(integer, bigint, jsonb), public.replace_records(integer, bigint, jsonb), public.am_owner() to authenticated;

-- Every save changes this one row, so it is all the other devices need to hear about.
alter publication supabase_realtime add table public.settings;
