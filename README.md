# Linkora

One page for everything you share: social accounts, shop, contact details. Each page gets a short address, `/u/your-name`.

The interface is in Vietnamese and English.

## What works today

- Sign up with an email and password when invited, confirm by email, reset a forgotten password. The links in emails work on any device.
- Build a page from 8 kinds of block: link, social accounts, text, pictures, service or product, questions and answers, a custom card, and Ask AI. Sort them by dragging, with the keyboard or with buttons.
- Start from a template (Creator, Shop, Freelancer) or a blank page.
- Upload pictures. They are made smaller first, and the location phones store in them is removed.
- Edit the profile and colors with a live preview. Changes save by themselves.
- Publish when ready. Visitors keep seeing the last published version while you edit.
- Two open tabs cannot overwrite each other, and unsaved edits survive a lost connection or an expired session.
- Real view and click counts for 7, 30 or 90 days. The owner's own visits and known bots are left out.
- **Ask AI:** visitors ask questions and get answers taken only from the published page and up to 3 PDF files. Each answer names its source.
- **Requests:** when a visitor wants to buy, the AI asks what the owner wants to know, one thing at a time. The visitor checks a summary and agrees before anything is sent. The owner reads it in an inbox and gets an email.
- **Create with AI:** the owner describes what to add, such as a price list, and gets drafts to correct. Nothing is on the page before the owner adds it.
- A QR code for the page address.
- **Admin page:** operators hide and reopen pages, read reports from visitors, invite people and see how much AI is used. They do not see drafts, requests or conversations.
- The AI stops until midnight when all pages together reach a daily ceiling.
- A privacy page and terms, linked from sign-up, public pages and the chat.
- Pages made with the old browser-only version can be imported once after signing up.

## Run it on your machine

You need Node.js 22 or newer, [uv](https://docs.astral.sh/uv/) and Docker.

```bash
make setup
make db
cp .env.example .env.local
```

Fill in `.env.local` with the values from `npx supabase status -o env`, then:

```bash
make seed
make web
```

The AI parts need one more service. Without it the app still works: Ask AI blocks show their contact buttons only, and Create with AI is hidden.

```bash
cp ai/.env.example ai/.env
make ai
```

- Put the same long random value in `AI_SERVICE_TOKEN` in both `.env.local` and `ai/.env`, and set `AI_SERVICE_URL` in `.env.local`.
- For real AI, set `GEMINI_API_KEY` in `ai/.env`. Google may use what is sent on its free tier to improve its products, so use made-up data there.
- To try the screens without a key, set `AI_FAKE_MODELS=true`. Every answer then says that it is a test, and drafts follow a few fixed patterns.

Open http://localhost:3000. `make seed` prints the demo account. Emails sent by the local app arrive at http://127.0.0.1:54324, not in a real inbox. A new account needs an invitation: an operator adds one, or run `insert into invites (email) values ('you@example.com');` in the database.

| Command | What it does |
| --- | --- |
| `make web` | Run the app |
| `make ai` | Run the AI service |
| `make seed` | Create the demo account and page (local only) |
| `make test` | Unit tests |
| `make test-db` | Database rules: who can read and change what |
| `make test-ai` | AI service tests, without calling Gemini |
| `make test-e2e` | Browser tests; needs `make ai` with `AI_FAKE_MODELS=true` |
| `make eval` | Measure the answers with the real models; see [ai/evals](ai/evals/README.md) |

## How a page is stored

- **Draft:** the `pages` and `blocks` tables. Only the owner can read them.
- **Published page:** each publish adds a full copy to `page_versions`. Visitors only ever read the newest copy.
- **Block content:** one schema per type in `src/lib/page/blocks.ts`.
- **Revision number:** every save and publish sends the revision it started from. If the page has moved on, the save is refused and the editor asks what to do.
- **Events:** views and clicks go through `record_event`, which checks that the page is published and the link is on it.

## How Ask AI answers

1. Publishing makes the AI service read the page and its PDF files. Long ones are split into passages.
2. For each question the model gets the whole page when it is short, or else the closest passages, and may answer from those only.
3. Code then checks the answer: the sources must be real passages, and every price must appear in them. Code does not check that a price belongs to the right service; the evaluation has to show that. An answer that fails is replaced by "I'm not sure" and the contact buttons.

A visitor can ask 20 questions a day and a page can receive 200. Conversations are deleted after 90 days.

## How Create with AI drafts

1. Only the command goes to the model, not the page. It is not stored or logged.
2. Code empties every field with a number, phone number, email or address that the command does not contain. It cannot find an invented claim without a number, so the owner reads each draft first.
3. A draft with something required missing has to be completed before it can be added.

A page has 30 commands a day.

Access rules live in the database ([supabase/migrations](supabase/migrations)), not only in the app.

## How a request is taken

1. A message that says the visitor wants to buy, or the button "Leave a request", starts it. The owner's questions come first, then name and contact. The visitor can still ask about the page in between, skip a question or stop.
2. Code keeps only words the visitor typed, and accepts a phone number or an email address as contact.
3. LangGraph pauses at the summary and keeps the state in the database, so the summary survives a reload or a restart of the service.
4. Agreeing saves the request once, even when the button is pressed twice. Editing a detail makes a new summary, and the old one can no longer be sent.

Owners read their requests under **Requests**. Deleting one also deletes the conversation behind it.

**Email:** set `SMTP_URL`, `EMAIL_FROM` and `SITE_URL` in `ai/.env`; [ai/.env.example](ai/.env.example) shows the local values. The email gives the number of new requests and a link, never the visitor's name or contact. Without `SMTP_URL` no email is sent and the inbox still works. An email that fails is tried again when the next request comes in, up to 5 times.

## Putting it online

[docs/release.md](docs/release.md) has every step, and how to add an operator, back up, close an account and switch the AI off (in Vietnamese). `ai/Dockerfile` builds the AI service.

## Code map

| Folder | Contents |
| --- | --- |
| `src/app` | Routes |
| `src/components/editor` | The owner's editor |
| `src/components/page` | The page itself, shared by the preview and the public address |
| `src/components/leads` | The owner's inbox |
| `src/app/admin`, `src/components/admin`, `src/lib/admin` | The admin page |
| `src/lib/page` | Page rules, saving, publishing, statistics |
| `src/lib/ai` | Talking to the AI service |
| `ai` | The AI service (Python) and its tests |
| `messages` | Interface text |
| `supabase` | Database schema and its tests |
