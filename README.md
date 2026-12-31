![FoundFolio, lost and found for university campuses](docs/header.png)

This is FoundFolio, a lost and found for university campuses. A student types what they lost and sees matching items from every desk on campus. To claim one, they tell the desk something only its owner would know.

FoundFolio was made by a team of two: Jane Henry-Naiho and me. I wrote the code.

**[foundfolio.vercel.app](https://foundfolio.vercel.app)** needs a campus account. The [demo](https://foundfolio.vercel.app/demo) works without one, on a made-up campus.

| Search as a student | Review claims at the desk |
|---|---|
| ![Search results for "black headset"](src/site/search.webp) | ![Two students claim the same wallet](src/site/desk.webp) |

## What it does

**Students** search in their own words. If the item is not in yet, they can watch for it, and it shows up under My items once a desk logs something that matches.

**Desk staff** log items from a phone. When two people claim the same wallet, staff see both answers side by side. Every item keeps a history of who logged it and who picked it up.

**Campus admins** add the buildings and staff. They also see how long items wait before they are handed over, and which searches found nothing.

## How search works

A student types "black headset" and the desk logged "Black over-ear headphones". No word but the color matches, so a keyword search misses it. FoundFolio works out which kind of thing each description means, then compares the two:

- **The thing counts most.** A "MacBook charger" is a charger, and a "backpack with a laptop sleeve" is a backpack.
- **[A list of about 300 words](src/lib/lexicon.ts)** groups words that mean the same thing. AirPods count as earbuds. Teal counts as both blue and green.
- **Slips are put right.** A word with one letter wrong still finds the item, and so does "ti84" for a TI-84.
- **Whole sentences work.** Words that say nothing about the thing barely change the score. A detail such as a red lanyard raises the right item.

The same score drives alerts, which compare both ways and are stricter about a second color or brand, so a watch for a red bag is not answered by a black one.

It was tested on 100 searches that had a right answer, written without looking at the code. The right item came first in 86 of them. The simpler version before it got 68. Alerts caught 24 of the 25 items they should have, up from 18.

It is written in SQL for the real site and in TypeScript for the demo. Both run against [the same file of examples](supabase/tests/match_cases.json), and a test fails if their word lists differ. On 20,000 items a search takes under 200 ms in Postgres.

## How it is built

```
Screens (React)
   │  know only the Backend interface: src/data/backend.ts
   ├── Supabase       Postgres, sign-in, photos, edge functions
   └── In the browser the demo: an invented campus with the same rules
```

- **The database decides who may do what.** Students cannot read the items table at all. They call functions that return only the public fields. Handing an item over also goes through a function, which writes down who took it. More than 100 tests sign in as each role and try things that role should not be able to do.
- **Staff access comes from the invitation, not from the browser.** Removing an invitation removes access at once.
- **Photos of valuables stay with staff.** Students see that a photo exists, so nobody can claim a wallet by describing its picture.
- **Private items keep no photo.** IDs and anything showing personal details are listed without one. Every photo is redrawn in the browser before upload, which drops the location a phone hides in it.
- **Photos stay in the campus's own storage.** The kind of item is worked out from the words staff type, in the browser. Photo suggestions from an outside AI model exist in the code and are off unless someone turns them on.

| | |
|---|---|
| `src/app` | Student, staff and sign-in screens |
| `src/data` | The `Backend` interface and its two implementations |
| `src/lib`, `src/ui` | Matching, dates, CSV; shared components and the drawn item art |
| `src/site` | The public page |
| `supabase/migrations` | Schema, access rules, search |
| `supabase/functions` | Student reports, photo suggestions (off), invitations, pilot requests |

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
