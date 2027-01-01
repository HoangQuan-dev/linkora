import { expect, test, type Browser, type Page } from '@playwright/test';
import { newUsername, openNewBlock, publishAs, publishWithAi, question, isReading, PASSWORD, runSql, signUp } from './helpers';

// These run with AI_FAKE_MODELS=true

async function say(visitor: Page, text: string) {
  await question(visitor).fill(text);
  await question(visitor).press('Enter');
  await expect(visitor.getByText('Answering')).toHaveCount(0);
}

async function visit(browser: Browser, username: string, options = {}) {
  const visitor = await (await browser.newContext({ locale: 'en-US', ...options })).newPage();
  await visitor.goto(`/u/${username}`);
  await expect(visitor.getByText('You are talking to AI')).toBeVisible();
  return visitor;
}

const summary = (visitor: Page) => visitor.getByRole('region', { name: 'Your request' });
const log = (visitor: Page) => visitor.getByRole('log');

async function reachSummary(visitor: Page) {
  await visitor.getByRole('button', { name: 'Leave a request' }).click();
  await expect(log(visitor).getByText('What do you need from')).toBeVisible();
  await say(visitor, 'Wedding photos in May');
  await say(visitor, 'Mai, 0901 234 567');
  await expect(summary(visitor)).toBeVisible();
}

test('a visitor leaves a request, corrects it, and sends it after a reload', async ({ page, browser }) => {
  const username = newUsername();
  await publishWithAi(page, username);
  const visitor = await visit(browser, username, { viewport: { width: 375, height: 700 } });
  await expect(visitor.getByText('Your questions go to Google')).toBeVisible();
  await expect(visitor.getByRole('main').getByRole('link', { name: 'Privacy' })).toHaveCount(2);
  await say(visitor, 'I want to book the wedding package');
  await say(visitor, 'Wedding photos in May');
  await say(visitor, 'How much is the wedding package?');
  await expect(log(visitor).getByText('5.000.000đ')).toBeVisible();
  await say(visitor, 'Mai, 0901 234 567');
  await expect(summary(visitor)).toBeFocused();
  await expect(summary(visitor)).toContainText('Wedding photos in May');
  await expect(summary(visitor).getByRole('link', { name: 'Privacy' })).toHaveAttribute('href', '/privacy');
  await say(visitor, 'change to photos in June');
  await expect(summary(visitor)).toContainText('photos in June');
  expect(await visitor.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  await visitor.reload();
  await expect(summary(visitor)).toContainText('0901 234 567');
  await visitor.getByRole('button', { name: 'Agree and send' }).press('Enter');
  await expect(log(visitor).getByText('Your request was sent')).toBeVisible();
  await expect(summary(visitor)).toHaveCount(0);
  await visitor.reload();
  await expect(log(visitor).getByText('Your request was sent')).toBeVisible();
});

test('a visitor cancels', async ({ page, browser }) => {
  const username = newUsername();
  await publishWithAi(page, username);
  const visitor = await visit(browser, username);
  await reachSummary(visitor);
  await visitor.getByRole('button', { name: 'Cancel' }).click();
  await expect(log(visitor).getByText('Nothing was sent')).toBeVisible();
  await expect(visitor.getByRole('button', { name: 'Leave a request' })).toBeVisible();
});

test('a reply that gets lost can be asked for again, and an old summary cannot be sent', async ({ page, browser }) => {
  const username = newUsername();
  await publishWithAi(page, username);
  const visitor = await visit(browser, username);
  await reachSummary(visitor);
  const other = await visitor.context().newPage();
  await other.goto(`/u/${username}`);
  await expect(summary(other)).toBeVisible();

  // The request arrives, the reply does not
  await visitor.route('/api/chat/confirm', async (route) => {
    await route.fetch();
    await route.abort();
  });
  await visitor.getByRole('button', { name: 'Agree and send' }).click();
  await expect(visitor.getByText('That did not go through')).toBeVisible();
  await visitor.unroute('/api/chat/confirm');
  await visitor.getByRole('button', { name: 'Agree and send' }).click();
  await expect(log(visitor).getByText('Your request was sent')).toBeVisible();

  await reachSummary(visitor);
  await visitor.getByRole('button', { name: 'Cancel' }).click();
  await expect(log(visitor).getByText('Nothing was sent')).toBeVisible();
  // This tab still shows the first summary, which was sent
  await other.getByRole('button', { name: 'Cancel' }).click();
  await expect(log(other).getByText('Your request was sent')).toBeVisible();
});

test('a waiting request can be sent while the AI is away', async ({ page, browser }) => {
  const username = newUsername();
  await publishWithAi(page, username);
  const visitor = await visit(browser, username);
  await reachSummary(visitor);
  await visitor.route('/api/chat?*', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ json: { ...(await response.json()), available: false, messages: [] } });
  });
  await visitor.reload();
  await expect(visitor.getByText('The AI cannot answer right now')).toBeVisible();
  await visitor.getByRole('button', { name: 'Agree and send' }).click();
  await expect(visitor.getByText('Your request was sent')).toBeVisible();
});

const openInbox = (page: Page) => page.getByRole('button', { name: /^Requests/ }).click();
const inbox = (page: Page) => page.getByRole('list', { name: 'Requests' });

test('the owner reads a request, changes its status, and deletes it', async ({ page, browser }) => {
  const username = newUsername();
  const email = await publishWithAi(page, username, ['Which day?']);
  await openInbox(page);
  await expect(page.getByText('Requests from your visitors will show up here')).toBeVisible();

  const visitor = await visit(browser, username);
  await visitor.getByRole('button', { name: 'Leave a request' }).click();
  await expect(log(visitor).getByText('Which day?')).toBeVisible();
  await say(visitor, '<b>20 May</b>');
  await say(visitor, 'Mai, 0901 234 567');
  await visitor.getByRole('button', { name: 'Agree and send' }).click();
  await expect(log(visitor).getByText('Your request was sent')).toBeVisible();

  // The email leads here
  await expect(async () => {
    const response = await page.request.get('http://127.0.0.1:54324/api/v1/search', { params: { query: `to:${email} subject:request` } });
    expect((await response.json()).messages).toHaveLength(1);
  }).toPass({ timeout: 10_000 });
  await page.goto('/?section=leads');
  await expect(page.getByRole('button', { name: 'Requests 1 new request' })).toBeVisible();
  await inbox(page).getByRole('button', { name: /Mai/ }).click();
  const details = page.getByRole('dialog', { name: 'Mai' });
  await expect(details.getByRole('link', { name: '0901 234 567' })).toHaveAttribute('href', 'tel:0901234567');
  await expect(details.getByRole('definition').filter({ hasText: '<b>20 May</b>' })).toBeVisible();
  await details.getByText('Conversation', { exact: true }).click();
  await expect(details.getByText('Which day?').last()).toBeVisible();

  await details.getByRole('button', { name: 'Contacted' }).click();
  await expect(details.getByRole('button', { name: 'Contacted' })).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Requests', exact: true })).toBeVisible();
  await expect(inbox(page).getByRole('button', { name: /Mai.*Contacted/ })).toBeVisible();
  const filter = page.getByRole('group', { name: 'Show' });
  await filter.getByRole('button', { name: 'New' }).click();
  await expect(page.getByText('No requests with this status')).toBeVisible();
  await filter.getByRole('button', { name: 'Contacted' }).click();

  await inbox(page).getByRole('button', { name: /Mai/ }).click();
  await details.getByRole('button', { name: 'Delete' }).click();
  await expect(details.getByText('The conversation is deleted too')).toBeVisible();
  await details.getByRole('button', { name: 'Keep it' }).click();
  await details.getByRole('button', { name: 'Delete' }).click();
  await details.getByRole('button', { name: 'Delete for good' }).click();
  await expect(details).toHaveCount(0);
  await expect(inbox(page)).toHaveCount(0);

  await page.getByRole('button', { name: 'Stats' }).click();
  await expect(page.getByRole('term').filter({ hasText: 'Requests' }).locator('..').getByText('1')).toBeVisible();
  await visitor.reload();
  await expect(visitor.getByText('You are talking to AI')).toBeVisible();
  await expect(log(visitor).getByText('Your request was sent')).toHaveCount(0);
});

test('many requests load in parts, and only for their owner', async ({ page, browser }) => {
  await signUp(page);
  const username = newUsername();
  await publishAs(page, username);
  await openInbox(page);
  await expect(page.getByText('Add an Ask AI block')).toBeVisible();
  runSql(`insert into leads (page_id, confirmation_id, answers, contact, consented_at)
    select id, gen_random_uuid(), '[]', '09012345' || (10 + n), now() - n * interval '1 minute' from pages, generate_series(1, 21) n where username = '${username}'`);
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(inbox(page).getByRole('listitem')).toHaveCount(20);
  await page.getByRole('button', { name: 'Show more' }).click();
  await expect(inbox(page).getByRole('listitem')).toHaveCount(21);
  await expect(page.getByRole('button', { name: 'Show more' })).toHaveCount(0);
  await inbox(page).getByRole('button', { name: /0901234531/ }).click();
  await expect(page.getByRole('dialog').getByText('no longer there')).toBeVisible();

  const other = await (await browser.newContext()).newPage();
  await signUp(other);
  await openInbox(other);
  await expect(other.getByText('Add an Ask AI block')).toBeVisible();
});

test('ready-made questions fill the form and are asked of visitors', async ({ page, browser }) => {
  await signUp(page);
  const form = await openNewBlock(page, 'Ask AI');
  await form.getByLabel('Button text').fill('Message me');
  await form.getByLabel('Web address, email or phone number').fill('zalo.me/0900000000');
  const questions = form.getByRole('textbox', { name: 'Question for the visitor' });
  await form.getByRole('button', { name: 'Shop' }).click();
  await expect(questions).toHaveCount(3);
  await form.getByRole('button', { name: 'Creator' }).click();
  const dialog = page.getByRole('dialog', { name: 'Replace your questions?' });
  await dialog.getByRole('button', { name: 'Keep mine' }).click();
  await expect(questions).toHaveCount(3);
  await form.getByRole('button', { name: 'Freelancer' }).click();
  await dialog.getByRole('button', { name: 'Replace' }).click();
  await expect(questions.first()).toHaveValue('What do you need done?');
  await form.getByRole('button', { name: 'Save' }).click();
  const username = newUsername();
  await publishAs(page, username);
  await isReading(page);

  const visitor = await visit(browser, username);
  await visitor.getByRole('button', { name: 'Leave a request' }).click();
  await expect(log(visitor).getByText('What do you need done?')).toBeVisible();
});

test('signing in keeps the way to the inbox', async ({ page }) => {
  const email = await signUp(page);
  await page.context().clearCookies();
  await page.goto('/?section=leads');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('dialog').getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByText('Add an Ask AI block')).toBeVisible();
});

test('writing waits while a request is being sent, and typing is not interrupted', async ({ page, browser }) => {
  const username = newUsername();
  await publishWithAi(page, username);
  const visitor = await visit(browser, username);
  await visitor.getByRole('button', { name: 'Leave a request' }).click();
  await expect(log(visitor).getByText('What do you need from')).toBeVisible();
  await say(visitor, 'Photos');
  let letGo = () => {};
  const hold = async (url: string) => {
    const gate = new Promise<void>((resolve) => (letGo = resolve));
    await visitor.route(url, async (route) => {
      await gate;
      await route.continue();
    });
  };
  await hold('/api/chat');
  await question(visitor).fill('Mai, 0901 234 567');
  await question(visitor).press('Enter');
  await question(visitor).fill('change to June');
  letGo();
  await expect(summary(visitor)).toBeVisible();
  await expect(question(visitor)).toBeFocused();

  await hold('/api/chat/confirm');
  await visitor.getByRole('button', { name: 'Agree and send' }).click();
  await expect(visitor.getByRole('button', { name: 'Send', exact: true })).toBeDisabled();
  await question(visitor).press('Enter');
  letGo();
  await expect(log(visitor).getByText('Your request was sent')).toBeVisible();
  await expect(question(visitor)).toHaveValue('change to June');
});

test('a slow status change does not touch the request opened after it', async ({ page }) => {
  await signUp(page);
  const username = newUsername();
  await publishAs(page, username);
  runSql(`insert into leads (page_id, confirmation_id, answers, name, contact, emailed_at)
    select id, gen_random_uuid(), '[]', name, '0901234567', now() from pages, (values ('Anna'), ('Bella')) as people (name) where username = '${username}'`);
  await page.goto('/?section=leads');
  await inbox(page).getByRole('button', { name: /Anna/ }).click();
  let letGo = () => {};
  const gate = new Promise<void>((resolve) => (letGo = resolve));
  await page.route('**/*', async (route) => {
    if (route.request().method() === 'POST') await gate;
    await route.continue();
  });
  await page.getByRole('dialog').getByRole('button', { name: 'Contacted' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click();
  await inbox(page).getByRole('button', { name: /Bella/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  letGo();
  await expect(inbox(page).locator('button', { hasText: 'Anna' })).toContainText('Contacted');
  await expect(page.getByRole('dialog', { name: 'Bella' }).getByRole('button', { name: 'Delete for good' })).toBeVisible();
});
