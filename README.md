# Linkora

One page for everything you share: social accounts, shop, contact details. Each page gets a short address, `/u/your-name`.

The interface is in Vietnamese and English.

## What works today

- Sign up with an email and password, confirm by email, reset a forgotten password.
- Build a page from 8 kinds of block: link, social accounts, text, pictures, service or product, questions and answers, a custom card, and Ask AI. Sort them by dragging, with the keyboard or with buttons.
- Start from a template (Creator, Shop, Freelancer) or a blank page.
- Upload pictures. They are made smaller first, and the location phones store in them is removed.
- Edit the profile and colors with a live preview. Changes save by themselves.
- Publish when ready. Visitors keep seeing the last published version while you edit.
- Two open tabs cannot overwrite each other, and unsaved edits survive a lost connection or an expired session.
- Real view and click counts for 7, 30 or 90 days. The owner's own visits and known bots are left out.
- **Ask AI:** visitors ask questions and get answers taken only from the published page and up to 3 PDF files. Each answer names its source.
- A QR code for the page address.
- Pages made with the old browser-only version can be imported once after signing up.

## Not built yet

Collecting customer requests: the AI points people who want to buy to the contact buttons instead. The plan is in [docs/superpowers](docs/superpowers).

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

Ask AI needs one more service. Without it the app still works, and Ask AI blocks show their contact buttons only.

```bash
cp ai/.env.example ai/.env
make ai
```

- Put the same long random value in `AI_SERVICE_TOKEN` in both `.env.local` and `ai/.env`, and set `AI_SERVICE_URL` in `.env.local`.
- For real answers, set `GEMINI_API_KEY` in `ai/.env`. Google may use what is sent on its free tier to improve its products, so use made-up data there.
- To try the screens without a key, set `AI_FAKE_MODELS=true`. Every answer then says that it is a test.

Open http://localhost:3000. `make seed` prints the demo account. Emails sent by the local app arrive at http://127.0.0.1:54324, not in a real inbox.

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

Access rules live in the database ([supabase/migrations](supabase/migrations)), not only in the app.

## Code map

| Folder | Contents |
| --- | --- |
| `src/app` | Routes |
| `src/components/editor` | The owner's editor |
| `src/components/page` | The page itself, shared by the preview and the public address |
| `src/lib/page` | Page rules, saving, publishing, statistics |
| `src/lib/ai` | Talking to the AI service |
| `ai` | The AI service (Python) and its tests |
| `messages` | Interface text |
| `supabase` | Database schema and its tests |
