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

Keyword search fails at a lost and found because the student and the desk describe the same object differently. FoundFolio works out what a description is about and then compares the parts:

- **The thing counts most.** A "MacBook charger" is a charger, and a "backpack with a laptop sleeve" is a backpack.
- **[A list of about 300 words](src/lib/lexicon.ts)** says which words mean the same thing, which are colors and which are brands. AirPods are earbuds, a rucksack is a backpack, and teal is both a blue and a green.
- **Slips are put right.** One wrong, missing or swapped letter still finds the item, and so do "air pods" and "ti84".
- **Whole sentences work.** Words that say nothing about the thing cost little, and details such as a red lanyard lift the right item.

The same score drives alerts, which compare both ways and are stricter about a second color or brand, so a watch for a red bag is not answered by a black one.

On 120 test searches and 40 watch requests, written without seeing the code, the right item came first in 86 of the 100 searches that had one, against 68 for the simpler version before it, and alerts caught 24 of 25, against 18.

It is written in SQL for the real site and in TypeScript for the demo. Both are tested against [one file of examples](supabase/tests/match_cases.json) and one list of words, so they cannot drift apart. On 20,000 items a search takes under 200 ms in Postgres.

## How it is built

```
Screens (React)
   │  know only the Backend interface: src/data/backend.ts
   ├── Supabase       Postgres, sign-in, photos, edge functions
   └── In the browser the demo: an invented campus with the same rules
```

- **The database decides who may do what.** Students cannot read the items table at all. They call functions that return public fields only. Status changes go through functions that also write the history, so an item cannot be handed over without a record of who took it. 100+ tests act as each role and try what it should not be able to do.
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
