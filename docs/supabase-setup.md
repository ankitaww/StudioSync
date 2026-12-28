# Setting up Supabase

Do this twice: once for a **test project** with made-up students, and later for the **real project**. Supabase sometimes renames things in its dashboard, so a label may differ slightly.

## 1. Create the project

1. At [supabase.com/dashboard](https://supabase.com/dashboard), choose **New project**. Name it `studio-sync-test` or `studio-sync`.
2. Pick a region near you, such as Mumbai. It can't be changed later.
3. Save the database password in your password manager. The app never needs it.

Free projects pause after about a week of little use and have no automatic backups. For real records, use a paid plan, or download a backup from Rules every week.

## 2. Create the tables

1. Open **SQL Editor** and start a new query.
2. Paste all of `supabase/migrations/20261227120000_records.sql` and choose **Run**. It should say it succeeded, with no rows.
3. Do the same with `supabase/migrations/20261227120100_saving.sql`.

Run each file once, in that order. Never run anything in `supabase/tests` here.

## 3. Turn off sign-up

Under **Authentication → Sign In / Providers**, turn off **Allow new users to sign up** and save.

## 4. Create the owner

1. Under **Authentication → Users**, choose **Add user → Create new user**.
2. Enter the owner's email and a password of 10 characters or more. Tick **Auto Confirm User**.
3. In **SQL Editor**, run this with the owner's email in place of the example:

```sql
insert into private.owner (user_id)
select id from auth.users where email = 'owner@example.com';

select u.email from private.owner o join auth.users u on u.id = o.user_id;
```

The second part must show the owner's email. If it shows nothing, the email didn't match.

To change the owner later, create their user first, then run `update private.owner set user_id = (select id from auth.users where email = 'new@example.com');`.

## 5. Password reset emails

1. Under **Authentication → URL Configuration**, set **Site URL** to the address the app opens at, such as `http://localhost:5173` for the test project.
2. Add the same address with a `/` at the end to **Redirect URLs**.

Supabase's built-in email only reaches people on your Supabase team, and sends 2 emails an hour. It works if the owner's email is also your Supabase login. Otherwise, set up your own email sender under **Authentication → Emails → SMTP Settings**.

## 6. Connect the app

1. Choose **Connect** at the top of the project. Copy the project URL and the **publishable** key, which starts with `sb_publishable_`.
2. Copy `.env.example` to `.env.development.local` and fill in both values. Remove the `#` before `DEMO_TODAY=`, which turns the sample data off.
3. Run `npm run dev` and log in.

For a build, put the same two values in `.env.production.local`, or in your host's settings. The build refuses a secret key. Never put one, or the database password, in the app or in git.

## 7. Move your records over (real project only)

1. In the app as it is now, go to **Rules → Records → Download backup**.
2. Open the new version, log in, and choose that file under **Or restore a backup**.
3. Check that it says **Everything matches the file**. Keep the file somewhere private.

If this browser still holds the old records, the setup screen offers to download them. They stay in the browser until you clear its data for this site. Do that once you're happy with the move.

## Check that it's locked

In SQL Editor this must return no rows:

```sql
select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
where nspname in ('public', 'private') and relkind = 'r' and not relrowsecurity;
```
