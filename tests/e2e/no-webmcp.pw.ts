import {expect, test} from '@playwright/test';

test.use({launchOptions: {args: ['--disable-features=WebMCP']}});

test('the application and manual tools still work', async ({page}) => {
  await page.goto('/#/table-tools');
  expect(
    await page.evaluate(() => [
      typeof Reflect.get(document, 'modelContext'),
      typeof Reflect.get(navigator, 'modelContext'),
    ]),
  ).toEqual(['undefined', 'undefined']);

  const input = page.getByPlaceholder('Search by name or team');
  await input.fill('Grace');
  await expect(page.getByRole('cell', {name: 'Grace Hopper'})).toBeVisible();
  await expect(page.getByRole('cell', {name: 'Ada Lovelace'})).toHaveCount(0);

  await page.locator('#filter-tool').fill('Ada');
  await page.getByRole('button', {name: 'Run filter tool'}).click();
  await expect(input).toHaveValue('Ada');
  await expect(page.getByRole('cell', {name: 'Ada Lovelace'})).toBeVisible();
  await expect(page.locator('.demo-result')).toContainText('Filter updated');
});

test('manual route tools work and reset without browser WebMCP', async ({page}) => {
  await page.goto('/#/multi-select');
  const selected = page.getByTestId('selected-team-ids');

  await expect(selected).toContainText('None');
  await page.getByRole('button', {name: 'Run multi-selection tool'}).click();
  await expect(selected).toContainText('team-platform, team-design');

  await page.goto('/#/table-tools');
  await expect(page.getByPlaceholder('Search by name or team')).toBeVisible();
  await page.goto('/#/multi-select');
  await expect(selected).toContainText('None');
});
