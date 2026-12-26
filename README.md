# Savepoint

Live at https://athanmaxxing.github.io/GameTracker/

A game tracker for the browser and the phone: backlog, wishlist, ratings, notes, release calendar and stats.

```
npm install
npm run dev      # http://localhost:5173
npm test
npm run build
```

It works with nothing set up: games are saved on the device, and game info comes from Wikidata.
The two steps below are optional. Copy `.env.example` to `.env.local` first.

## 1. Same games on phone and PC (Supabase)

It uses the same Supabase project as ProjectHub and DashMaxx, with its own table.

1. In Supabase, open SQL Editor, paste `supabase/schema.sql` and run it.
2. Put the project URL and the anon key in `.env.local`.
3. In Authentication → URL Configuration, add `https://athanmaxxing.github.io/GameTracker/` to the redirect URLs, so the links in emails come back to the app.
4. Build and deploy again. Logging in is under Settings in the app.

## 2. IGDB as the game list

IGDB needs a secret key, so requests go through a small Supabase function.

1. Make an app at https://dev.twitch.tv/console/apps (redirect URL `http://localhost`, type Confidential). Copy the Client ID and make a Client Secret.
2. To try it on this PC, put both in `.env.local` as `TWITCH_CLIENT_ID` and `TWITCH_CLIENT_SECRET` and restart `npm run dev`.
3. For the real site: Supabase → Edge Functions → new function named `igdb`, paste `supabase/functions/igdb/index.ts`, turn off "Verify JWT", and add the same two values as secrets.
4. Set `VITE_IGDB=on` in `.env.local`, then build and deploy.

If IGDB can't be reached, the app uses Wikidata. IGDB is free for non-commercial use.

## Deploy

`npm run deploy` builds the app and puts it on GitHub Pages (branch `gh-pages`).
