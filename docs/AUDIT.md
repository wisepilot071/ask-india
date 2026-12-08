# AskIndia audit and parity matrix

Audit date: 8 December 2026. Baseline commit `7e28837` on `main`. Work branch `feat/student-research-slice1`.

## 1. Baseline

| Item | Finding |
| --- | --- |
| Stack | Next.js 15.5 App Router, React 19, TypeScript 5.9, npm (package-lock), Node 24 locally. Supabase (auth + Postgres) through `@supabase/ssr`. Vercel with 2 crons (`vercel.json`). |
| Repo guidance | No `CLAUDE.md` or `AGENTS.md`. |
| Tests / lint / CI | None at baseline. `tsc --noEmit` clean; `next build` clean. |
| Production config | Vercel project `khojbin` has **no environment variables**. Supabase, DataForSEO, Anthropic, Resend, Razorpay and `CRON_SECRET` are all unset. |
| Database | Migrations `001_init.sql`, `002_workspace.sql` exist but have never been applied (no Supabase project connected). No user, payment or project data exists anywhere. |
| Env names | `NEXT_PUBLIC_SITE_URL`, `SUPPORT_EMAIL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `DATAFORSEO_LOGIN`, `DATAFORSEO_PASSWORD`, `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`, `RESEND_API_KEY`, `EMAIL_FROM`, `CRON_SECRET`, `ALERTS_PER_RUN`, `RESEARCH_WARM_PER_RUN`, `USD_TO_INR`, `CACHE_DAYS`, `LIMIT_*`. Added: `OPENALEX_API_KEY`, `CROSSREF_MAILTO`, `LIMIT_ACCOUNT`. Removed: Razorpay, `PRICE_*`, `PROMO_*`. |

## 2. Promise trace (UI → handler → provider → storage → test)

Status: **working**, **partial**, **config-blocked** (code exists, cannot run without keys/DB), **unavailable**, **absent**.

| Promise | Code evidence | Result before this slice | After this slice |
| --- | --- | --- | --- |
| Topic search, Google/YouTube/Shopping | `app/api/search/route.ts` → `lib/search-core.ts` → `lib/dataforseo.ts` (autocomplete `live/advanced`, Ads `search_volume/live`) | **Fabricated**: with no keys, every real search returned template data (`demoData`) labelled “Example data”. The home page loaded an invented “laptop for students” report. | **Config-blocked, honest**: 503 with a plain reason, no data shown, link to published sources. Example data removed from the codebase. |
| AI-assistant source, AI insights, Studio drafts, website topics (AI path) | `lib/ai.ts` | Config-blocked (no Anthropic key) | Unchanged (config-blocked). Labels now say “AI-generated estimate”. |
| Website analysis | `app/api/site-topics/route.ts`, `lib/net.ts` (DNS + per-hop redirect checks, byte/time caps) | Partial: heuristic topics work without AI; SSRF guard present but no DNS-rebinding pinning | Unchanged |
| Regions / languages | `REGIONS`, `LANGS`, `LOC` map in `lib/dataforseo.ts` | Requested region falls back silently to India-wide when DataForSEO rejects a city; applied locale is not recorded | Unchanged. **Gap**: store requested vs applied locale. |
| Indic-language keywords | `normKeyword` in `lib/shared.ts` | **Bug**: vowel signs/viramas stripped (“खिलौने” → “ख ल न”), so Hindi/Tamil/Telugu/Bengali/Marathi searches were corrupted | **Fixed** (`\p{M}` kept, NFC), unit-tested |
| Metrics | `Row.v`, `Row.cpc` | Missing metrics stored as `0`; UI summed overlapping volumes into “Monthly searches” | `null` = not returned; shown as “–”; empty in CSV; no summed total |
| CSV / PNG / copy export | `components/ResultsView.tsx` | Working client-side; CSV open to formula injection | CSV cells escaped (`csvCell`), unit-tested |
| Save / projects / folders / history / teams | `app/api/projects`, `folders`, `history`, `team` + RLS in migrations | Config-blocked (no Supabase). Client supplies `dataType` on save (trust gap). | Unchanged. **Gap**: server should own provenance on save. |
| Snapshots, NEW/GONE compare | `fetchFresh` + `search_snapshots` | Config-blocked; was paywalled | Config-blocked; available to any signed-in account |
| Alerts + weekly cron | `lib/alerts.ts`, `app/api/cron/alerts` | Config-blocked (no DB, no `CRON_SECRET`, no Resend). No idempotency key or delivery log. | Unchanged. **Gap**: idempotent job + delivery log. |
| Brand research index | `app/research/**`, `lib/research.ts` | Showed template data for every unresearched brand | Shows “not researched yet”, no invented rows |
| Pricing, plans, Razorpay, promo | `app/pricing`, `app/api/razorpay/*`, `lib/razorpay.ts`, `PRICES`, `PROMO_*` | Present in nav, footer, errors, terms, FAQ | **Removed**. `/pricing` → 308 `/help#limits`. One fair-use limit set for all accounts. Plan columns in the DB are ignored, not dropped. |
| Published sources | — | **Absent** | **Working** with live OpenAlex + Crossref (see §4) |

## 3. Parity matrix (reference = AnswerThePublic report observed 8 Dec 2026; tags: observed / documented / proposed)

| Capability | Reference | AskIndia now | Decision / next |
| --- | --- | --- | --- |
| Seed + locale | observed | Topic + website modes, 26 regions, 7 languages | Keep. Record applied locale; add assignment/DOI entry (DOI done on `/sources`). |
| All-sources report | observed | One source per search | Next: unified report over configured providers with per-source state. |
| PAA, Bing, Amazon, TikTok, Instagram | documented / observed | Absent | Only with authorized providers and verified fields. Not started. |
| Modifiers + wheel/cards/table | observed | Six groups, three views | Keep; add accessible drill-down + shared filter state in URL. |
| Volume/CPC filters, trends | observed | Min-volume + text + intent; 12-month Ads trend | Add max/CPC ranges, null-aware filters, trend provenance. |
| AI prompt rows | observed | AI source (config-blocked) | Re-model as labelled generated examples; never a popularity ranking. |
| Shopping product cards | observed | Absent | Needs an authorized catalog provider. |
| Lists, dated compare, weekly tracking | observed | Projects/folders, NEW/GONE, alerts (all DB-blocked) | Repair once DB is connected; add idempotent jobs. |
| CSV/XLSX/PNG export | observed (CSV, XLSX) | CSV, PNG, copy | XLSX + Markdown/PDF brief later. |
| Academic sources | not in reference (proposed) | **OpenAlex search, Crossref DOI lookup, access level, retraction notices, BibTeX/RIS/CSV export** | Next: save sources to a project, passages, evidence records, CSL-formatted citations. |

## 4. First slice shipped (this branch)

1. **No invented data on real requests.** `demoData` deleted. Search API returns 503 `{unavailable:true}`; the explorer clears the previous report and explains. Home starts empty with real-search chips and three entry points.
2. **Commercial removal.** Pricing page, Razorpay routes/lib, prices, promo banner, “upgrade” copy and plan badges removed across 20 files; fair-use limits table on `/help#limits`; `/pricing` redirects.
3. **Missing ≠ zero.** Nullable `v`/`cpc`; DataForSEO mapping keeps `null` when Ads returns nothing.
4. **Published sources (`/sources`, `/api/sources/search`, `/api/sources/doi`).** OpenAlex works search with year/type/open-access filters in the URL (restored on back/forward); DOI lookup merges Crossref metadata + update notices (incl. Retraction Watch) with OpenAlex access status, recording which provider supplied which field. Access is reported as “Open copy listed / Abstract only / Details only” — AskIndia does not claim to have read the full text. Selection exports to BibTeX, RIS and CSV with provenance. Results link from any question in the wheel (“Find evidence for this question”).
5. **Hardening.** Indic normalisation fix, CSV formula escaping, http(s)-only links, security headers, per-IP burst limit on the keyless source APIs.

### Verification

| Check | Command | Result |
| --- | --- | --- |
| Types | `npx tsc --noEmit` | pass |
| Build | `npm run build` | pass |
| Unit | `npm test` (Vitest) | 21/21 pass |
| Browser + a11y | `npm run test:e2e` (Playwright 1.56 + axe; desktop 1366 px and mobile 360 px Chromium) | 22/22 pass, including live OpenAlex/Crossref calls |
| Manual | Browser pane, desktop + 375 px | Home unavailable state, `/sources` results, retracted DOI verified |

Live provider checks run here: OpenAlex `/works` search and `/works/doi:`, Crossref `/works/{doi}`. Not run: DataForSEO, Anthropic, Supabase, Resend, Vercel Cron (no credentials).

## 5. Blockers and next dependencies

| Blocker | Needed from owner | Unblocks |
| --- | --- | --- |
| No Supabase project | A non-production Supabase project, then apply `001` + `002` | Accounts, saving, history, teams, snapshots, alerts, usage limits |
| No DataForSEO credentials | Staging login with a cost cap | Real autocomplete questions and Ads estimates (the “toys” and “second hand books” journeys) |
| No Anthropic key | Key + approved model ID | AI insights, Studio, AI-source examples, grounded “Ask my sources” |
| OpenAlex shared budget | Optional free OpenAlex API key (owner creates it at openalex.org/settings/api) | Reliable source search on Vercel’s shared IPs |
| Email + cron | Resend domain, `CRON_SECRET` | Weekly digests (after idempotency work) |
| Claude Code plugins in prompt §8 | Interactive `/plugin` commands in the user’s Claude Code session | Optional; equivalent local tooling (tsc, Playwright, axe) used instead |

Known gaps not addressed in this slice: requested-vs-applied locale; server-owned provenance on project save; idempotent alert jobs; DNS-rebinding-safe fetch; visual redesign (paper/navy/green tokens, Newsreader/Source Sans 3); CSL citation styles; evidence/passages model; AI evaluation set.

## 6. Rollback

All changes are additive in the database (none) and code-only. Roll back by redeploying the previous Vercel deployment or reverting the branch merge. The removed `/api/razorpay/*` routes had no configured keys and no stored payments.

## 7. Second slice: AskIndia report (8 December 2026)

**What shipped:**
- Renamed to **AskIndia**.
- New home page with one search box.
- Unified report at `/report?q=&region=&lang=`:
  - Tabs: All, AI Models, Search Engines, Social Media and Shopping, each with counts and source icons.
  - Metric tiles: searches/month, CPC in ₹ with the US$ value shown, competition, and the update date.
  - Top 10 products with image, price, store and link.
  - AI prompts with **Get AI response**: the answer, its tone, the brands named (each checked against the answer text), and whether it was grounded in web search.
  - **Generate content** on every row.
  - CSV export with provenance.
  - A "Where this data comes from" footer.
- Old `/?q=` links redirect to the report. Projects and website mode still use the explorer.

**Design:**
- Each source loads on its own through `/api/report/section?kind=`, so a failure shows on that source alone.
- Results are cached for 7 days per keyword, place and language. Failures are not cached.
- Requested and applied location are recorded for every source.
- Products come from Google `popular_products` (which has images), then `shopping` and `commercial_units`, then Amazon Merchant as a fallback.
- Intent comes from Labs `search_intent`. Where it doesn't answer, wording rules apply, and those rows are marked `rules`.

| Source | Endpoint | Status |
| --- | --- | --- |
| Google autocomplete + Ads + intent | `serp/google/autocomplete/live/advanced`, `keywords_data/google_ads/search_volume/live`, `dataforseo_labs/google/search_intent/live` | Built. Blocked: DataForSEO account not verified (40104) |
| Google results page (PAA, related, products) | `serp/google/organic/live/advanced` | Built. Blocked (same) |
| Bing | `serp/bing/organic/live/advanced` (India support not documented) | Built. Blocked (same) |
| YouTube | autocomplete `client=youtube` | Built. Blocked (same) |
| Amazon keywords + products | `dataforseo_labs/amazon/related_keywords/live`, `merchant/amazon/products/live/advanced` (India support unclear in docs) | Built. Blocked; falls back to "not offered for India" |
| AI prompts, AI response, drafts | Gemini `generateContent`, `gemini-3.5-flash-lite`, `responseJsonSchema` | **Working** with the owner's key. Google Search grounding returns 429 on this key, so answers are labelled "Not checked against web search" |
| TikTok, Instagram, ChatGPT | none | Shown as not connected |

**Verification:**
- `tsc` clean; build clean.
- Unit tests: 32/32 (mappers tested with fixtures shaped like the documented responses).
- End-to-end: 26/26 on desktop and mobile, including axe checks on `/report`.
- Manual check in the browser pane with real keys:
  - Gemini prompts loaded.
  - An AI response named Lego, Amazon, FirstCry and Hamleys, each with a verified mention count.
  - A 900-word draft was generated.
  - The DataForSEO sources showed "not active yet".
