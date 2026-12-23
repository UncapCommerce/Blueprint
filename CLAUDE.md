# Working on Blueprint with Claude

This file tells Claude how Denis prefers to work on this repo. Treat it as
durable instruction across sessions.

## Engineering defaults (always, without being asked)

Every change — new feature, fix, or refactor — must be built to these
standards by default. Denis should never have to ask for them.

- **Performance & speed first.** Fewest network/KV round-trips (batch with
  `Promise.all`, cache hot reads, avoid N+1 and redundant `list()` scans);
  ship the least JS/CSS/image weight to the client; keep the critical path
  fast. Measure when it matters.
- **Clean, minimal code.** Reuse existing helpers and patterns instead of
  adding new ones; no dead code, no duplication, no needless dependencies.
  Match the surrounding style. Delete more than you add when you can.
- **Light database.** KV is the store — keep records small, avoid write-only
  or orphaned keys, don't add a prefix without a reader, and clean up after
  migrations. No unbounded growth on hot paths.
- **Mobile experience is not optional.** Design every page and screen for a
  ~390px phone as well as desktop: no horizontal overflow, layouts stack,
  tap targets ≥ ~40px, inputs ≥ 16px (no iOS zoom). Test at phone width.

## Architecture in 30 seconds

Single Cloudflare Worker (`worker/index.js`) backed by Workers Static
Assets in `public/`. **No build tooling to install** — you edit `.jsx`
directly and locally (`wrangler dev`) `index.html` loads React, ReactDOM,
and `@babel/standalone` (vendored under `/vendor/`) from `<script>` tags
and Babel transpiles the `.jsx` in the browser. On real Cloudflare deploys
a precompile step (`scripts/precompile-jsx.js`, invoked from
`scripts/stamp-deploy.js` when `WORKERS_CI_COMMIT_SHA` is set) transpiles
every `.jsx` to a sibling `.js`, rewrites the `type="text/babel"` script
tags to plain scripts, and drops the 3MB Babel runtime — so production
ships plain `.js` with no in-browser transpile. Source stays `.jsx`; the
`.js` is generated in CI only, never committed. Keep validating changed
JSX with a `babel.transform` (that's exactly what the deploy runs).

- **Geo-fence**: the worker 403s every request from outside the USA and
  Canada, admin included (`geoBlocked`, keyed on `request.cf.country`,
  checked first in `fetch`). Team abroad uses a US/Canada VPN. The one
  exception, approved by Denis: `POST /api/attio/webhook` and
  `POST /api/quo/webhook` (Attio sends from outside North America); both act
  only on a valid Attio signature or Quo token
- Root page (`/` on `go.uncap.com`): the **customer portal** login
  (`public/index.html` + `public/portal/PortalApp.jsx`). Passwordless
  sign-in (email → 6-digit code) for contacts on portal Companies;
  7-day `__Host-bp_portal` cookie sessions (`portal_session:<token>` in
  KV). View + signature only
- **Company folder URLs**: every company lives at
  `go.uncap.com/<companyId>/` where the id derives from its store domain
  (companyname.com → `companyname`). Tabs are sub-paths: `/company`
  (portal profile), `/discovery` (the discovery experience itself, or a
  completed-manually portal page), `/blueprint` (the blueprint proposal
  itself, or an under-review portal page), `/estimate` (the ballpark
  investment estimate, rendered in the Hub once shared), `/delivery`,
  `/growth`. All future portal functions extend this folder structure. Old
  `/blueprint/<id>/` and `/discovery/<handle>` document URLs 301 to the
  company folder; `PORTAL_RESERVED` in `worker/index.js` guards the
  segments that can never be company ids. `comigrate:v1` (flag-guarded,
  runs from the admin Companies list) backfilled a company for every
  pre-portal blueprint and discovery
- **Estimates** are built from a master item catalog. **Sales → Items**
  (`item:<id>` in KV) is the shared line-item list (name, description,
  price range, derived hours at `ITEM_RATE`, group, type
  module/integration/foundation, recommended flag), seeded once from the
  estimate template (`SEED_ITEMS`, flag `items:seeded:v1`). A per-company
  estimate (`estimate:<companyId>`) snapshots chosen lines (so later master
  edits never change a shared estimate) plus an editable timeline + note.
  Built in the `/admin/estimate/<companyId>` editor (recommended items
  pre-selected, ERP integration is pick-one), saved `draft` or `ready`;
  `ready` lights up `co.hasEstimate/estimateReady` and renders in the Hub's
  Estimate tab (`estimateForPortal` in the portal `me`). Item CRUD:
  `/api/admin/items`, `/api/admin/item/{update,delete}`; estimate:
  `GET/POST /api/admin/estimate`, `/api/admin/estimate/delete`
- Admin app lives at `/admin` (`public/admin/index.html` +
  `public/admin/AdminApp.jsx`, client routes `/admin/companies|
  discoveries|blueprints`). Google sign-in (Google Identity Services),
  reserved for `@uncap.com` accounts. Sessions live in KV
  (`admin_session:<token>`) behind an HttpOnly `__Host-bp_admin` cookie.
  One nav level: Home (activity) · Pipeline (`/admin/pipeline`, also hosts
  company/discovery/blueprint detail routes) · Products (`/admin/products`,
  the Items catalog) · + Add (new company). **Settings** opens from the gear
  by the profile with tabs Users (owner-only, `/admin/settings/users`) and
  Template (`/admin/settings/template`). Old `/admin/sales*` and
  `/admin/users` paths map onto these
- **Admin hierarchy (4 roles)**: any `@uncap.com` Google account can sign
  in but is **Pending** (no access) until the Admin approves them into a
  role. Roles, most to least privileged: **Admin** (`SUPER_ADMIN_EMAIL` =
  `denis@uncap.com`, the only one; `isSuperAdmin`) manages users/roles and
  can do everything; **Management** (approved by Admin) has full content
  access plus delete + reopen-signed (`adminCanDelete`); **Staff**
  (approved by Admin) can create/edit/invite/view but not delete;
  **Pending** has no access. Role lives on the `adminuser:<email>` KV
  record (`role`), resolved by `getAdminRole`/`roleFromRecord` (legacy
  approved records with no role default to Staff). `SEED_MANAGEMENT`
  (`mj@uncap.com`, `vishal@uncap.com`) are auto-approved as Management and
  can't be revoked or downgraded. The worker gates every `/api/admin/*`
  route (except config/login/me/logout and the dual-auth bp-token) on
  approval, the delete/reopen endpoints on `adminCanDelete`
  (Admin+Management), and the Users endpoints on Admin only, so UI hiding
  is defense-in-depth only
- **Companies are the source of truth** for creation flows: new
  discoveries and blueprint drafts pick a portal company (never Attio
  directly; Attio is only the one-time import in Add company) and pull
  its contacts, store URL, address, palette, logo, and files. Records in
  KV: `company:<id>`, `cologo:<id>`, `cofile:<id>:<fid>`. Creating a
  discovery/blueprint back-links `discoveryHandle`/`blueprintId` onto the
  company so the portal tabs light up
- Every blueprint's public URL is `/blueprint/<id>/` (e.g.
  `/blueprint/mitutoyo/`), not its physical folder name. `worker/index.js`
  transparently rewrites `/blueprint/<id>/<rest>` to `/<dir>/<rest>`
  before handing the request to Static Assets — the physical
  `public/<Brand>/` layout is unchanged, only the public-facing URL
  differs from the folder name. `blueprint.uncap.com` stays attached to
  this same Worker purely to 301-redirect old bare `/<Brand>/` links
  (some already signed by clients) to their new `/blueprint/<id>/` home
  on `go.uncap.com`
- **Blueprints: the Template (default) + bespoke upgrade.** Denis's
  **Blueprint Template** ("the template") is a hand-designed page under
  `public/BlueprintTemplate/v<N>/` (shared images in
  `public/BlueprintTemplate/assets/`), previewed in admin at **Settings →
  Template** (`/admin/settings/template` frames `/blueprint/template/`, which
  renders `TEMPLATE_DEMO_COMPANY`). Every blueprint created from a company
  (`handleAdminCreateBlueprint`) gets id = company id, `templateVersion =
  TEMPLATE_VERSION` (frozen: later Template edits never touch it) and
  `ready:false`; in the background `refreshBlueprintSite`
  (`worker/blueprint-site.js`) reads the company website and has Claude lift
  the Commerce/Content wireframe copy (nav, categories, real products/prices,
  hero, story, guides, ERP/platform) into `bp.site`. The page gets company,
  contacts, palette, logo (`window.__bpCompany`), number = company `no` and
  dates (`window.__bpInfo`) and `site` (`window.__bpSite`, merged over
  `SITE_DEFAULTS` in the JSX) from `/api/admin/bp-token`; wireframe colors use
  `--co-prime/--co-accent`, logos use `CoLogo`. The `/admin/blueprint/<id>`
  editor publishes/hides it and can re-read the website
  (`POST /api/admin/blueprint/template`). **Editing the Template = copy the
  latest `vN` folder to `v(N+1)`, edit there, bump `TEMPLATE_VERSION` in
  `worker/index.js`** (never edit a version that blueprints may already use).
  **Client-specific edits to a Template blueprint** (e.g. gabrielny): copy its
  frozen `vN` to `BlueprintTemplate/clients/<id>/`, edit there, and add the id
  to `TEMPLATE_CUSTOM`; it keeps its record, ready gate, number and website
  copy.
  **Packages (Template v4+)**: the client picks a build package (Core /
  Advanced / Premier, Investment) and an Uncap Connect setup (Retail /
  Unified / Enterprise, Integration section) from one shared store
  (`BP_BUILDS`, `BP_CONNECTS`, `bpSetPick`). The page publishes
  `window.__bpQuote` + `bp:quote`, the sticky approve bar in
  `AdminToolbar.jsx` shows the running total, and the pick is sent as
  `selection` to `/api/auth/sign` (stored on the signature, in the email and
  on the printed audit trail). Payment `amount` literals stay the
  recommended pair's split so the pipeline value reads right.
  Serving precedence: `BLUEPRINT_REGISTRY` bespoke page, else the Template
  version, else (legacy only) the old AI-content renderer
  `public/blueprint-template/`. To give a client a hand-designed page, run
  `node scripts/new-blueprint.js` then add the registry row; the URL, portal
  link and signatures carry over. The sign/approve flow (`/api/auth/sign`,
  `window.UncapMSA`) is shared by every tier
- **Incentives** (`/admin/incentives`, nav "Incentives", Admin + Management
  only): every incentive is a TEXT CHAT over our Quo (ex-OpenPhone) line.
  "+ New incentive" searches ALL Attio people (`searchContacts`); a contact
  with no phone must get one first, saved back onto their Attio record
  (`addContactPhone`, PATCH appends). `/admin/incentives` opens on a list of every reward
  sent (Partner, Company, Blueprint or lead, amount, Open); Open goes to that
  partner's chat (`/admin/incentives/<attio id>`). Private viewers also get an
  "All on Tremendous" tab: every gift card on the account read live from
  Tremendous `/rewards` (`tremendousRewards`, nothing stored), joined to Go's
  records by reward id, with each card's redemption link (from Tremendous, or Go's
  record; "Get all links" asks `/tremendous/links` for the rest, 20 per call),
  Copy all links and a CSV download. The chat
  texts back and forth through Quo (messages are read from Quo, polled every
  6s while open, never stored in KV). "+ Reward" in the chat bar makes a
  Tremendous LINK reward and Quo texts the message with `{link}` filled in.
  **Cancel reward** on a reward card (Admin + Management,
  `POST /api/admin/incentives/cancel`, `tremendousCancel`) asks Tremendous to
  cancel, then reads the reward and order back; Go marks it `CANCELED` (kept
  in the chat and list, struck through) and frees its pay-once slot ONLY once
  Tremendous reports it cancelled. Tremendous's API cancels few rewards (link
  rewards are cancelled in its dashboard), so the button then says to cancel
  there and press again. Incentives never store or show a partner's email:
  chats keep name + phone only (`saveChat` strips it), `toContact` has no
  email, and the Tremendous history drops it.
  `INCENTIVE_TYPES` (each with a `desc` line shown in the picker):
  Partner-Led Deal $1,000, Partner-Supported Deal $250 and Partner-Assisted
  Deal $100 (signed types: need a signed blueprint for reference),
  Partner-Referral Lead $50 (needs a
  company from the Attio "Leads" list, slug `prospects`, read by `loadLeads`
  from the Attio mirror; route `/leads`), and
  Custom Reward (any amount up to $10k; sent and seen only by
  `INCENTIVE_PRIVATE_VIEWERS` in `worker/index.js`, texted links masked for
  everyone else). Blueprint/lead rewards pay once per blueprint-or-lead +
  type + contact. Attio, Quo and
  Tremendous calls live in `worker/incentives.js`; routes
  `/api/admin/incentives{,/contacts,/leads,/phone,/chat,/chat/delete,/message,/reward,/link,/remove,/setup,/tremendous}`
  in `worker/index.js`. KV: `incchat:<attio id>` per chat (list metadata
  carries name/phone/last line so the inbox is one `list()`),
  `incentive:<newest-first ts>:<id>` per reward (with `chatId`),
  `incsent:<bp or lead>:<type>:<contact>` blocks paying a reward twice
  (released only when Tremendous refuses), `quo:pn:<digits>` caches the Quo
  number id. Config in the Cloudflare dashboard: `QUO_API_KEY` (secret),
  `QUO_PHONE_NUMBER` (+1 number or PN id of the texting line), optional
  `QUO_API_BASE`; `TREMENDOUS_API_KEY` (secret), `TREMENDOUS_CAMPAIGN_ID`,
  optional `TREMENDOUS_FUNDING_SOURCE` (default balance) and
  `TREMENDOUS_SANDBOX=1` for testflight; `ATTIO_API_KEY` needs record write
  access for the phone sync. Tremendous only ever gets the contact's name and
  mobile, never their email.
  **Reply notifications**: a Quo webhook (`message.received`) posts to
  `POST /api/quo/webhook?token=<QUO_WEBHOOK_TOKEN>` (secret in the dashboard,
  same token in the webhook URL set up in Quo). A reply from a number we have
  a chat with refreshes that chat's preview and writes
  `incnote:<newest-first ts>:<id>` (note in KV metadata, 30-day TTL). The bell
  by the settings gear (`NotificationBell`, Admin + Management) polls
  `GET /api/admin/notifications` once a minute while visible, shows the unread
  count, and opening it calls `/api/admin/notifications/seen`
  (`incnoteseen:<email>` = last-read time); each note opens its chat
- **Attio mirror (Go reads its own copy, never waits on Attio)**:
  `worker/attio-sync.js` keeps a slim copy of Attio people (id, name, email,
  phone, title, companyId), companies (id, name, domain, address) and the
  Leads list in KV (`attio:people`, `attio:companies`, `attio:leads`,
  `attio:meta` {at, newAt, counts}; `attio:sync:lock` stops overlapping full
  syncs). Kept current incrementally: an **Attio webhook** (registered by Go
  itself via `ensureAttioWebhook`, secret at `attio:webhook`, object ids at
  `attio:objects`) posts record created/updated/deleted and Leads list-entry
  changes to `POST /api/attio/webhook` (HMAC-SHA256 `Attio-Signature`), and
  only those records are re-read and patched (`applyAttioEvents`); the
  **cron** (`[triggers] crons = ["* * * * *"]` in `wrangler.toml`, the
  `scheduled` handler) pulls only records created since the last minute
  (`syncNewAttio`, `created_at` filter) and every 10th minute runs a full
  re-check (`syncAttio`) that rewrites a list only if it changed; an idle
  minute writes nothing to KV, patches write only real changes, and the
  webhook check (`ensureAttioWebhook`) runs hourly.
  `attioMirror(env, ctx)` serves the copy from isolate memory/KV and catches
  up in the background if a minute was missed (only the very first read
  ever waits). Every Attio picker
  reads it: Add company search (`/api/admin/attio/companies`), contact
  pickers (`/attio/people`, `/attio/company-people`), and incentives
  (`searchContacts`, `loadLeads`, `getContact`). Writes Go makes to Attio
  (adding a phone) go to Attio live and are patched into the copy
  (`patchMirrorPerson`); `getContact` reads Attio live only for a person the
  copy lacks or has no phone for
- Google OAuth Client ID: `GOOGLE_CLIENT_ID_FALLBACK` constant in
  `worker/index.js` (a public value; hardcoded because `--keep-vars`
  means wrangler.toml var edits never reach the worker). A
  `GOOGLE_CLIENT_ID` dashboard var overrides it
- Admin API: `/api/admin/*` in `worker/index.js` (google-login, me,
  logout, blueprints, discoveries, access-log, bp-token). The
  `BLUEPRINT_REGISTRY` const lists every shipped blueprint — append to
  it when adding blueprint 012+
- Blueprint pages render a floating admin toolbar for team sessions only
  (`#bp-admin-toolbar` in `public/admin/AdminToolbar.jsx`): print modes
  delivery / shopify / client (`window.__bpPrint.*`) plus a hop to
  `/admin/blueprints`; clients never see it, and print CSS hides it on
  paper. The same file carries print-quality CSS for everyone and the
  `?bpPrint=delivery|shopify|client` auto-print deep links used by the
  Blueprints list's Print menu. Loaded by every bespoke brand page AND
  `blueprint-template` (which sets `window.__blueprintId` after content
  loads). Each blueprint Gate silently mints a preview session from the
  `__Host-bp_admin` cookie via `/api/admin/bp-token`,
  so the team never types email codes
- Discovery experience: `public/discovery/` served at `/discovery/<handle>/`.
  10-step questionnaire over scaled artboard "scenes". Scenes live as one
  lazy-loaded file each under `public/discovery/scenes/scene-<n>.js`
  (regenerate from a scenes-generator bundle with `node
  scripts/split-scenes.js <bundle>`); the login gate ships zero scene bytes
  and the app prefetches the rest when idle. Fraunces + JetBrains Mono are
  self-hosted in `/fonts/` via the root `colors_and_type.css`, so the page
  makes no Google Fonts request. CRITICAL pattern:
  every section of every scene must be click-to-highlight — coordinate
  hotspots for the plain artboards, and a `data-hotspot="<groupId>"`
  attribute on each section of the rich website-frame scenes (3-6, built by
  the scenes generator). Clicking a section spotlights it and links to its
  question group. ALWAYS tag any new/updated section this way. The `uncap`
  handle is a fixed, always-filled training demo (`DEMO_ANSWERS` in
  `worker/index.js`) — enrich only that one with example entries.
  **Live call transcription (admin only, zero buttons)**: on admin load the
  page auto-starts MIC transcription (Chrome's one-time mic grant persists;
  Permissions-Policy `microphone=(self)`), streaming to Deepgram
  (`wss://api.deepgram.com`, allowed in CSP connect-src) with a 2h key from
  `POST /api/admin/discovery/transcribe-token` (needs `DEEPGRAM_API_KEY`
  secret with keys:write; optional `DEEPGRAM_PROJECT_ID`, else cached at
  `deepgram:project`). The **Uncap Capture extension** (`extension/`, MV3,
  load-unpacked) captures the MEETING TAB's audio (client's voice,
  headphones-safe) on one icon click and relays segments into the page via
  content-script postMessage; the page mints its Deepgram key on request
  (`mint-key` bridge), so the extension stores no secrets. Finalized speech
  from either source appends into the focused open-text question through the
  normal autosave, and an automatic sweep (~75s + on tab-hide) posts the call
  to `POST /api/admin/discovery/transcript-fill`
  (`prefillAnswersFromTranscript` in `worker/discovery-prefill.js`, fills
  only empty fields, never overwrites a human answer; `fill:false` persists
  the transcript only). A passive status chip in the top bar reports state
  (LIVE / MIC OFF / SET DEEPGRAM KEY); there are no capture buttons. The
  focused open-text field IS the dictation target: it wears a green
  recording ring while capture is live, and focusing a field also
  (re)starts capture if the engine isn't running. (`transcript-fill` still
  accepts a scoped `qid` server-side.) Raw
  transcript lives at `disctrans:<id>` (read via
  `GET /api/admin/discovery/transcript`, purged with the discovery)
- `/build` quiz: `public/build/index.html` + `public/components/QuizApp.jsx`
- **Sales operations only**: Revenues, P&L and their Shopify / QuickBooks /
  Gusto / Shopify Partner / Stripe integrations were removed (Oct 2026), and
  `purgeFinancialData` (flag `finpurge:v1`) wiped their stored tokens, P&L
  records and cached responses. Don't reintroduce financial data pulls
- Production: `go.uncap.com`. Deploys run on every push to
  `main` via Cloudflare's native Workers Builds GitHub connection (the
  Worker is connected directly to this repo in the Cloudflare
  dashboard) — there is no GitHub Actions deploy workflow and no
  `CLOUDFLARE_API_TOKEN` repo secret involved
- `wrangler dev --local` cannot emulate the `cloudflare:email` module on
  the pinned wrangler 3.x — local worker smoke tests fail at startup
  with "No such module". Validate with `wrangler deploy --dry-run` plus
  a babel-transform of changed JSX instead
- **What skips the Worker**: `run_worker_first` in `wrangler.toml` sends
  everything through the Worker except `/vendor/*`, `/fonts/*`, root
  `/assets/*` and the favicon, which the edge serves directly (no geo-fence,
  no Worker bill) with their `public/_headers` rules. Never exempt a brand or
  company folder: those public URLs are rewritten by the Worker
- **Cache headers for Worker responses live in the Worker**: Cloudflare does
  not apply `public/_headers` to what the Worker returns, so `assetCaching`
  in `worker/index.js` sets them (`*/assets/` and `?v=<deploy hash>` .js/.css
  immutable, `BlueprintTemplate/assets` one day, HTML must-revalidate).
  Change both together
- **Signing**: signatures and `bpsigned:` rollups never expire (legal audit
  trail; `sigkeep:v1` removed the old 1-year TTLs). An expired proposal can't
  be signed. The browser-sent package text is checked against the page's own
  `BP_BUILDS`/`BP_CONNECTS`/`BP_LINES` prices (`packageMatchesPage`); a
  mismatch is saved as `selectionVerified:false` and flagged in the email,
  never blocked. Every real signature (and a "signed on paper" mark) is
  celebrated in Slack by `announceSignedBlueprint`: a Block Kit card (client,
  deal value, signer name + title, package, number, owner, channel, Open in Go)
  posted to #uncap through the same Slack app the uncap.com site Worker
  (`uncapcom`) uses: `SLACK_BOT_TOKEN` (secret in the Cloudflare dashboard, the
  app's Bot User OAuth Token) + `chat.postMessage` to
  `SLACK_SIGNED_CHANNEL` (default `SLACK_SIGNED_CHANNEL_FALLBACK`, #uncap, a
  private channel the app must be invited to). An
  incoming webhook (`SLACK_SIGNED_WEBHOOK_URL`) works instead of the token.
  Best-effort via waitUntil; self-tests and admin previews never post; never
  the signer's email. **Client views** post to #sales
  (`SLACK_VIEWS_CHANNEL_FALLBACK`, `SLACK_VIEWS_CHANNEL` overrides) from
  `announceBlueprintView`, fired where `/api/admin/bp-token` mints a portal
  contact's blueprint session: viewer name + title, client, value, status,
  number, owner. One note per viewer per blueprint per 2h session window
  (`bpviewnote:<bp>:<email>`, TTL), team (`@uncap.com`) views never post. Both
  cards share `blueprintSlackFacts` + `slackPost`
- KV list() pages stop at 1000 keys: use `listAllKeys` (follows cursors) for
  any scan that must be complete, and keep per-row data in KV metadata where a
  list is read often (`activity:` rows carry their event in metadata;
  `readActivity` caps the fallback gets for older rows)
- **Record summaries in KV metadata**: write companies only through
  `putCompany`/`writeCompany` (metadata `{bp, dh, x, em}` from `companyMeta`)
  and blueprint drafts only through `writeDraft` (metadata from `draftMeta`),
  never a bare `put`. `findCompanyByEmail/BlueprintId/DiscoveryHandle` go
  through `findCompanyBy` (summary match, full-record recheck, full scan on a
  miss since list metadata can lag a fresh edit); the pipeline and activity
  feed rebuild drafts with `draftFromMeta`. `comidx:v1` / `dmeta:v1`
  backfilled the older records
- Secrets (Anthropic, Attio, Deepgram) live in the Cloudflare dashboard, not
  in env files. `wrangler.toml` only declares vars that are safe in plaintext

## Standard for every Blueprint proposal page

Every per-client Blueprint under `public/<Brand>/` follows the same
contract — match this when adding a new one:

- **Auth gate** in `index.html`: email → 6-digit code → 2-hour token
  (bound to the client's IP + User-Agent server-side; a wrong code is
  burned after 5 tries, and request-code/verify are rate-limited),
  with `denis@uncap.com` as a no-email self-test. Team/admin access
  comes from the admin dashboard (each Gate mints a preview session from
  the `__Host-bp_admin` cookie via `/api/admin/bp-token`), not a passcode typed
  into the email field. Token is exposed on `window.__bpToken` for the
  approve button to read
- **Blueprint number**: assign the next sequential ID (`001` Mitutoyo,
  `002` wichelt, `003` ElevateOralCare, `004` ValveMan, `005` Ben-Ami,
  `006` AnatomyWarehouse, `007` SperScientific, `008` GPSCity,
  `009` TucsonAlternator, `010` ElyCattleman, `011` VIVO, etc.) and put
  it in the page header. Number is by creation order, not alphabetical
- **Approve & kickoff button**: use the `BPApproveButton` pattern that
  opens a signature modal collecting full name + title, POSTs to
  `/api/auth/sign`, and only flips to "Approved ✓" after the server
  confirms. Bump the `APPROVED_KEY` version (`<brand>_approved_vN`) any
  time the flow changes so stale `sessionStorage` flags don't keep old
  testers stuck on "Approved"
- **Master Services Agreement inline in the modal**: the popup must show
  the full Uncap MSA text below the name/title fields. Load
  `<script type="text/babel" src="/legal/UncapMSA.jsx?v=DEPLOY_HASH"></script>`
  BEFORE `BlueprintSections.jsx` in `index.html`, then render
  `{MSA ? <MSA company={BRAND_NAME} name={name.trim()} title={title.trim()}/> : null}`
  inside the modal. Do NOT iframe a standalone HTML — the MSA component
  is the single source of truth for legal terms
- **Cache-bust** the new `public/<Brand>/index.html` by adding it to the
  `files` array in `scripts/stamp-deploy.js`. The `_headers` per-brand cache
  rules are now auto-generated at deploy (stamp-deploy scans for dirs with
  `index.html` + `components/`), so no manual `_headers` edits are needed for a
  new blueprint

## Default workflow for every change

For any change Denis asks for, follow this loop without asking:

1. **Stay on `main`**. Don't create feature/session branches, don't
   open PRs. Edit, commit, push to `main` directly. Cloudflare's
   GitHub integration auto-deploys on push.
2. **Make the change** — edit files, no need to add a build step
3. **Smoke-test locally** before pushing for any non-trivial change:
   - For JSX/CSS/HTML edits: `wrangler dev` (or `npx wrangler dev`),
     hit `http://localhost:8787/` and the affected page, watch the
     console for errors
   - For `worker/index.js` edits: also exercise the affected
     `/api/...` route (curl + a quick happy-path payload)
   - Trivial copy / one-line CSS tweaks can skip the dev server
4. **Commit** with a clear message that explains the *why*, not the
   *what* (the diff already shows the what). Match the existing repo
   style: lowercase prefix, em-dashes are banned site-wide and in commit
   messages (PR #66 stripped them as an "AI tell"), keep it concise
5. **Push to `main`** with `git push origin main`. Cloudflare's
   GitHub integration deploys automatically on push.

The user has pre-authorized this loop. Don't ask before committing or
pushing to `main`. Do still ask before destructive ops (force push,
anything that rewrites already-pushed commits).

## When to pause and ask

- Any schema/data migration on Stripe customers or KV (`BUILD_SESSIONS`)
- Anything that touches the deploy workflow itself
  (`.github/workflows/deploy.yml`) or `wrangler.toml`'s routes / account
  / KV bindings
- Adding a third-party origin to the critical path (new SDK, new font
  source, new analytics) — propose first, then deploy
- Visual / brand changes that go beyond the existing design tokens in
  `colors_and_type.css`
- Anything that costs money (new Cloudflare paid feature, new SaaS
  integration)

## Style notes for code in this repo

- Components are inline-styled React with no Tailwind / CSS modules.
  Match that pattern; don't introduce a CSS-in-JS lib
- **Inline editing is the standard**: for editable fields, use the `InlineEdit`
  component in `AdminApp.jsx` (read-as-text, click to edit, auto-save on
  blur/Enter, Esc cancels) instead of a bare `<input>` + Save button. The
  company profile is the reference implementation; new editable surfaces should
  read as a normal page, not a form
- Mobile/tablet rules are written as `[style*="..."]` attribute
  selectors in the per-page `<style>` block. Ugly but intentional —
  it keeps responsive overrides next to the page they affect
- `_hooks.jsx` exposes `window.useIsMobile()`; new components should use
  it rather than rolling their own breakpoint detection
- Don't strip `loading="lazy"` / `decoding="async"` from existing
  `<img>` tags. Above-the-fold imagery uses `fetchpriority="high"`
  with explicit `width`/`height` to anchor LCP
- Em-dashes are banned (per PR #66). Use a comma, semicolon, or two
  separate sentences

## Testing the deploy after merge

`go.uncap.com` is the production target. After a deploy the fast checks
are:

```bash
# Asset cache headers (should be max-age=31536000, immutable)
curl -sI https://go.uncap.com/vendor/react.production.min.js | head

# Worker still serving HTML
curl -s https://go.uncap.com/ | head -20

# A blueprint resolves under its new /blueprint/<id>/ path
curl -s -o /dev/null -w '%{http_code}\n' https://go.uncap.com/blueprint/mitutoyo/

# Old link still redirects (expect 301 -> go.uncap.com/blueprint/mitutoyo/)
curl -sI https://blueprint.uncap.com/Mitutoyo/ | head -5

# /build quiz session API
curl -s -o /dev/null -w '%{http_code}\n' \
  https://go.uncap.com/api/build/session?id=deadbeefdeadbeef
# Expect 404 (session not found) or 503 (KV missing) — both prove the
# worker is routing
```
