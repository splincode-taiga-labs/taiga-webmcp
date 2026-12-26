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

    await expect(page.getByRole('status', {name: 'Browser WebMCP'})).toHaveText(
        'Browser tools unavailable. You can still use this demo manually.',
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

test('native Signal Forms can validate and submit manually without browser tools', async ({
    page,
}) => {
    await page.goto('/#/signal-forms');
    await expect(page.getByRole('status', {name: 'Browser WebMCP'})).toContainText(
        'Browser tools unavailable.',
    );
    const save = page.getByRole('button', {name: 'Save draft'});
    await save.click();
    await expect(page.getByText('Full name is required.')).toBeVisible();
    await expect(page.getByText('No draft submitted yet.')).toBeVisible();

    await page.getByLabel('Full name').fill('Ada Lovelace');
    await page.getByLabel('Email').fill('ada@example.com');
    await page.getByLabel('Team').click();
    await page.getByText('Platform', {exact: true}).click();
    await save.click();

    const result = page.locator('.demo-result');
    await expect(result).toContainText('Ada Lovelace');
    await expect(result).toContainText('ada@example.com');
    await expect(result).toContainText('Platform');
});
