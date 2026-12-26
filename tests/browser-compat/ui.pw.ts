import {expect, test} from '@playwright/test';

test('WebKit can filter through the UI without native WebMCP', async ({
    browser,
    page,
}) => {
    console.log(`WebKit ${browser.version()}`);
    await page.goto('/#/table-tools');
    expect(
        await page.evaluate(() => [
            typeof Reflect.get(document, 'modelContext'),
            typeof Reflect.get(navigator, 'modelContext'),
        ]),
    ).toEqual(['undefined', 'undefined']);

    await page.getByPlaceholder('Search by name or team').fill('Grace');
    await expect(page.getByRole('cell', {name: 'Grace Hopper'})).toBeVisible();
    await expect(page.getByRole('cell', {name: 'Ada Lovelace'})).toHaveCount(0);
});
