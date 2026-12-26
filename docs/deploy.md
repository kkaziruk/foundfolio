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
   supabase secrets set RESEND_API_KEY=... APP_URL=https://<site> PILOT_NOTIFY_TO=you@example.com MAIL_FROM='FoundFolio <noreply@<domain>>'
   supabase functions deploy analyze-image submit-found-report invite-staff notify-pilot-request
   ```

   Photo suggestions are off, so no photo is sent to OpenAI. To turn them on, tell the campus first, then set the secrets `PHOTO_SUGGESTIONS=on` and `OPENAI_API_KEY`, and build the site with `VITE_PHOTO_SUGGESTIONS=on`. Resend sends only the pilot-request emails, and only from a domain verified there. Invitations and password resets are sent by Supabase itself: set its mail server under Authentication > Emails, because the built-in one allows only a few messages an hour.

## Moving the current site to this version

The new screens need the new database functions, and the old screens stop working once students can no longer read the items table. So do steps 2 to 4 together, at a quiet time. Take a backup first.

1. Run `20261226000000_lock_down_access.sql`. It is safe with the old site still running.
2. Run `20261226010000_search_alerts_claims.sql`.
3. Set `PILOT_NOTIFY_TO`, `MAIL_FROM` and `APP_URL`, then deploy the four functions above.
4. Merge, so the site redeploys.
5. Delete the functions `suggest-category` and `export-items`, which nothing uses now.

`20260101000000_campus_core.sql` only recreates tables that were first made by hand, and changes nothing where they exist.

## Running on the free address

The site lives at `https://foundfolio.vercel.app`, which Vercel gives the project. Signing in with Google works there once Supabase lists the address. Without a domain of our own there is one limit, email:

- Supabase's built-in mail reaches only members of the Supabase team, two messages an hour. An invited colleague gets access but no email, so tell them to sign in at `/staff` with Google. Password resets do not arrive.
- Resend delivers only to the address that owns the Resend account. Use `MAIL_FROM='FoundFolio <onboarding@resend.dev>'` and set `PILOT_NOTIFY_TO` to that address.

## Changing the domain

| Where | What to change |
|---|---|
| Vercel, project settings, Domains | Add the new domain, then set the DNS records Vercel shows at the registrar |
| Supabase, Authentication, URL configuration | Set the site URL. Add `https://<domain>/app` and `https://<domain>/reset-password`, and remove the old domain's addresses |
| Supabase, function secrets | `APP_URL` (invitation links) and `MAIL_FROM` (pilot-request emails) |
| Resend, Domains | Verify the new domain before using it in `MAIL_FROM` |
| Supabase, Authentication, Emails | The sender address, if a mail server is set there |
| Google Cloud, OAuth client | The new domain under authorized origins and on the consent screen. The redirect URL is Supabase's and stays |
| `src/domain.ts` | The site address, used by link previews and the demo flyer |
| `README.md` and the GitHub repository's website field | Links |
| Printed flyers | Print them again. Their QR code holds the old address |

If a domain is given up, remove it from Supabase's list first. Whoever registers it next would otherwise be an approved place for sign-in links to land.
