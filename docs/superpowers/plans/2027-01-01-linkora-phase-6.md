# Linkora Phase 6: Trial Release and Admin Page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Linkora runs on the internet for its owner and then for a small invited group, and the person who runs it can invite people, answer reports, hide a harmful page and see what the AI uses.

**Architecture:** Part A is code and runs locally. The admin page lives in the same Next.js app at `/admin` and reaches other people's data only through database functions that check the caller is an operator. Part B puts the result online step by step; every step there uses the project owner's accounts and needs their go-ahead.

**Tech Stack:** as phase 5, plus a Dockerfile for the AI service. No new packages.

**Spec:** `docs/superpowers/specs/2026-12-31-linkora-ai-design.md` (sections 1, 3, 6, 7, 8.4, 9, 10, 11). The admin page is not in the spec; the project owner asked about it on 2027-01-01. The rulings below define it.

**Branch:** `linkora-phase-6`, from `linkora-phase-5`.

## Global Constraints

- An operator sees what is published and what is needed to run the service. Drafts, visitors' requests and conversations stay closed to operators.
- Access rules live in the database. No service role key in the app, no secret in a `NEXT_PUBLIC_` variable.
- The AI may fail or be switched off; pages stay open.
- Real visitors' text goes to Gemini only through a project with active billing.
- Nothing is pushed, deployed, bought or sent without the project owner's go-ahead for that step. They enter keys and passwords themselves.
- Interface in Vietnamese and English. Commits in English without attribution lines. Do not reset the local database.

## Rulings made while planning

1. **Operators are added by SQL, not on a screen.** A row in `operators` is one line in the Supabase SQL editor. A screen that hands out this right would be one more thing to protect. For anyone else, signed in or not, `/admin` is an ordinary 404.
2. **Hiding is the only thing an operator can do to a page.** It takes effect at the next request, also for Ask AI, and can be undone. The owner keeps their account, sees the reason and can still correct and publish; the page stays hidden until an operator shows it again. Visitors get the normal "not found" page.
3. **Closing an account is done in the Supabase dashboard,** with written steps. It is rare in a small trial, and deleting stored files from the app would need the service role key.
4. **Sign-up is by invitation, enforced in the database.** Supabase calls a function before it creates a user; an email that is not in `invites` is refused. The operator adds the address on the admin page and sends the link to Linkora themselves. To open Linkora to everyone later, the hook is switched off. The local setup uses the same hook, so the tests check what will run online.
5. **Reports come without the reporter's name or contact.** That is one kind of personal data less to protect. At most 20 open reports are kept for a page; more are accepted silently and not stored.
6. **AI use is shown in tokens, not in money.** Prices change and Google's billing page has the real sum. A daily ceiling for all pages together stops the AI until midnight, Vietnamese time. It comes in addition to the monthly cap in Google AI Studio, which Google calls experimental and which can lag.
7. **Emails to owners get a link that works on any device.** Today the link in the confirmation email works only in the browser that signed up, so someone who signs up on a laptop and opens the email on a phone gets "link expired".
8. **The privacy page and the terms are drafts until the project owner has checked them.** I write what the code really does with data. Whether Vietnam's Law 91/2025/QH15 on personal data asks for more, such as a file about sending data abroad, needs someone who knows the law. This plan does not claim that it is settled.
9. **Without a passing evaluation the trial starts with the AI switched off.** Linkora then is a complete bio tool, as after phase 2. The AI is switched on when the thresholds of spec section 9 are met.
10. **No push emails about reports.** The number of open reports is beside the link to the admin page; the operator looks once a day during the trial.

## Review Focus

1. **An owner, or a visitor with the public key, calls the admin functions or changes `hidden_at` directly.** All are refused. (Tasks 1, 5)
2. **A page is hidden while a visitor is chatting or about to agree to a request.** Nothing more is answered or stored. (Task 1)
3. **An invited person writes their address with capitals, or a person who is not invited signs up.** The first gets in; the second reads a clear message, not "something went wrong". (Task 3)
4. **The daily AI ceiling is reached.** Visitors get the contact buttons and owners a clear message; pages, editing and requests already waiting still work. (Task 4)
5. **All migrations run on an empty hosted database.** They have only ever run one after another on this machine. (Task 7)

---

# Part A: code, on this machine

### Task 1: Operators and hidden pages

**Files:**
- Create: `supabase/migrations/20270109000000_operators.sql`, `supabase/tests/operators.test.sql`
- Modify: `ai/linkora_ai/chat.py`, `ai/tests/test_api.py`, `src/lib/supabase/database.types.ts`, `src/lib/page/actions.ts`, `src/lib/page/types.ts`, `src/components/editor/EditorApp.tsx`, `messages/*.json`, `.env.example`, `src/lib/env.ts`, `next.config.ts`

**Produces:**
- Table `operators(user_id uuid primary key references users on delete cascade)`; no role can read or write it directly.
- `is_operator() returns boolean`: security definer, `authenticated` only.
- `pages.hidden_at timestamptz`, `pages.hidden_reason text` (1 to 500 characters, set exactly when `hidden_at` is). Owners can read them and have no right to update them.
- `admin_set_page_hidden(p_page_id uuid, p_reason text) returns void`: hides with a reason, shows again with `null`. Raises `not_operator` or `page_not_found`.
- `get_published_page` and `get_username_by_legacy_id` find no hidden page, so `record_event` counts nothing for one.
- `OwnerPage.hiddenReason: string | null`.
- `NEXT_PUBLIC_CONTACT_EMAIL`, required like the other public settings.

- [ ] **Step 1: Write the failing database tests.** An operator hides a page: `anon` gets null from `get_published_page` and from the old address, `record_event` gives false, and the owner still reads the page and its reason. The owner cannot update `hidden_at`, cannot call `admin_set_page_hidden`, and publishing again leaves the page hidden. Showing it again brings back the newest published version. `anon` and `authenticated` cannot select from or insert into `operators`.
- [ ] **Step 2: Write the failing AI service tests.** For a hidden page: reading the chat gives `available: false` as for a page that does not exist; a message and an agreement are refused; an answer that is being written while the page is hidden is not stored.
- [ ] **Step 3: Run** `npx supabase test db` and `make test-ai`. Expected: FAIL, `operators` does not exist.
- [ ] **Step 4: Implement.** In `chat.py` the condition `hidden_at is null` goes into `find_page` and into the check in `_store`; the role `linkora_ai` may read `hidden_at` only.
- [ ] **Step 5: Tell the owner.** Above the editor: "Trang của bạn đang tạm ẩn với khách. Lý do: {reason}. Bạn sửa rồi xuất bản lại, sau đó viết cho {email} để được mở lại." After publishing, the message "Anyone can open your page" is replaced by "Đã xuất bản. Trang vẫn đang ẩn cho tới khi được mở lại."
- [ ] **Step 6: Run** both suites, `npm test` and `npm run typecheck`. Expected: PASS.
- [ ] **Step 7: Commit** `feat: let an operator hide a page`

### Task 2: Reports from visitors

**Files:**
- Create: `supabase/migrations/20270110000000_reports.sql`, `supabase/tests/reports.test.sql`, `src/app/api/reports/route.ts`, `src/components/page/ReportDialog.tsx`, `e2e/admin.spec.ts`
- Modify: `src/components/page/PublicPage.tsx`, `messages/*.json`, `src/lib/supabase/database.types.ts`

**Consumes:** `is_operator`, `admin_set_page_hidden` (Task 1).

**Produces:**
- Table `page_reports(id, page_id, version_id, reason, details, created_at, resolved_at)`, closed to every role. `reason` is `scam`, `impersonation`, `inappropriate` or `other`; `details` has at most 500 characters.
- `report_page(p_username text, p_reason text, p_details text) returns boolean`: `anon` and `authenticated`. False only when no such page is published.
- `admin_resolve_reports(p_page_id uuid) returns void`. Hiding a page resolves its open reports too.
- `POST /api/reports` with `{ username, reason, details }`: 403 from another site, 400 for a bad body, 404, 204.

- [ ] **Step 1: Write the failing tests.** Database: a report keeps the version that was published at that moment; the 21st open report gives true and adds no row; a hidden page gives false; a wrong reason is refused; owners cannot read reports about their page. Browser: a visitor opens **Báo cáo trang này** in the footer, chooses a reason, sends, and reads "Cảm ơn bạn. Chúng tôi sẽ xem trang này."; a failed call keeps what was written.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** The dialog says that the owner of the page does not see the report, and asks not to write personal details.
- [ ] **Step 4: Run them again.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: let visitors report a page`

### Task 3: Sign-up by invitation, and email links for any device

**Files:**
- Create: `supabase/migrations/20270111000000_invites.sql`, `supabase/tests/invites.test.sql`, `supabase/templates/confirm.html`, `supabase/templates/recovery.html`, `src/app/auth/confirm/route.ts`
- Modify: `supabase/config.jsonc`, `src/lib/auth.ts`, `src/lib/auth.test.ts`, `src/components/auth/AuthDialog.tsx`, `src/components/home/SignedOutHome.tsx`, `messages/*.json`, `e2e/helpers.ts`, `e2e/foundation.spec.ts`, `scripts/seed-demo.mjs`, `README.md`

**Consumes:** `is_operator` (Task 1).

**Produces:**
- Table `invites(email text primary key check (email = lower(trim(email))), created_at)`. Operators can select, insert and delete; nobody else can do anything.
- `only_invited(event jsonb) returns jsonb`, called by Supabase as the hook `before_user_created`. Gives `{}` for an invited address, compared in small letters, and otherwise an error with status 403 and the message `not_invited`. Only `supabase_auth_admin` may execute it.
- `authErrorKey` gives `auth.notInvited` for that message.
- `GET /auth/confirm?token_hash&type&next` for `type` `email` and `recovery`: verifies on the server, then redirects as `/auth/callback` does. The old route stays for links already sent.
- Both emails in Vietnamese and English, with the link to `/auth/confirm`.

- [ ] **Step 1: Write the failing tests.** Database: `Lan@Example.com` passes when `lan@example.com` is invited; an unknown address and an event without an email are refused; an owner cannot read or add invites; removing an invite does not touch the account it was used for. Unit: `authErrorKey`. Browser: signing up without an invite shows "Linkora đang thử với một nhóm nhỏ. Bạn cần được mời bằng đúng email này."; the confirmation link and the password link work in a second, clean browser context; someone whose confirmation link was used up signs up again and gets a new email.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** `signUp` in the test helpers and the demo script add the invite with SQL first. The home page says that Linkora is in a trial. Switching on the hook needs `npx supabase stop` and `npx supabase start`, which keep the data; a dump is made first.
- [ ] **Step 4: Run** the database and unit tests and all of Playwright. Expected: PASS.
- [ ] **Step 5: Commit** `feat: sign up by invitation` and `fix: let email links work on another device`

### Task 4: What the AI uses

**Files:**
- Create: `supabase/migrations/20270112000000_ai_usage.sql`, `ai/linkora_ai/usage.py`, `ai/tests/test_usage.py`
- Modify: `ai/linkora_ai/config.py`, `chat.py`, `drafts.py`, `main.py`, `ai/.env.example`, `ai/tests/test_drafts.py`, `src/app/api/blocks/draft/route.ts`, `src/lib/ai/block-drafts.ts` and its test, `messages/*.json`

**Produces:**
- Table `ai_usage(day date, page_id uuid references pages on delete cascade, kind text, requests int, input_tokens bigint, output_tokens bigint, primary key (day, page_id, kind))`; `kind` is `chat` or `draft`. Only the AI service writes it. Rows older than 90 days go with the nightly cleaning.
- `async def add_usage(pool, page_id: str, kind: str, usage: Usage) -> None` and `async def is_over_ceiling(pool, ceiling: int) -> bool`.
- Setting `AI_DAILY_TOKENS`, default 2,000,000, counting input and output of all pages since midnight in Vietnam.
- `POST /v1/blocks/draft` also takes `pageId`; at the ceiling it answers 429, and the route passes on `{ "reason": "ceiling" }`.

- [ ] **Step 1: Write the failing tests.** An answer, an answer the checks rejected, and a model that fails after one paid call are all counted; two at once add up; a draft is counted for its page. At the ceiling a message gives the existing "today's limit" reply and calls no model; a request waiting for agreement can still be sent; drafts give 429. Yesterday's tokens do not count.
- [ ] **Step 2: Run** `make test-ai`. Expected: FAIL.
- [ ] **Step 3: Implement.** The count is written in a `finally`, as the model was paid either way. Reading documents for the index is not counted, because Google's embedding reply carries no token count; the admin page says so.
- [ ] **Step 4: The owner's message** at the ceiling: "Hôm nay AI đã dùng hết lượt chung. Bạn vẫn thêm nội dung bằng tay được."
- [ ] **Step 5: Run** `make test-ai`, `npm test`, `npm run typecheck`. Expected: PASS.
- [ ] **Step 6: Commit** `feat: count what the AI uses and stop at a daily ceiling`

### Task 5: The admin page

**Files:**
- Create: `supabase/migrations/20270113000000_admin.sql`, `supabase/tests/admin.test.sql`, `src/lib/admin/actions.ts`, `src/lib/admin/types.ts`, `src/app/admin/layout.tsx`, `src/app/admin/page.tsx`, `src/app/admin/pages/[id]/page.tsx`, `src/app/admin/invites/page.tsx`, `src/app/admin/ai/page.tsx`, `src/components/admin/*`
- Modify: `src/components/editor/EditorHeader.tsx`, `src/app/page.tsx`, `src/components/HomeScreen.tsx`, `messages/*.json`, `e2e/admin.spec.ts`

**Consumes:** everything above; `PageView`, `DailyBars`, `Dialog`, `Notice`.

**Produces** (each function raises `not_operator` for others):
- `admin_overview() returns jsonb`: open reports, number of pages, hidden pages.
- `admin_list_pages(p_search text, p_only text, p_offset int) returns jsonb`: 50 at a time with a total. `p_only` is `all`, `reported` or `hidden`; the search looks at address, title and email. Pages with open reports come first, then the newest.
- `admin_get_page(p_page_id uuid) returns jsonb`: address, email, dates, views and AI messages of 30 days, reports, reason when hidden, and the **published** version.
- `admin_ai_usage(p_days int) returns jsonb`: per day, and the ten pages that used most.

**What the operator sees:**

```text
┌ Linkora · Quản trị ──── Trang (12) │ Lời mời │ AI ──────┐
│ [Tìm địa chỉ, tên hoặc email]  Tất cả · Bị báo cáo · Ẩn │
│                                                         │
│ /u/lan-pham   Lan Phạm     lan@…   Đang mở   ⚠ 2 báo cáo │
│ /u/shop-a     Shop A       a@…     Đang ẩn              │
└─────────────────────────────────────────────────────────┘
┌ /u/lan-pham ────────────────────────────────────────────┐
│ Đang mở · xuất bản 12/01 · 340 lượt xem · 25 câu hỏi AI │
│ Báo cáo: Lừa đảo, 14/01 "…"            [Đã xem, bỏ qua] │
│ [Ẩn trang]                          (bản đang xuất bản) │
└─────────────────────────────────────────────────────────┘
```

- **Ẩn trang** asks for a reason and says that the owner will read it. **Mở lại** asks once.
- **Lời mời:** add one or several addresses, one on each line; the list shows who has signed up; an unused one can be removed. After adding: "Đã mời. Hãy tự gửi cho họ địa chỉ {site}."
- **AI:** tokens per day as bars with a table, today's share of the ceiling, and the pages that used most.
- The published version is drawn by `PageView` in an `inert` frame with its text below for screen readers, as the drafts of phase 5 are. Addresses are shown as text, so an operator does not open a scam link by accident.
- **Quản trị (2)** in the account menu, for operators only; the number is the open reports.
- On a phone the table becomes a list. The pages are not for search engines.

- [ ] **Step 1: Load the skills `ui-ux-pro-max` and `dataviz`** for states, tables, focus and the bars; the look follows the editor's own components.
- [ ] **Step 2: Write the failing database tests:** every `admin_` function refuses an owner and `anon`; the result of `admin_get_page` holds no draft text, no request and no conversation; search and both filters; the 51st page is on the second part; the totals of `admin_ai_usage` are right over midnight in Vietnam.
- [ ] **Step 3: Write the failing browser tests:**
  1. an owner and a visitor get 404 at `/admin` and every address below it, and see no link to it;
  2. the operator finds a reported page, hides it with a reason; a visitor gets "not found", the owner reads the reason;
  3. the owner publishes a corrected version, the operator sees that version and opens the page again;
  4. a report is dismissed and the number in the menu goes down;
  5. an invited address can sign up, a removed one cannot;
  6. a page whose title and text contain HTML is shown as plain text.
- [ ] **Step 4: Run them.** Expected: FAIL.
- [ ] **Step 5: Implement,** then run them again. Expected: PASS.
- [ ] **Step 6: Look at it** at 320, 375 and 1366 px in both languages.
- [ ] **Step 7: Commit** `feat: add the admin page`

### Task 6: Privacy page, terms and notices

**Files:**
- Create: `src/app/privacy/page.tsx`, `src/app/terms/page.tsx`, `src/components/LegalPage.tsx`
- Modify: `messages/*.json`, `src/components/auth/AuthDialog.tsx`, `src/components/page/PublicPage.tsx`, `src/components/page/AiChat.tsx`, `src/components/page/LeadSummary.tsx`, `src/components/home/SignedOutHome.tsx`, `e2e/foundation.spec.ts`

**The privacy page says, checked line by line against the code:**

| Topic | What it says |
|---|---|
| Owners | Email, page content, pictures and PDF files; kept until the account is closed |
| Visitors | Views and clicks without IP address; one random number in a cookie for 90 days, only for those who use the chat |
| Chat | Sent to Google's Gemini to be answered; deleted after 90 days without a new message |
| Requests | Only after the visitor agrees; read by the owner of that page; kept until that owner deletes them |
| Reports | The reason and the text, without the sender |
| Who else handles the data | Supabase, Vercel, Google and the email provider, on servers outside Vietnam |
| Rights | To see, correct and delete; write to the contact address |

The terms say what may not be on a page, that a page can be hidden and why, that AI answers can be wrong, and that this is a trial without a promise that it always runs.

- [ ] **Step 1: Write the failing browser tests:** both pages open signed out in both languages; they are linked from sign-up, from the public page, from the chat before the first message, and from the summary of a request.
- [ ] **Step 2: Implement.** Sign-up: "Khi tạo tài khoản, bạn đồng ý với Điều khoản và Quyền riêng tư." Chat: "Câu hỏi được gửi tới Google để soạn câu trả lời. Đừng viết thông tin nhạy cảm."
- [ ] **Step 3: Run** `npx playwright test`. Expected: PASS.
- [ ] **Step 4: Commit** `feat: add the privacy page and the terms`
- [ ] **Step 5: The project owner reads both texts.** Part B does not start before they agree.

### Task 7: Ready to deploy

**Files:**
- Create: `ai/Dockerfile`, `ai/.dockerignore`, `docs/release.md`
- Modify: `next.config.ts`, `README.md`, `Makefile`, `e2e/foundation.spec.ts`

- [ ] **Step 1: The container.** Python 3.12, packages from `uv.lock`, not run as root, listens on `$PORT`, contains no `.env`, tests or evaluation files. Check: it builds, starts against the local database, `/health` gives 200, a chat message is answered with the test models, and `docker history` shows no secret.
- [ ] **Step 2: Headers,** with a failing browser test first: `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`.
- [ ] **Step 3: An empty database.** A second local Supabase from a copy of `supabase/` in the scratch folder, with another project name and other ports: all migrations run and `supabase test db` passes. Then that copy is stopped and removed; the usual one is not touched.
- [ ] **Step 4: Write `docs/release.md`:** each step of Part B with the exact command or screen, who does it, how to see that it worked and how to undo it. Also: making a backup and restoring it, adding an operator, closing an account together with its files, switching the AI off, going back to the previous version.
- [ ] **Step 5: Commit** `chore: prepare the release`

### Task 8: Closing checks

- [ ] Run everything: `npm test`, `npm run lint`, `npm run typecheck`, `npm run build`, `npx supabase test db`, `make test-ai`, `npx playwright test`, `npm audit --omit=dev`. Expected: all pass, no known vulnerability.
- [ ] One independent review of the whole branch, with the Review Focus above. Critical and important findings are fixed, each with a test that failed first.
- [ ] Tidy the changed code without changing what it does, and run the checks again.
- [ ] Update `docs/superpowers/progress.md`; make the demo account an operator in `scripts/seed-demo.mjs`; leave the web app and the AI service running for the project owner to look at.

---

# Part B: going online

Each step waits for the project owner's go-ahead. "You" is the project owner.

| Step | You | Me | Done when |
|---|---|---|---|
| **1. Code on GitHub** | Repair the SSH key; decide on the pull requests | Prepare the descriptions | The branches are on GitHub |
| **2. AI quality** | Put a Gemini key into `ai/.env`; fill in `person_check` | Run `make eval`, improve the rules, run again | The thresholds of spec section 9 and of the drafts are met, or you decide to start without AI |
| **3. Database** | Create the Supabase project in Singapore; enter the email server | Run the migrations, set the address, hook and email texts | An invited address gets the email and signs in; another is refused |
| **4. AI service** | Create the Google Cloud project with billing; set the monthly cap in AI Studio; enter the secrets | Deploy the container to Cloud Run in Singapore | A chat message is answered; a call without the token gives 401 |
| **5. Website** | Create the Vercel project; choose the address | Settings, deploy, one firewall rule: at most 60 calls to `/api/` a minute from one IP address | The list in `docs/release.md` passes on a real iPhone (Safari) and an Android phone |
| **6. Your own page** | Use it for a week | Read the errors, fix what turns up | A week without lost data, a wrong price or a page that does not open |
| **7. Invitations** | Invite 5 to 10 people | Watch reports, errors and AI use | See below |

**The trial has worked when,** after two weeks: at least 5 people have published a page without help, at least one real request has arrived, no answer has invented a price or a promise, and no page was closed because the AI had a problem.

## What it costs

From search results on the providers' own sites, 2027-01-01. Look at the current price before paying; "check the price" means that I found no reliable figure.

| Service | Own page (step 6) | Invited people (step 7) |
|---|---|---|
| **Supabase** | Free. It pauses after a week without use and has no backups | **Pro, 25 USD a month:** daily backups, no pause. On Free, I would have to make backups by hand |
| **Vercel** | Hobby is free, for personal and non-commercial use only | Pro if Linkora is meant to earn money (check the price) |
| **Cloud Run** | Starts on demand; the first question after a quiet time may find the AI "off" for some seconds | One instance always on avoids that (check the price) |
| **Gemini** | Billing must be active, so that Google does not use the texts to improve its products | The same, with a monthly cap |
| **Email** | An own email server is required: Supabase's own sends 2 emails an hour, to team members only | The same; needs a domain (check the price) |

## Not in this phase

Opening sign-up to everyone, payments, own domains for pages, two-step sign-in for operators, closing an account from the app, emails about reports, and automatic checks on GitHub.

## Known risks

- **The public key can call `record_event` and `report_page` directly,** past the firewall rule on the website. Someone can inflate numbers or fill the 20 report places of a page. No data leaks. This has to be solved before sign-up opens to everyone.
- **A hidden page's pictures** can still be opened by someone who has their exact address. The steps in `docs/release.md` say how to delete them.
- **An operator's account is protected by a password only.** Use a long one that is not used elsewhere.
- **An email program that opens links by itself** can use up a confirmation link. Signing up again with the same address sends a new one; the message about an expired link has to say so (Task 3).
