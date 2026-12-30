# Linkora Phase 1: Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A signed-in owner edits a page that saves to the database, publishes it, and anyone can open it at `/u/<username>` on another device, with real view and click counts.

**Architecture:** Next.js talks to Supabase through server actions that use the signed-in user's session, so Row Level Security always applies. Drafts live in `pages` and `blocks`; publishing copies the visible draft into an immutable `page_versions` snapshot. Visitors never read tables: they go through three narrow `security definer` functions.

**Tech Stack:** Next.js 15.5.31, React 19, TypeScript, Tailwind 4, Zustand 5, Supabase (Postgres, Auth, `@supabase/ssr`), Zod 4, next-intl 4, Vitest, pgTAP, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-31-linkora-ai-design.md`, sections 3, 4.1, 6, 7, 8.5 and phase 1 of section 10.

## Global Constraints

- Stay on Next.js major 15, minimum `15.5.31`. `npm audit --omit=dev --audit-level=high` must exit 0.
- Payment, plans, paid links, affiliate links and custom domains are hidden. No feature is gated by subscription.
- Only `link` blocks exist in phase 1. The `blocks` table is already generic, so phase 2 adds types without moving data.
- Maximum 50 blocks per page.
- URLs may only use `http`, `https`, `mailto` or `tel`.
- Canonical address: `/u/<username>`. Usernames are unique, case-insensitive and never a reserved word.
- Events never store an IP address or user agent.
- All interface text exists in Vietnamese and English, in `messages/vi.json` and `messages/en.json`. No raw database error reaches the screen.
- No secret is prefixed `NEXT_PUBLIC_`. Phase 1 does not need the Supabase service role key.
- Commit messages are in English, with no AI attribution trailer.

## Decisions made in this plan

| Decision | Reason |
|---|---|
| One page per account | The spec does not mention multiple pages; keeps the flow short |
| Sign-in is required to edit | Drafts must have an owner |
| Changing a username is a separate, immediate action, never autosaved | Autosave would break the live link while someone is typing |
| All eight existing themes and the QR code become free | Follows from hiding paid plans |
| Avatar stays a URL field | Image upload arrives with the image block in phase 2 |

## Prerequisites

- Docker running on the development machine, for the local Supabase stack.
- **Before touching a hosted project:** if a Supabase project already exists, dump its schema and compare its `users` table with Task 3. This repo contains no SQL, so its real state is unknown. Ask Quan before applying any migration to it.

## File Structure

| Path | Responsibility |
|---|---|
| `src/lib/page/schema.ts` | Zod schemas and types for drafts, blocks and published pages |
| `src/lib/page/username.ts` | Username rules |
| `src/lib/page/autosave.ts` | Save queue, with no React in it |
| `src/lib/page/legacy-import.ts` | Reads the old `linkora-store` browser data |
| `src/lib/page/actions.ts` | Server actions for the owner |
| `src/lib/page/public.ts` | Read functions for visitors |
| `src/lib/supabase/{browser,server,middleware}.ts` | Supabase clients; replaces `src/lib/supabase.ts` |
| `src/lib/store.ts` | Editor state only; no longer saves to the browser |
| `src/utils/index.ts` | URL and icon helpers (fixed, not moved) |
| `supabase/migrations/20270101000000_foundation.sql` | Tables, policies and functions |
| `supabase/tests/foundation.test.sql` | Database tests |
| `messages/{vi,en}.json`, `src/i18n/request.ts` | Interface text and language choice |

## Review Focus

1. **The page is open in two tabs or devices.** The older tab must not overwrite newer work; it offers a reload. (Tasks 3, 6)
2. **A username is mixed-case, accented, reserved, or claimed by two people at once.** The owner gets a clear message and exactly one person wins. (Tasks 2, 3, 7)
3. **A link is pasted as `example.com`, an email, a phone number or `javascript:`.** The first three work and the last is refused. (Task 2)
4. **The session expires while editing.** Nothing typed is lost; the owner signs in again and saving resumes. (Tasks 6, 7)
5. **Publish is clicked twice, or during an unfinished save.** The latest draft is published, once. (Tasks 3, 6)

---

### Task 1: Safe dependencies and test tooling

**Files:**
- Modify: `package.json`, `package-lock.json`, `src/app/layout.tsx`, `.gitignore`
- Create: `vitest.config.ts`, `playwright.config.ts`, `Makefile`, `.env.example`, `supabase/config.toml`

**Interfaces:**
- Produces: `make setup`, `make db`, `make web`, `make test`, `make test-db`, `make test-e2e`; npm scripts `test`, `typecheck`

- [ ] **Step 1: Record the failing audit.** Run `npm audit --omit=dev --audit-level=high`. Expected: non-zero exit, `next` listed as critical.
- [ ] **Step 2: Update packages.** Set `next` and `eslint-config-next` to `15.5.31`. Add `@supabase/ssr`, `zod` and `next-intl`; update `@supabase/supabase-js`. Remove `stripe` and `@stripe/stripe-js`. Add dev packages `vitest`, `@playwright/test` and `supabase`. Run `npm audit fix` without `--force`.
- [ ] **Step 3: Configure tools.** Vitest uses the Node environment and the `@/` alias. Playwright uses `http://localhost:3000`. Run `npx supabase init`. `.env.example` lists `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `NEXT_PUBLIC_SITE_URL`; add `!.env.example` to `.gitignore`.
- [ ] **Step 4: Fix the layout warning.** Move `viewport` and `themeColor` from `metadata` into `export const viewport: Viewport`.
- [ ] **Step 5: Verify.** Run `npm audit --omit=dev --audit-level=high && npm run typecheck && npm run build`. Expected: all exit 0, with no `metadata` warnings.
- [ ] **Step 6: Commit** `chore: update vulnerable packages and add test tooling`

### Task 2: Page rules

**Files:**
- Create: `src/lib/page/schema.ts`, `src/lib/page/username.ts`
- Modify: `src/utils/index.ts`, `src/components/PreviewPane.tsx`
- Test: `src/lib/page/schema.test.ts`, `src/lib/page/username.test.ts`, `src/utils/index.test.ts`

**Interfaces:**
- Produces:
  - `LinkBlockData = { id: string; type: 'link'; isVisible: boolean; content: { title: string; url: string; icon: string } }`
  - `PageDraft = { title: string; bio: string; avatarUrl: string; theme: Theme; blocks: LinkBlockData[] }`; array order is display order
  - `PublishedPage = { pageId: string; username: string; version: number; page: PageDraft }`
  - `pageDraftSchema`, `publishedPageSchema`
  - `parseUsername(input: string): { ok: true; username: string } | { ok: false; reason: 'format' | 'reserved' }`
  - `normalizeUrl(input: string): string | null`
  - `gradientCss(gradient: NonNullable<Theme['backgroundGradient']>): string`

- [ ] **Step 1: Write failing tests**

```ts
expect(normalizeUrl('example.com')).toBe('https://example.com/');
expect(normalizeUrl('lan@example.com')).toBe('mailto:lan@example.com');
expect(normalizeUrl('+84 901 234 567')).toBe('tel:+84901234567');
expect(normalizeUrl('javascript:alert(1)')).toBeNull();
expect(normalizeUrl('data:text/html,x')).toBeNull();
expect(normalizeUrl('hello world')).toBeNull();

expect(getIconForUrl('h')).toBe('link');               // today this throws while typing
expect(getIconForUrl('https://wa.me/84901234567')).toBe('message-circle');
expect(getIconForUrl('https://netflix.com')).toBe('link'); // contains "x.com"

expect(parseUsername(' HoangQuan-Dev ')).toEqual({ ok: true, username: 'hoangquan-dev' });
expect(parseUsername('quân')).toEqual({ ok: false, reason: 'format' });
expect(parseUsername('ab')).toEqual({ ok: false, reason: 'format' });
expect(parseUsername('-quan')).toEqual({ ok: false, reason: 'format' });
expect(parseUsername('Admin')).toEqual({ ok: false, reason: 'reserved' });

expect(gradientCss({ from: '#fff', to: '#000', direction: 'to-br' }))
  .toBe('linear-gradient(to bottom right, #fff, #000)');

expect(pageDraftSchema.safeParse(draftWithBlocks(50)).success).toBe(true);
expect(pageDraftSchema.safeParse(draftWithBlocks(51)).success).toBe(false);
```

- [ ] **Step 2: Run** `npm test`. Expected: FAIL, missing modules and the `getIconForUrl` cases.
- [ ] **Step 3: Implement.**
  - Username: `^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])$` after trim and lowercase.
  - Reserved: `admin`, `api`, `app`, `auth`, `login`, `signup`, `settings`, `help`, `support`, `about`, `terms`, `privacy`, `linkora`, `www`, `u`, `profile`.
  - Limits: title 1 to 80 characters, bio 500, link title 1 to 100, URL 2048. `avatarUrl` is empty or `http(s)`.
  - Theme colors must be six-digit hex, because they are written into CSS.
  - Icons match a domain exactly or as a subdomain, never as a substring.
- [ ] **Step 4: Use `gradientCss` in `PreviewPane`.** The current `to-br` value is not valid CSS, so gradients never show.
- [ ] **Step 5: Run** `npm test && npm run typecheck`. Expected: PASS.
- [ ] **Step 6: Commit** `feat: add page, username and link rules`

### Task 3: Database

**Files:**
- Create: `supabase/migrations/20270101000000_foundation.sql`, `src/lib/supabase/database.types.ts` (generated)
- Test: `supabase/tests/foundation.test.sql`

**Interfaces:**
- Consumes: the JSON shape of `PageDraft`
- Produces these tables, all with Row Level Security:

| Table | Columns that matter |
|---|---|
| `users` | Existing columns. A trigger on `auth.users` creates the row; existing accounts are backfilled |
| `pages` | `id`, `owner_id` unique, `username` null, `title`, `bio`, `avatar_url`, `theme`, `revision int default 0`, `published_version_id` null, `legacy_profile_id uuid` unique null |
| `blocks` | primary key `(page_id, id)`, `type`, `content jsonb`, `position`, `is_visible` |
| `page_versions` | `id`, `page_id`, `version_number`, `snapshot jsonb`, `published_at`; unique `(page_id, version_number)` |
| `events` | `page_id`, `block_id` null, `type` (`view` or `click`), `created_at` |

- Produces these functions:

| Function | Caller | Behavior |
|---|---|---|
| `save_draft(p_page_id uuid, p_expected_revision int, p_draft jsonb) returns int` | owner | Replaces page fields and blocks in one transaction and returns the new revision; raises `revision_conflict` on mismatch |
| `publish_page(p_page_id uuid) returns int` | owner | Locks the page row and snapshots visible blocks. Raises `username_required` if unset. Returns the current version unchanged if the snapshot is identical |
| `get_published_page(p_username text) returns jsonb` | anyone | The `PublishedPage` shape, or null |
| `get_username_by_legacy_id(p_legacy_id uuid) returns text` | anyone | Only for published pages, else null |
| `record_event(p_username text, p_type text, p_block_id uuid) returns boolean` | anyone | A click counts only if the block is in the published snapshot |
| `get_page_stats(p_page_id uuid, p_days int, p_timezone text) returns jsonb` | owner | `{ views, clicks, daily: [{ date, views, clicks }], links: [{ blockId, clicks }] }`; days without events are zero |

- [ ] **Step 1: Write failing pgTAP tests**, one per line:
  - an owner reads their own page; another user reads zero rows and changes zero rows
  - `anon` has no direct access to any table
  - a user cannot change their own `subscription_tier` or `subscription_status`
  - `Quan` and `quan` cannot both be claimed (error `23505`)
  - `save_draft` with revision 0 returns 1; repeating it with revision 0 raises `revision_conflict` and leaves the data unchanged
  - `save_draft` on another user's page fails
  - after publishing, a later `save_draft` does not change `get_published_page`
  - a hidden block is absent from the snapshot
  - two `publish_page` calls without edits leave one row in `page_versions`
  - `record_event` for an unknown block returns false and writes nothing
  - `get_page_stats(…, 7, 'Asia/Ho_Chi_Minh')` returns exactly 7 days, and an event at 18:00 UTC counts on the next local day
  - `get_page_stats` for another user's page fails
- [ ] **Step 2: Run** `make db && make test-db`. Expected: FAIL, relations do not exist.
- [ ] **Step 3: Write the migration.** Owner functions are `security invoker`, granted only to `authenticated`. Visitor functions are `security definer` with `set search_path = ''`. Revoke default `public` execute and all `anon` table grants. Repeat the username format as a `CHECK`, with a unique index on `lower(username)`. Accept only `p_days` 7, 30 or 90.
- [ ] **Step 4: Run** `npx supabase db reset && make test-db`. Expected: all pass.
- [ ] **Step 5: Generate types** with `npx supabase gen types typescript --local > src/lib/supabase/database.types.ts`, then `npm run typecheck`. Expected: PASS.
- [ ] **Step 6: Commit** `feat: add page storage, publishing and event tables`

### Task 4: Vietnamese and English

**Files:**
- Create: `messages/vi.json`, `messages/en.json`, `src/i18n/request.ts`, `src/components/LanguageSwitcher.tsx`
- Modify: `next.config.ts`, `src/app/layout.tsx`, every component with visible text
- Test: `src/i18n/messages.test.ts`

**Interfaces:**
- Produces: cookie `linkora-locale` (`vi` or `en`); namespaces `common`, `auth`, `editor`, `publicPage`, `stats`, `errors`; `resolveLocale(cookie: string | undefined, acceptLanguage: string | null): 'vi' | 'en'`

- [ ] **Step 1: Write failing tests**

```ts
expect(allKeys(vi)).toEqual(allKeys(en));
expect(emptyValues(vi)).toEqual([]);
expect(resolveLocale('en', 'vi-VN')).toBe('en');
expect(resolveLocale(undefined, 'vi-VN,vi;q=0.9')).toBe('vi');
expect(resolveLocale('fr', 'fr-FR')).toBe('en');
```

- [ ] **Step 2: Run** `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement** with next-intl and no language in the URL, so `/u/<username>` never changes. Set `<html lang>` from the resolved language and load the fonts' `latin-ext` subset. Check Vietnamese diacritics on screen; if Geist lacks any, switch to `Be_Vietnam_Pro`.
- [ ] **Step 4: Move existing text into messages.** Content typed by owners is never translated.
- [ ] **Step 5: Run** `npm test && npm run typecheck && npm run build`. Expected: PASS.
- [ ] **Step 6: Commit** `feat: add Vietnamese and English interface`

### Task 5: Sign-in that the server can see

**Files:**
- Create: `src/lib/supabase/browser.ts`, `src/lib/supabase/server.ts`, `src/lib/supabase/middleware.ts`, `src/middleware.ts`, `src/app/auth/callback/route.ts`, `src/app/auth/update-password/page.tsx`
- Modify: `src/lib/auth.ts`, `src/components/AuthModal.tsx`
- Delete: `src/lib/supabase.ts`
- Test: `src/lib/auth.test.ts`

**Interfaces:**
- Produces: `createBrowserSupabase()`, `createServerSupabase(): Promise<SupabaseClient<Database>>`, `safeNextPath(value: string | null): string`, `authErrorKey(error: unknown): string` (a key in `errors`)

- [ ] **Step 1: Write failing tests**

```ts
expect(safeNextPath('/auth/update-password')).toBe('/auth/update-password');
expect(safeNextPath('https://evil.example')).toBe('/');
expect(safeNextPath('//evil.example')).toBe('/');
expect(safeNextPath('/\\evil.example')).toBe('/');
expect(authErrorKey({ code: 'invalid_credentials' })).toBe('auth.invalidCredentials');
expect(authErrorKey({ code: 'email_not_confirmed' })).toBe('auth.emailNotConfirmed');
expect(authErrorKey(new Error('x'))).toBe('auth.unknown');
```

- [ ] **Step 2: Run** `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement.** Middleware refreshes the session and skips static files and `/u/*`. Server code checks identity with `auth.getUser()`, never `getSession()`. Missing Supabase settings fail at startup and name the variable, instead of using the current placeholder URL.
- [ ] **Step 4: Finish the email flows.** Sign-up and password reset return through `/auth/callback`; reset continues to `/auth/update-password`, which does not exist today. Remove the username field from sign-up and the browser-side insert into `users`.
- [ ] **Step 5: Verify locally.** Sign up, confirm through the local Supabase mailbox, sign out, reset the password and sign in with the new one. Expected: every step succeeds, and reloading keeps the session.
- [ ] **Step 6: Commit** `feat: move sign-in to server-readable sessions`

### Task 6: Save and publish

**Files:**
- Create: `src/lib/page/actions.ts`, `src/lib/page/autosave.ts`
- Modify: `src/lib/store.ts`, `src/types/index.ts`
- Test: `src/lib/page/autosave.test.ts`, `src/lib/store.test.ts`

**Interfaces:**
- Consumes: Task 2 types, Task 3 functions, `createServerSupabase`
- Produces:
  - `ActionResult<T> = { ok: true; data: T } | { ok: false; error: ActionError }`
  - `ActionError = 'signed_out' | 'conflict' | 'invalid' | 'username_taken' | 'username_required' | 'unavailable'`
  - `OwnerPage = { pageId: string; username: string | null; revision: number; publishedVersion: number | null; hasUnpublishedChanges: boolean; draft: PageDraft }`
  - `getOrCreateOwnerPage(): Promise<ActionResult<OwnerPage>>`
  - `saveDraft(pageId: string, expectedRevision: number, draft: PageDraft): Promise<ActionResult<{ revision: number }>>`
  - `setUsername(pageId: string, input: string): Promise<ActionResult<{ username: string }>>`
  - `publishPage(pageId: string): Promise<ActionResult<{ version: number; username: string }>>`
  - `createAutosave(options: { pageId: string; revision: number; save: typeof saveDraft; storage: Storage; onStatus: (status: SaveStatus) => void }): { change(draft: PageDraft): void; flush(): Promise<boolean>; resume(): void; dispose(): void }`
  - `SaveStatus = 'saved' | 'unsaved' | 'saving' | 'retrying' | 'signed_out' | 'conflict'`

- [ ] **Step 1: Write failing autosave tests** with fake timers:
  - five changes within 800 ms cause one save containing the last draft
  - a change during a save triggers a second save, using the revision the first one returned
  - saves never overlap
  - `unavailable` keeps the draft in storage under `linkora-draft:<pageId>` and retries after 5 seconds
  - `conflict` stops all saving and keeps the stored draft
  - `signed_out` stops saving and keeps the stored draft; `resume()` sends it
  - `flush()` resolves true only once the newest change is saved
  - a successful save removes the stored copy
- [ ] **Step 2: Write failing store tests:** adding, editing, hiding, deleting and moving a link each change `draft.blocks` as expected; the store writes nothing to browser storage.
- [ ] **Step 3: Run** `npm test`. Expected: FAIL.
- [ ] **Step 4: Implement.** Every action validates its input with Zod, calls `auth.getUser()` and maps known database errors to `ActionError`; anything else is logged on the server and returned as `unavailable`. `getOrCreateOwnerPage` survives two simultaneous first visits. Reduce the store to the draft, page details and link actions; delete subscription, profile-list and fake tracking code.
- [ ] **Step 5: Run** `npm test && npm run typecheck`. Expected: autosave and store tests PASS. Type errors may remain only in `src/app/page.tsx`, `Editor.tsx`, `ThemePicker.tsx`, `Analytics.tsx` and the two public pages, which Tasks 7 to 9 rewrite.
- [ ] **Step 6: Commit** `feat: save drafts and publish pages`

### Task 7: Editor and old data import

**Files:**
- Create: `src/lib/page/legacy-import.ts`, `src/components/SaveStatus.tsx`, `src/components/PublishBar.tsx`, `src/components/UsernameField.tsx`, `src/components/ImportDialog.tsx`, `src/components/SignedOutHome.tsx`
- Modify: `src/app/page.tsx`, `src/components/Editor.tsx`, `src/components/ThemePicker.tsx`, `src/components/PreviewPane.tsx`, `src/components/LinkBlock.tsx`
- Modify: `src/lib/page/actions.ts`
- Test: `src/lib/page/legacy-import.test.ts`

**Interfaces:**
- Consumes: everything Task 6 produces
- Produces:
  - `readLegacyPage(raw: string | null): { legacyProfileId: string; draft: PageDraft; skippedLinks: number } | null`
  - `importLegacyPage(pageId: string, legacyProfileId: string, draft: PageDraft): Promise<ActionResult<{ revision: number }>>`; allowed only while `revision` is 0

- [ ] **Step 1: Write failing import tests**

```ts
expect(readLegacyPage(null)).toBeNull();
expect(readLegacyPage('{broken')).toBeNull();
expect(readLegacyPage(untouchedDefaultStore)).toBeNull(); // "Your Name" and no links
const result = readLegacyPage(storeWith({ links: [valid, hidden, badUrl] }));
expect(result?.draft.blocks.map(b => b.isVisible)).toEqual([true, false]);
expect(result?.skippedLinks).toBe(1);
```

- [ ] **Step 2: Run** `npm test`. Expected: FAIL. Then implement `readLegacyPage`, reading `state.currentProfile` from the old `linkora-store` value.
- [ ] **Step 3: Build the editor states.**
  - Signed out: short introduction and sign-in.
  - Loading and failed to load: a message and a retry button, never an empty editor that could overwrite saved work.
  - Top bar: save status, **Publish**, and a link to the live page once published.
  - Publish calls `flush()` first, is disabled while running, and opens the username field if none is set.
  - Conflict: "This page was changed somewhere else", with **Load latest version**. Before loading, offer to copy the unsaved text.
  - Signed out mid-edit: the sign-in window opens over the editor, then `resume()`.
  - An unsaved local copy found on load: restore it if its base revision matches, otherwise ask.
  - Closing the tab with unsaved work triggers the browser's warning.
- [ ] **Step 4: Username field.** A **Save address** button calls `setUsername`. Changing a published address warns that the old link will stop working.
- [ ] **Step 5: Import dialog.** Shown once, when the account page has revision 0 and old data exists. It states how many links were skipped. Either choice sets `linkora-legacy-import` to `done`; the old data is not deleted.
- [ ] **Step 6: Remove dead controls:** plan badge, paid and affiliate fields, custom domain, premium locks, the 10-link limit and the drag handle, which does nothing until phase 2. Make preview edit buttons open the matching link form.
- [ ] **Step 7: Run** `npm test && npm run typecheck`. Expected: tests PASS; type errors only in files owned by Tasks 8 and 9.
- [ ] **Step 8: Commit** `feat: connect the editor to saved pages`

### Task 8: Public page

**Files:**
- Create: `src/lib/page/public.ts`, `src/app/u/[username]/not-found.tsx`, `src/components/PublicPage.tsx`, `src/app/api/events/route.ts`, `src/lib/page/events.ts`
- Modify: `src/app/u/[username]/page.tsx`, `src/app/profile/[id]/page.tsx`, `src/components/QRCodeGenerator.tsx`, `src/components/LinkBlock.tsx`
- Test: `src/lib/page/events.test.ts`

**Interfaces:**
- Consumes: `get_published_page`, `get_username_by_legacy_id`, `record_event`, `PublishedPage`
- Produces:
  - `getPublishedPage(username: string): Promise<PublishedPage | null>`; throws when the database is unavailable, so an outage never looks like a missing page
  - `POST /api/events` with `{ username, type, blockId? }`, always answering 204 for well-formed requests
  - `shouldRecordEvent(headers: Headers, siteOrigin: string): boolean`

- [ ] **Step 1: Write failing tests:** `shouldRecordEvent` is true for a same-origin browser request, and false for a different origin, a missing origin, `Googlebot`, `facebookexternalhit` and `Zalo` link previews.
- [ ] **Step 2: Run** `npm test`. Expected: FAIL. Then implement.
- [ ] **Step 3: Render on the server.** `/u/[username]` always reads the current version, redirects uppercase addresses to lowercase, returns a real 404 when missing, and sets the title, description and sharing image from the page. `/profile/[id]` permanently redirects to the username, or returns 404.
- [ ] **Step 4: Make links real `<a>` elements** with `target="_blank"` and `rel="noopener noreferrer"`. `mailto` and `tel` links open in the same tab.
- [ ] **Step 5: Send events** with `navigator.sendBeacon`: one view per page per browser session, one click per click. A failed event never blocks the link. The owner's own visits are not counted.
- [ ] **Step 6: QR code.** Available to everyone after the first publish, always pointing to `/u/<username>`.
- [ ] **Step 7: Verify.** Run `curl -s -o /dev/null -w '%{http_code}' localhost:3000/u/does-not-exist`. Expected: `404`.
- [ ] **Step 8: Commit** `feat: serve published pages and record real events`

### Task 9: Real statistics

**Files:**
- Modify: `src/components/Analytics.tsx`, `src/lib/page/actions.ts`, `src/app/page.tsx`, `src/types/index.ts`
- Create: `src/lib/page/stats.ts`
- Test: `src/lib/page/stats.test.ts`

**Interfaces:**
- Consumes: `get_page_stats`
- Produces: `PageStats`; `getPageStats(pageId: string, days: 7 | 30 | 90, timezone: string): Promise<ActionResult<PageStats>>`; `clickRate(views: number, clicks: number): number | null`; `topLinks(stats: PageStats, draft: PageDraft): { blockId: string; title: string | null; clicks: number }[]`

- [ ] **Step 1: Write failing tests**

```ts
expect(clickRate(0, 0)).toBeNull();
expect(clickRate(200, 50)).toBe(25);
expect(topLinks(stats, draft)[0]).toEqual({ blockId: 'a', title: 'GitHub', clicks: 4 });
expect(topLinks(statsWithDeletedBlock, draft)[0].title).toBeNull(); // shown as "Deleted link"
```

- [ ] **Step 2: Run** `npm test`. Expected: FAIL. Then implement `src/lib/page/stats.ts`.
- [ ] **Step 3: Replace the panel.** Delete `mockAnalytics` and the growth percentages. Show views, clicks, clicks per 100 views, top links and daily figures for the chosen 7, 30 or 90 days. Include loading, error and "No visits yet" states. The tab is available to every owner.
- [ ] **Step 4: Verify.** Run `grep -rnE "mockAnalytics|1247|canUseFeature|isAffiliate" src`. Expected: no output. Then `npm test && npm run typecheck && npm run build`. Expected: PASS with no remaining type errors.
- [ ] **Step 5: Commit** `feat: show real page statistics`

### Task 10: Full check and documentation

**Files:**
- Create: `e2e/foundation.spec.ts`
- Modify: `README.md`

- [ ] **Step 1: Write the end-to-end tests** against local Supabase:
  - **Main path:** sign up, add two links, hide one, claim a username, publish; open the address in a separate signed-out browser context; see one link; click it; the owner sees 1 view and 1 click.
  - **Draft stays private:** change the title without publishing; the visitor still sees the old title.
  - **Two tabs:** edit in tab A, then in tab B; tab B shows the conflict message and tab A's text survives.
  - **Taken username:** a second account claiming `QUAN` after `quan` sees the "already taken" message.
  - **Language:** switching to Vietnamese survives a reload, and the public address stays the same.
- [ ] **Step 2: Run** `make test-e2e`. Expected: 5 passed.
- [ ] **Step 3: Check by hand on a phone-sized screen** in Chrome: editing, publishing, the public page and the Vietnamese text. Fix clipped or overflowing text.
- [ ] **Step 4: Rewrite the README.** Setup, the `make` commands, how draft and publish work, and what is not built yet. Remove claims that are not true today, including drag and drop, and the placeholder screenshot.
- [ ] **Step 5: Run everything:** `make test && make test-db && make test-e2e && npm run lint && npm run build`. Expected: all exit 0.
- [ ] **Step 6: Commit** `test: cover the publish flow and update the README`

---

## Definition of Done

- A page published on one device opens on another.
- Editing after publishing does not change the live page until **Publish** is clicked.
- One account cannot read or change another account's data.
- No invented numbers and no paid-plan controls remain on screen.
- Deploying to a hosted Supabase project or Vercel is **not** part of this plan; it needs Quan's accounts and a separate go-ahead.
