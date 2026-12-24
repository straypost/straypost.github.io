# Straypost

Play at <https://straypost.github.io/>.

A street-photo geography game. Every location is a lost postcard with a smudged address: look around a 360° photo, work out where it was sent from, and stamp the map.

- **Daily Post**: five locations, the same for everyone, new at 00:00 UTC. One attempt per account, with a leaderboard and a streak.
- **Loose Mail**: endless practice in sets of five. No account needed.
- **Chain Letter**: a finished practice set becomes a link, and friends play the same five.

React, TypeScript and Vite on GitHub Pages. Supabase for accounts, data and Edge Functions. Photos from Mapillary, map by MapLibre and OpenFreeMap.

The name is in `config/app.json`. After changing it, run `npm run emails`.

## Run it locally

You need Node 22.18 or newer and Docker.

```sh
npm install
npx supabase start -x studio,realtime,storage-api,imgproxy,logflare,vector,postgres-meta,supavisor
cp .env.example .env.local     # paste the PUBLISHABLE_KEY that "supabase start" printed
npm run dev                    # http://localhost:5173
```

Set `VITE_IMAGERY=fixture` in `.env.local` to play with generated test streets and no Mapillary token. The local database starts with 24 test locations for that. Emails sent locally appear at <http://127.0.0.1:55324>.

## Tests

```sh
npm test              # distance, scoring, day rollover, streaks, seeder
npm run test:db       # row level security, one guess per round, one attempt per set
npm run test:e2e      # full games in a browser, sign-up to Daily Post, chain letters, failures
```

The last two need the local Supabase stack. Expected distances and scores come from `scripts/expected-values.py`, which calculates them by a different method than the app. `node e2e/shots.mjs desktop` (or `phone`) takes review screenshots from the dev server.

## Set it up for real

### 1. Mapillary

1. Sign in at <https://www.mapillary.com/dashboard/developers> and register an application. Reading is the only permission it needs.
2. Copy the **client token** (starts with `MLY|`). Never use the client secret.

### 2. Supabase

1. Create a project at <https://supabase.com/dashboard>.
2. From this folder:

   ```sh
   npx supabase login
   npx supabase link --project-ref YOUR_PROJECT_REF
   npx supabase db push --remote           # tables and security rules, not the test data
   npx supabase functions deploy --remote
   npx supabase secrets set --remote --env-file supabase/functions/.env
   ```

   Create `supabase/functions/.env` first, with one line: `MAPILLARY_TOKEN=` and the client token. The server uses it to check whether a photo is really gone. Without it, broken photos in Daily Post and Chain Letter are never replaced. The file is ignored by git.
3. **Authentication > URL Configuration**: set the Site URL to `https://straypost.github.io/` (with the final slash). Add that same address and `http://localhost:5173/**` as redirect URLs.
4. **Authentication > Sign In / Providers > Email**: keep "Confirm email" on, set the minimum password length to 8.
5. Set up email: [docs/email.md](docs/email.md). Until then only members of your Supabase team can sign up.

### 3. Seeding

Copy `.env.seed.example` to `.env.seed` and fill in the Mapillary client token, your project URL and a **secret** key from **Settings > API Keys**. The file is ignored by git.

```sh
npm run seed              # searches Mapillary, writes .seed/locations.jsonl
npm run seed:upload       # sends the pool to Supabase
```

Stop with Ctrl+C at any time and run it again to continue. By default it aims for 1,500 locations in at least 50 countries, takes at most 40 per country and keeps them 1 km apart. `.seed/report.json` has the real numbers. Options: `npm run seed -- --target 2000 --cap 50 --boxes 150`.

Countries come from Natural Earth outlines, downloaded once and used offline. They show who controls an area, with one change: Crimea counts as Ukraine, following the UN. Country names are the everyday English ones, since the second clue is a first letter.

**Never commit `.seed`.** It is the answer key.

### 4. GitHub Pages

Free GitHub accounts can only use Pages from a **public** repository.

1. Push this folder to a repository on the `main` branch.
2. **Settings > Pages > Source**: GitHub Actions.
3. **Settings > Secrets and variables > Actions > Variables**: add `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` and `VITE_MAPILLARY_TOKEN`. They are public values that end up in the page.
4. Push, or run "Test and deploy" by hand. It runs every test before it publishes. This repository is served from the root of `straypost.github.io`. In a repository with another name, the workflow uses `/<repo>/` instead.

Changes to the database or Edge Functions are not deployed by GitHub. Run `npx supabase db push --remote` or `npx supabase functions deploy --remote` yourself. Without `--remote`, `db push` only touches the local database.

### 5. Google sign-in (optional)

1. In the Google Cloud console, create an OAuth client of type "Web application". Authorised redirect URI: `https://YOUR_PROJECT_REF.supabase.co/auth/v1/callback`.
2. In Supabase, **Authentication > Sign In / Providers > Google**: enter the client ID and secret there, nowhere else.
3. Add the repository variable `VITE_GOOGLE_SIGN_IN` with the value `true` and redeploy.

## How play works

The browser never sends a score. The `game` Edge Function hands out one photo at a time, stores one guess per round, works out the score and only then sends the answer. Players have no access to the locations table.

Score per card: `1000 * exp(-km / 1800)`, and a full 1000 within 100 m. Each clue takes 20% of the card's full score, so two clues leave 60%.

If a photo does not load, the server asks Mapillary about it. When it is gone, it is marked as broken and replaced once for everyone in the set. Players who already stamped it keep their score. When Mapillary says the photo still exists, a private practice set swaps it anyway, but a shared set offers a retry, so one player's bad connection cannot change everyone's cards.

## Known limits

- **It is not cheat-proof.** The viewer needs the Mapillary image ID, so a technical player can look up the location. A second account also gets a second attempt.
- During play the credit names the photographer and links to Mapillary's home page. The link to the exact photo comes after the guess, because its page shows the location. MapillaryJS shows that link by default, which is why its own credit is replaced.
- Some photos contain signs, plates or watermarks that give the answer away. That is part of the game.
- The password forms live on a GitHub Pages site. GitHub advises against using Pages for sensitive transactions. Passwords go straight to Supabase over HTTPS and never to GitHub, but keep it to a hobby game.
- There is no CAPTCHA. If bots sign up, turn on Supabase's CAPTCHA protection and add its widget to the forms.
- Map tiles come from OpenFreeMap, a donation-funded service without an uptime promise.

## Free-tier limits

Checked in December 2026.

| Service | Limit | What it means here |
| --- | --- | --- |
| Supabase | 500,000 function calls a month | A set of five uses roughly 10 to 25, so about 20,000 to 50,000 sets |
| Supabase | 500 MB database, 5 GB traffic a month | Plenty. Guest games are deleted after about a week |
| Supabase | Paused after 1 week without activity | Resume it in the dashboard |
| Supabase | No backups on the free plan | Keep `.seed/locations.jsonl` somewhere safe |
| GitHub Pages | 100 GB traffic a month, 1 GB site | Soft limits |
| Mapillary | 10,000 searches and 60,000 image lookups a minute | The seeder makes at most 20 searches a second |
| Brevo | 300 emails a day | Account emails only |
| OpenFreeMap | No fixed limit | Credit is required and shown on the map |
