import { expect, test, type Page } from '@playwright/test';
import { addLink, expectSaved, newUsername, publishAs, runSql, signUp } from './helpers';

// The AI service runs with AI_FAKE_MODELS=true, so these check the screens and not what the AI writes

const ROUTE = '/api/blocks/draft';
const command = (page: Page) => page.getByLabel('Describe it');
const drafts = (page: Page) => page.getByRole('list', { name: 'Drafts' }).locator(':scope > li');
const addAll = (page: Page) => page.getByRole('button', { name: /^Add to the page/ });

async function openAssistant(page: Page) {
  await page.getByRole('button', { name: 'Content', exact: true }).click();
  await page.getByRole('button', { name: 'Create with AI' }).click();
}

async function ask(page: Page, text: string) {
  await command(page).fill(text);
  await page.getByRole('button', { name: 'Create drafts' }).click();
}

test('a price list is drafted, corrected, added and published', async ({ page, browser }) => {
  const username = newUsername();
  await signUp(page);
  await openAssistant(page);
  await ask(page, 'Add 3 packages: $200, $500 and $900');
  await expect(drafts(page)).toHaveCount(3);
  await expect(drafts(page).nth(1).getByText('$500').first()).toBeVisible();

  await page.getByRole('button', { name: 'Edit Package 1' }).click();
  const form = page.getByRole('form', { name: 'Service or product' });
  await expect(addAll(page)).toBeDisabled();
  await form.getByLabel('Service or product name').fill('Portrait');
  await form.getByRole('button', { name: 'Save' }).click();
  await page.getByRole('button', { name: 'Remove Package 3' }).click();
  await addAll(page).click();
  await expect(page.getByText('Added 2 items')).toBeVisible();
  await expectSaved(page);
  await publishAs(page, username);

  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(`/u/${username}`);
  await expect(visitor.getByRole('heading', { level: 2 })).toHaveText(['Portrait', 'Package 2']);
  await expect(visitor.getByText('$500')).toBeVisible();
});

test('packages without prices get none, and can be added at once', async ({ page }) => {
  await signUp(page);
  await openAssistant(page);
  await ask(page, 'Add a price list with 3 packages');
  await expect(drafts(page).getByText('Contact for price')).toHaveCount(3);
  await addAll(page).click();
  await expect(page.getByText('3/50 items')).toBeVisible();
});

test('a question needs an answer before it can be added', async ({ page }) => {
  await signUp(page);
  await openAssistant(page);
  await ask(page, 'Add a FAQ about delivery');
  await expect(drafts(page).getByText('Needs more')).toBeVisible();
  await expect(addAll(page)).toBeDisabled();
  await page.getByRole('button', { name: /^Fill in/ }).click();
  const form = page.getByRole('form', { name: 'Questions and answers' });
  await form.getByLabel('Answer').fill('Two days.');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(drafts(page).getByText('Two days.').first()).toBeVisible();
  await addAll(page).click();
  await expect(page.getByText('1/50 items')).toBeVisible();
});

test('other work is saved while the AI writes', async ({ page }) => {
  await signUp(page);
  await addLink(page, 'Website', 'example.com');
  await expectSaved(page);
  let answer = () => {};
  const held = new Promise<void>((resolve) => (answer = resolve));
  await page.route(ROUTE, async (route) => {
    await held;
    await route.continue();
  });
  await openAssistant(page);
  await ask(page, 'Add 2 packages');
  await expect(page.getByText('Writing drafts')).toBeVisible();

  const saved = page.waitForResponse((response) => response.request().method() === 'POST' && (response.request().postData() ?? '').includes('Website'));
  await page.getByRole('button', { name: 'Hide Website' }).click();
  expect((await saved).ok()).toBe(true);
  await page.getByRole('button', { name: 'Theme', exact: true }).click();
  answer();
  await page.getByRole('button', { name: 'Content', exact: true }).click();
  await expect(drafts(page)).toHaveCount(2);
});

test('a cancelled command never replaces a newer one', async ({ page }) => {
  await signUp(page);
  let answerFirst = () => {};
  const held = new Promise<void>((resolve) => (answerFirst = resolve));
  let calls = 0;
  await page.route(ROUTE, async (route) => {
    if (calls++ === 0) await held;
    await route.continue().catch(() => {});
  });
  await openAssistant(page);
  await ask(page, 'Add 3 packages');
  await page.getByRole('button', { name: 'Stop' }).click();
  await expect(page.getByText('Writing drafts')).toHaveCount(0);
  await expect(command(page)).toHaveValue('Add 3 packages');
  await ask(page, 'Add 2 packages');
  await expect(drafts(page)).toHaveCount(2);
  answerFirst();
  await page.waitForTimeout(500);
  await expect(drafts(page)).toHaveCount(2);
});

test('a failure keeps the command', async ({ page }) => {
  await signUp(page);
  await page.route(ROUTE, (route) => route.fulfill({ status: 503 }), { times: 1 });
  await openAssistant(page);
  await ask(page, 'Add 2 packages');
  await expect(page.getByText('No drafts were made')).toBeVisible();
  await expect(command(page)).toHaveValue('Add 2 packages');
  await page.getByRole('button', { name: 'Create drafts' }).click();
  await expect(drafts(page)).toHaveCount(2);
  await expect(page.getByText('No drafts were made')).toHaveCount(0);
});

test('says what it cannot make, and when the day is used up', async ({ page }) => {
  const email = await signUp(page);
  await openAssistant(page);
  await ask(page, 'Add a picture block');
  await expect(page.getByText('The AI cannot make pictures')).toBeVisible();
  runSql(`update draft_usage set commands = 30 where page_id = (select p.id from pages p join users u on u.id = p.owner_id where u.email = '${email}')`);
  await ask(page, 'Add 2 packages');
  await expect(page.getByText('You have used the AI 30 times today')).toBeVisible();
});

test('waiting drafts hold back publishing, and a new command asks before replacing them', async ({ page }) => {
  await signUp(page);
  await openAssistant(page);
  await ask(page, 'Add 2 packages');
  await expect(drafts(page)).toHaveCount(2);
  await page.getByRole('button', { name: 'Publish' }).click();
  await expect(page.getByText('You are still editing something')).toBeVisible();

  await ask(page, 'Add 3 packages');
  await page.getByRole('dialog').getByRole('button', { name: 'Keep these' }).click();
  await expect(drafts(page)).toHaveCount(2);
  await page.getByRole('button', { name: 'Create drafts' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Replace' }).click();
  await expect(drafts(page)).toHaveCount(3);

  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Keep these' }).click();
  await expect(drafts(page)).toHaveCount(3);
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Discard' }).click();
  await expect(page.getByText('You are still editing something')).toHaveCount(0);
  await expect(page.getByText('0/50 items')).toBeVisible();
});

test('drafts that do not all fit are not added', async ({ page }) => {
  const email = await signUp(page);
  await addLink(page, 'Website', 'example.com');
  await expectSaved(page);
  runSql(`insert into blocks (id, page_id, type, content, position, is_visible)
    select gen_random_uuid(), p.id, 'text', '{"title":"Filler","body":""}', n, true
    from pages p join users u on u.id = p.owner_id cross join generate_series(2, 49) n where u.email = '${email}'`);
  await page.reload();
  await openAssistant(page);
  await ask(page, 'Add 2 packages');
  await expect(page.getByText('There is room for 1 more item')).toBeVisible();
  await expect(addAll(page)).toBeDisabled();
  await page.getByRole('button', { name: 'Remove Package 2' }).click();
  await addAll(page).click();
  await expect(page.getByText('50/50 items')).toBeVisible();
});

test('an expired session asks to sign in and keeps the command', async ({ page, context }) => {
  await signUp(page);
  await openAssistant(page);
  await context.clearCookies();
  await ask(page, 'Add 2 packages');
  await expect(page.getByRole('dialog').getByLabel('Password', { exact: true })).toBeVisible();
  await expect(command(page)).toHaveValue('Add 2 packages');
});

test('stopping twice does not close the assistant, and drafts wait while new ones are written', async ({ page }) => {
  await signUp(page);
  await openAssistant(page);
  await ask(page, 'Add 2 packages');
  await expect(drafts(page)).toHaveCount(2);
  await page.route(ROUTE, () => {});
  const waiting = page.locator('[inert]').filter({ has: page.getByRole('list', { name: 'Drafts' }) });
  await page.getByRole('button', { name: 'Create drafts' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Replace' }).click();
  // Corrections made now would be lost when the new drafts arrive
  await expect(waiting).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Cancel', exact: true })).toBeDisabled();
  const stop = await page.getByRole('button', { name: 'Stop' }).boundingBox();
  await page.mouse.dblclick(stop!.x + stop!.width / 2, stop!.y + stop!.height / 2);
  await expect(command(page)).toHaveValue('Add 2 packages');
  await expect(drafts(page)).toHaveCount(2);
  await expect(waiting).toHaveCount(0);
});

test('a screen reader hears the drafts, and the owner sees what was left out', async ({ page }) => {
  await signUp(page);
  const content = { title: 'Portrait', description: 'One hour outdoors', imageUrl: '', price: '', button: { label: 'Book', url: 'lan.vn' } };
  await page.route(ROUTE, (route) => route.fulfill({ json: { refused: 'none', blocks: [{ type: 'service', isTrimmed: true, content }] } }));
  await openAssistant(page);
  await ask(page, 'Add a portrait session');
  await expect(drafts(page)).toMatchAriaSnapshot(`
    - listitem:
      - paragraph: Service or product
      - paragraph: Portrait
      - paragraph: One hour outdoors
      - paragraph: Book
      - paragraph: https://lan.vn/
      - paragraph: /does not match your description/
      - button "Edit Portrait"
      - button "Remove Portrait"
  `);
  await page.getByRole('button', { name: 'Edit Portrait' }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('does not match your description')).toHaveCount(0);
});
