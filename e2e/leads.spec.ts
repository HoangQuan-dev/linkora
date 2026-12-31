import { expect, test, type Browser, type Page } from '@playwright/test';
import { newUsername, publishWithAi, question } from './helpers';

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
  await say(visitor, 'I want to book the wedding package');
  await say(visitor, 'Wedding photos in May');
  await say(visitor, 'How much is the wedding package?');
  await expect(log(visitor).getByText('5.000.000đ')).toBeVisible();
  await say(visitor, 'Mai, 0901 234 567');
  await expect(summary(visitor)).toBeFocused();
  await expect(summary(visitor)).toContainText('Wedding photos in May');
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
