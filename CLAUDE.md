# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Daiso Finder is a Next.js 14 PWA (App Router) that helps users find Daiso stores and search for product stock/location within stores. Written in TypeScript, styled with PandaCSS on top of hand-written design tokens (`src/app/globals.css`); icons come from `@tabler/icons-react`.

## Commands

- **Dev server:** `pnpm dev`
- **Build:** `pnpm build`
- **Lint:** `pnpm lint`
- **Test:** `pnpm test` (Node built-in test runner; add `DAISO_E2E_BASE_URL=http://localhost:3000` to also run the HTTP endpoint checks against a running server)
- **PandaCSS codegen:** `pnpm prepare` (run after changing panda.config.ts or when styled-system is stale)

Tests live in `tests/*.test.mjs` and run on `node --test`. `tests/register.mjs` installs a
resolve hook so tests can import `@/…` aliases and TypeScript sources directly; it also
fills in the extensionless relative imports that orval writes into `src/generated/`.

## Architecture

### API Proxy Pattern

All external Daiso API calls are proxied through Next.js API routes (`src/app/api/`) to avoid CORS and limit exposed data. The external API base URL is set via `NEXT_PUBLIC_API_URL` in `.env`.

- `GET /api/branches/search` — search stores by keyword or GPS coordinates (infinite scroll)
- `GET /api/branches/[code]` — get single store details
- `GET /api/products` — multi-step: search products → check stock → get shelf placement, returns only in-stock items
- `GET /api/products/[id]` — one product's stock, shelf placement, and nearby stores that stock it
- `GET /api` — machine-readable index of every operation and discovery document
- `GET /api/sandbox/**` — fixture-backed copies of the endpoints above (`src/lib/sandboxFixtures.ts`), no upstream calls
- `GET /api/cart-import` — stock, shelf and product info for up to 10 product numbers in one store; web UI only (not in OpenAPI or the `/api` index)
- `POST /api/views` — internal view beacon from the web UI (not in OpenAPI or the `/api` index)
- `ANY /api/**` (unmatched) — `src/app/api/[...unknown]/route.ts` answers with a JSON 404 instead of Next's HTML page

Store stock and shelf placement no longer come from the orval client: Daiso moved them behind
a pre-auth handshake, so `src/lib/daisoStock.ts` calls them by hand (see
`docs/daiso-openapi-client.md`). The old generated `selOfflStrStckList`/`selPdStDispInfo`
still exist but answer 500 — do not switch back to them.

Every route's `catch` runs `upstreamErrorOrNull()` from `src/lib/apiError.ts` first, so a
Daiso outage answers `upstream_error` with the upstream status instead of a 500 — and stays
out of Sentry. Two routes were missing that branch, which is how upstream noise ended up in
error tracking; keep new routes on the helper rather than hand-writing the `instanceof`.

`src/middleware.ts` rate-limits the routes that call Daiso (`/api/products`, `/api/products/[id]`,
`/api/branches/*`, `/api/cart-import`) with the in-memory counters in `src/lib/rateLimit.ts`: per IP (4× for browser
UAs, because Korean carriers share IPs over CGNAT) and, for non-browser clients, per product id
across all IPs (the 2026-12-08 scraper rotated AWS IPs on one product). Over the limit it answers
429 `rate_limited` before the route runs. `API_RATE_LIMIT=off` disables it. `CLIENT_POLICIES` there gives
a named all-day poller its own lower limit over a longer window, with a 429 body that tells its
maintainer what to change. When Daiso's pre-auth
fails, `daisoStock.ts` stops asking for `PRE_AUTH_FAILURE_COOLDOWN_MS`. See `docs/rate-limit.md`,
which also has the Vercel Firewall rule to cut edge requests.

All error responses go through `src/lib/apiError.ts` so every failure carries
`{ error, code, message, hint, status, documentation, detail? }`. Adding a new error code
means updating both `API_ERROR_CODES` and the `Error` schema enum in `src/lib/openapi.ts` —
a test asserts they stay in sync.

### Agent-facing surface

- `src/lib/openapi.ts` is the single source of truth for `/openapi.json`, `/openapi.yaml`,
  `/api/openapi.{json,yaml}` and the `/api` index. `src/lib/yaml.ts` renders the YAML variant.
- `src/lib/mcpTools.ts` holds the MCP tool definitions shared by `/api/mcp`,
  `/.well-known/mcp.json` and `/.well-known/mcp/server-card.json`. `/api/mcp` speaks
  JSON-RPC 2.0 over Streamable HTTP (JSON by default, SSE for clients that only accept it).
  GET with `Accept: text/event-stream` answers 405 (the spec's "no server stream"). Do not open a
  stream there: one that closed after 60 s made Codex reconnect forever, ~13k invocations a day.
- `src/lib/jsonLd.ts` builds the homepage Organization/WebSite/WebApplication graph.
- `src/middleware.ts` serves a Markdown representation of any HTML page for
  `Accept: text/markdown` by rewriting to `src/app/md/route.ts`, which sets its own
  `Vary: Accept, Accept-Encoding`. The HTML representation cannot carry `Accept` in
  `Vary`: Next 14 rewrites `Vary` to the RSC values when it renders an app-router page,
  discarding both middleware headers and `headers()` rules from `next.config.js` (other
  headers from those rules, such as `Link`, do apply). So the Markdown response is sent
  `private, no-store` instead — a shared cache must never hold it under the shared URL.
  Do not re-add a `Vary` rule for the page routes; it looks effective but is dropped.
- `next.config.js` also sends the security headers from the Lighthouse best-practices audit:
  `X-Frame-Options: DENY` + CSP `frame-ancestors 'none'; base-uri 'self'; object-src 'none'`,
  `Cross-Origin-Opener-Policy: same-origin`, and HSTS with `includeSubDomains`. The CSP
  leaves out `script-src` on purpose, because a strict one needs per-request nonces and would
  make every static page dynamic. HSTS leaves out `preload` on purpose, because once the
  header has it anyone can submit the domain to the preload list.
- Static agent files live in `public/`: `llms.txt`, `agent-instructions.md`, `auth.md`,
  `.well-known/agent-skills/*/SKILL.md`. Changing a SKILL.md means updating its sha256
  digest in `src/lib/agentSkills.ts` (`AGENT_SKILLS`, shared by the skills index and the
  ARD manifest; a test enforces this).
- `src/lib/ardManifest.ts` builds the Agentic Resource Discovery manifest (ARD v0.91,
  https://agenticresourcediscovery.org/spec/) served at `/.well-known/ard.json` and, for old
  clients, the predecessor path `/.well-known/ai-catalog.json` (same handler). Lighthouse's
  `ard-schema` audit validates it; it finds it through robots.txt `Agentmap:` and the
  `rel="ard"` `Link` header in `next.config.js`, falling back to the well-known paths, and
  scores a manifest found only at `ai-catalog.json` 0.9. Entries are built from `MCP_TOOLS`,
  the OpenAPI operationIds and `AGENT_SKILLS`. To keep the score at 1, every entry needs 2-5
  `representativeQueries` and a `type` that is a standard ARD media type or `application/*`
  — that is why `llms.txt` (`text/plain`) is not an entry. Identifiers are
  `urn:air:<host>:<name>:<kind>` with the port stripped. `tests/ardManifest.test.mjs` ports
  the spec's conformance checks.

### Pages that must stay server-rendered

`/about`, `/install`, `/contact`, `/privacy`, and `/developers` render their body text on the server so
crawlers and agents see it without running JavaScript. The homepage is just the search UI
(`src/app/HomeClient.tsx` inside `AppShell`): the service description, how-to, popular
stores and API blurb that used to sit below the fold now live on `/about`, so keep
descriptive copy there rather than growing the home screen again. The home HTML still
carries the h1, the Organization/WebSite JSON-LD and the footer links.

The home page is ISR (`revalidate = 600`) and renders the "요즘 많이 찾는 매장" list on the
server (`src/app/page.tsx` → `HomeClient` `initialPopularBranches` → React Query
`initialData`). It used to load after hydration, which put mobile Speed Index at 3.8 s.
Two things keep that working:

- In a page render, `fetchPopularSnapshot()` must get `{ revalidate }`. Its default
  `cache: "no-store"` makes Next 14 switch the whole page to per-request rendering. `pnpm build`
  should list `/` as `○`; if it shows `ƒ`, something in the render opted out.
- Recent-store chips come from localStorage, so they only appear after hydration and would push
  the server-rendered list down (CLS). An inline script (`RECENT_BRANCHES_BOOT_SCRIPT`,
  `src/lib/recentBranches.ts`) flags `<html data-recent-branches>` before first paint, and
  `.recent-branches-slot:empty` reserves the row's 54 px. If the chip row's height changes,
  change that number too. `<html>` has `suppressHydrationWarning` for this attribute.

`/branch/[code]` is ISR too (`revalidate` 7 days, empty `generateStaticParams`), because crawlers
walk all ~1,800 stores in the sitemap within minutes. `pnpm build` should list it as `●`. Reading
`searchParams`, `headers()` or `cookies()` there turns it back into one invocation per request.
The middleware's page matcher only fires for `Accept: text/markdown` (`has`), so cached pages
skip it, and store entries in the sitemap carry no `lastmod` (it was the build time, so every deploy
told crawlers that every store had changed). See `docs/rate-limit.md`.

### Layout shells and browser behaviour

Two shells, both styled by plain classes in `globals.css`:

- **App screens** (`/`, `/branch/**`, 404/error) use `AppShell` (`.app-shell`): fixed to
  `100dvh`, the document itself never scrolls, only the result list (`overscroll-behavior:
  contain`) does. Padding is `max(gutter, env(safe-area-inset-*))`.
- **Content pages** (`/about`, `/install`, `/contact`, `/privacy`, `/developers`) use `ContentPage`
  (`.page`): the *document* scrolls, with a sticky translucent `SiteHeader`. Do not put an
  inner scroll container back in — Safari only collapses its toolbars and tints the
  status bar from the page background when the document scrolls.

Safari/iOS rules that are easy to regress:

- `viewport-fit=cover` (layout.tsx) plus the `--sat/--sar/--sab/--sal` variables are what
  keep content out of the notch and home indicator. Anything `position: fixed` must pad
  itself with them too (see `.modal`).
- `theme-color` in `layout.tsx` and `--bg` in `globals.css` must stay the same value, and
  `<html>` carries the background, so overscroll and the toolbars blend into the page.
- Pinch zoom is deliberately allowed; inputs stay at 16px so iOS does not auto-zoom.
- To eyeball notch layouts in a desktop browser, inject
  `:root{--sat:47px;--sab:34px}` and compare.

Scrollbars are thin and transparent-track via `scrollbar-width`/`scrollbar-color`, with a
`::-webkit-scrollbar` fallback inside `@supports not (scrollbar-width: thin)` for old
WebKit (declaring both makes Chrome ignore the pseudo-elements anyway).

### Apps in Toss mini-app

The Toss-app mini-app (앱인토스) lives in a separate repository,
[`daiso-finder-apps-in-toss`](https://github.com/yutaejeong/daiso-finder-apps-in-toss)
(Vite + React SPA on the Toss Design System, shipped as a static `.ait` bundle). This repo
only serves its data. See `docs/apps-in-toss.md`.

- The bundle is served from `https://<appName>.apps.tossmini.com` and calls the deployed
  site's `/api/...` cross-origin. `src/middleware.ts` opens CORS for exactly those origins
  (`src/lib/appsInToss.ts`, `APPS_IN_TOSS_APP_NAME`, default `daiso-finder`) and only on the
  routes the mini-app calls (`CORS_PATHS` + the middleware `matcher`). Do not widen it to `*`.
- `DEFAULT_APPS_IN_TOSS_APP_NAME` must equal `appName` in the mini-app repo's
  `apps-in-toss.config.ts`. It is immutable once registered in the console.
- The mini-app keeps copies of the API response types and search helpers in its
  `src/shared/`. Changing a response shape or the relaxed-search headers means updating it there.
- Its searches send `x-search-source: toss`, logged as source `toss`. It sends no view beacon.

### CLI

`cli/` is a separately published npm package (`daiso-finder-cli`) that wraps the public API.
It has no dependency on the Next.js app and is covered by `tests/cli.test.mjs`.

From 1.1.0 it sends `User-Agent: daiso-finder-cli/<version> (+…)` (`USER_AGENT` in
`cli/src/index.mjs`), and `/api/mcp`'s self-fetch sends `daiso-finder-mcp`
(`MCP_SELF_FETCH_USER_AGENT`), instead of Node's default `node`: a Vercel Firewall rule
(dashboard-only, written down in `docs/rate-limit.md`) gives UAs containing `node` 10 requests
a minute per IP. Keep the word `node` out of both (tests enforce it), and when a firewall rule
changes, update that doc and the "Rate limits" paragraph in `src/lib/openapi.ts`.

### Pages

- `/` (home) — store selector with keyword search and geolocation-based search, infinite scroll pagination, popular/recent stores, and a one-line footer
- `/branch/[code]` — store detail page with product search showing price, stock count, floor/zone info
- `/cart` — shopping list for store visits (noindex, client-only data); see "Cart and favorite stores"
- `/cart/import` — brings a Daiso Mall (online) cart into ours (noindex); see "Daiso Mall cart import"
- `/developers` — developer portal (quickstart, endpoints, error codes, MCP, CLI, sandbox)
- `/about` — what the service is, how to use it, popular stores, data source, API pointer
- `/install` — how to add the PWA to the home screen (iOS/Android/PC). The bottom install
  banner was removed on 2026-11-30 (3,366 viewers → 30 installs in 28 days); install help
  lives only here, linked from the footer. `src/lib/pwaInstall.ts` captures
  `beforeinstallprompt` app-wide (started from `provider.tsx`) so the page's "지금 설치하기"
  button still works after client-side navigation. Do not bring back an overlay banner.
- `/contact`, `/privacy` — trust anchor pages

### Client State

React Query (`@tanstack/react-query`) handles all server state, caching, and pagination. Provider is in `src/app/provider.tsx`.

Search conditions live in the URL query string (`?q=`, or `?lat=&lng=` for the home page's
location search) so browser back/forward restores them. `src/lib/searchParams.ts` parses and
serializes them, `src/hooks/useUrlSearchParams.ts` reads the query string and updates it with
`history.pushState` (no RSC round trip, synced back via `popstate`), and the cache windows in
`src/lib/queryCache.ts` keep the results around so returning from a detail page does not
re-search. `useSearchParams()` is deliberately avoided — it would push `/` out of static
rendering. Result lists scroll inside their own container, so `Search` restores their scroll
position via `src/hooks/useScrollRestoration.ts`.

### Cart and favorite stores

Both live only in localStorage (there are no accounts) and never reach the server.

- `src/lib/localStore.ts` (`createLocalStore`) is the shared store: every reader stays in sync,
  including other tabs, and it falls back to memory when storage is blocked. Read it with
  `useLocalStore()`; use `useIsHydrated()` to tell "empty" from "not read yet". Recent stores use
  it too. A `parse` function must drop unknown shapes, since old versions' data comes back.
- `src/lib/cart.ts`: a cart line is **store + product**, because shelf placement differs per store.
  The "매장별" view puts favorite stores first and sorts each store's items by floor → zone
  (walking order); "전체" is newest first.
- Price and placement are the values from when the item was added. Do not refetch every line when
  `/cart` opens: one product detail costs 4–5 Daiso calls (`docs/rate-limit.md`). The page says so
  and links each line to the live detail page.
- The home chip row (`BranchChips`) shows favorites, then recent stores that are not favorites.
  The boot script in `src/lib/recentBranches.ts` checks both keys to reserve the row.
- App screens use `AppHeader` (logo + cart link with a count). In the product result list the card
  is an `<article>` whose title link is stretched over it, so the 담기 button is not nested in a link.

### Daiso Mall cart import

`/cart/import` (`src/lib/mallCart.ts`, tested in `tests/mallCart.test.mjs`). Daiso Mall has no OAuth or
cart sharing, and its API only allows its own origin over CORS, so the visitor's own browser hands
over the cart. Never ask for a mall login, cookie or member number, and never proxy a mall session.

- **Bookmarklet** (`buildImportBookmarklet`): run on the mall's cart page, it walks the Nuxt 2 component
  tree from `window.$nuxt`, collects `spbkList` rows that have a cart number (`spbkNo`; recommended
  products do not), and opens `/cart/import#items=<pdNo>x<qty>,…`. The hash never reaches the server and
  is removed from the address on load. It reads only the cart tab on screen (delivery/pickup).
- **Paste** (`parsePastedCart`): product numbers come from the copied HTML. PC cart links carry
  `dlvChip`; mobile cart rows have no link, so the number is read from the image file name.
- Only product numbers and quantities are accepted, because anyone can craft the hash. Names, prices
  and images are looked up again by number.
- Daiso has no batch product-info call, so one `/api/cart-import` request of 10 products costs up to 22
  Daiso calls. The screen caps an import at 50 products and sends the chunks one at a time.
- Importing again sets the mall's quantity instead of adding to it (`mergeImportedItems`).
- If the bookmarklet stops finding products, the mall front end changed: check `spbkList`/`spbkNo` in
  the chunk for `/or/orc/SCR_ORC_0001` (PC `www`, mobile `prdm.daisomall.co.kr`).

### Analytics

GA4 tracks the whole visit as a journey: acquisition → funnel → exit. See
`docs/analytics.md` for the event dictionary and the GA4 console setup.

- `src/lib/gtag.ts` owns the dataLayer bootstrap. It pushes `js`/`config` before any
  event so nothing queued before gtag.js loads gets dropped, and it configures with
  `send_page_view: false` — page views are sent by hand so they carry journey params.
  Do not re-add an inline gtag snippet; that is what caused duplicate page views.
- `src/lib/journey.ts` defines `JOURNEY_STEPS` (the funnel, in order), classifies the
  entry channel, and keeps the per-session journey state in `sessionStorage`. Every
  event carries the entry params and the current step: `setEventDefaults()` merges
  them in `trackEvent()`, because GA4 drops custom params passed to `gtag('set')`.
- `src/hooks/useJourneyTracking.ts` wires page views, engaged time, scroll depth,
  outbound clicks, and the `page_exit` event to browser events.
- Goal completion is the `product_found` event (`trackProductFound()`), not the
  `product_located` step: the product result list already shows floor/zone, and GA4
  key events can only be picked by event name. Searches call `markSearchStarted()`
  before fetching so results/errors carry `duration_ms` and `page_exit` can report a
  search the visitor gave up on; thrown search errors carry a `code` that becomes
  `error_kind`.
- Fire funnel steps with `trackJourneyStep()` only — it also updates the state that
  the exit event reports as `reached_step`. Adding a step means appending to
  `JOURNEY_STEPS` (inserting in the middle renumbers past data) and updating
  `docs/analytics.md`.

### Search-term and view collection

Every keyword search — store search and in-store product search — and every store/product
detail view is appended to a Google Sheet through an Apps Script web app, and written to
the Vercel runtime log as one JSON line (`"log":"daiso_finder_activity"`). The view rows
are the raw data for future popular-store/popular-product rankings. See
`docs/search-logs.md` for the sheet setup and the Apps Script source.

- `src/lib/searchLog.ts` owns it. `logSearch()` never blocks or fails a search response,
  and the whole thing stays off unless `SEARCH_LOG_WEBHOOK_URL` is set.
- The two API routes (`/api/branches/search`, `/api/products`) call it after the results
  are in, and only for the first page — later pages of infinite scroll are the same search.
- Location-only store searches have no keyword, so nothing is recorded for them.
- Views come only from the web UI: `src/lib/viewBeacon.ts` sends `POST /api/views` with
  `sendBeacon`, once per screen per tab session. Do not count `/api/branches/[code]` or
  `/api/products/[id]` responses instead — React Query refetches on window focus.
- Popular stores/products: the Apps Script (`docs/apps-script/Code.gs`, run under test by
  `tests/appsScript.test.mjs`) ranks the last 30 days of view rows hourly into a `popular`
  tab; `src/lib/popular.ts` reads it with `POST {action:"popular"}` and
  `/api/popular/{branches,products}` feed the home screen (after a client-side
  re-fetch; the first paint comes from the ISR page) and the branch screen. Rank by
  store code / product number only and re-resolve names from Daiso — the sheet's `상품명`
  is client-supplied, so never render it. These routes are web-UI only (like `/api/views`),
  deliberately not in OpenAPI, `/api`, MCP or the sandbox.
- The same script archives rows older than 60 days into monthly spreadsheets
  (`archiveOldRows`) so the `searches` tab stays small; Sheets caps a file at 10M cells,
  counted over the whole grid. Changing the script means pasting it into the Apps Script
  editor and redeploying a new version — merging the repo does not update it.
- The runtime-log line is on when `VERCEL` is set, or forced with `SEARCH_LOG_CONSOLE=1|0`.
  It is independent of the webhook, so it still records when the sheet is off.
- The web UI sends `x-search-source: web` (`SEARCH_SOURCE_HEADER`) so the sheet can tell
  site searches apart from direct API/MCP/CLI calls. Changing the row shape means changing
  `HEADERS` in the Apps Script too (append columns at the end so existing rows stay
  aligned), and the privacy page describes what is stored.

### Search-query handling

`src/lib/searchQuery.ts` holds the pure helpers shared by the API routes, the screens and the
GA4 events (it imports no SDK, so tests load it directly). It came out of the zero-result analysis in
`docs/reports/zero-result-analysis-2026-11-11.html`: about half of web searches returned nothing.

- **Store keyword relaxation.** Store names are written like `부산양정점` (no brand word, no
  spaces), so `/api/branches/search` retries a relaxed keyword when the *first page* of a keyword
  search is empty: strip `다이소`, join spaces, then single words (`branchRelaxCandidates`, at most
  4 extra upstream calls). It never relaxes later pages or location searches, and `relax=false`
  turns it off. The body stays a bare store array; the keyword that actually matched travels in the
  `X-Search-Relaxed-Keyword` (percent-encoded) / `X-Search-Relaxed-Step` response headers, which
  `HomeClient` reads to show a notice and to keep paging with the relaxed keyword.
- **Product keyword case.** Daiso's product search is case-sensitive for Latin letters and names
  spell them in capitals (`usb` → 0, `USB` → dozens). `/api/products` retries an empty first page
  in capitals (`productRelaxCandidates`, `relax=false` turns it off) and reports the searched
  keyword in the body's `relaxed` field; `BranchClient` carries it in the infinite-query page
  param so later pages (and cache restores) keep using it.
- **Franchise stores.** Stores carry `directlyOperated` (Daiso's `directYn`). Franchise (`4xxxx`)
  and shop-in-shop (`7xxxx`) stores are `false` and rarely publish stock — 4xxxx stores never
  returned a product in Nov 2026. The branch page shows `FranchiseStoreHint`, and an empty product
  search there shows `FranchiseEmptyResult` (nearest direct stores via a coordinate search, never a
  keyword search, so nothing lands in the search-log sheet) instead of "검색 결과가 없습니다".
  GA `empty_reason` is `no_stock_data` there. Recent-store entries saved before the field existed
  lack it, so treat `undefined` as unknown, not franchise.
- **Nearby direct stores on any empty result.** Since 2026-12-13 a directly operated store's empty
  product search shows the same card (`EmptyResultNearbyStores`) when the product exists but has no
  stock there (`scanned_count > 0`, or unknown after a cache restore). `emptyNearbyReason()` in
  `src/lib/nearbyDirect.ts` decides; a zero scan (no such product anywhere) keeps the plain empty
  state. Clicks fire `empty_nearby_click`; the franchise case keeps `franchise_nearby_click`.
- **Product numbers.** A 7-digit product number typed into the product search box
  (`parseProductNumber`) goes straight to the product detail page instead of searching.
- **GA4 context.** `trackSearchResult()` adds `query_kind`, `query_length`, `prev_keyword_relation`,
  `empty_streak`, `relaxed_step` (`describeSearch`, with the previous search kept in
  `sessionStorage`); `page_exit` adds `last_search_empty`. A GA4 event is capped at 25 parameters
  and the defaults take 7, so count before adding more. Details: `docs/analytics.md`.
- The sheet logs the keyword as typed and the result count the user actually received, so store-search
  zero rates after relaxation shipped are not comparable with earlier rows.

### Error tracking

Sentry (`@sentry/nextjs`) reports crashes from all three runtimes. See `docs/sentry.md`
for the setup and what is deliberately left unreported.

- `src/lib/sentry.ts` builds the options the three runtimes share and owns the scrubbing.
  It imports no SDK code so the options and the scrubbing stay unit-testable.
- `sentry.{client,server,edge}.config.ts` sit at the repo root — the Sentry webpack
  plugin looks for those exact paths. `src/instrumentation.ts` loads the server/edge
  ones, which needs `experimental.instrumentationHook` on Next 14.
- Everything stays off unless `NEXT_PUBLIC_SENTRY_DSN` is set, and source maps are only
  built and uploaded when `SENTRY_AUTH_TOKEN` is present, so a token-less build is clean.
- API routes turn every error into JSON, so nothing reaches Sentry's automatic
  instrumentation. `internalError()` in `src/lib/apiError.ts` reports 500s by hand;
  `upstreamError()` deliberately stays silent (expected Daiso API failures).
- Because of that, a Daiso-side break is caught by a Sentry uptime monitor instead:
  it polls `GET /api/health/daiso` (`src/lib/daisoHealth.ts`), which walks search →
  pre-auth stock → shelf placement and answers 503 naming the failed step. Keep that
  check in step with the calls `/api/products` makes.
- `/_next/image`'s `q` is an image quality value, not a search term, so the scrubber leaves
  it alone (it was showing up as `?w=256&q=[redacted]` in production spans).
- Search terms and coordinates never leave in a report: four hooks
  (`beforeSend`, `beforeSendTransaction`, `beforeSendSpan`, `beforeBreadcrumb`) redact
  the `SENSITIVE_QUERY_KEYS` query params. `beforeSend` only sees error events, so
  dropping the transaction/span hooks would leak keywords through performance traces.
  Renaming a param in `src/lib/searchParams.ts` means updating that list — a test
  enforces it.
- The Sentry org is on the **EU region** (`ingest.de.sentry.io`). Event delivery needs
  nothing extra — the region is baked into the DSN — but source-map upload defaults to
  `sentry.io` and fails silently there, so `next.config.js` pins
  `sentryUrl` to `https://de.sentry.io` (override with `SENTRY_URL`).
- Browser events go through the same-origin tunnel at `/monitoring` (`tunnelRoute`), so
  ad blockers do not silently erase client-side errors. The middleware matcher and
  `robots.txt` both exclude that path.
- `Sentry.init()` deliberately sets no `release`: the bundler plugin picks the commit SHA,
  uploads source maps under it, and injects the same value. Setting it by hand risks a
  mismatch that silently unlinks the source maps (`SENTRY_RELEASE` overrides both).
- `next.config.js` `transpilePackages` lowers `@tanstack/query-core`/`@tanstack/react-query`:
  they ship native `#private()` methods, which Safari < 15 cannot parse (the chunk dies with
  `SyntaxError: Unexpected private name`). Next does not transpile `node_modules` by default.
  `tests/browserSupport.test.mjs` scans `.next/static/chunks` for leftovers after `pnpm build`.
- Tests load `tests/sentryStub.mjs` instead of the real SDK (`STUBS` in
  `tests/alias-hook.mjs`); Node's ESM interop cannot read the SDK's CJS named exports.

### Styling

- **Design tokens** (`--bg`, `--ink`, `--brand`, `--radius*`, `--shadow-*`, safe-area vars)
  and the shared classes (`.btn`, `.form-control`, `.card`, `.chip`, `.modal`, `.app-shell`,
  `.page`, `.site-header`, `.site-footer`) live in `src/app/globals.css`. Tabler *CSS* is
  not used (the old `@tabler/core` dependency was never imported and has been removed);
  only `@tabler/icons-react` remains for icons.
- Everything in `globals.css` sits inside `@layer base`, so PandaCSS utilities
  (`utilities` layer) override it normally. Unlayered rules would beat every `css()`
  call and force `!important`.
- **PandaCSS** for component-level styles — use `css()` from `@styled-system/css` and
  reference tokens as `var(--ink)` etc. instead of hard-coded hex values
- Generated styles live in `styled-system/` (gitignored, regenerated via `pnpm prepare`)
- Brand colour: **#c4002f** (`--brand`, the accessible red). Light theme only.
- Font: **Pretendard Variable**, loaded from the `pretendard` npm package's
  `pretendardvariable-dynamic-subset.css` (imported in `layout.tsx`). It is split by
  unicode-range, so a page only downloads the glyph chunks it uses; the 2 MB full
  `src/app/PretendardVariable.woff2` is not loaded. System Korean fonts are the fallback.
- Scrolling lists use `ScrollArea` (`.scroll-area`): inner top/bottom shadows appear only on
  the edge that has more content, drawn as overlays so they never clip cards. Its viewport
  keeps `--gutter` of padding on each side so card hover shadows (`--shadow-hover`, sized to
  fit that padding) are not cut off by the scroll container's `overflow`. Keep new card
  hover shadows within that budget, or use the larger `--shadow-2` only outside scrollers.
- `Search` with `scrollHeader` (branch page) moves the logo/title/address into the scroll area
  and pins the search form (`.sticky-controls`, `position: sticky`) so results get the whole
  screen height; a new search scrolls to the pinned position (`getStickyScrollOffset`).
  The input and buttons are `disabled` while `isFetching`.
- The header logo is always `SiteLogo` (`.site-logo`, 32px tall). App screens get it through
  `AppHeader` (`.app-header`, 16px gap below); 404/error screens pass `spaced` for the same gap. Never inline `/logo.svg` with its own size again — it drifted per page.
- `ImageViewerDialog` (native `<dialog>`) is the click-to-enlarge image used on the product
  detail page.

### Path Aliases

- `@/*` → `./src/*`
- `@styled-system/*` → `./styled-system/*`

## Development Rules

- Package manager: **pnpm** (do not use npm/yarn)
- Node version: 22.17.1 (see .nvmrc)
- Reuse the tokens and shared classes in `globals.css` before adding new UI libraries
- Check existing dependencies in package.json before installing new packages
- Next.js config uses `next.config.js` (not .mjs/.ts) with JSDoc types
- Remote images allowed from `cdn.daisomall.co.kr`
