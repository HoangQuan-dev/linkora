import { expect, type Page } from '@playwright/test';

const MAILPIT = 'http://127.0.0.1:54324/api/v1';
export const PASSWORD = 'local-test-password';

const unique = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
export const newEmail = () => `e2e-${unique()}@example.com`;
export const newUsername = () => `e2e-${unique()}`;

/** Follows the newest link sent to this address. */
export async function openEmailLink(page: Page, email: string, subject: RegExp) {
  let id = '';
  await expect(async () => {
    const response = await page.request.get(`${MAILPIT}/search`, { params: { query: `to:${email}` } });
    const { messages } = await response.json();
    const message = messages.find((item: { Subject: string }) => subject.test(item.Subject));
    expect(message).toBeTruthy();
    id = message.ID;
  }).toPass({ timeout: 10_000 });
  const { HTML } = await (await page.request.get(`${MAILPIT}/message/${id}`)).json();
  await page.goto(HTML.match(/href="([^"]+)"/)[1].replaceAll('&amp;', '&'));
}

export async function signUp(page: Page, email = newEmail()) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Create page' }).click();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  await expect(page.getByText(`Open the email sent to ${email}`)).toBeVisible();
  await openEmailLink(page, email, /confirm/i);
  await expect(page.getByRole('button', { name: 'Publish' })).toBeVisible();
  return email;
}

export async function addLink(page: Page, title: string, url: string) {
  await page.getByRole('button', { name: 'Links', exact: true }).click();
  await page.getByRole('button', { name: 'Add link' }).click();
  await page.getByLabel('Link name').fill(title);
  await page.getByLabel('Web address, email or phone number').fill(url);
  await page.getByRole('button', { name: 'Save link' }).click();
}

export const expectSaved = (page: Page) => expect(page.getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible();

export async function publishAs(page: Page, username: string) {
  await page.getByRole('button', { name: 'Publish' }).click();
  await page.getByLabel('Name in the address').fill(username);
  await page.getByRole('button', { name: 'Save and publish' }).click();
  await expect(page.getByText('Anyone can open your page')).toBeVisible();
}
