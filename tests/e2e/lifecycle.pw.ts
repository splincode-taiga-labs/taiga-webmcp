import {expect, test} from '@playwright/test';

const TABLE_TOOLS = [
    'filterDemoEmployees',
    'selectDemoEmployee',
    'sortDemoEmployees',
    'paginateDemoEmployees',
    'readDemoEmployees',
];

const TEAM_TOOLS = ['selectDemoTeams', 'readDemoTeamOptions'];

test('route tools remount without resetting application tools', async ({page}) => {
    await page.goto('/#/table-tools');
    const timeOrigin = await page.evaluate(() => performance.timeOrigin);
    const names = async () => (await page.webmcp.tools()).map(({name}) => name).sort();

    await expect.poll(names).toEqual([...TABLE_TOOLS].sort());
    await page.webmcp.callTool('filterDemoEmployees', {query: 'Grace'});
    await expect(page.getByPlaceholder('Search by name or team')).toHaveValue('Grace');

    for (let visit = 0; visit < 2; visit++) {
        await page.goto('/#/multi-select');
        await expect.poll(names).toEqual([...TABLE_TOOLS, ...TEAM_TOOLS].sort());

        const selected = page.getByTestId('selected-team-ids');
        await expect(selected).toContainText('None');

        const response: unknown = await page.webmcp.callTool('readDemoTeamOptions', {});
        expect(JSON.stringify(response)).toContain(String.raw`\"selectedIds\":[]`);

        const result: unknown = await page.webmcp.callTool('selectDemoTeams', {
            ids: ['team-platform'],
        });
        expect(result).toMatchObject({
            content: [{type: 'text', text: 'Selected 1 items'}],
        });
        await expect(selected).toContainText('team-platform');

        await page.goto('/#/table-tools');
        await expect.poll(names).toEqual([...TABLE_TOOLS].sort());
        await expect(page.getByPlaceholder('Search by name or team')).toHaveValue(
            'Grace',
        );
    }

    expect(await page.evaluate(() => performance.timeOrigin)).toBe(timeOrigin);
});

test('native Signal Forms can register the same tool again after unmounting', async ({
    page,
}) => {
    await page.goto('/#/table-tools');
    const timeOrigin = await page.evaluate(() => performance.timeOrigin);
    const names = async () => (await page.webmcp.tools()).map(({name}) => name).sort();

    for (const fullName of ['Ada Lovelace', 'Grace Hopper']) {
        await page.goto('/#/signal-forms');
        await expect
            .poll(names)
            .toEqual([...TABLE_TOOLS, 'saveDemoEmployeeDraft'].sort());
        await expect(page.getByText('No draft submitted yet.')).toBeVisible();

        const result: unknown = await page.webmcp.callTool('saveDemoEmployeeDraft', {
            fullName,
            email: 'employee@example.com',
            team: 'Platform',
        });
        expect(JSON.stringify(result)).not.toContain('"isError":true');
        await expect(page.locator('.demo-result')).toContainText(fullName);

        await page.goto('/#/table-tools');
        await expect.poll(names).toEqual([...TABLE_TOOLS].sort());
    }

    expect(await page.evaluate(() => performance.timeOrigin)).toBe(timeOrigin);
});
