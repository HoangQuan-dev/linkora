import { expect, test, type Browser, type Page } from '@playwright/test';
import { addLink, askForAccount, expectSaved, newEmail, newUsername, publishAs, runSql, signUp } from './helpers';

// One after another: the number of open reports is shared by all of them
test.describe.configure({ mode: 'default' });

const newVisitor = async (browser: Browser) => (await browser.newContext()).newPage();

async function signUpOperator(browser: Browser) {
  const operator = await newVisitor(browser);
  const email = await signUp(operator);
  await expectSaved(operator);
  runSql(`insert into operators select id from users where email = '${email}'`);
  return operator;
}

const report = (username: string) => runSql(`select report_page('${username}', 'scam', 'Asks for a deposit')`);

async function openPage(operator: Page, username: string) {
  await operator.goto('/admin');
  await operator.getByRole('searchbox').fill(`localhost:3000/u/${username}`);
  await operator.getByRole('button', { name: 'Search' }).click();
  await operator.getByRole('link', { name: new RegExp(username) }).click();
  await expect(operator.getByRole('heading', { level: 1 }).first()).toHaveText(`/u/${username}`);
}

const openAccountMenu = (page: Page) => page.locator('summary[aria-label="Account"]').click();

test('a visitor reports a page', async ({ page, browser }) => {
  const username = newUsername();
  await signUp(page);
  await publishAs(page, username);

  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(`/u/${username}`);
  await visitor.getByRole('button', { name: 'Report this page' }).click();
  const dialog = visitor.getByRole('dialog');
  await expect(dialog.getByRole('button', { name: 'Send report' })).toBeDisabled();
  await dialog.getByRole('radio', { name: 'Scam or fraud' }).check();
  await dialog.getByLabel('What is wrong?').fill('Asks for a deposit and never answers');

  await visitor.route('**/api/reports', (route) => route.fulfill({ status: 503 }));
  await dialog.getByRole('button', { name: 'Send report' }).click();
  await expect(dialog.getByRole('alert')).toContainText('not sent');
  await expect(dialog.getByLabel('What is wrong?')).toHaveValue('Asks for a deposit and never answers');

  await visitor.unroute('**/api/reports');
  await dialog.getByRole('button', { name: 'Send report' }).click();
  await expect(dialog.getByText('Thank you. We will look at this page.')).toBeVisible();
  const stored = runSql(`select r.reason, r.details from page_reports r join pages p on p.id = r.page_id where p.username = '${username}'`).toString();
  expect(stored).toContain('scam');
  expect(stored).toContain('Asks for a deposit and never answers');
});

test('reports from other sites are refused', async ({ request }) => {
  const data = { username: 'nobody-here-at-all', reason: 'scam', details: '' };
  expect((await request.post('/api/reports', { data, headers: { origin: 'https://example.com' } })).status()).toBe(403);
  const headers = { origin: 'http://localhost:3000' };
  expect((await request.post('/api/reports', { data, headers })).status()).toBe(404);
  expect((await request.post('/api/reports', { data: { ...data, reason: 'ugly' }, headers })).status()).toBe(400);
});

test('only operators find the admin page', async ({ page, request }) => {
  await signUp(page);
  await openAccountMenu(page);
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Admin' })).toHaveCount(0);
  for (const path of ['/admin', '/admin/invites', '/admin/ai', `/admin/pages/${crypto.randomUUID()}`, '/admin/pages/x', '/admin/x']) {
    expect((await request.get(path)).status(), `visitor ${path}`).toBe(404);
    expect((await page.request.get(path)).status(), `owner ${path}`).toBe(404);
  }
});

test('a reported page is hidden, corrected and opened again', async ({ page, browser }) => {
  const username = newUsername();
  await signUp(page);
  await page.getByLabel('Display name').fill('Bad shop');
  await addLink(page, 'Pay here', 'https://example.com/pay');
  await publishAs(page, username);
  report(username);

  const operator = await signUpOperator(browser);
  await openPage(operator, username);
  await expect(operator.getByText('Asks for a deposit')).toBeVisible();
  await expect(operator.getByText('https://example.com/pay').first()).toBeAttached();
  await operator.getByRole('button', { name: 'Hide page' }).click();
  await operator.getByLabel('Reason').fill('The payment link is a scam.');
  await operator.getByRole('dialog').getByRole('button', { name: 'Hide page' }).click();
  await expect(operator.getByText('The payment link is a scam.')).toBeVisible();
  await expect(operator.getByText('Asks for a deposit')).toHaveCount(0);

  const visitor = await newVisitor(browser);
  expect((await visitor.goto(`/u/${username}`))?.status()).toBe(404);
  await page.goto('/');
  await expect(page.getByRole('main').getByRole('alert')).toContainText('The payment link is a scam.');
  await page.getByLabel('Display name').fill('Good shop');
  await page.getByRole('button', { name: 'Publish' }).click();
  await expect(page.getByText('stays hidden until')).toBeVisible();
  expect((await visitor.goto(`/u/${username}`))?.status()).toBe(404);

  await operator.reload();
  await expect(operator.getByText('Good shop').first()).toBeAttached();
  await operator.getByRole('button', { name: 'Open page again' }).click();
  await operator.getByRole('dialog').getByRole('button', { name: 'Open page again' }).click();
  await expect(operator.getByRole('button', { name: 'Hide page' })).toBeVisible();
  await visitor.goto(`/u/${username}`);
  await expect(visitor.getByRole('heading', { level: 1 })).toHaveText('Good shop');
});

test('a report is dismissed', async ({ page, browser }) => {
  const username = newUsername();
  await signUp(page);
  await publishAs(page, username);
  report(username);
  const operator = await signUpOperator(browser);
  await operator.goto('/');
  await openAccountMenu(operator);
  const link = operator.getByRole('link', { name: /^Admin/ });
  const count = async () => Number((await link.textContent())?.match(/\d+/)?.[0] ?? 0);
  const before = await count();
  expect(before).toBeGreaterThan(0);
  await openPage(operator, username);
  await operator.getByRole('button', { name: 'Seen, dismiss' }).click();
  await expect(operator.getByText('Reports dismissed.')).toBeVisible();
  await operator.goto('/');
  await openAccountMenu(operator);
  expect(await count()).toBe(before - 1);
  expect((await page.goto(`/u/${username}`))?.status()).toBe(200);
});

test('an operator invites people and takes an invite back', async ({ browser }) => {
  const operator = await signUpOperator(browser);
  const [invited, removed] = [newEmail(), newEmail()];
  await operator.goto('/admin/invites');
  await operator.getByLabel('Email addresses').fill(`${invited.toUpperCase()}\nnot an address`);
  await operator.getByRole('button', { name: 'Invite', exact: true }).click();
  await expect(operator.getByRole('main').getByRole('alert')).toContainText('not an address');
  await operator.getByLabel('Email addresses').fill(`${invited.toUpperCase()}\n\n${removed}`);
  await operator.getByRole('button', { name: 'Invite', exact: true }).click();
  await expect(operator.getByText('Invited. Now send them')).toBeVisible();
  await operator.getByRole('button', { name: `Remove ${removed}` }).click();
  await expect(operator.getByText(removed)).toHaveCount(0);

  const guest = await newVisitor(browser);
  await askForAccount(guest, invited);
  await expect(guest.getByText(`Open the email sent to ${invited}`)).toBeVisible();
  const stranger = await newVisitor(browser);
  await askForAccount(stranger, removed);
  await expect(stranger.getByRole('dialog').getByRole('alert')).toContainText('You need an invitation');
  await operator.reload();
  await expect(operator.getByRole('listitem').filter({ hasText: invited })).toContainText('Has an account');
  await expect(operator.getByRole('button', { name: `Remove ${invited}` })).toHaveCount(0);
});

test('HTML in a page is plain text for the operator', async ({ page, browser }) => {
  const username = newUsername();
  await signUp(page);
  await page.getByLabel('Display name').fill('<img src=x onerror=alert(1)>');
  await publishAs(page, username);
  const operator = await signUpOperator(browser);
  const alerts: string[] = [];
  operator.on('dialog', (alert) => {
    alerts.push(alert.message());
    void alert.dismiss();
  });
  await openPage(operator, username);
  await expect(operator.getByText('<img src=x onerror=alert(1)>').first()).toBeAttached();
  await expect(operator.locator('img[src="x"]')).toHaveCount(0);
  expect(alerts).toEqual([]);
});

test('an operator sees what the AI used', async ({ browser }) => {
  const operator = await signUpOperator(browser);
  await operator.goto('/admin/ai');
  await expect(operator.getByRole('heading', { name: 'Tokens each day' })).toBeVisible();
  await expect(operator.getByText('of today’s ceiling of 2,000,000')).toBeVisible();
  await operator.getByText('Show as table').click();
  await expect(operator.getByRole('row')).toHaveCount(31);
});
