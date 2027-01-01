import { execFileSync } from 'node:child_process';
import { expect, type BrowserContext, type Page } from '@playwright/test';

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

export async function askForAccount(page: Page, email: string) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Create page' }).click();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
}

export const invite = (email: string) => runSql(`insert into invites (email) values ('${email}') on conflict do nothing`);

export async function signUp(page: Page, { email = newEmail(), startWith = 'Start with a blank page' as string | null } = {}) {
  invite(email);
  await askForAccount(page, email);
  await expect(page.getByText(`Open the email sent to ${email}`)).toBeVisible();
  await openEmailLink(page, email, /confirm/i);
  await expect(page.getByRole('button', { name: 'Publish' })).toBeVisible();
  if (startWith) await page.getByRole('dialog').getByRole('button', { name: startWith }).click();
  return email;
}

export async function addLink(page: Page, title: string, url: string) {
  const form = await openNewBlock(page, 'Link');
  await form.getByLabel('Link name').fill(title);
  await form.getByLabel('Web address, email or phone number').fill(url);
  await form.getByRole('button', { name: 'Save' }).click();
}

export async function openNewBlock(page: Page, type: string) {
  await page.getByRole('button', { name: 'Content', exact: true }).click();
  await page.getByRole('button', { name: 'Add content' }).click();
  await page.getByRole('dialog').getByRole('button', { name: new RegExp(`^${type}`) }).click();
  return page.getByRole('form', { name: type });
}

type Session = { expires_at: number; refresh_token: string };

/** Rewrites the sign-in cookie, for example to let it expire. */
export async function changeSession(context: BrowserContext, change: (session: Session) => void) {
  const parts = (await context.cookies()).filter(({ name }) => /auth-token(\.\d+)?$/.test(name)).sort((a, b) => a.name.localeCompare(b.name));
  const session = JSON.parse(Buffer.from(parts.map(({ value }) => value).join('').replace('base64-', ''), 'base64url').toString());
  change(session);
  const value = `base64-${Buffer.from(JSON.stringify(session)).toString('base64url')}`;
  const size = Math.ceil(value.length / parts.length);
  await context.addCookies(parts.map((cookie, index) => ({ ...cookie, value: value.slice(index * size, (index + 1) * size) })));
}

export const expire = (session: Session) => {
  session.expires_at = 1;
};

export const expectSaved = (page: Page) => expect(page.getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible();

export async function publishAs(page: Page, username: string) {
  await page.getByRole('button', { name: 'Publish' }).click();
  await page.getByLabel('Name in the address').fill(username);
  await page.getByRole('button', { name: 'Save and publish' }).click();
  await expect(page.getByText('Anyone can open your page')).toBeVisible();
}

export const isReading = (page: Page) => expect(page.getByText('is answering visitors')).toBeVisible({ timeout: 20_000 });
export const question = (page: Page) => page.getByLabel('Your question');

/** A page with one service and an Ask AI block, which asks `leadQuestions` of visitors who want to buy. */
export async function publishWithAi(page: Page, username: string, leadQuestions: string[] = []) {
  const email = await signUp(page);
  let form = await openNewBlock(page, 'Service or product');
  await form.getByLabel('Service or product name').fill('Wedding package');
  await form.getByLabel('Price').fill('5.000.000đ');
  await form.getByRole('button', { name: 'Save' }).click();
  form = await openNewBlock(page, 'Ask AI');
  await form.getByRole('button', { name: 'Add question', exact: true }).click();
  await form.getByLabel('Question', { exact: true }).fill('How much is the wedding package?');
  await form.getByLabel('Button text').fill('Message me');
  await form.getByLabel('Web address, email or phone number').fill('zalo.me/0900000000');
  for (const [index, text] of leadQuestions.entries()) {
    await form.getByRole('button', { name: 'Add question for the visitor' }).click();
    await form.getByRole('textbox', { name: 'Question for the visitor' }).nth(index).fill(text);
  }
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Publish the page so the AI can start answering')).toBeVisible();
  await publishAs(page, username);
  await isReading(page);
  return email;
}

/** Changes the local database directly, for what no screen can do. */
export const runSql = (sql: string) => execFileSync('docker', ['exec', '-i', 'supabase_db_linkora', 'psql', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1'], { input: sql });
