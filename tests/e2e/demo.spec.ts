import { expect, test, type Page } from '@playwright/test';

// A page that logs an error or throws has a bug, even if it looks right.
let problems: string[];
test.beforeEach(async ({ page }) => {
  problems = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  await page.goto('/demo/lakeside');
  await expect(page.getByRole('heading', { name: 'What did you lose?' })).toBeVisible();
});
test.afterEach(() => expect(problems).toEqual([]));

const isPhone = (page: Page) => page.viewportSize()!.width < 768;
const as = async (page: Page, who: 'Student' | 'Front desk' | 'Campus admin') => {
  if (isPhone(page)) await page.getByLabel('See the demo as').selectOption({ label: who });
  else await page.getByRole('button', { name: who, exact: true }).click();
};
/** A phone shows the boxes to tick only when asked. */
const startSelecting = async (page: Page) => {
  if (isPhone(page)) await page.getByRole('button', { name: 'Select', exact: true }).click();
};
const tab = (page: Page, name: RegExp) => page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name }).click();
const search = async (page: Page, text: string) => {
  await page.getByRole('textbox', { name: /Describe the item/ }).fill(text);
  await page.getByRole('button', { name: 'Search', exact: true }).click();
};

test('a claim travels from student to desk and back', async ({ page }) => {
  await search(page, 'black headset');
  await page.getByRole('link', { name: /Black over-ear headphones/ }).click();
  await page.getByLabel(/something only the owner would know/).fill('There is a crack on the left cup');
  await page.getByRole('button', { name: 'Claim it' }).click();
  await expect(page.getByText('The desk is checking your claim')).toBeVisible();

  await as(page, 'Front desk');
  await tab(page, /Requests/);
  const claim = page.getByRole('article').filter({ hasText: 'crack on the left cup' });
  await claim.getByRole('button', { name: 'Approve' }).click();
  await claim.getByRole('button', { name: /hand over/ }).click();
  await expect(claim).toBeHidden();

  await as(page, 'Student');
  await tab(page, /My items/);
  await expect(page.getByText('Picked up', { exact: true })).toBeVisible();
});

test('a student who watches for something sees it once it is logged', async ({ page }) => {
  await search(page, 'purple kazoo');
  await page.getByRole('button', { name: 'Watch for it' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('What did you lose?')).toHaveValue('purple kazoo');
  await dialog.getByRole('button', { name: 'Start watching' }).click();
  await expect(page.getByText('No match so far')).toBeVisible();

  await as(page, 'Front desk');
  await page.getByRole('link', { name: 'Log item' }).filter({ visible: true }).click();
  await page.getByLabel('Description').fill('Purple kazoo');
  await page.getByLabel('Kind of item').selectOption('Other / Unclassified');
  await page.getByLabel('Where it was found').fill('Lobby');
  await page.getByRole('button', { name: 'Log item' }).click();
  await expect(page.getByText('1 student described something like this')).toBeVisible();

  await as(page, 'Student');
  await tab(page, /My items/);
  await expect(page.getByRole('link', { name: 'Purple kazoo' })).toBeVisible();
});

test('a hand-over can be undone, and both are in the history', async ({ page }) => {
  await as(page, 'Front desk');
  await page.getByRole('button', { name: 'Tortoiseshell sunglasses' }).click();
  const drawer = page.getByRole('dialog');
  await drawer.getByRole('button', { name: 'Hand over' }).click();
  await drawer.getByLabel('Full name').fill('Jo Kim');
  await drawer.getByRole('button', { name: 'Confirm hand over' }).click();
  await expect(drawer.getByText('Picked up by Jo Kim')).toBeVisible();
  await drawer.getByRole('button', { name: 'Put back on the shelf' }).click();
  await expect(drawer.getByRole('listitem').filter({ hasText: 'Put back on the shelf' })).toBeVisible();
  await expect(drawer.getByRole('listitem').filter({ hasText: 'Handed over' })).toBeVisible();
});

test('staff edit, move and delete items', async ({ page }) => {
  await as(page, 'Campus admin');
  await page.getByRole('button', { name: 'Yellow umbrella' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Edit', exact: true }).click();
  await dialog.getByLabel('Description').fill('Red golf umbrella');
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expect(dialog.getByRole('heading', { name: 'Red golf umbrella' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Close' }).click();

  await startSelecting(page);
  await page.getByRole('checkbox', { name: 'Select Red golf umbrella' }).check();
  await page.getByRole('button', { name: 'Move', exact: true }).click();
  await dialog.getByLabel('Send to').selectOption('Rec Center');
  await dialog.getByRole('button', { name: 'Move' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Red golf umbrella' })).toContainText('Rec Center');

  await page.getByRole('checkbox', { name: 'Select Red golf umbrella' }).check();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await dialog.getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByRole('button', { name: 'Red golf umbrella' })).toBeHidden();
});

test('a found item goes from photo to shelf', async ({ page }) => {
  await tab(page, /I found something/);
  const pixel = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  await page.getByLabel('Take or choose a photo').setInputFiles({ name: 'hat.png', mimeType: 'image/png', buffer: Buffer.from(pixel, 'base64') });
  await expect(page.getByAltText('Your photo')).toBeVisible();
  await page.getByLabel('What is it?').fill('Blue bucket hat');
  await page.getByLabel('Which desk are you taking it to?').selectOption('Main Library');
  await page.getByLabel(/Where was it/).fill('Under a bench');
  await page.getByRole('button', { name: 'Send photo' }).click();
  await expect(page.getByRole('heading', { name: /^Now hand it in at/ })).toBeVisible();

  await as(page, 'Front desk');
  await tab(page, /Requests/);
  await page.getByRole('button', { name: /Coming to the desk/ }).click();
  const report = page.getByRole('article').filter({ has: page.locator('input[value="Under a bench"]') });
  // The finder's words are filled in, and the kind follows from them.
  await expect(report.getByLabel('Description')).toHaveValue('Blue bucket hat');
  await expect(report.getByLabel('Kind of item')).toHaveValue('Clothing');
  await report.getByRole('button', { name: 'It arrived, log it' }).click();
  // The new item opens, so its number can go on the tag.
  await expect(page.getByRole('dialog', { name: 'Item' })).toBeVisible();
  await page.goBack();
  await tab(page, /Items/);
  await expect(page.getByRole('button', { name: 'Blue bucket hat' })).toBeVisible();
});

test('students cannot open staff pages, and searches can be shared', async ({ page }) => {
  await search(page, 'umbrella');
  await expect(page).toHaveURL(/q=umbrella/);
  await page.goto('/demo/lakeside?q=umbrella');
  await expect(page.getByRole('heading', { name: 'Closest match' })).toBeVisible();
  await page.goto('/demo/admin/lakeside');
  await expect(page).toHaveURL(/\/demo\/lakeside$/);
});

test('export gives a spreadsheet of the items', async ({ page }) => {
  await as(page, 'Campus admin');
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download list' }).click()]);
  expect(file.suggestedFilename()).toMatch(/^foundfolio-lakeside-.*\.csv$/);
});

test('no page is wider than the screen', async ({ page }) => {
  const check = async (name: string) => {
    await page.waitForTimeout(250);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), name).toBeLessThanOrEqual(0);
  };
  for (const name of [/My items/, /I found something/, /Search/]) { await tab(page, name); await check(String(name)); }
  await as(page, 'Campus admin');
  for (const name of [/Requests/, /Insights/, /Items/, /Settings/]) { await tab(page, name); await check(String(name)); }
  for (const name of ['Buildings', 'Staff', 'Flyer']) { await page.getByRole('button', { name, exact: true }).click(); await check(name); }
  await page.goto('/demo/about');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await check('about');
});

for (const [choice, heading] of [['I lost something', 'What did you lose?'], ['I found something', 'I found something'], ['I run the lost and found', 'Items']]) {
  test(`the front page leads to the right place: ${choice}`, async ({ page }) => {
    await page.goto('/demo');
    // Another choice first, since the moving picture changes with it and must never cover the buttons.
    await page.getByRole('button', { name: /I run the lost/ }).focus();
    await page.getByRole('button', { name: choice }).click();
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
  });
}

test('going back returns to the same place in the list', async ({ page }) => {
  await page.getByRole('button', { name: 'Show more' }).click();
  const item = page.getByRole('link', { name: /Watch with a black face/ });
  await item.scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => window.scrollY);
  expect(before).toBeGreaterThan(300);
  await item.click();
  await expect(page.getByRole('heading', { name: 'Is this yours?' })).toBeVisible();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await page.goBack();
  await expect.poll(() => page.evaluate((y) => Math.abs(window.scrollY - y), before)).toBeLessThan(5);
});

test('the page behind a panel stays still', async ({ page }, info) => {
  test.skip(info.project.name === 'phone', 'a phone has no wheel');
  await as(page, 'Front desk');
  await page.getByRole('button', { name: 'Black over-ear headphones' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  for (const x of [200, 1100]) {
    await page.mouse.move(x, 400);
    for (let i = 0; i < 12; i++) await page.mouse.wheel(0, 300);
  }
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

test('the front page fits on one screen', async ({ page }) => {
  await page.goto('/demo');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)).toBeLessThanOrEqual(0);
});

test('the numbers lead to the items behind them', async ({ page }) => {
  await as(page, 'Campus admin');
  await tab(page, /Insights/);
  await page.getByRole('link', { name: /^Main Library/ }).click();
  await expect(page.getByLabel('Building')).toHaveValue('Main Library');
  const shown = page.getByLabel('Which items');
  if (isPhone(page)) await expect(shown).toContainText('On the shelf (9)');
  else await expect(page.getByRole('button', { name: /On the shelf/ })).toContainText('9');
  await page.goBack();
  await page.getByRole('link', { name: /^\d+ past 60 days$/ }).click();
  if (isPhone(page)) await expect(shown).toHaveValue('past_hold');
  else await expect(page.getByRole('button', { name: /Past 60 days/ })).toHaveAttribute('aria-pressed', 'true');
  await startSelecting(page);
  await expect(page.getByRole('checkbox', { name: /^Select (?!all)/ })).toHaveCount(2);
});

test('the shelf can be a list, and stays one', async ({ page }, info) => {
  test.skip(info.project.name === 'phone', 'a phone always shows the list');
  await as(page, 'Front desk');
  await page.getByRole('button', { name: 'List', exact: true }).click();
  await tab(page, /Requests/);
  await tab(page, /Items/);
  await expect(page.getByRole('button', { name: 'List', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Black over-ear headphones' })).toBeVisible();
});

test('each side of the app has its own color, and leaving it takes the color away', async ({ page }) => {
  const side = () => page.evaluate(() => document.documentElement.dataset.side ?? 'front door');
  expect(await side()).toBe('student');
  await as(page, 'Front desk');
  await expect.poll(side).toBe('staff');
  await page.getByRole('link', { name: /^Demo/ }).click();
  await expect.poll(side).toBe('front door');
});

test('on a phone, the filters wait behind one button', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone', 'a desktop shows them beside the search');
  await expect(page.getByLabel('Desk that has it')).toBeHidden();
  await page.getByRole('button', { name: 'Filter' }).click();
  await page.getByLabel('Desk that has it').selectOption('Rec Center');
  await page.getByRole('button', { name: 'Rec Center' }).click();
  await expect(page.getByLabel('Desk that has it')).toBeHidden();
  await expect(page.getByRole('main').getByRole('link').first()).toContainText('Rec Center');
});

test('a photo of something valuable stays at the desk', async ({ page }) => {
  await search(page, 'brown leather wallet');
  await page.getByRole('link', { name: /Brown leather wallet/ }).click();
  await expect(page.getByText('The desk keeps the photo back')).toBeVisible();
  await expect(page.getByRole('main').getByRole('img', { name: 'Brown leather wallet' }).and(page.locator('img'))).toHaveCount(0);
});
