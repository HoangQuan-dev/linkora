# Linkora

One page for everything you share: social accounts, shop, contact details. Each page gets a short address, `/u/your-name`.

The interface is in Vietnamese and English.

## What works today

- Sign up with an email and password, confirm by email, reset a forgotten password.
- Edit the profile, links and colors with a live preview. Changes save by themselves.
- Publish when ready. Visitors keep seeing the last published version while you edit.
- Two open tabs cannot overwrite each other, and unsaved edits survive a lost connection or an expired session.
- Real view and click counts for 7, 30 or 90 days. The owner's own visits and known bots are left out.
- A QR code for the page address.
- Pages made with the old browser-only version can be imported once after signing up.

## Not built yet

Other block types, drag and drop, page templates, image upload, and questions answered by AI. The plan is in [docs/superpowers](docs/superpowers).

## Run it on your machine

You need Node.js 22 or newer and Docker.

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

Open http://localhost:3000. `make seed` prints the demo account. Emails sent by the local app arrive at http://127.0.0.1:54324, not in a real inbox.

| Command | What it does |
| --- | --- |
| `make web` | Run the app |
| `make seed` | Create the demo account and page (local only) |
| `make test` | Unit tests |
| `make test-db` | Database rules: who can read and change what |
| `make test-e2e` | Browser tests |

## How a page is stored

- **Draft:** the `pages` and `blocks` tables. Only the owner can read them.
- **Published page:** each publish adds a full copy to `page_versions`. Visitors only ever read the newest copy.
- **Revision number:** every save sends the revision it started from. If the page has moved on, the save is refused and the editor asks what to do.
- **Events:** views and clicks go through `record_event`, which checks that the page is published and the link is on it.

Access rules live in the database ([supabase/migrations](supabase/migrations)), not only in the app.

## Code map

| Folder | Contents |
| --- | --- |
| `src/app` | Routes |
| `src/components/editor` | The owner's editor |
| `src/components/page` | The page itself, shared by the preview and the public address |
| `src/lib/page` | Page rules, saving, publishing, statistics |
| `messages` | Interface text |
| `supabase` | Database schema and its tests |
