import {expect, test} from '@playwright/test';

test('Firefox discovers and invokes the table filter through native WebMCP', async ({
    browser,
    page,
}) => {
    console.log(`Firefox ${browser.version()}`);
    await page.goto('/#/table-tools');
    const input = page.getByPlaceholder('Search by name or team');

    await expect
        .poll(async () => (await page.webmcp.tools()).map(({name}) => name))
        .toContain('filterDemoEmployees');
    const result: unknown = await page.webmcp.callTool('filterDemoEmployees', {
        query: 'Grace',
    });
    expect(result).toMatchObject({content: [{type: 'text', text: 'Filter updated'}]});
    await expect(input).toHaveValue('Grace');
    await expect(page.getByRole('cell', {name: 'Grace Hopper'})).toBeVisible();
    await expect(page.getByRole('cell', {name: 'Ada Lovelace'})).toHaveCount(0);
});
