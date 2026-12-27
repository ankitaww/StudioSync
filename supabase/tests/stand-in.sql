-- The parts of Supabase the migrations expect, for tests on a plain Postgres. Never run this on Supabase.
create role anon nologin;
create role authenticated nologin;
create schema auth;
create table auth.users (id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable
as $$ select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid $$;
grant usage on schema auth, public to anon, authenticated;
-- Older projects give new tables and functions to everyone by default. Test against that, the looser case.
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;
create publication supabase_realtime;

insert into auth.users values ('00000000-0000-0000-0000-000000000001', 'owner@example.com'), ('00000000-0000-0000-0000-000000000002', 'other@example.com');
