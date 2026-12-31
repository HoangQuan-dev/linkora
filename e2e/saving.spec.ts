import { expect, test, type Page } from '@playwright/test';
import { addLink, changeSession, expectSaved, expire, newUsername, PASSWORD, publishAs, signUp } from './helpers';

const name = (page: Page) => page.getByLabel('Display name');
const bio = (page: Page) => page.getByLabel('About');
const conflict = (page: Page) => page.getByRole('dialog', { name: 'This page was changed somewhere else' });

for (const [how, disturb] of [
  ['its language changes', async (tab: Page) => {
    await tab.getByLabel('Account').click();
    await tab.getByLabel('Language').selectOption('vi');
    await expect(tab.getByRole('button', { name: 'Xuất bản' })).toBeVisible();
    await tab.getByLabel('Ngôn ngữ').selectOption('en');
    await expect(tab.getByRole('button', { name: 'Publish' })).toBeVisible();
    await tab.getByLabel('Account').click();
  }],
  ['its session is renewed', async (tab: Page) => {
    await changeSession(tab.context(), expire);
    await tab.getByRole('button', { name: 'Stats' }).click();
    await expect(tab.getByText('No visits yet')).toBeVisible();
    await tab.getByRole('button', { name: 'Profile' }).click();
  }],
] as const) {
  test(`an older tab still cannot overwrite newer work after ${how}`, async ({ page, context }) => {
    await signUp(page);
    await expectSaved(page);
    const older = await context.newPage();
    await older.goto('/', { waitUntil: 'networkidle' });
    await bio(page).fill('Written in the newer tab');
    await expectSaved(page);
    await disturb(older);
    await name(older).fill('Older tab');
    await expect(conflict(older)).toBeVisible();
    await page.reload();
    await expect(bio(page)).toHaveValue('Written in the newer tab');
  });
}

test('typing continues while the session is renewed', async ({ page, context }) => {
  await signUp(page);
  await expectSaved(page);
  await changeSession(context, expire);
  await name(page).fill('');
  await name(page).pressSequentially('First part', { delay: 30 });
  await page.waitForTimeout(850);
  await name(page).pressSequentially(' and the second part', { delay: 60 });
  await expectSaved(page);
  await expect(conflict(page)).toHaveCount(0);
  await page.reload();
  await expect(name(page)).toHaveValue('First part and the second part');
});

test('a session that cannot be renewed asks for sign-in above the editor', async ({ page, context }) => {
  const email = await signUp(page);
  await expectSaved(page);
  await changeSession(context, (session) => {
    expire(session);
    session.refresh_token = 'no-longer-valid';
  });
  await name(page).fill('Typed after expiry');
  const dialog = page.getByRole('dialog', { name: 'Sign in' });
  await expect(dialog.getByText('Your session')).toBeVisible();
  for (let press = 0; press < 5; press++) await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  await dialog.getByLabel('Email').fill(email);
  await dialog.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await dialog.getByRole('button', { name: 'Sign in' }).click();
  await expectSaved(page);
  await page.reload();
  await expect(name(page)).toHaveValue('Typed after expiry');
});

test('a save whose reply is lost is not mistaken for someone else', async ({ page }) => {
  await signUp(page);
  await expectSaved(page);
  let dropped = false;
  await page.route('/', async (route) => {
    if (route.request().method() !== 'POST' || dropped) return route.fallback();
    dropped = true;
    await route.fetch();
    await route.abort();
  });
  await name(page).fill('Lost reply');
  await expect(page.getByRole('status').filter({ hasText: 'retrying' })).toBeVisible();
  await name(page).fill('Lost reply, then more');
  await expectSaved(page);
  await expect(conflict(page)).toHaveCount(0);
});

test('an older tab cannot publish work it has not seen', async ({ page, context, request }) => {
  const username = newUsername();
  await signUp(page);
  await name(page).fill('Ready');
  await publishAs(page, username);
  const other = await context.newPage();
  await other.goto('/');
  await name(other).fill('Half-finished secret');
  await expectSaved(other);
  await page.getByRole('button', { name: 'Publish' }).click();
  await expect(conflict(page)).toBeVisible();
  expect(await (await request.get(`/u/${username}`)).text()).not.toContain('Half-finished secret');
});

test('an empty name does not hold back other changes', async ({ page }) => {
  await signUp(page);
  await name(page).fill('Lan');
  await name(page).fill('');
  await addLink(page, 'Accented email', 'quân@example.com');
  await expectSaved(page);
  await page.reload();
  await expect(name(page)).toHaveValue('Lan');
  await page.getByRole('button', { name: 'Content', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Edit Accented email' }).first()).toBeVisible();
});
