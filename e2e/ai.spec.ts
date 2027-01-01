import { expect, test, type Page } from '@playwright/test';
import { newUsername, openNewBlock, publishAs, signUp } from './helpers';

// These run with AI_FAKE_MODELS=true: they check the screens and the rules around the AI, not its answers

/** A one-page PDF; without text it looks like a scan. */
function pdf(text: string) {
  const stream = `BT /F1 12 Tf 50 700 Td (${text}) Tj ET`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let file = '%PDF-1.4\n';
  const offsets = objects.map((body, index) => {
    const offset = file.length;
    file += `${index + 1} 0 obj\n${body}\nendobj\n`;
    return `${String(offset).padStart(10, '0')} 00000 n \n`;
  });
  return Buffer.from(`${file}xref\n0 6\n0000000000 65535 f \n${offsets.join('')}trailer\n<< /Root 1 0 R /Size 6 >>\nstartxref\n${file.length}\n%%EOF`);
}

const isReading = (page: Page) => expect(page.getByText('is answering visitors')).toBeVisible({ timeout: 20_000 });
const question = (page: Page) => page.getByLabel('Your question');

async function publishWithAi(page: Page, username: string) {
  await signUp(page);
  let form = await openNewBlock(page, 'Service or product');
  await form.getByLabel('Service or product name').fill('Wedding package');
  await form.getByLabel('Price').fill('5.000.000đ');
  await form.getByRole('button', { name: 'Save' }).click();
  form = await openNewBlock(page, 'Ask AI');
  await form.getByRole('button', { name: 'Add question' }).click();
  await form.getByLabel('Question', { exact: true }).fill('How much is the wedding package?');
  await form.getByLabel('Button text').fill('Message me');
  await form.getByLabel('Web address, email or phone number').fill('zalo.me/0900000000');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Publish the page so the AI can start answering')).toBeVisible();
  await publishAs(page, username);
  await isReading(page);
}

test('a visitor asks, gets an answer with its source, and finds it again', async ({ page, browser }) => {
  const username = newUsername();
  await publishWithAi(page, username);
  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(`/u/${username}`);
  await expect(visitor.getByText('You are talking to AI')).toBeVisible();
  await visitor.getByRole('button', { name: 'How much is the wedding package?' }).click();
  const log = visitor.getByRole('log');
  await expect(log.getByText('5.000.000đ')).toBeVisible();
  await log.getByRole('button', { name: 'Source: Wedding package' }).click();
  await expect(visitor.getByRole('heading', { name: 'Wedding package' })).toBeInViewport();

  await question(visitor).fill('Do you teach cooking?');
  await question(visitor).press('Enter');
  await expect(log.getByText("I'm not sure")).toBeVisible();
  await expect(visitor.getByRole('link', { name: 'Message me' })).toHaveAttribute('href', 'https://zalo.me/0900000000');
  await visitor.reload();
  await expect(log.getByText("I'm not sure")).toBeVisible();

  await page.getByRole('button', { name: 'Stats' }).click();
  await expect(page.getByText('AI chats').locator('..').getByText('1')).toBeVisible();
});

test('a lost connection keeps the question', async ({ page, browser }) => {
  const username = newUsername();
  await publishWithAi(page, username);
  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(`/u/${username}`);
  await visitor.route('/api/chat', (route) => route.abort());
  await question(visitor).fill('How much?');
  await visitor.getByRole('button', { name: 'Send' }).click();
  await expect(visitor.getByText('Your question is still in the box')).toBeVisible();
  await expect(question(visitor)).toHaveValue('How much?');
});

test('without the AI service the block shows the contact buttons', async ({ page, browser }) => {
  const username = newUsername();
  await publishWithAi(page, username);
  const visitor = await (await browser.newContext()).newPage();
  await visitor.route('/api/chat?*', (route) => route.fulfill({ json: { available: false, messages: [] } }));
  await visitor.goto(`/u/${username}`);
  await expect(visitor.getByText('The AI cannot answer right now')).toBeVisible();
  await expect(question(visitor)).toHaveCount(0);
  await expect(visitor.getByRole('link', { name: 'Message me' })).toBeVisible();
});

test('the AI reads a PDF, and says which file it cannot read', async ({ page, browser }) => {
  const username = newUsername();
  await publishWithAi(page, username);
  const input = page.locator('input[type=file][accept="application/pdf"]');
  await input.setInputFiles({ name: 'terms.pdf', mimeType: 'application/pdf', buffer: pdf('Album printing takes 14 days') });
  await expect(page.getByText('Read by the AI')).toBeVisible({ timeout: 20_000 });
  await input.setInputFiles({ name: 'scan.pdf', mimeType: 'application/pdf', buffer: pdf('') });
  await expect(page.getByRole('listitem').filter({ hasText: 'scan.pdf' }).getByText('only has scanned pictures')).toBeVisible({ timeout: 20_000 });
  await input.setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('x') });
  await expect(page.getByText('notes.txt is not a PDF')).toBeVisible();
  await isReading(page);

  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(`/u/${username}`);
  await question(visitor).fill('How long does album printing take?');
  await question(visitor).press('Enter');
  await expect(visitor.getByText('Source: terms.pdf, page 1')).toBeVisible();

  await page.getByRole('button', { name: 'Remove terms.pdf' }).click();
  await expect(page.getByText('terms.pdf')).toHaveCount(0);
});

test('a page has one AI block', async ({ page }) => {
  await publishWithAi(page, newUsername());
  await page.getByRole('button', { name: 'Add content' }).click();
  await expect(page.getByRole('dialog').getByRole('button', { name: /^Ask AI/ })).toBeDisabled();
});

test('the owner sees a file become ready when the AI service starts late', async ({ page }) => {
  await publishWithAi(page, newUsername());
  // The first looks still find the state from before
  let looks = 0;
  await page.route('/', async (route) => {
    const request = route.request();
    if (request.method() !== 'POST' || looks > 2) return route.fallback();
    const response = await route.fetch();
    const body = await response.text();
    if (!body.includes('"files":[{')) return route.fulfill({ response });
    looks++;
    return route.fulfill({ response, body: body.replace('"status":"ready"', '"status":"waiting"') });
  });
  await page
    .locator('input[type=file][accept="application/pdf"]')
    .setInputFiles({ name: 'terms.pdf', mimeType: 'application/pdf', buffer: pdf('Album printing takes 14 days') });
  await expect(page.getByText('Waiting to be read')).toBeVisible();
  await expect(page.getByText('Read by the AI')).toBeVisible({ timeout: 20_000 });
});
