import {expect, test} from '@playwright/test';

const TABLE_TOOLS = [
    'filterDemoEmployees',
    'selectDemoEmployee',
    'sortDemoEmployees',
    'paginateDemoEmployees',
    'readDemoEmployees',
];

test('Angular exposes the semantic table tools to the browser agent', async ({page}) => {
    await page.goto('/#/table-tools');
    await expect(page.getByRole('status', {name: 'Browser WebMCP'})).toContainText(
        'Browser tool API available.',
    );

    await expect
        .poll(async () => (await page.webmcp.tools()).map((tool) => tool.name))
        .toEqual(expect.arrayContaining(TABLE_TOOLS));

    const tools = await page.webmcp.tools();
    const sortTool = tools.find((tool) => tool.name === 'sortDemoEmployees');
    expect(sortTool?.inputSchema).toMatchObject({
        type: 'object',
        required: ['column', 'direction'],
    });

    const response: unknown = await page.webmcp.callTool('filterDemoEmployees', {
        query: 'Grace',
    });
    expect(response).toMatchObject({content: [{type: 'text', text: 'Filter updated'}]});
    await expect(page.locator('input[placeholder="Search by name or team"]')).toHaveValue(
        'Grace',
    );
    await expect(page.getByRole('cell', {name: 'Grace Hopper'})).toBeVisible();
    await expect(page.getByRole('cell', {name: 'Ada Lovelace'})).toHaveCount(0);

    const read: unknown = await page.webmcp.callTool('readDemoEmployees', {});
    expect(read).toMatchObject({
        content: [
            {
                type: 'text',
                text: JSON.stringify({
                    query: 'Grace',
                    sort: {column: 'name', direction: 'asc'},
                    pagination: {page: 0, size: 2, total: 1},
                    employees: [{id: 'emp-102', name: 'Grace Hopper', team: 'Platform'}],
                }),
            },
        ],
    });
});

test('sort and paginate via WebMCP update the same visible Taiga UI table', async ({
    page,
}) => {
    await page.goto('/#/table-tools');
    await expect
        .poll(async () => (await page.webmcp.tools()).length)
        .toBeGreaterThanOrEqual(5);

    const sort: unknown = await page.webmcp.callTool('sortDemoEmployees', {
        column: 'name',
        direction: 'desc',
    });
    expect(JSON.stringify(sort)).toContain('Sorted by name (desc)');
    await expect(page.getByText('Sorted by: name (desc)')).toBeVisible();

    const result: unknown = await page.webmcp.callTool('paginateDemoEmployees', {
        page: 1,
        size: 2,
    });
    expect(JSON.stringify(result)).toContain('Showing page 1');
    await expect(page.getByRole('cell', {name: 'Ada Lovelace'})).toBeVisible();
    await expect(page.getByRole('cell', {name: 'Margaret Hamilton'})).toHaveCount(0);

    const select: unknown = await page.webmcp.callTool('selectDemoEmployee', {
        id: 'emp-101',
    });
    expect(JSON.stringify(select)).toContain('Selected: Ada Lovelace');
    await expect(page.getByText('Selected: Ada Lovelace')).toBeVisible();
});

test('pagination rejects a stale page after filtering in the Taiga UI table', async ({
    page,
}) => {
    await page.goto('/#/table-tools');
    await expect
        .poll(async () => (await page.webmcp.tools()).map(({name}) => name))
        .toContain('paginateDemoEmployees');

    const args = {page: 1, size: 2};
    const accepted: unknown = await page.webmcp.callTool('paginateDemoEmployees', args);
    expect(accepted).toMatchObject({
        content: [{type: 'text', text: 'Showing page 1 (size 2; total 4)'}],
    });
    const employee = page.getByRole('cell', {name: 'Grace Hopper'});
    await expect(employee).toBeVisible();

    await page.getByPlaceholder('Search by name or team').fill('Grace');
    await expect(page.getByRole('table').getByRole('row')).toHaveCount(2);
    const snapshot: unknown = await page.webmcp.callTool('readDemoEmployees', {});
    expect(snapshot).toMatchObject({
        content: [
            {type: 'text', text: expect.stringContaining('"page":0,"size":2,"total":1')},
        ],
    });

    // The same schema-valid request must now be rejected against the live total.
    const rejected: unknown = await page.webmcp.callTool('paginateDemoEmployees', args);
    expect(rejected).toMatchObject({
        content: [{type: 'text', text: 'Page out of range (last page: 0)'}],
        isError: true,
    });
    expect(await page.webmcp.callTool('readDemoEmployees', {})).toEqual(snapshot);
    await expect(employee).toBeVisible();
});

test('the browser API rejects invalid arguments without mutating UI state', async ({
    page,
}) => {
    await page.goto('/#/table-tools');
    await expect
        .poll(async () => (await page.webmcp.tools()).length)
        .toBeGreaterThanOrEqual(5);

    let rejectedByBrowser = false;
    let result: unknown;

    try {
        result = await page.webmcp.callTool('filterDemoEmployees', {query: 42});
    } catch {
        // The browser may enforce JSON Schema before invoking the Angular handler.
        rejectedByBrowser = true;
    }

    if (!rejectedByBrowser) {
        expect(result).toMatchObject({isError: true});
    }

    await expect(page.locator('input[placeholder="Search by name or team"]')).toHaveValue(
        '',
    );

    const denied: unknown = await page.webmcp.callTool('selectDemoEmployee', {
        id: 'emp-999',
    });
    expect(denied).toMatchObject({isError: true});
    await expect(page.getByText('Selected: Nobody')).toBeVisible();
});

test('native WebMCP multi-selection synchronizes with Taiga UI and clears atomically', async ({
    page,
}) => {
    await page.goto('/#/multi-select');

    await expect
        .poll(async () => (await page.webmcp.tools()).map((tool) => tool.name))
        .toEqual(expect.arrayContaining(['selectDemoTeams', 'readDemoTeamOptions']));

    const available: unknown = await page.webmcp.callTool('readDemoTeamOptions', {});
    expect(JSON.stringify(available)).toContain('team-platform');
    expect(JSON.stringify(available)).toContain('team-design');

    const selected: unknown = await page.webmcp.callTool('selectDemoTeams', {
        ids: ['team-platform', 'team-design'],
    });
    expect(selected).toMatchObject({content: [{type: 'text', text: 'Selected 2 items'}]});

    await expect(page.getByTestId('selected-team-ids')).toContainText(
        'team-platform, team-design',
    );
    await expect
        .poll(() =>
            page
                .locator('select[tuiMultiSelect]')
                .evaluate((select: HTMLSelectElement) =>
                    Array.from(select.selectedOptions, (option) => option.text),
                ),
        )
        .toEqual(['Platform', 'Design Systems']);

    const denied: unknown = await page.webmcp.callTool('selectDemoTeams', {
        ids: ['team-platform', 'unknown'],
    });
    expect(denied).toMatchObject({isError: true});
    await expect(page.getByTestId('selected-team-ids')).toContainText(
        'team-platform, team-design',
    );

    const oversized: unknown = await page.webmcp.callTool('selectDemoTeams', {
        ids: ['team-platform', 'x'.repeat(33)],
    });
    expect(oversized).toMatchObject({isError: true});
    await expect(page.getByTestId('selected-team-ids')).toContainText(
        'team-platform, team-design',
    );

    const cleared: unknown = await page.webmcp.callTool('selectDemoTeams', {ids: []});
    expect(cleared).toMatchObject({content: [{type: 'text', text: 'Selected 0 items'}]});
    await expect(page.getByTestId('selected-team-ids')).toContainText('None');
});

test('a known employee outside the live selection scope is rejected', async ({page}) => {
    await page.goto('/#/table-tools');
    await expect
        .poll(async () => (await page.webmcp.tools()).length)
        .toBeGreaterThanOrEqual(5);

    await page.webmcp.callTool('filterDemoEmployees', {query: 'Ada'});
    await page.webmcp.callTool('selectDemoEmployee', {id: 'emp-101'});
    await expect(page.getByText('Selected: Ada Lovelace')).toBeVisible();

    await page.webmcp.callTool('filterDemoEmployees', {query: 'Grace'});
    const accepted: unknown = await page.webmcp.callTool('selectDemoEmployee', {
        id: 'emp-102',
    });
    expect(accepted).toMatchObject({
        content: [{type: 'text', text: 'Selected: Grace Hopper'}],
    });
    await expect(page.getByText('Selected: Grace Hopper')).toBeVisible();

    const denied: unknown = await page.webmcp.callTool('selectDemoEmployee', {
        id: 'emp-101',
    });
    expect(denied).toMatchObject({isError: true});
    await expect(page.getByText('Selected: Grace Hopper')).toBeVisible();
});

test('invalid Signal Forms submissions preserve the saved draft', async ({page}) => {
    await page.goto('/#/signal-forms');
    await expect
        .poll(async () => (await page.webmcp.tools()).map(({name}) => name))
        .toContain('saveDemoEmployeeDraft');

    const saved = {fullName: 'Ada Lovelace', email: 'ada@example.com', team: 'Platform'};
    const accepted: unknown = await page.webmcp.callTool('saveDemoEmployeeDraft', saved);
    expect(accepted).toMatchObject({
        content: [{type: 'text', text: 'Form submitted successfully.'}],
    });
    const result = page.locator('.demo-result');
    await expect(result).toContainText('ada@example.com');

    const denied: unknown = await page.webmcp.callTool('saveDemoEmployeeDraft', {
        fullName: 'Grace Hopper',
        email: 'grace@example.com',
        team: 'Unknown team',
    });
    expect(JSON.stringify(denied)).toContain('Form submission failed');
    await expect(result).toContainText('ada@example.com');
    await expect(result).not.toContainText('grace@example.com');
});

test('profile the current table snapshot without changing the native read tool response', async ({
    page,
}) => {
    await page.goto('/#/table-tools');
    await expect
        .poll(async () => (await page.webmcp.tools()).length)
        .toBeGreaterThanOrEqual(5);

    await page.webmcp.callTool('filterDemoEmployees', {query: 'Grace'});
    const read: unknown = await page.webmcp.callTool('readDemoEmployees', {});
    const collect = () =>
        page.evaluate(() =>
            performance
                .getEntriesByType('measure')
                .filter(({name}) => name.startsWith('WebMCP: '))
                .map((entry) => ({
                    name: entry.name,
                    startTime: entry.startTime,
                    duration: entry.duration,
                    detail: (entry as PerformanceMeasure).detail as unknown,
                })),
        );

    expect(await collect()).toEqual([]);

    const button = page.getByRole('button', {name: 'Profile table snapshot'});
    const result = page.locator('.demo-result');

    const snapshot = JSON.stringify({
        query: 'Grace',
        sort: {column: 'name', direction: 'asc'},
        pagination: {page: 0, size: 2, total: 1},
        employees: [{id: 'emp-102', name: 'Grace Hopper', team: 'Platform'}],
    });
    expect(read).toMatchObject({content: [{type: 'text', text: snapshot}]});

    await button.click();
    await expect(result).toHaveText(snapshot);

    const measurements = await collect();
    expect(measurements.map(({name}) => name)).toEqual([
        'WebMCP: read employees',
        'WebMCP: serialize employees',
    ]);
    const [readMeasure, serializeMeasure] = measurements;
    for (const entry of measurements) {
        expect(entry.duration).toBeGreaterThanOrEqual(0);
        expect(entry.detail).toEqual({
            devtools: {
                dataType: 'track-entry',
                trackGroup: 'Taiga WebMCP',
                track: 'Employee snapshot',
            },
        });
    }
    expect(serializeMeasure.startTime).toBeCloseTo(
        readMeasure.startTime + readMeasure.duration,
        5,
    );

    await button.click();
    await expect.poll(collect).not.toEqual(measurements);
    expect(await collect()).toHaveLength(2);
    await expect(result).toHaveText(snapshot);
    expect(await page.webmcp.callTool('readDemoEmployees', {})).toEqual(read);
});
