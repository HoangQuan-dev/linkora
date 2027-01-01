import { expect, test, type Page } from '@playwright/test';
import { addLink, askForAccount, expectSaved, invite, newEmail, newUsername, openEmailLink, PASSWORD, publishAs, runSql, signUp } from './helpers';

test('an owner publishes a page, a visitor opens it, and the visit is counted', async ({ page, browser }) => {
  const username = newUsername();
  await signUp(page);
  await addLink(page, 'My shop', 'example.com');
  await addLink(page, 'Private notes', 'example.org');
  await page.getByRole('button', { name: 'Hide Private notes' }).click();
  await publishAs(page, username);

  const visitor = await (await browser.newContext()).newPage();
  const viewed = visitor.waitForResponse('**/api/events');
  await visitor.goto(`/u/${username.toUpperCase()}`);
  await expect(visitor).toHaveURL(`/u/${username}`);
  await viewed;
  const main = visitor.getByRole('main');
  await expect(main.getByRole('link', { name: 'My shop' })).toHaveAttribute('href', 'https://example.com/');
  await expect(main.getByText('Private notes')).toHaveCount(0);
  await visitor.context().route('https://example.com/', (route) => route.fulfill({ body: 'shop' }));
  const clicked = visitor.waitForResponse('**/api/events');
  await main.getByRole('link', { name: 'My shop' }).click();
  await clicked;

  await page.goto(`/u/${username}`); // the owner's own visit is not counted
  await page.goto('/');
  await page.getByRole('button', { name: 'Stats' }).click();
  await expect(page.getByRole('definition')).toHaveText(['1', '1', '100']);
});

test('a draft stays private until it is published', async ({ page, browser }) => {
  const username = newUsername();
  await signUp(page);
  await page.getByLabel('Display name').fill('First title');
  await publishAs(page, username);
  await page.getByLabel('Display name').fill('Second title');
  await expectSaved(page);

  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(`/u/${username}`);
  await expect(visitor.getByRole('heading', { level: 1 })).toHaveText('First title');
});

test('an older tab cannot overwrite newer work', async ({ page, context }) => {
  await signUp(page);
  await expectSaved(page);
  const olderTab = await context.newPage();
  await olderTab.goto('/');
  await page.getByLabel('Display name').fill('From tab A');
  await expectSaved(page);
  await olderTab.getByLabel('Display name').fill('From tab B');
  await expect(olderTab.getByRole('dialog', { name: 'This page was changed somewhere else' })).toBeVisible();
  await olderTab.getByRole('button', { name: 'Load latest version' }).click();
  await expect(olderTab.getByLabel('Display name')).toHaveValue('From tab A');
});

test('a taken address is refused whatever its case', async ({ page, browser }) => {
  const username = newUsername();
  await signUp(page);
  await publishAs(page, username);

  const other = await (await browser.newContext()).newPage();
  await signUp(other);
  await other.getByRole('button', { name: 'Choose an address' }).click();
  await other.getByLabel('Name in the address').fill(username.toUpperCase());
  await other.getByRole('button', { name: 'Save address' }).click();
  await expect(other.getByText('already taken')).toBeVisible();
});

test('the chosen language survives a reload', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Language').selectOption('vi');
  await expect(page.getByRole('heading', { name: 'Một địa chỉ cho mọi thứ bạn làm' })).toBeVisible();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
  await expect(page).toHaveURL('/');
});

test('edits survive an expired session', async ({ page, context }) => {
  const email = await signUp(page);
  await context.clearCookies();
  await page.getByLabel('Display name').fill('Typed after expiry');
  const dialog = page.getByRole('dialog', { name: 'Sign in' });
  await dialog.getByLabel('Email').fill(email);
  await dialog.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await dialog.getByRole('button', { name: 'Sign in' }).click();
  await expectSaved(page);
  await page.reload();
  await expect(page.getByLabel('Display name')).toHaveValue('Typed after expiry');
});

test('a forgotten password can be replaced', async ({ page }) => {
  const email = await signUp(page);
  await page.context().clearCookies();
  await page.goto('/');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByLabel('Email').fill(email);
  await page.getByRole('button', { name: 'Forgot your password?' }).click();
  await expect(page.getByText('a password reset link is on its way')).toBeVisible();
  await openEmailLink(page, email, /reset/i);
  await page.getByLabel('New password').fill(`${PASSWORD}-2`);
  await page.getByRole('button', { name: 'Save password' }).click();
  await expect(page.getByRole('button', { name: 'Publish' })).toBeVisible();
});

test('only invited people can sign up', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Linkora is in a trial')).toBeVisible();
  await askForAccount(page, newEmail());
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('You need an invitation for this email address');
});

test('email links work on another device', async ({ page, browser }) => {
  const email = newEmail();
  invite(email);
  await askForAccount(page, email);
  await expect(page.getByText(`Open the email sent to ${email}`)).toBeVisible();
  const phone = await (await browser.newContext()).newPage();
  await openEmailLink(phone, email, /confirm/i);
  await expect(phone.getByRole('button', { name: 'Publish' })).toBeVisible();

  await page.goto('/');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByLabel('Email').fill(email);
  await page.getByRole('button', { name: 'Forgot your password?' }).click();
  await expect(page.getByText('a password reset link is on its way')).toBeVisible();
  const tablet = await (await browser.newContext()).newPage();
  await openEmailLink(tablet, email, /reset/i);
  await tablet.getByLabel('New password').fill(`${PASSWORD}-2`);
  await tablet.getByRole('button', { name: 'Save password' }).click();
  await expect(tablet.getByRole('button', { name: 'Publish' })).toBeVisible();
});

test('signing up again replaces an expired link', async ({ page }) => {
  const email = newEmail();
  invite(email);
  await askForAccount(page, email);
  await expect(page.getByText(`Open the email sent to ${email}`)).toBeVisible();
  runSql(`update auth.users set confirmation_sent_at = now() - interval '2 days' where email = '${email}'`);
  await openEmailLink(page, email, /confirm/i);
  await expect(page.getByRole('main').getByRole('alert')).toContainText('sign up again');
  await askForAccount(page, email);
  await expect(page.getByText(`Open the email sent to ${email}`)).toBeVisible();
  await openEmailLink(page, email, /confirm/i);
  await expect(page.getByRole('button', { name: 'Publish' })).toBeVisible();
});

test('a page from the old browser-only version can be imported', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    const link = { id: crypto.randomUUID(), title: 'Old link', url: 'https://example.com', isActive: true, order: 0 };
    const currentProfile = { id: crypto.randomUUID(), title: 'Old page', bio: '', avatarUrl: '', theme: {}, links: [link, { ...link, url: 'javascript:alert(1)' }] };
    localStorage.setItem('linkora-store', JSON.stringify({ state: { currentProfile } }));
  });
  await signUp(page, { startWith: null });
  await expect(page.getByText('1 link cannot be used')).toBeVisible();
  await page.getByRole('button', { name: 'Import old page' }).click();
  await expect(page.getByLabel('Display name')).toHaveValue('Old page');
});

test('a missing page answers 404', async ({ request }) => {
  expect((await request.get('/u/does-not-exist')).status()).toBe(404);
  expect((await request.get('/u/quân')).status()).toBe(404);
  expect((await request.get('/profile/not-an-id')).status()).toBe(404);
});

test('the privacy page and the terms open in both languages', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('contentinfo').getByRole('link', { name: 'Privacy' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Privacy' })).toBeVisible();
  await page.getByLabel('Language').selectOption('vi');
  await expect(page.getByRole('heading', { level: 1, name: 'Quyền riêng tư' })).toBeVisible();
  await page.goto('/terms');
  await expect(page.getByRole('heading', { level: 1, name: 'Điều khoản' })).toBeVisible();
  await expect(page.getByRole('main').getByRole('link', { name: /@/ })).toHaveAttribute('href', /^mailto:/);
});

const leadsTo = (area: ReturnType<Page['locator']>, name: string, path: string) => expect(area.getByRole('link', { name })).toHaveAttribute('href', path);

test('signing up names the terms and the privacy page', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Create page' }).click();
  await leadsTo(page.getByRole('dialog'), 'Terms', '/terms');
  await leadsTo(page.getByRole('dialog'), 'Privacy', '/privacy');
});

test('pages cannot be shown inside another site', async ({ request }) => {
  for (const path of ['/', '/u/nobody-here', '/admin']) {
    const headers = (await request.get(path)).headers();
    expect(headers['x-frame-options']).toBe('DENY');
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
  }
});
