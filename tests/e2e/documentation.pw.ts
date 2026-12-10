import {expect, test, type Locator} from '@playwright/test';

async function openSidebarExample(navigation: Locator, name: string): Promise<void> {
  const section = navigation.getByRole('button', {name: 'Examples', exact: true});
  // tuiLink may insert invisible word-joiners into accessible names.
  const link = navigation.getByRole('link', {name: new RegExp(name)});

  await expect(section).toBeVisible();

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await expect(link).toBeVisible({timeout: 1000});
      break;
    } catch {
      await section.click();
    }
  }

  await expect(link).toBeVisible();
  await link.click();
}

test('API and Setup tabs support clicks, deep links and browser history', async ({page}) => {
  await page.goto('/#/webmcp');

  await expect(page.getByRole('heading', {level: 1})).toContainText('WebMCP');

  await page.getByRole('link', {name: 'API', exact: true}).click();
  await expect(page).toHaveURL(/\/#\/webmcp\/API$/);
  await expect(page.getByRole('heading', {name: 'Tool helpers'})).toBeVisible();

  await page.getByRole('link', {name: 'Setup', exact: true}).click();
  await expect(page).toHaveURL(/\/#\/webmcp\/Setup$/);
  await expect(page.getByRole('heading', {name: 'Browser and security'})).toBeVisible();

  await page.goBack();
  await expect(page).toHaveURL(/\/#\/webmcp\/API$/);
  await expect(page.getByRole('heading', {name: 'Tool helpers'})).toBeVisible();

  await page.goForward();
  await expect(page.getByRole('heading', {name: 'Browser and security'})).toBeVisible();

  await page.reload();
  await expect(page.getByRole('heading', {name: 'Browser and security'})).toBeVisible();

  await page.getByRole('link', {name: 'Examples', exact: true}).click();
  await expect(page).toHaveURL(/\/#\/webmcp$/);
  await expect(
    page.getByRole('heading', {name: 'Employees · Search, sorting, pagination and selection'}),
  ).toBeVisible();
});

test('sidebar examples open their own pages', async ({page}) => {
  await page.goto('/#/webmcp');

  const navigation = page.locator('tui-doc-navigation.tui-doc-navigation');
  await openSidebarExample(navigation, 'Table tools');
  await expect(page).toHaveURL(/\/#\/table-tools$/);
  await expect(page.getByRole('heading', {name: 'Interactive employee table'})).toBeVisible();

  await openSidebarExample(navigation, 'MultiSelect');
  await expect(page).toHaveURL(/\/#\/multi-select$/);
  await expect(page.getByRole('heading', {name: 'Teams · Multiple selection'})).toBeVisible();

  await openSidebarExample(navigation, 'Signal Forms');
  await expect(page).toHaveURL(/\/#\/signal-forms$/);
  await expect(page.getByRole('heading', {name: 'Validated employee draft'})).toBeVisible();

  await page.reload();
  await expect(page.getByRole('heading', {name: 'Validated employee draft'})).toBeVisible();
});

test('the built demo serves its logo and Taiga UI icons', async ({page, request}) => {
  await page.goto('/#/webmcp');

  const logo = page.locator('header .t-logo img');
  await expect(logo).toBeVisible();
  await expect
    .poll(() => logo.evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBeGreaterThan(0);

  for (const path of [
    '/assets/taiga-ui/icons/search.svg',
    '/assets/taiga-ui/icons/chevron-down.svg',
  ]) {
    const response = await request.get(path);
    expect(response.ok(), path).toBe(true);
    expect(await response.text()).toContain('<svg');
  }
});

test('long JSON output stays inside its table tool panel', async ({page}) => {
  await page.goto('/#/table-tools');

  await page.getByRole('button', {name: 'Read current table state'}).click();
  const result = page.locator('.demo-result');
  await expect(result).toContainText('employees');

  const panel = result.locator('xpath=ancestor::section[contains(@class, "demo-panel")]');
  const resultRect = await result.boundingBox();
  const panelRect = await panel.boundingBox();
  expect(resultRect).not.toBeNull();
  expect(panelRect).not.toBeNull();

  if (resultRect && panelRect) {
    expect(resultRect.x + resultRect.width).toBeLessThanOrEqual(panelRect.x + panelRect.width + 1);
  }
});

test('examples use a single column at mobile width', async ({page}) => {
  await page.setViewportSize({width: 390, height: 844});
  await page.goto('/#/table-tools');

  const panels = page.locator('.demo-layout > .demo-panel');
  await expect(panels).toHaveCount(2);
  const first = await panels.nth(0).boundingBox();
  const second = await panels.nth(1).boundingBox();
  expect(first).not.toBeNull();
  expect(second).not.toBeNull();

  if (first && second) {
    expect(second.y).toBeGreaterThanOrEqual(first.y + first.height);
  }
});

test.describe('without native WebMCP', () => {
  test.use({launchOptions: {args: ['--disable-features=WebMCP']}});

  test('the application and manual tools still work', async ({page}) => {
    await page.goto('/#/table-tools');
    expect(await page.evaluate(() => typeof Reflect.get(navigator, 'modelContext'))).toBe(
      'undefined',
    );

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
});
