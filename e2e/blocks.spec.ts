import { expect, test } from '@playwright/test';
import { addLink, expectSaved, newUsername, openNewBlock, publishAs, signUp } from './helpers';

const PIXELS = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAACgAAAAeCAIAAADRv8uKAAAAQklEQVR4nO3NMQEAIBADsacmkIRLtLJSA9elMZC1z50ERdZpDBKZ/RpjxFWuMUZc5RpjxFWuMUZc5RpjxFWuMSYWP6s8ATiDpSCtAAAAAElFTkSuQmCC', 'base64');
const picture = { name: 'photo.png', mimeType: 'image/png', buffer: PIXELS };

test('a template is published and a visitor sees its blocks', async ({ page, browser }) => {
  const username = newUsername();
  await signUp(page, { startWith: 'Shop' });
  await publishAs(page, username);
  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(`/u/${username}`);
  await expect(visitor.getByRole('heading', { name: 'First product name' })).toBeVisible();
  await expect(visitor.getByText('250.000đ')).toBeVisible();
  await visitor.getByText('How do returns work?').click();
  await expect(visitor.getByText('Write your answer here.').last()).toBeVisible();
  await page.reload();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('every kind of block can be added and published', async ({ page, browser }) => {
  const username = newUsername();
  await signUp(page);
  await addLink(page, 'My link', 'example.com');

  let form = await openNewBlock(page, 'Social accounts');
  await form.getByLabel('Web address, email or phone number').fill('facebook.com/lan');
  await form.getByRole('button', { name: 'Save' }).click();

  form = await openNewBlock(page, 'Text');
  await form.getByLabel('Heading').fill('About my work');
  await form.getByRole('button', { name: 'Save' }).click();

  form = await openNewBlock(page, 'Pictures');
  await form.locator('input[type=file]').setInputFiles(picture);
  await form.getByLabel('Picture description').fill('A wedding');
  await form.getByRole('button', { name: 'Save' }).click();

  form = await openNewBlock(page, 'Service or product');
  await form.getByLabel('Service or product name').fill('Wedding package');
  await form.getByRole('button', { name: 'Save' }).click();

  form = await openNewBlock(page, 'Questions and answers');
  await form.getByLabel('Question', { exact: true }).fill('Do you travel?');
  await form.getByLabel('Answer').fill('Yes.');
  await form.getByRole('button', { name: 'Save' }).click();

  form = await openNewBlock(page, 'Custom card');
  await form.getByLabel('Heading').fill('Free first call');
  await form.getByRole('button', { name: 'Add button' }).click();
  await form.getByLabel('Button text').fill('Call me');
  await form.getByLabel('Web address, email or phone number').fill('0901234567');
  await form.getByRole('button', { name: 'Save' }).click();
  await publishAs(page, username);

  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(`/u/${username}`);
  await expect(visitor.getByRole('link', { name: 'facebook.com' })).toHaveAttribute('href', 'https://facebook.com/lan');
  await expect(visitor.getByRole('heading', { name: 'About my work' })).toBeVisible();
  const image = visitor.getByRole('img', { name: 'A wedding' });
  await expect(image).toBeVisible();
  expect(await image.evaluate((element: HTMLImageElement) => element.decode().then(() => element.naturalWidth))).toBeGreaterThan(0);
  await expect(visitor.getByText('Contact for price')).toBeVisible();
  await expect(visitor.getByRole('link', { name: 'Call me' })).toHaveAttribute('href', 'tel:0901234567');
});

test('a form shows what is missing and keeps what was typed', async ({ page }) => {
  await signUp(page);
  const form = await openNewBlock(page, 'Pictures');
  await form.locator('input[type=file]').setInputFiles({ name: 'notes.png', mimeType: 'image/png', buffer: Buffer.from('not a picture') });
  await expect(form.getByText('notes.png could not be read')).toBeVisible();
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form.getByText('Add at least one picture.')).toBeVisible();
  await form.locator('input[type=file]').setInputFiles(picture);
  await form.getByLabel('Picture description').waitFor();
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form.getByText('Fill this in.')).toBeVisible();
  await expect(form.getByLabel('Picture description')).toBeFocused();

  await form.getByLabel('Picture description').fill('Kept');
  await page.getByRole('button', { name: 'Theme' }).click();
  await page.getByRole('button', { name: 'Content', exact: true }).click();
  await expect(form.getByLabel('Picture description')).toHaveValue('Kept');
});

test('blocks are sorted by mouse, keyboard and buttons', async ({ page }) => {
  await signUp(page);
  for (const title of ['One', 'Two', 'Three']) await addLink(page, title, 'example.com');
  const handles = page.getByRole('button', { name: /^Drag to move/ });
  const order = async () => (await handles.evaluateAll((items) => items.map((item) => item.getAttribute('aria-label')))).map((label) => label?.replace('Drag to move ', ''));

  const from = (await handles.nth(0).boundingBox())!;
  const to = (await handles.nth(2).boundingBox())!;
  await page.mouse.move(from.x + 10, from.y + 20);
  await page.mouse.down();
  await page.mouse.move(from.x + 10, from.y + 60, { steps: 5 });
  await page.mouse.move(to.x + 10, to.y + 30, { steps: 10 });
  await page.mouse.up();
  await expect.poll(order).toEqual(['Two', 'Three', 'One']);

  await handles.nth(2).focus();
  await page.keyboard.press('Space');
  await page.waitForTimeout(200);
  await page.keyboard.press('ArrowUp');
  await page.waitForTimeout(300);
  await page.keyboard.press('Space');
  await expect.poll(order).toEqual(['Two', 'One', 'Three']);

  await page.getByRole('button', { name: 'Move Three up' }).click();
  await expect.poll(order).toEqual(['Two', 'Three', 'One']);
  await expectSaved(page);
  await page.reload();
  await page.getByRole('button', { name: 'Content', exact: true }).click();
  await expect.poll(order).toEqual(['Two', 'Three', 'One']);
});
