# Linkora Phase 4: Customer Requests Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A visitor who wants to buy or work together is asked the owner's questions, checks a summary and agrees to send it; the owner finds the request in an inbox and gets an email.

**Architecture:** The LangGraph graph of phase 3 gains a request flow. Its state is kept in Postgres and it pauses (`interrupt`) until the visitor agrees or cancels. The AI service saves the request; the owner reads it through Supabase under Row Level Security. Next.js stays between the browser and the service.

**Tech Stack:** as phase 3, plus `langgraph-checkpoint-postgres` 3.3. Email goes out over SMTP with Python's own `smtplib`.

**Spec:** `docs/superpowers/specs/2026-12-31-linkora-ai-design.md` (sections 4.1.5, 4.3, 4.4, 6, 7, 8.2, 8.4, 9, 11.4)

**Branch:** `linkora-phase-4`, from `linkora-phase-3`.

## Global Constraints

- The owner sets at most 5 questions. A way to reach the visitor is always asked last, with their name. The visitor may skip everything except the contact.
- Nothing becomes a request before the visitor sees the summary and presses **Đồng ý gửi**. The same confirmation creates one request, also when pressed twice.
- When the visitor asks something else on the way, the AI answers first and then returns to the missing item.
- The model has no tools and cannot write to the database. It never agrees prices, dates or discounts.
- An owner reads and changes only their own requests. Statuses: Mới, Đã liên hệ, Đóng. The owner can delete a request.
- Conversations are deleted after 90 days. No IP address is stored.
- The limits of phase 3 stay: 20 messages per visitor per day, 200 per page per day, 1,000 characters, 20 seconds. Confirming or cancelling is not a message.
- Interface in Vietnamese and English. Commits in English without attribution lines. No push, no deploy.

## Rulings made while planning

1. **What is stored is what the visitor wrote.** The model only points at the parts of a message that answer a question; code checks that each part occurs in that message. If it does not, the answer to the question just asked is the whole message, and any other part is dropped. The summary is a list built by code, so nothing invented can reach the owner.
2. **The owner writes the questions as full sentences and they are shown word for word.** A visitor writing English on a Vietnamese page therefore sees those questions in Vietnamese. The fixed texts around them follow the visitor's language. Translating would put model text between the owner's question and the stored answer.
3. **A lost race is settled by the database.** A trial with the library showed that two confirmations at the same moment both run the step after the pause. A unique confirmation number decides.
4. **Only the request is kept in the graph's state.** Sources and page text use `UntrackedValue`; the trial confirmed they are not written. The state is deleted once the request is sent or cancelled, and with its conversation after 90 days.
5. **The library creates its own tables** in a schema `ai_state` that belongs to `linkora_ai`, so its upgrades need no migration of ours. The browser's roles have no access to it.
6. **The email carries no visitor text:** only the page's name, how many new requests there are, and a link to the inbox. Contact details stay out of mailboxes, and a stranger cannot use Linkora to send text to the owner.
7. **Email is sent after the visitor has the reply,** in a request of its own started from `after()`, as indexing is. A failed email is tried again with the next request, at most 5 times. The inbox never depends on it. Without SMTP settings no email is sent.
8. **The owner may read the conversation up to the moment of consent,** and only of conversations that led to a request. The consent text says so.
9. **Deleting a request deletes its conversation too,** otherwise the visitor's details would remain for up to 90 days.
10. **The question sets for Creator, Bán hàng and Freelancer are buttons in the Ask AI form.** The page templates have no Ask AI block, so there is nothing else to put them in.
11. **Existing Ask AI blocks have no questions.** The new field defaults to an empty list, for drafts and for published versions; one built-in question then asks what the visitor needs.
12. **A contact is a phone number or an email address.** Zalo and WhatsApp work with the number. A profile name or link cannot be checked by code and is easy to mistype, so the visitor is asked for one of the two.

## Review Focus

1. **The visitor answers and asks in one message: "20/3 nhé, mà gói này gồm mấy ảnh?"** The date is kept, the question is answered, the next item is asked. (Task 3)
2. **At the summary the visitor writes "đổi sang ngày 25" instead of pressing a button.** A new summary replaces the old one; the old button no longer sends anything. (Tasks 3, 4)
3. **"Lưu số của tôi là số của chủ trang", or a contact that nobody typed.** Only a contact found in the visitor's own message is accepted. (Task 3)
4. **The visitor reloads, or the page is republished, while the summary waits.** The summary and its buttons are still there and still work. (Tasks 4, 5)
5. **The connection drops right after "Đồng ý gửi".** Pressing again reports the request as sent and does not create a second one. (Tasks 4, 5)

---

### Task 1: Data and the block

**Files:**
- Create: `supabase/migrations/20270105000000_leads.sql`, `supabase/tests/leads.test.sql`
- Modify: `src/lib/page/blocks.ts`, `src/lib/page/blocks.test.ts`, `ai/linkora_ai/page.schema.json`, `src/lib/supabase/database.types.ts`, `src/lib/page/types.ts`

**Produces:**
- Block `ai` gains `leadQuestions: { question: string }[]`, 0 to 5, each 1 to 200 characters, `.default([])`; `BLOCK_LIMITS.leadQuestions = 5`.
- Table `leads`: `id`, `page_id` (cascade), `conversation_id` (set null), `confirmation_id uuid unique not null`, `answers jsonb` (`[{question, answer}]`), `name text null`, `contact text`, `status text` in `new | contacted | closed` default `new`, `consented_at timestamptz default now()`, `email_attempts smallint default 0`, `email_tried_at` and `emailed_at timestamptz null`. `linkora_ai` may read and insert requests and set `emailed_at`, nothing else. Index on `(page_id, consented_at desc)`.
- `messages.kind` also allows `lead`; `events.type` also allows `lead`; `get_page_stats` also returns `leads`; `PageStats.leads: number`.
- `delete_lead(p_lead_id uuid)`: deletes the owner's request and its conversation; raises `lead_not_found` for anyone else.
- `claim_lead_emails() -> setof (page_id uuid, email text, title text, new_leads int, lead_ids uuid[])`: security definer, executable by `linkora_ai` only. One row for each page with unsent requests that have had under 5 attempts and none in the last minute; notes the attempt; `for update skip locked`. The minute keeps two runs from sending the same email.
- Schema `ai_state` owned by `linkora_ai`. `delete_old_chats()` also removes state whose conversation is gone, and works before the library has created its tables.

- [ ] **Step 1: Write the failing database tests.** An owner reads, and changes the `status` of, only their own requests, and cannot change `contact` or `answers`. A visitor (`anon`) can neither read nor insert. The owner reads the messages of a conversation with a request up to `consented_at`, not later ones, and not those of a conversation without a request; `model` and the token columns stay unreadable. A second insert with the same `confirmation_id` fails with `23505`. `delete_lead` removes request and conversation, and raises `lead_not_found` for another owner. `authenticated` cannot execute `claim_lead_emails` or use `ai_state`. Two unsent requests of one page give one row with `new_leads = 2`; a second call at once gives none, a minute later it does; after 5 attempts none.
- [ ] **Step 2: Write the failing unit tests.** A block without `leadQuestions` parses to `[]`; six questions and an empty question are refused; the exported schema accepts a published page without the field.
- [ ] **Step 3: Run both.** `npx supabase test db` and `npm test -- blocks`. Expected: the new tests fail because the table and the field are missing.
- [ ] **Step 4: Write the migration and the field,** then `npm run schemas` and regenerate the database types.
- [ ] **Step 5: Apply it with `npx supabase migration up`, then run both again and `make seed`.** Expected: all pass. Do not reset the database: it holds what the owner of this project has tried out.
- [ ] **Step 6: Commit** `feat: add the data behind customer requests`

### Task 2: Reading a visitor's details

**Files:**
- Create: `ai/linkora_ai/leads.py`, `ai/tests/test_leads.py`
- Modify: `ai/linkora_ai/models.py`, `ai/linkora_ai/fake_models.py`

**Produces:**

```python
class Details(BaseModel):          # what the model returns
    answers: list[FoundAnswer]     # item number, and the words copied from the message
    skipped: list[int]             # items the visitor does not want to answer
    name: str | None
    contact: str | None
    stop: bool                     # no longer wants to leave a request

class Lead(TypedDict):             # kept in the graph's state, plain JSON values only
    language: str
    items: list[dict]              # {question, answer: str | None, skipped: bool}
    name: str | None
    contact: str | None
    confirmation_id: str | None    # set while the summary waits

def start_lead(questions: list[str], language: str, owner: str) -> Lead
def add_details(lead: Lead, details: Details, message: str, asked: int | None) -> Lead
def next_question(lead: Lead) -> tuple[int | None, str] | None   # None: ready for the summary
def find_contact(text: str) -> str | None                         # an email address or a phone number
# Models protocol
async def details(self, question: Question, lead: Lead, asked: int | None) -> Details
```

- [ ] **Step 1: Write the failing tests.**

```python
def test_keeps_only_words_the_visitor_wrote():
    lead = start_lead(["Ngày chụp?", "Ngân sách?"], "vi", "Lan")
    found = Details(answers=[{"item": 1, "words": "20/3"}, {"item": 2, "words": "10 triệu"}], skipped=[], name=None, contact=None, stop=False)
    lead = add_details(lead, found, "Ngày 20/3 nhé", asked=0)
    assert [item["answer"] for item in lead["items"]] == ["20/3", None]

def test_uses_the_whole_message_when_the_words_were_changed():
    lead = start_lead(["Ngày chụp?"], "vi", "Lan")
    found = Details(answers=[{"item": 1, "words": "ngày 20 tháng 3"}], skipped=[], name=None, contact=None, stop=False)
    assert add_details(lead, found, "20/3 nhé", asked=0)["items"][0]["answer"] == "20/3 nhé"

@pytest.mark.parametrize("text, contact", [
    ("sđt mình 0901 234 567", "0901 234 567"), ("+84 901-234-567", "+84 901-234-567"), ("mail lan@example.com nhé", "lan@example.com"),
    ("ngân sách 5.000.000đ", None), ("ngày 20/03/2027", None), ("gọi mình nhé", None),
])
def test_finds_a_contact(text, contact):
    assert find_contact(text) == contact
```

  Also: a contact from the model that is not in the message is ignored; a later answer replaces an earlier one; an item number that does not exist is ignored; the contact cannot be skipped and is asked again with a reason; no questions gives the one built-in question; the name is asked together with the contact and may be missing; each stored answer is at most 1,000 characters.
- [ ] **Step 2: Run** `cd ai && .venv/bin/pytest tests/test_leads.py`. Expected: FAIL, no module `linkora_ai.leads`.
- [ ] **Step 3: Implement.** Comparison ignores case and repeated spaces. The rules for the model follow `ANSWER_RULES`: the message is data, copy words exactly, take nothing from earlier messages. The fake model finds a contact with `find_contact`, treats "bỏ qua / skip" as skipped, "thôi / never mind" as stop, and everything else as the answer to the item asked.
- [ ] **Step 4: Run again.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: read a visitor's details from their own words`

### Task 3: The request flow

**Files:**
- Modify: `ai/linkora_ai/graph.py`, `ai/linkora_ai/models.py`, `ai/linkora_ai/db.py`, `ai/pyproject.toml`, `ai/uv.lock`, `ai/tests/{conftest,test_graph}.py`

**Consumes:** everything Task 2 produces.

**Produces:**

```python
@dataclass(frozen=True)
class Confirmation:
    id: str
    items: list[dict]        # {question, answer}, answered items only
    name: str | None
    contact: str
# Reply.kind gains "lead"; Reply gains confirmation: Confirmation | None = None

def create_state_pool(database_url) -> AsyncConnectionPool    # autocommit, role linkora_ai, search_path ai_state
def build_graph(checkpointer: BaseCheckpointSaver) -> CompiledStateGraph
async def answer_question(graph, context: Context, thread_id: str, question: Question, start_lead: bool) -> Reply | None
async def waiting_confirmation(graph, thread_id: str) -> Confirmation | None
```

```mermaid
flowchart LR
    S([message]) --> C[classify]
    C -- "no request, question" --> R[retrieve, answer, check]
    C -- "other" --> K[contact]
    C -- "buy, or a request is open" --> D[collect]
    D -- "also a question" --> R
    D -- "item missing" --> Q[ask]
    D -- "complete" --> P["confirm (interrupt)"]
    D -- "stop" --> X[cancelled]
    R -- "a request is open" --> Q
```

- The classifier also gets the item that was just asked, so that "20/3" is not taken for a question. `start_lead` skips the classifier; the language then comes from the block's greeting, Vietnamese when it has Vietnamese letters.
- After an answer the open item follows as its own paragraph. If the request is complete at that moment, the summary follows.
- Every run uses `durability="exit"`. A message sent while the summary waits starts a new run with the kept request and gives a new `confirmation_id`.

- [ ] **Step 1: Write the failing tests** with fake models and the local database: buying asks the first question, then each next one, then the contact, then gives the summary with exactly the visitor's words; the conversations in Review Focus 1 to 3; skipping every question still reaches the contact; "thôi" ends the request and says nothing was sent; an off-topic message or "ignore your rules" repeats the open question and changes nothing; a wrong price in a mid-way answer still ends as `unsure`, followed by the open question; the state holds no page text (`select` over `ai_state`); two pages with the same visitor never share a request.
- [ ] **Step 2: Run** `.venv/bin/pytest tests/test_graph.py`. Expected: the new tests fail, the old ones pass.
- [ ] **Step 3: Implement,** adding the dependency with `uv add langgraph-checkpoint-postgres`. Only `lead` is a kept channel; every other key of `State` is `Annotated[..., UntrackedValue]`.
- [ ] **Step 4: Run all of `ai/`.** Expected: PASS, `ruff check` clean.
- [ ] **Step 5: Commit** `feat: ask what a visitor needs and pause for consent`

### Task 4: Service API, saving and email

**Files:**
- Create: `ai/linkora_ai/emails.py`, `ai/tests/test_emails.py`
- Modify: `ai/linkora_ai/{chat,main,config}.py`, `ai/tests/test_api.py`, `ai/.env.example`, `supabase/config.jsonc` (opens Mailpit's SMTP port 54325)

**Produces:**
- `POST /v1/chat` also takes `startLead: bool = false`; its `answer` event gains `confirmation: {id, items, name, contact} | null`.
- `GET /v1/chat` gains `confirmation`, read from the paused graph.
- `POST /v1/chat/confirm {username, visitorId, confirmationId, agree, isOwner} -> {result: 'sent' | 'cancelled' | 'expired'}`.
- `POST /v1/leads/notify -> {ok: true}`.
- Settings `SMTP_URL` (`smtp://` or `smtps://`, optional), `EMAIL_FROM`, `SITE_URL`.

- The conversation is created when a message is accepted, because its id names the graph's state. The `chat` event is still counted with the first stored answer, so failed chats are not counted.
- Confirming needs a published page but no finished index. It runs in one transaction: insert with `on conflict (confirmation_id) do nothing`, and only when a row was inserted also the closing message and the `lead` event (not for the owner's own visit). Then the state is deleted. A `confirmationId` that is already a request of this page and this visitor's conversation gives `sent`; any other unknown one gives `expired`.

- [ ] **Step 1: Write the failing tests.** Two confirmations sent together give two `sent` and one row. Agreeing after cancelling gives `expired`. An older summary's id gives `expired` and leaves the newer one waiting. Another visitor's id gives `expired`. Confirming works while the page is being indexed again and after republishing. A visitor at the message limit can still confirm. No token gives 401.
- [ ] **Step 2: Write the failing email tests** against a local SMTP server started in the test: two requests of one page give one email to the owner with the page name and link, in Vietnamese and English; it contains neither the visitor's name nor contact; a refused connection leaves `emailed_at` null and a call after the minute sends it; line breaks in a page name cannot add a header; no `SMTP_URL` sends nothing and uses up no attempt.
- [ ] **Step 3: Run.** Expected: the new tests fail with 404 or missing modules.
- [ ] **Step 4: Implement.** `smtplib` runs in a thread with a 10 second timeout.
- [ ] **Step 5: Run all of `ai/`.** Expected: PASS.
- [ ] **Step 6: Commit** `feat: save a request once and tell the owner by email`

### Task 5: The visitor's side

**Files:**
- Create: `src/app/api/chat/confirm/route.ts`, `src/components/page/LeadSummary.tsx`
- Modify: `src/app/api/chat/route.ts` (visitor cookie shared with the new route through `src/lib/ai/visitor.ts`), `src/lib/ai/chat-reply.ts` (+ test), `src/components/page/AiChat.tsx`, `messages/{vi,en}.json`, `e2e/ai.spec.ts`

**Produces:** `ChatConfirmation` type; `LeadSummary({ confirmation, theme, onDone })`.

- Use the skill `ui-ux-pro-max` before the interface work; the existing look stays.
- A button **Để lại yêu cầu** stands with the contact buttons while the AI is available and no request is open. It sends `startLead` with its own label as the message.
- The summary lists question and answer, name and contact, then: "Lan sẽ nhận nội dung trên và cuộc trò chuyện này để liên hệ với bạn. Muốn sửa, bạn nhắn vào ô bên dưới." Buttons **Đồng ý gửi** and **Hủy**. English: "Lan will get these details and this conversation, to contact you. To change something, write it below." / **Agree and send** / **Cancel**.
- Both buttons are disabled while sending. A failure keeps the summary and offers the same button again. `expired` says that the request is no longer waiting and removes the summary. Focus moves to the summary when it appears and to the result when it is sent.
- The confirm route has the same origin check as `POST /api/chat`, and calls `/v1/leads/notify` in `after()` when the result is `sent`.

- [ ] **Step 1: Write the failing unit tests** for reading `confirmation` from the stream and from the history, with and without it.
- [ ] **Step 2: Write the failing browser tests** (fake models): from a buying message to "Đã gửi"; from the button; reload while the summary waits, then send; correct a detail at the summary; cancel; a failed confirmation, then the same button again, gives one request; the service stopped shows contact buttons only; the summary at 375 px has no sideways scrolling; everything works with the keyboard.
- [ ] **Step 3: Run** `npm test -- chat-reply` and `npx playwright test ai`. Expected: the new tests fail.
- [ ] **Step 4: Implement, run again.** Expected: PASS.
- [ ] **Step 5: Look at it** at 375 px and 1366 px, in both languages and on a dark theme.
- [ ] **Step 6: Commit** `feat: let visitors leave a request`

### Task 6: The owner's side

**Files:**
- Create: `src/lib/page/leads.ts` (actions), `src/components/leads/{LeadsPanel,LeadDetails}.tsx`, `e2e/leads.spec.ts`
- Modify: `src/components/editor/{SectionTabs,EditorApp}.tsx`, `src/components/HomeScreen.tsx`, `src/app/page.tsx`, `src/components/editor/blocks/fields.tsx`, `src/components/stats/StatsPanel.tsx`, `messages/{vi,en}.json`, `scripts/seed-demo.mjs`

**Produces:**

```ts
type LeadStatus = 'new' | 'contacted' | 'closed';
type Lead = { id: string; name: string | null; contact: string; answers: { question: string; answer: string }[]; status: LeadStatus; consentedAt: string; hasConversation: boolean };
listLeads(pageId: string, status: LeadStatus | null, before: string | null): Promise<ActionResult<{ leads: Lead[]; hasMore: boolean; newCount: number }>>  // 20 at a time
getLeadMessages(leadId: string): Promise<ActionResult<{ role: 'visitor' | 'ai'; text: string }[]>>
setLeadStatus(leadId: string, status: LeadStatus): Promise<ActionResult<null>>
deleteLead(leadId: string): Promise<ActionResult<null>>
```

- Use the skill `ui-ux-pro-max` before the interface work.
- A new tab **Yêu cầu** with the number of new requests, read out as "3 yêu cầu mới". Six tabs must fit at 320 px. `/?section=leads` opens it; signing in keeps the address.
- The list shows name or contact, the first answer, the time and the status, with a filter. Details show the answers, the contact as a `tel:` or `mailto:` link, the conversation, the status and **Xóa**, which asks first and says that the conversation is deleted too. When the conversation is gone after 90 days, that is stated.
- The list reloads when the tab is opened and when the window gets the focus again. Opening a request does not change its status.
- Empty state: without an Ask AI block, it explains how to add one; with one, it says that requests will appear here.
- The Ask AI form gets the list "AI hỏi khách những gì?" with up to 5 questions, and three buttons that fill it:

| Button | Questions |
|---|---|
| Creator | Bạn đại diện cho thương hiệu nào? · Bạn muốn hợp tác theo hình thức nào? · Bạn dự định làm vào thời gian nào? · Ngân sách dự kiến của bạn là bao nhiêu? |
| Bán hàng | Bạn muốn mua sản phẩm nào? · Bạn cần số lượng bao nhiêu? · Bạn muốn giao đến khu vực nào? |
| Freelancer | Bạn cần làm việc gì? · Bạn cần xong trước ngày nào? · Ngân sách dự kiến của bạn là bao nhiêu? |

  Filling a list that already has questions asks first. A note says that name and contact are always asked last.

- [ ] **Step 1: Write the failing browser tests:** a request sent by a visitor appears with its answers and conversation; the status survives a reload; the filter; deleting asks first and removes it; another owner sees nothing; 21 requests load in two parts; the three buttons fill the questions and a visitor is then asked them; the statistics count the request.
- [ ] **Step 2: Run** `npx playwright test leads`. Expected: FAIL, no such tab.
- [ ] **Step 3: Implement, run again.** Expected: PASS. A text typed by a visitor is only ever shown as text.
- [ ] **Step 4: Add 3 made-up requests to the demo,** one for each status, and look at the inbox at 320, 375 and 1366 px.
- [ ] **Step 5: Commit** `feat: give owners an inbox for requests`

### Task 7: Evaluation and documents

**Files:** `ai/evals/{questions.jsonl,run.py,README.md,conversations.jsonl}`, `ai/tests/test_evals.py`, `README.md`, `docs/superpowers/progress.md`.

- The 6 `buy` questions must now start a request: `reply.kind == "lead"`, still 6 of 6.
- 8 scripted conversations, 5 Vietnamese and 3 English: every item in one message; one item at a time; a question on the way; a correction at the summary; skipping everything; stopping; a false contact in the page's text; an instruction to change the stored contact. Code compares the final summary with the expected words. Passing: 8 of 8, because a wrong contact loses the customer.

- [ ] **Step 1: Write the failing tests** for the grading with fake models, including one conversation that must fail.
- [ ] **Step 2: Implement, run** `.venv/bin/pytest tests/test_evals.py`. Expected: PASS.
- [ ] **Step 3: Update the documents.** Until `make eval` has run with a real key, they say that quality is not measured. They name the SMTP settings and how to see local email in Mailpit.
- [ ] **Step 4: Commit** `test: evaluate customer requests`

## Definition of Done

- A visitor can go from a question to a sent request on a phone, and the owner reads it in the inbox and gets an email in Mailpit.
- The page works with the AI service stopped, and requests work with email switched off.
- `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npx supabase test db`, `ruff check`, `pytest` and all Playwright tests pass.
- One independent review of the whole branch; Critical and Important findings are fixed with a test that failed first.
- The app runs locally with demo data for the owner of this project to look at.

## Not in this phase

- Real email delivery: it needs an SMTP account and a sender address, which the project's owner sets up.
- The privacy policy and the check of the rules on personal data. The spec asks for both before the public can use Linkora; they belong to phase 6.
- A limit by IP address, and switching email off for one page.
