# FoundFolio

A lost-and-found system for university campuses. Staff log found items with a photo, students search for what they lost, and administrators see what is being found, claimed and missed.

**Live:** [foundfolio.co](https://www.foundfolio.co/login)

![FoundFolio](public/foundfolio-og.png)

## What it does

| For | |
|---|---|
| **Students** | Search found items by description, category and building. See where to collect an item and when. Report something they found, with a photo. |
| **Building staff** | Log an item in a few taps, review student reports, record a pickup, move items between buildings, export to a spreadsheet. |
| **Campus admins** | Manage buildings, staff invitations and pickup hours. See claim rates, category breakdowns and trends. |

## How it works

```
React + Vite ──► Supabase Auth (Google for students, invitations for staff)
     │
     ├────────► Postgres  (items, buildings, reports, searches, claims)
     ├────────► Storage   (item photos)
     └────────► Edge Functions (Deno)
                  ├─ submit-found-report   validate, rate-limit, save, then enrich
                  ├─ analyze-image         describe and categorise a photo
                  ├─ invite-staff          create the invitation and send it
                  └─ export-items          spreadsheet export
```

### Design decisions

- **The AI never decides alone.** A photo is sent to GPT-4o mini with the campus's own category list. The reply must be valid JSON and name a category that exists; otherwise the item falls back to "Other / Unclassified". Staff approve every student report before it becomes an item.
- **A failed AI call never loses a report.** The report is saved first and enriched afterwards, with an 8 second timeout. If enrichment fails, only the suggested fields stay empty.
- **Sensitive items are flagged twice.** Each category carries high-value and sensitive flags, and the model can raise a flag but never lower one.
- **Reports are rate-limited** per student, on the server, to 3 an hour and 10 a day.

## Run it

```bash
npm install
cat > .env <<EOF
VITE_SUPABASE_URL=https://<project>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon key>
EOF
npm run dev
```

The schema is in `supabase/migrations`. The edge functions also need `OPENAI_API_KEY`.

```bash
npm run typecheck
npm run build
```

## Layout

```
src/pages         routes: student search, staff login, admin
src/components    search, item detail, item form, report queue, dashboard
src/lib           Supabase client, types, campus and date helpers
supabase          migrations and edge functions
```

## Stack

React 18, TypeScript, Vite, Tailwind CSS, Recharts, Supabase (Postgres, Auth, Storage, Edge Functions), Vercel.
