![FoundFolio, lost and found for university campuses](docs/header.png)

This is FoundFolio, a lost and found for university campuses. Desks log what people hand in, students search every desk at once, and staff check who the owner is before they hand anything over. Built with Jane Henry-Naiho.

**[foundfolio.vercel.app](https://foundfolio.vercel.app)** · try it without an account at [foundfolio.vercel.app/demo](https://foundfolio.vercel.app/demo), or run `npm install && npm run dev`

| Search as a student | Review claims at the desk |
|---|---|
| ![Search results for "black headset"](src/site/search.webp) | ![Two students claim the same wallet](src/site/desk.webp) |

## What it does

**Students** describe what they lost in their own words, keep watch for things that are not there yet, claim an item by saying something only its owner would know, and tell a desk what they are bringing in.

**Desk staff** log items from a phone, compare competing claims, record who picked up what, and move items between buildings. Every item keeps its history.

**Campus admins** manage buildings, opening hours and staff, and see what is handed in, what is handed over, how long it waits, and what people searched for and did not find.

## How search works

Keyword search fails at a lost and found because the student and the desk describe the same object differently. Each description is reduced to terms, and families of words count as near matches (`airpods` and `earbuds`, `navy` and `blue`). What the thing is counts for more than its color, a clashing color costs points, and sharing only a color is never a match.

The same score drives two features. Search asks how much of the *query* an item covers. Alerts ask both ways, so a vague report does not match everything.

It is written in SQL for the real site and in TypeScript for the demo. Both are tested against [one file of examples](supabase/tests/match_cases.json), so they cannot drift apart. On 20,000 items a search takes under 200 ms in Postgres.

## How it is built

```
Screens (React)
   │  know only the Backend interface: src/data/backend.ts
   ├── Supabase       Postgres, sign-in, photos, edge functions
   └── In the browser the demo: an invented campus with the same rules
```

- **The database decides who may do what.** Students cannot read the items table at all. They call functions that return public fields only. Status changes go through functions that also write the history, so an item cannot be handed over without a record of who took it. 100+ tests act as each role and try what it should not be able to do.
- **Staff access comes from the invitation, not from the browser.** Removing an invitation removes access at once.
- **Private items keep no photo.** IDs and anything showing personal details are listed without one. Every photo is redrawn in the browser before upload, which drops the location a phone hides in it.
- **The AI suggests and people decide.** A photo can fill in the description and category. The model must pick from the campus's own categories, it can add a "valuable" or "private" flag but never remove one, and a failed call never loses a report.

| | |
|---|---|
| `src/app` | Student, staff and sign-in screens |
| `src/data` | The `Backend` interface and its two implementations |
| `src/lib`, `src/ui` | Matching, dates, CSV; shared components and the drawn item art |
| `src/site` | The public page |
| `supabase/migrations` | Schema, access rules, search |
| `supabase/functions` | Photo suggestions, student reports, invitations, pilot requests |

React 18, TypeScript, Vite, Tailwind CSS, Supabase (Postgres, Auth, Storage, Deno edge functions), Vercel.

## Run it

```bash
npm install
npm run dev          # opens the demo at localhost:5000/demo
```

To use a real database, put `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env`. [docs/deploy.md](docs/deploy.md) covers setting one up.

```bash
npm run typecheck && npm run lint
npm test             # matching, dates, export, demo rules
npm run test:e2e     # drives the demo in Chrome, desktop and phone
npm run test:db      # rebuilds the database from nothing and tests it as every role
npm run test:functions
```
