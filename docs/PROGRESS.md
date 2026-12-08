# Ask India: progress against the master prompt

Spec: `Ask-India-Claude-Code-Master-Prompt.md` (owner's copy). Branch `feat/student-research-slice1`. Statuses: **passed**, **in progress**, **not started**, **blocked by external dependency**, **excluded by the product specification**.
Every "passed" is backed by a test or a recorded live check. A local pass and a preview pass are listed separately.

Last updated: 8 Dec 2026.

## Repository, hosting and data

| Item | Status | Evidence / next action |
| --- | --- | --- |
| GitHub rename `wisepilot071/khojbin` → `wisepilot071/ask-india` | passed | Same repo id `R_kgDOWLGxew`, private, default `main`; both branches at 8715d31 after the rename; local `origin` updated. |
| Vercel project rename to `ask-india`, keep `khojbin.vercel.app` | passed (rename); new address blocked | Project renamed to `ask-india` (same id). `khojbin.vercel.app` is still attached and serves production (200, checked 8 Dec 2026). `ask-india.vercel.app` belongs to another Vercel account (409 owned-on-other-team), so it cannot be added; the owner needs to pick another address or a custom domain. |
| Database | passed (setup) | Supabase project `live-show-radar` (owner's choice). Ask India uses the `public` schema and Supabase Auth; that app keeps its own `radar` schema. Migrations 001–004 applied. |
| Row level security for research projects | passed | SQL test in a rolled-back transaction: owner reads/writes; outsider sees 0 rows, cannot update, add notes, or add themselves; viewer reads but cannot write. Supabase security advisor: trigger functions locked (004). |
| Env vars | passed | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (Production + Preview), `GEMINI_API_KEY` (Production + Preview). |
| `SUPABASE_SERVICE_ROLE_KEY` | blocked by external dependency | Needed only for legacy features (shared cache, daily quotas, alerts, team invites). The owner must copy it from Supabase → Project settings → API into Vercel. The research workspace does not need it. |
| Email for sign-up and magic links | blocked by external dependency | Supabase's built-in mailer delivers only to project team members. The owner needs to add custom SMTP (or turn off "Confirm email") and add the site URLs under Auth → URL configuration. Password sign-in works without email for confirmed accounts. |
| Signed-in end-to-end test accounts | passed | Two confirmed test accounts created on 8 Dec 2026 with the owner's OK (`askindia-test-a/b@example.com`, marked `test_account`). Passwords only in the gitignored `.env.local`. Password sign-in checked for both. |

## Phase 1: entry points, brand, workspace

| Capability | Status | Route / code | Evidence |
| --- | --- | --- | --- |
| Ask India name on visible surfaces and metadata | passed | `app/layout.tsx`, `components/Header.tsx`, package name `ask-india` | Browser check; e2e. Cache keys and User-Agent tokens keep `AskIndia` (machine identifiers). |
| Student-first home: Explore a topic / Find academic sources (DOI aware), website analysis still reachable | passed | `/`, `components/HomeSearch.tsx` | e2e `home starts empty…`, `home: academic sources choice…` |
| No pricing, plans or example data | passed | | e2e `no commercial UI…`, `home starts empty…` |
| Research projects: create, rename, question, method (literature review / market research / case study), delete (owner) | passed (local, signed in) | `/workspace`, `/workspace/[id]`, `app/api/workspace/**`, `lib/workspace/*` | `tests/signed-in/research-journey.spec.ts` (run with `npx playwright test -c playwright.signed-in.config.ts`), passed locally 8 Dec 2026. |
| Save academic source to project (record refetched server-side from OpenAlex/Crossref) | passed (local, signed in) | `components/SaveToProject.tsx` on `/sources` | |
| Save a search suggestion as a research question, with origin (seed, source, retrieval time, locale) | passed (code); not yet covered by the signed-in test | "Save" on each report row | |
| Evidence: claim + exact excerpt checked word for word against the saved abstract; quote / paraphrase / observation; supports / contradicts / qualifies / background; approve | passed (unit + local signed-in) | `app/api/workspace/[id]/items` | `tests/unit/workspace.test.ts`; journey test refuses an altered excerpt and saves an exact one. |
| Screening: include / exclude (reason required) / defer | passed (code) | | |
| Export: Markdown brief with method, limitations, APA-style references; BibTeX; RIS; evidence CSV | passed (unit tests) | `lib/workspace/export.ts` | References are a basic formatter, not a CSL engine (see Phase 3). |
| Sign-in: email + password, email link, Google | passed (UI); Google provider and SMTP need owner setup | `/login` | e2e `login offers…` |

## Phase 2: sources

| Source | Status | Evidence |
| --- | --- | --- |
| Google, YouTube, Google Shopping, Bing, DuckDuckGo suggestions | passed (local + production) | "toys": 608 suggestions locally; on Vercel 403 / 62 / 35 / 55 / 51 (8 Dec 2026). |
| Amazon India | blocked by external dependency (upstream) | Probe on 8 Dec 2026 returned HTTP 502. The source is shown as "temporarily unavailable" and is not called; `AMAZON_SUGGESTIONS=1` turns the live adapter on after a successful smoke test. One retry only for 502/503/504. |
| Wikipedia article views | passed (local) | `/api/wikipedia`, `components/report/WikiCard.tsx`. Student picks the article; redirects resolve ("Toys" → "Toy"); daily series, all-access, user agent, UTC, gaps kept as null; chart, table and CSV. Live e2e `@live Wikipedia…`. "Toy", 90 days to 7 Dec 2026: 24,419 views. |
| AI prompts and answers (Gemini) | passed | Labelled as generated; kept out of suggestion counts. |

## Design pass: UI, charts and motion (8 Dec 2026)

| Item | Status | Evidence |
| --- | --- | --- |
| Tokens (paper, ink, green, clay, gold, focus, source colours), Newsreader / Source Sans 3 / Noto, 8px rhythm, motion timings | passed (local) | `app/globals.css` top block; reduced motion sets every duration to 1ms. |
| Home: "What are you researching?", Explore a topic / Find academic sources, examples run a search, website analysis link | passed (local) | `components/HomeSearch.tsx`; e2e `home: examples run a search`. |
| Report: meta line, tabs All suggestions / Web / Video / Shopping / AI prompts, Wikipedia + Academic entry cards, list / table / topic wheel sharing one filter state, scroll and selection kept, filters sheet on phones | passed (local) | `components/report/Report.tsx`, `TopicWheel.tsx`; e2e `report: tabs, Amazon unavailable…` at 1366 and 360. |
| Source details: side panel (desktop, under the masthead) / bottom sheet (phones), Save to project, Find evidence, Escape and focus return | passed (local) | `components/report/DetailPanel.tsx`; same e2e. |
| Per-source states: "Amazon India is temporarily unavailable. … suggestions are ready." with a retry for that source only; no zero bar for a failed source | passed (local) | `SourceCompare.tsx`; e2e with a fixture where Amazon is unavailable. |
| Wikipedia chart: date axis, "Daily article views", keyboard / pointer / tap tooltip, gaps break the line, prior-period dashed line, data table marks the day read, CSV | passed (local) | `WikiCard.tsx`; e2e `Wikipedia chart…`. |
| Project page: question, counts and save status always in view; a citation opens and highlights its supporting passage | passed (local, signed in) | `app/workspace/[id]/page.tsx`; signed-in journey passes. |
| axe (WCAG 2.0/2.1/2.2 A + AA, serious and critical) at 360, 768 and 1366 | passed (local) | `tests/e2e/redesign.spec.ts`; no horizontal scroll at 320px. |
| Before / after screenshots at 360, 768 and 1440 | done | `docs/redesign/before/`, `docs/redesign/after/` (`node scripts/screens.mjs <dir>`). |
| Website analysis `/?mode=site` | passed (local) | `components/SiteAnalysis.tsx`: one public page → topics (labelled AI-generated when AI picked them) → each opens `/report` with the chosen place and language, plus a Sources link. Loading, error and sign-in-limit states; focus moves to the result. e2e `website analysis` with axe at 360 / 768 / 1366. Shots `site-*.png` in before/ (production) and after/ (`node scripts/site-shots.mjs <dir> [base]`). |
| Saved keyword projects `/?project=` and secondary pages | not started | Still on the older dark `.hero` styling (shared by several pages). |

## Not started yet (next, in order)

1. Signed-in journey on the Vercel Preview: previews sit behind Vercel sign-in, so this needs a protection-bypass secret or the owner running it. Locally it passes: "Do electronic toys improve preschool learning?" → DOI 10.1001/jamapediatrics.2015.3753 saved → altered excerpt refused, exact excerpt saved → note → reload → brief + BibTeX export → second account gets 404 on read/write and the page shows no project → owner deletes it.
2. Choose a replacement for `ask-india.vercel.app` (taken by another account).
3. Phase 2: Top Ideas by source overlap, Numbers modifier, filter state in the URL, XLSX export, dated snapshot comparison, tracked topics.
4. Phase 3: OpenAlex search plan + research log, dedupe across providers, permitted PDF ingestion, Unpaywall, Retraction Watch check, CSL citation engine (APA 7 / MLA 9 / Chicago / IEEE), evidence matrix.
5. Phase 3: grounded AI ("Ask my sources") with passage IDs and verification; Promptfoo eval set (40+ cases).
6. Collaboration: invite editor/viewer, revocable links.
7. Phase 4–5: restyle Explorer and secondary pages, performance budgets, release checklist.
