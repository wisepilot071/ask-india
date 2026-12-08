# Ask India — what India searches

India-first search listening and keyword research tool. Type a topic, or paste a website, and Ask India maps what people in India ask about it, using the free suggestion services of Google, YouTube, Google Shopping, Bing and DuckDuckGo, plus AI prompts from Gemini. The groups are:

- **Questions**, including kya, kaise, kaun sa and kitna
- **Prepositions**
- **Comparisons**, including "versus"
- **A to Z**
- **Numbers**
- **Related searches**

## Features
- **Search a topic or analyse a website.** A website's topics come from its title, description and headings.
- **Sources:** Google, YouTube, shopping and **AI assistants** (questions people type into chat assistants; AI-estimated).
- **Results views:**
  - a summary with the top questions
  - category pills
  - a **sunburst wheel**: click a modifier to focus it; click a query for a quick panel to see results, write about it or hide it
  - **data cards** and a sortable **table**
- **Filter, then export:** filter by text, intent or minimum volume; copy, CSV and PNG image export.
- **Hide** single searches or whole branches. Hidden items are saved with the project and shown in a "Hidden" list.
- **NEW / GONE comparison.** Every fresh fetch is stored as a snapshot and compared with the previous one. Any signed-in account can "Refresh & compare" a saved project.
- **Projects:** folders, rename, move, delete, and sharing with a team.
- **Search history.**
- **Listening alerts:** weekly re-checks of tracked topics, with an email digest of new questions.
- **Team workspace:** invite by email or link, set seat limits, share projects.
- **Content Studio:** an AI first draft for a question (format, tone, language, length), a Markdown editor and preview, saved drafts, .md and .html download, and **publish to WordPress** with an application password, which is never stored.
- **Brand research index:** 21 Indian collections with A–Z brand pages; cached data, or example data with a clear label.
- **Pages:**
  - features
  - use cases: `/for/[slug]`
  - help and FAQ, privacy, terms

Every row says where it came from (which search box, or which AI model). Ask India shows no search volumes or cost per click: the free sources don't provide them, and none are guessed. Ask India never shows invented data for a real search.

- **Published sources** (`/sources`): search papers, reports and datasets in OpenAlex; look up a DOI through Crossref. Shows access level (open copy listed / abstract only / details only), retraction and correction notices, and which provider supplied each field. Export selected works as BibTeX, RIS or CSV. Needs no key.
- **Free.** No plans, payments or upgrades. Fair-use limits are listed at `/help#limits`.

## Stack
- Next.js 15 (App Router) + TypeScript, deployed on Vercel (with Vercel Cron)
- Supabase: auth (Google + email link), plus Postgres for:
  - cache, snapshots and usage limits
  - projects, folders and teams
  - alerts, drafts and payments
- Free suggestion services (no key; unofficial, may rate-limit): Google, YouTube, Google Shopping, Bing, DuckDuckGo. Set `FREE_SUGGESTIONS=0` to switch off.
- Google Gemini (or Anthropic Claude): AI prompts, AI answers, insights, website topics and Content Studio
- OpenAlex and Crossref: published sources (no key; optional `OPENALEX_API_KEY`, `CROSSREF_MAILTO`)
- Resend: alert digests and team invite emails (optional)

## Data modes (automatic)
1. Suggestions always come from the free services; if one refuses, that source says so.
2. AI features need `GEMINI_API_KEY` (or `ANTHROPIC_API_KEY`).
3. Published sources need no key.

Results are cached for `CACHE_DAYS`. Cached searches don't use the daily allowance.

## Setup
1. `npm install`
2. Copy `.env.example` to `.env.local` and fill in the values.
3. In the Supabase SQL editor, run `supabase/migrations/001_init.sql` **and then** `supabase/migrations/002_workspace.sql`.
4. In Supabase Authentication:
   - Providers: enable Email and Google.
   - URL configuration: set the Site URL to your domain and add `https://YOUR-DOMAIN/auth/callback` to the redirect URLs.
5. `npm run dev` → http://localhost:3000
6. Deploy:
   - Import the repo in Vercel, add the same environment variables (including `CRON_SECRET`) and deploy.
   - `vercel.json` schedules the crons:
     - `/api/cron/alerts`: Mondays 08:00 IST
     - `/api/cron/research`: daily 02:30 IST (prunes old snapshots and optionally warms brand pages)

## Costs to watch
- Each new live search makes about 60 autocomplete calls plus one search-volume call.
- Alerts reuse cached data newer than 6 days and otherwise make a live search.
- `RESEARCH_WARM_PER_RUN` > 0 spends a live search per brand per night.
- Content Studio drafts and AI sources call Anthropic.
- Tune `LIMIT_*`, `CACHE_DAYS`, `ALERTS_PER_RUN` and the fair-use limits (`ANON_LIMITS`, `ACCOUNT_LIMITS`) in `lib/shared.ts`.

## Routes
**Pages**
- `/` explorer (`?q=`, `?mode=site`, `?project=`)
- `/sources`, `/login`, `/features`, `/features/alerts`, `/for/[slug]`, `/help`, `/privacy`, `/terms`
- `/research`, `/research/collections/[slug]`, `/research/on/[slug]`
- `/projects`, `/history`, `/alerts`, `/team`, `/studio`

**API**
- Search and analysis: `POST /api/search`, `POST /api/site-topics`, `POST /api/insights`, `GET /api/me`
- Projects and folders: `GET/POST/PATCH/DELETE /api/projects`, `POST/PATCH/DELETE /api/folders`
- History, alerts and team: `GET/DELETE /api/history`, `GET/POST/DELETE /api/alerts`, `GET/POST/DELETE /api/team`
- Content Studio: `POST /api/studio/draft`, `GET/POST/DELETE /api/studio/drafts`, `POST /api/studio/wordpress`
- Payments: `POST /api/razorpay/order`, `POST /api/razorpay/verify`, `POST /api/razorpay/webhook`
- Scheduled jobs: `GET /api/cron/alerts`, `GET /api/cron/research` (Bearer `CRON_SECRET`)
- Sign-in: `GET /auth/callback`

## Tests
- `npm run typecheck` (tsc)
- `npm test` (Vitest unit tests)
- `npm run test:e2e` (Playwright + axe, desktop and mobile; builds must exist: run `npm run build` first). Tests tagged `@live` call OpenAlex and Crossref; set `E2E_OFFLINE=1` to skip them.

See `docs/AUDIT.md` for the current audit, parity matrix and blockers.
