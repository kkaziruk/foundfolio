# Deploying

## A new campus database

1. Create a Supabase project and apply `supabase/migrations` in order (`supabase db push`).
2. Create a public storage bucket called `item-photos`.
3. Turn on Google sign-in, and add `https://<site>/app` and `https://<site>/reset-password` to the allowed redirect URLs.
4. Add the campus, its email domains and its first admin:

   ```sql
   insert into campuses (slug, name, status, allowed_domains) values ('lakeside', 'Lakeside University', 'active', '{lakeside.edu}');
   insert into staff_invites (email, role, campus_slug) values ('admin@lakeside.edu', 'campus_admin', 'lakeside');
   ```
5. Set the function secrets and deploy the functions:

   ```bash
   supabase secrets set OPENAI_API_KEY=... RESEND_API_KEY=... APP_URL=https://<site> PILOT_NOTIFY_TO=you@example.com
   supabase functions deploy analyze-image submit-found-report invite-staff notify-pilot-request
   ```

   Without `OPENAI_API_KEY` staff type details themselves. Without `RESEND_API_KEY` invitations are saved but not emailed.

## Moving the current site to this version

The new screens need the new database functions, and the old screens stop working once students can no longer read the items table. So do steps 2 to 4 together, at a quiet time. Take a backup first.

1. Run `20261226000000_lock_down_access.sql`. It is safe with the old site still running.
2. Run `20261226010000_search_alerts_claims.sql`.
3. Set `PILOT_NOTIFY_TO` and `APP_URL`, then deploy the four functions above.
4. Merge, so the site redeploys.
5. Delete the functions `suggest-category` and `export-items`, which nothing uses now.

`20260101000000_campus_core.sql` only recreates tables that were first made by hand, and changes nothing where they exist.
