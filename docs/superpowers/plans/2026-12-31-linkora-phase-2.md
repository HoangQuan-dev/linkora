# Linkora Phase 2: Blocks Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Owners build a page from 7 kinds of block, sort them by dragging, upload pictures and start from a template.

**Architecture:** One Zod schema per block type is the single source for the editor, the server and (phase 3) the AI service. The `blocks` table keeps its shape; only the list of allowed types grows. Pictures go from the browser straight to a public Supabase Storage bucket, guarded by database policies.

**Tech Stack:** Next.js 15, Zod 4, Zustand, `@dnd-kit/core` + `@dnd-kit/sortable`, Supabase Storage.

**Spec:** `docs/superpowers/specs/2026-12-31-linkora-ai-design.md` (sections 4.1, 4.2, 4.4, 7, 10)

## Global Constraints

- At most 50 blocks a page. Image block: 1 to 12 pictures, each with a description. Custom block: at most 2 buttons, no HTML or JavaScript.
- Addresses may only use `http`, `https`, `mailto` or `tel`.
- Sorting works by touch and by keyboard.
- Interface text exists in Vietnamese and English.
- The database rules from phase 1 stay: owners touch only their own data, visitors read only the published version.
- Commits in English, no attribution trailer, never on `main`.

## Review Focus

1. **A phone photo of 8 MB, or one that carries a GPS position.** It is made smaller before upload and the position is gone. (Task 2)
2. **A file that is not a picture, or a lost connection during upload.** A clear message appears and the rest of the form keeps its text. (Tasks 2, 4)
3. **A block form is saved half-filled.** The message appears next to the missing field and nothing is lost. (Task 4)
4. **A page saved in phase 1 is opened.** Its links look and work as before. (Task 1)
5. **A block is dragged while an earlier save is still running.** The final order is what gets saved. (Task 5)

## Files

| File | Responsibility |
|---|---|
| `src/lib/page/blocks.ts` | Block types, content schemas, `blockTitle`, `tidyContent`, `emptyContent` |
| `src/lib/page/templates.ts` | The three templates |
| `src/lib/images.ts` | Shrink and upload a picture |
| `supabase/migrations/20270102000000_blocks.sql` | Allowed types, picture bucket and its policies |
| `src/components/page/BlockView.tsx` | Draws one block |
| `src/components/editor/blocks/*` | Block list, type picker, forms |
| `src/components/editor/TemplateDialog.tsx` | First choice for a new page |

---

### Task 1: Block schemas and store

**Files:** Create `src/lib/page/blocks.ts`, `blocks.test.ts`. Modify `schema.ts`, `store.ts`, `stats.ts`, `legacy-import.ts` and their tests.

**Interfaces, produces:**
- `BLOCK_TYPES = ['link','social','text','image','service','faq','custom']`, `type BlockType`
- `type BlockContent = { link: {title,url,icon}; social: {links: {url}[]}; text: {title,body}; image: {images: {url,alt}[]}; service: {title,description,imageUrl,price,button: {label,url}|null}; faq: {items: {question,answer}[]}; custom: {title,imageUrl,imageAlt,body,buttons: {label,url}[]} }`
- `type BlockData` = union of `{id, isVisible, type, content}`; `contentSchemas: Record<BlockType, ZodType>`
- `blockTitle(block): string` (first text a person recognises, or `''`)
- `tidyContent(content)`: trims text and normalizes every `url`
- Store: `addBlock(type, content)`, `updateBlock(id, content)`, `toggleBlock(id)`, `deleteBlock(id)`, `restoreBlock(block, index)`, `moveBlock(id, toIndex)`

Limits: social 1–10 links; text body 2,000; service price is free text up to 40 characters and empty means "Contact"; FAQ 1–20 pairs, question 200, answer 1,000; descriptions 1,000; button label 40; alt 200.

- [ ] **Step 1:** Tests: every type accepts one full example; `javascript:` is refused in link, social, service button and custom button; 0 and 13 pictures are refused; a picture without a description is refused; 3 custom buttons are refused; text and custom blocks with nothing in them are refused; a phase 1 link block still parses; `tidyContent({links:[{url:' facebook.com/lan '}]})` gives `https://facebook.com/lan`; `moveBlock` moves first to last and keeps the others in order; out-of-range is ignored.
- [ ] **Step 2:** Run `npm test`. Expected: the new tests fail.
- [ ] **Step 3:** Implement. **Step 4:** `npm test` passes.
- [ ] **Step 5:** Commit `feat: add block types`

### Task 2: Database and pictures

**Files:** Create the migration, `supabase/tests/blocks.test.sql`, `src/lib/images.ts`. Modify `supabase/config.jsonc` (storage on), `next.config.ts` (server action body 3 MB, because 50 full blocks exceed the default 1 MB).

**Interfaces, produces:** bucket `page-images` (public read, 5 MB, `image/jpeg`, `image/png`, `image/webp`); `uploadImage(file: File): Promise<string>` returns the public address or throws `ImageError` with `reason: 'unreadable' | 'upload'`.

- [ ] **Step 1:** pgTAP: all 7 types can be saved and an unknown type cannot; an owner can add a file in the folder named after their id and not in another folder; a visitor cannot add files.
- [ ] **Step 2:** `make test-db` fails. **Step 3:** Migration. **Step 4:** Passes.
- [ ] **Step 5:** `uploadImage`: `createImageBitmap`, longest side 1,600 px, redraw on a canvas (this drops the GPS position), WebP or JPEG, upload to `<user id>/<uuid>`. Covered by the browser test in Task 6.
- [ ] **Step 6:** Commit `feat: store page pictures`

### Task 3: Draw every block

**Files:** Create `src/components/page/BlockView.tsx`. Modify `PageView.tsx`, `PublicPage.tsx`.

**Interfaces:** `BlockView({ block, theme })`. `PageView` keeps `onEditBlock?(id)`: the block becomes inert under one edit button. Each block has the DOM id `block-<id>`, which phase 3 uses for sources. `onLinkClick(blockId)` fires for any link inside the block.

- [ ] Every type follows the theme, text contrast goes through `readableOn`, FAQ uses `<details>`, one picture fills the width and several form a two-column grid.
- [ ] Commit `feat: draw all block types`

### Task 4: Edit every block

**Files:** Create `src/components/editor/blocks/{BlocksPanel,BlockPicker,BlockForm,fields,ItemList,ImageField}.tsx`. Remove `LinksPanel.tsx`, `LinkForm.tsx`. Modify `EditorApp.tsx`, `ProfilePanel.tsx` (picture upload for the avatar), messages.

- [ ] `BlockForm` holds the content while editing, runs `tidyContent` and the type's schema on save, and shows each error beside its field.
- [ ] Commit `feat: edit all block types`

### Task 5: Sorting

- [ ] `@dnd-kit` with pointer, touch (short press) and keyboard sensors, a handle on each row, and spoken instructions in both languages. The up and down buttons stay for people who cannot drag.
- [ ] Commit `feat: sort blocks by dragging`

### Task 6: Templates and full check

**Files:** Create `src/lib/page/templates.ts` + test, `TemplateDialog.tsx`, `public/samples/photo.svg`, `e2e/blocks.spec.ts`. Modify `README.md`, `scripts/seed-demo.mjs`.

**Interfaces:** `createTemplate(name: 'creator'|'shop'|'freelancer', t): Pick<PageDraft,'bio'|'theme'|'blocks'>`.

| Template | Blocks |
|---|---|
| Creator | Social, link, image, text about working together |
| Shop | Social, two products, FAQ on delivery and returns |
| Freelancer | Two services, project (custom), FAQ |

- [ ] **Step 1:** Unit test: each template passes `pageDraftSchema` in both languages.
- [ ] **Step 2:** The dialog opens for a page at revision 0, after any import question. "Blank page" also saves, so it is not asked again.
- [ ] **Step 3:** Browser tests: a template is chosen and published and a visitor sees its blocks; one block of each type is added; a picture is uploaded and shown; a non-picture shows a message; a half-filled form shows its error; blocks are sorted by mouse and by keyboard and the order survives a reload.
- [ ] **Step 4:** `make test && make test-db && make test-e2e && npm run lint && npm run build` all exit 0. Look at every block at 375 px and on desktop.
- [ ] **Step 5:** Commit `feat: start from a template`

## Definition of Done

- All 7 block types can be added, edited, hidden, sorted, deleted and published.
- Sorting works with touch, mouse, keyboard and plain buttons.
- Pages from phase 1 open unchanged.
- Deploying is not part of this plan.
