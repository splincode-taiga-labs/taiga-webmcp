import {expect, test, type Page} from '@playwright/test';
import {tuiMultiSelect, tuiTable, tuiTablePagination} from '@taiga-ui-labs/playwright';

const SET = 'setDemoTeams';
const READ = 'readDemoTeams';
const TOOLS = [READ, SET];
const AVAILABLE = ['platform', 'design', 'operations'];

function registered(page: Page): Promise<string[]> {
    return page.webmcp
        .tools({timeout: 3000})
        .then((tools) => tools.map(({name}) => name).sort());
}

function control(page: Page) {
    return tuiMultiSelect(page.getByTestId('teams-field'));
}

async function expectSnapshot(
    page: Page,
    selectedIds: string[],
    allowedIds = AVAILABLE,
): Promise<void> {
    const snapshot: unknown = await page.webmcp.callTool(READ, {}, {timeout: 3000});
    expect(snapshot).toMatchObject({
        content: [{type: 'text', text: JSON.stringify({selectedIds, allowedIds})}],
    });
}

test('published harness and native WebMCP converge from equivalent initial state', async ({
    page,
}) => {
    await page.goto('/teams');
    const multi = control(page);
    await expect.poll(() => registered(page)).toEqual(TOOLS);
    await expect(multi.chips).toHaveCount(0);
    await expectSnapshot(page, []);

    const result: unknown = await page.webmcp.callTool(
        SET,
        {ids: ['platform', 'design']},
        {timeout: 3000},
    );
    expect(result).toMatchObject({content: [{type: 'text', text: 'Selected 2 items'}]});
    await expect(multi.chips).toHaveText(['Platform', 'Design Systems']);
    await expectSnapshot(page, ['platform', 'design']);

    await page.webmcp.callTool(SET, {ids: []}, {timeout: 3000});
    await expect(multi.chips).toHaveCount(0);
    await expectSnapshot(page, []);

    await multi.selectOptions(['Platform', 'Design Systems']);
    await expect(multi.chips).toHaveText(['Platform', 'Design Systems']);
    await expectSnapshot(page, ['platform', 'design']);
});

test('disabled and stale options reject mixed requests without partial updates', async ({
    page,
}) => {
    await page.goto('/teams');
    const multi = control(page);
    await expect.poll(() => registered(page)).toEqual(TOOLS);
    await multi.selectOption('Platform');
    await expectSnapshot(page, ['platform']);

    await multi.input.press('Escape');
    await multi.input.press('ArrowDown');
    await expect(multi.input).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByRole('option', {name: 'Archive', exact: true})).toBeDisabled();
    await multi.input.press('Escape');
    await expect(multi.input).toHaveAttribute('aria-expanded', 'false');

    for (const id of ['archive', 'missing']) {
        const result: unknown = await page.webmcp.callTool(
            SET,
            {ids: ['operations', id]},
            {timeout: 3000},
        );
        expect(result).toMatchObject({isError: true});
        await expect(multi.chips).toHaveText(['Platform']);
        await expectSnapshot(page, ['platform']);
    }

    await page
        .getByRole('button', {name: 'Remove Design Systems from available teams'})
        .click();
    await expectSnapshot(page, ['platform'], ['platform', 'operations']);
    const stale: unknown = await page.webmcp.callTool(
        SET,
        {ids: ['operations', 'design']},
        {timeout: 3000},
    );
    expect(stale).toMatchObject({isError: true});
    await expect(multi.chips).toHaveText(['Platform']);
    await expectSnapshot(page, ['platform'], ['platform', 'operations']);
});

test('route navigation unregisters both tools and remounts clean state', async ({
    page,
}) => {
    await page.goto('/teams');
    await expect.poll(() => registered(page)).toEqual(TOOLS);
    await control(page).selectOption('Platform');
    await expectSnapshot(page, ['platform']);
    const origin = await page.evaluate(() => performance.timeOrigin);
    await page.getByRole('link', {name: 'Home'}).click();
    await expect(page.getByRole('heading', {name: 'Home'})).toBeVisible();
    await expect.poll(() => registered(page)).toEqual([]);
    await expect(page.webmcp.callTool(READ, {}, {timeout: 3000})).rejects.toThrow();

    await page.getByRole('link', {name: 'Teams'}).click();
    await expect.poll(() => registered(page)).toEqual(TOOLS);
    await expect(control(page).chips).toHaveCount(0);
    await expectSnapshot(page, []);
    expect(await page.evaluate(() => performance.timeOrigin)).toBe(origin);
});

test('two mounted controls resolve their own popup and do not share selection', async ({
    page,
}) => {
    await page.goto('/teams');
    await expect.poll(() => registered(page)).toEqual(TOOLS);
    const primary = control(page);
    const backup = tuiMultiSelect(page.getByTestId('backup-teams-field'));

    await primary.input.press('ArrowDown');
    await expect(primary.input).toHaveAttribute('aria-expanded', 'true');
    const primaryPopup = await primary.input.getAttribute('aria-controls');
    expect(primaryPopup).toBeTruthy();

    await backup.input.press('ArrowDown');
    await expect(backup.input).toHaveAttribute('aria-expanded', 'true');
    const backupPopup = await backup.input.getAttribute('aria-controls');
    expect(backupPopup).toBeTruthy();
    expect(backupPopup).not.toBe(primaryPopup);

    await backup.selectOption('Platform');
    await expect(backup.chips).toHaveText(['Platform']);
    await expect(primary.chips).toHaveCount(0);
    await expectSnapshot(page, []);

    await primary.selectOption('Operations');
    await expect(primary.chips).toHaveText(['Operations']);
    await expect(backup.chips).toHaveText(['Platform']);
    await expectSnapshot(page, ['operations']);

    await page.webmcp.callTool(SET, {ids: ['design']}, {timeout: 3000});
    await expect(primary.chips).toHaveText(['Design Systems']);
    await expect(backup.chips).toHaveText(['Platform']);
    await expectSnapshot(page, ['design']);
});

test('native Signal Forms and manual submission preserve the last accepted draft on rejection', async ({
    page,
}) => {
    await page.goto('/draft');
    await expect.poll(() => registered(page)).toEqual(['saveLocalDraft']);
    const saved = page.getByTestId('saved-draft');
    const title = page.getByRole('textbox', {name: 'Title'});
    await expect(saved).toHaveText('Nothing saved');

    const accepted: unknown = await page.webmcp.callTool(
        'saveLocalDraft',
        {title: 'Browser draft'},
        {timeout: 3000},
    );
    expect(accepted).toMatchObject({
        content: [{type: 'text', text: 'Form submitted successfully.'}],
    });
    await expect(saved).toHaveText('Browser draft');

    const rejected: unknown = await page.webmcp.callTool(
        'saveLocalDraft',
        {title: 'Reserved'},
        {timeout: 3000},
    );
    expect(rejected).toMatchObject({
        content: [
            {
                type: 'text',
                text: 'Form submission failed:\ntitle: This example title is reserved.',
            },
        ],
    });
    await expect(saved).toHaveText('Browser draft');

    // Native submission can reject on Angular's own validator; the ordinary form
    // must still apply the exact same validation without involving WebMCP.
    await title.fill('Reserved');
    await page.getByRole('button', {name: 'Save local draft'}).click();
    await expect(page.getByRole('alert')).toHaveText('This example title is reserved.');
    await expect(saved).toHaveText('Browser draft');

    await title.fill('Manual draft');
    await page.getByRole('button', {name: 'Save local draft'}).click();
    await expect(saved).toHaveText('Manual draft');

    await page.getByRole('link', {name: 'Teams'}).click();
    await expect.poll(() => registered(page)).toEqual(TOOLS);
});

test('published table and pagination harnesses observe filter, sort, and stale-page contracts', async ({
    page,
}) => {
    await page.goto('/records');
    await expect
        .poll(() => registered(page))
        .toEqual(['filterRecords', 'paginateRecords', 'readRecords', 'sortRecords']);
    const table = tuiTable(page.getByRole('table', {name: 'Fictional records'}));
    const pagination = tuiTablePagination(page.getByTestId('records-pagination'));
    const names = table.rows.getByRole('cell').and(page.locator('td:first-child'));
    const snapshot = (): Promise<unknown> =>
        page.webmcp.callTool('readRecords', {}, {timeout: 3000});

    await expect(names).toHaveText(['Ada', 'Bruno']);
    const sortResult: unknown = await page.webmcp.callTool(
        'sortRecords',
        {column: 'name', direction: 'desc'},
        {timeout: 3000},
    );
    expect(sortResult).not.toMatchObject({isError: true});
    await expect(names).toHaveText(['Farah', 'Elias']);

    const last = {page: 2, size: 2};
    const pageResult: unknown = await page.webmcp.callTool('paginateRecords', last, {
        timeout: 3000,
    });
    expect(pageResult).not.toMatchObject({isError: true});
    await pagination.expectRange(5, 6);
    await expect(names).toHaveText(['Bruno', 'Ada']);
    expect(await snapshot()).toMatchObject({
        content: [
            {
                type: 'text',
                text: '{"query":"","direction":"desc","page":2,"size":2,"total":6,"ids":["bruno","ada"]}',
            },
        ],
    });

    await page.getByRole('textbox', {name: 'Filter records'}).fill('Platform');
    await expect(names).toHaveText(['Elias', 'Clara']);
    await page.getByRole('button', {name: 'Sort by name'}).click();
    await expect(names).toHaveText(['Ada', 'Clara']);
    await pagination.nextPage();
    await pagination.expectRange(3, 3);
    await expect(names).toHaveText(['Elias']);
    const before = await snapshot();
    expect(before).toMatchObject({
        content: [
            {
                type: 'text',
                text: '{"query":"Platform","direction":"asc","page":1,"size":2,"total":3,"ids":["elias"]}',
            },
        ],
    });

    const rejected: unknown = await page.webmcp.callTool('paginateRecords', last, {
        timeout: 3000,
    });
    expect(rejected).toMatchObject({isError: true});
    expect(await snapshot()).toEqual(before);
    await expect(names).toHaveText(['Elias']);

    const filterResult: unknown = await page.webmcp.callTool(
        'filterRecords',
        {query: 'Design'},
        {timeout: 3000},
    );
    expect(filterResult).not.toMatchObject({isError: true});
    await expect(names).toHaveText(['Bruno', 'Daria']);
    await expect(page.getByRole('textbox', {name: 'Filter records'})).toHaveValue(
        'Design',
    );
});

test('native page size changes and manual resizing agree without accepting incompatible pages', async ({
    page,
}) => {
    await page.goto('/records');
    await expect
        .poll(() => registered(page))
        .toEqual(['filterRecords', 'paginateRecords', 'readRecords', 'sortRecords']);
    const table = tuiTable(page.getByRole('table', {name: 'Fictional records'}));
    const pagination = tuiTablePagination(page.getByTestId('records-pagination'));
    const names = table.rows.getByRole('cell').and(page.locator('td:first-child'));
    const change = (pageIndex: number, size: number): Promise<unknown> =>
        page.webmcp.callTool('paginateRecords', {page: pageIndex, size}, {timeout: 3000});
    const snapshot = (): Promise<unknown> =>
        page.webmcp.callTool('readRecords', {}, {timeout: 3000});

    await expect(names).toHaveText(['Ada', 'Bruno']);
    expect(await change(0, 4)).not.toMatchObject({isError: true});
    await pagination.expectRange(1, 4);
    await expect(names).toHaveText(['Ada', 'Bruno', 'Clara', 'Daria']);
    expect(await change(2, 2)).not.toMatchObject({isError: true});
    await pagination.expectRange(5, 6);
    await expect(names).toHaveText(['Elias', 'Farah']);

    // Taiga UI maintains the first visible record when the user changes page size.
    await pagination.host.getByRole('button', {name: '5–6'}).click();
    await page.getByRole('option', {name: '4', exact: true}).click();
    await pagination.expectRange(5, 6);
    await expect(names).toHaveText(['Elias', 'Farah']);
    const resized = await snapshot();
    expect(resized).toMatchObject({
        content: [
            {
                type: 'text',
                text: '{"query":"","direction":"asc","page":1,"size":4,"total":6,"ids":["elias","farah"]}',
            },
        ],
    });

    // A page index that was valid at size 2 is not valid at size 4.
    for (const [pageIndex, size] of [
        [2, 4],
        [0, 3],
    ]) {
        expect(await change(pageIndex, size)).toMatchObject({isError: true});
        expect(await snapshot()).toEqual(resized);
        await pagination.expectRange(5, 6);
        await expect(names).toHaveText(['Elias', 'Farah']);
    }

    expect(await change(2, 2)).not.toMatchObject({isError: true});
    expect(await snapshot()).toMatchObject({
        content: [
            {
                type: 'text',
                text: '{"query":"","direction":"asc","page":2,"size":2,"total":6,"ids":["elias","farah"]}',
            },
        ],
    });
    await pagination.expectRange(5, 6);
    await expect(names).toHaveText(['Elias', 'Farah']);
    expect(await change(1, 4)).not.toMatchObject({isError: true});
    await pagination.expectRange(5, 6);
    await expect(names).toHaveText(['Elias', 'Farah']);
    expect(await snapshot()).toEqual(resized);
});

test('empty filter resets the page and rejects stale native pagination', async ({
    page,
}) => {
    await page.goto('/records');
    await expect
        .poll(() => registered(page))
        .toEqual(['filterRecords', 'paginateRecords', 'readRecords', 'sortRecords']);
    const table = tuiTable(page.getByRole('table', {name: 'Fictional records'}));
    const names = table.rows.getByRole('cell').and(page.locator('td:first-child'));
    const paginate = (index: number, size: number): Promise<unknown> =>
        page.webmcp.callTool('paginateRecords', {page: index, size}, {timeout: 3000});
    const filter = (query: string): Promise<unknown> =>
        page.webmcp.callTool('filterRecords', {query}, {timeout: 3000});
    const snapshot = (): Promise<unknown> =>
        page.webmcp.callTool('readRecords', {}, {timeout: 3000});

    expect(await paginate(2, 2)).not.toMatchObject({isError: true});
    await expect(names).toHaveText(['Elias', 'Farah']);
    expect(await filter('No matching team')).not.toMatchObject({isError: true});
    await expect(names).toHaveCount(0);
    expect(await snapshot()).toMatchObject({
        content: [
            {
                type: 'text',
                text: '{"query":"No matching team","direction":"asc","page":0,"size":2,"total":0,"ids":[]}',
            },
        ],
    });
    expect(await paginate(0, 4)).not.toMatchObject({isError: true});
    const empty = await snapshot();
    expect(empty).toMatchObject({
        content: [
            {
                type: 'text',
                text: '{"query":"No matching team","direction":"asc","page":0,"size":4,"total":0,"ids":[]}',
            },
        ],
    });
    expect(await paginate(1, 4)).toMatchObject({isError: true});
    expect(await snapshot()).toEqual(empty);
    await expect(names).toHaveCount(0);

    await page.getByRole('textbox', {name: 'Filter records'}).fill('');
    await expect(names).toHaveText(['Ada', 'Bruno', 'Clara', 'Daria']);
    expect(await snapshot()).toMatchObject({
        content: [
            {
                type: 'text',
                text: '{"query":"","direction":"asc","page":0,"size":4,"total":6,"ids":["ada","bruno","clara","daria"]}',
            },
        ],
    });
});

test('records route remount clears filter, sorting and pagination together', async ({
    page,
}) => {
    await page.goto('/records');
    const tools = ['filterRecords', 'paginateRecords', 'readRecords', 'sortRecords'];
    const call = (name: string, args: Record<string, unknown> = {}): Promise<unknown> =>
        page.webmcp.callTool(name, args, {timeout: 3000});
    const names = tuiTable(page.getByRole('table', {name: 'Fictional records'}))
        .rows.getByRole('cell')
        .and(page.locator('td:first-child'));
    await expect.poll(() => registered(page)).toEqual(tools);
    expect(await call('filterRecords', {query: 'Platform'})).not.toMatchObject({
        isError: true,
    });
    expect(
        await call('sortRecords', {column: 'name', direction: 'desc'}),
    ).not.toMatchObject({isError: true});
    expect(await call('paginateRecords', {page: 0, size: 4})).not.toMatchObject({
        isError: true,
    });
    await expect(names).toHaveText(['Elias', 'Clara', 'Ada']);

    const origin = await page.evaluate(() => performance.timeOrigin);
    await page.getByRole('link', {name: 'Draft'}).click();
    await expect.poll(() => registered(page)).toEqual(['saveLocalDraft']);
    for (const name of tools) {
        await expect(call(name)).rejects.toThrow();
    }

    await page.getByRole('link', {name: 'Records'}).click();
    await expect.poll(() => registered(page)).toEqual(tools);
    await expect(page.getByRole('textbox', {name: 'Filter records'})).toHaveValue('');
    await expect(names).toHaveText(['Ada', 'Bruno']);
    expect(await call('readRecords')).toMatchObject({
        content: [
            {
                type: 'text',
                text: '{"query":"","direction":"asc","page":0,"size":2,"total":6,"ids":["ada","bruno"]}',
            },
        ],
    });
    expect(await page.evaluate(() => performance.timeOrigin)).toBe(origin);
});

test('repeated native selection requests replace state without duplicating chips', async ({
    page,
}) => {
    await page.goto('/teams');
    await expect.poll(() => registered(page)).toEqual(TOOLS);
    const multi = control(page);

    for (const {ids, labels} of [
        {ids: ['platform', 'design'], labels: ['Platform', 'Design Systems']},
        {ids: ['operations'], labels: ['Operations']},
        {ids: [], labels: []},
    ]) {
        for (let attempt = 0; attempt < 2; attempt++) {
            const result: unknown = await page.webmcp.callTool(
                SET,
                {ids},
                {timeout: 3000},
            );
            expect(result).toMatchObject({
                content: [{type: 'text', text: `Selected ${ids.length} items`}],
            });
            await expectSnapshot(page, ids);
            await expect(multi.chips).toHaveText(labels);
        }
    }
});

test('revoked selected options disappear from UI and snapshot until the route remounts', async ({
    page,
}) => {
    await page.goto('/teams');
    await expect.poll(() => registered(page)).toEqual(TOOLS);
    const multi = control(page);

    await multi.selectOptions(['Platform', 'Design Systems']);
    await expectSnapshot(page, ['platform', 'design']);
    await multi.input.press('Escape');
    await expect(multi.input).toHaveAttribute('aria-expanded', 'false');
    await page
        .getByRole('button', {name: 'Remove Design Systems from available teams'})
        .click();
    await expect(multi.chips).toHaveText(['Platform']);
    await expectSnapshot(page, ['platform'], ['platform', 'operations']);

    const stale: unknown = await page.webmcp.callTool(
        SET,
        {ids: ['operations', 'design']},
        {timeout: 3000},
    );
    expect(stale).toMatchObject({isError: true});
    await expect(multi.chips).toHaveText(['Platform']);
    await expectSnapshot(page, ['platform'], ['platform', 'operations']);

    await page.getByRole('link', {name: 'Home'}).click();
    await expect.poll(() => registered(page)).toEqual([]);
    await page.getByRole('link', {name: 'Teams'}).click();
    await expect.poll(() => registered(page)).toEqual(TOOLS);
    await expectSnapshot(page, []);

    const accepted: unknown = await page.webmcp.callTool(
        SET,
        {ids: ['operations', 'design']},
        {timeout: 3000},
    );
    expect(accepted).toMatchObject({content: [{type: 'text', text: 'Selected 2 items'}]});
    await expect(multi.chips).toHaveText(['Operations', 'Design Systems']);
    await expectSnapshot(page, ['operations', 'design']);
});

test('native draft registration and local state reset on route revisit', async ({
    page,
}) => {
    await page.goto('/draft');
    const save = (title: string): Promise<unknown> =>
        page.webmcp.callTool('saveLocalDraft', {title}, {timeout: 3000});
    const saved = page.getByTestId('saved-draft');
    await expect.poll(() => registered(page)).toEqual(['saveLocalDraft']);
    expect(await save('First visit')).toMatchObject({
        content: [{type: 'text', text: 'Form submitted successfully.'}],
    });
    await expect(saved).toHaveText('First visit');
    const origin = await page.evaluate(() => performance.timeOrigin);

    await page.getByRole('link', {name: 'Home'}).click();
    await expect.poll(() => registered(page)).toEqual([]);
    await expect(save('Stale request')).rejects.toThrow();

    await page.getByRole('link', {name: 'Draft'}).click();
    await expect.poll(() => registered(page)).toEqual(['saveLocalDraft']);
    await expect(saved).toHaveText('Nothing saved');
    await expect(page.getByRole('textbox', {name: 'Title'})).toHaveValue('');
    expect(await save('Second visit')).toMatchObject({
        content: [{type: 'text', text: 'Form submitted successfully.'}],
    });
    await expect(saved).toHaveText('Second visit');
    expect(await page.evaluate(() => performance.timeOrigin)).toBe(origin);
});

test('required and normalized reserved draft values preserve the accepted title', async ({
    page,
}) => {
    await page.goto('/draft');
    await expect.poll(() => registered(page)).toEqual(['saveLocalDraft']);
    const saved = page.getByTestId('saved-draft');
    const title = page.getByRole('textbox', {name: 'Title'});
    const save = (value: string): Promise<unknown> =>
        page.webmcp.callTool('saveLocalDraft', {title: value}, {timeout: 3000});

    await save('Accepted title');
    await expect(saved).toHaveText('Accepted title');

    for (const [value, message] of [
        ['', 'Enter a draft title.'],
        ['  rEsErVeD  ', 'This example title is reserved.'],
    ] as const) {
        expect(await save(value)).toMatchObject({
            content: [{type: 'text', text: 'Form submission failed:\ntitle: ' + message}],
        });
        await expect(saved).toHaveText('Accepted title');

        await title.fill(value);
        await page.getByRole('button', {name: 'Save local draft'}).click();
        await expect(page.getByRole('alert')).toHaveText(message);
        await expect(saved).toHaveText('Accepted title');
    }
});

test('native and manual sorting reset the current page without changing the filter', async ({
    page,
}) => {
    await page.goto('/records');
    await expect
        .poll(() => registered(page))
        .toEqual(['filterRecords', 'paginateRecords', 'readRecords', 'sortRecords']);
    const table = tuiTable(page.getByRole('table', {name: 'Fictional records'}));
    const names = table.rows.getByRole('cell').and(page.locator('td:first-child'));
    const pagination = tuiTablePagination(page.getByTestId('records-pagination'));
    const snapshot = (): Promise<unknown> =>
        page.webmcp.callTool('readRecords', {}, {timeout: 3000});

    await page.getByRole('textbox', {name: 'Filter records'}).fill('Platform');
    await expect(names).toHaveText(['Ada', 'Clara']);
    await pagination.nextPage();
    await expect(names).toHaveText(['Elias']);

    const result: unknown = await page.webmcp.callTool(
        'sortRecords',
        {column: 'name', direction: 'desc'},
        {timeout: 3000},
    );
    expect(result).not.toMatchObject({isError: true});
    await expect(names).toHaveText(['Elias', 'Clara']);
    await pagination.expectRange(1, 2);
    expect(await snapshot()).toMatchObject({
        content: [
            {
                type: 'text',
                text: '{"query":"Platform","direction":"desc","page":0,"size":2,"total":3,"ids":["elias","clara"]}',
            },
        ],
    });

    await pagination.nextPage();
    await expect(names).toHaveText(['Ada']);
    await page.getByRole('button', {name: 'Sort by name'}).click();
    await expect(names).toHaveText(['Ada', 'Clara']);
    await pagination.expectRange(1, 2);
    expect(await snapshot()).toMatchObject({
        content: [
            {
                type: 'text',
                text: '{"query":"Platform","direction":"asc","page":0,"size":2,"total":3,"ids":["ada","clara"]}',
            },
        ],
    });
});

test('keyboard and native tools preserve the same accessible table sort state', async ({
    page,
}) => {
    await page.goto('/records');
    await expect
        .poll(() => registered(page))
        .toEqual(['filterRecords', 'paginateRecords', 'readRecords', 'sortRecords']);
    const table = tuiTable(page.getByRole('table', {name: 'Fictional records'}));
    const names = table.rows.getByRole('cell').and(page.locator('td:first-child'));
    const sort = page.getByRole('button', {name: 'Sort by name'});
    const header = page.getByRole('columnheader', {name: 'Sort by name'});
    const snapshot = (): Promise<unknown> =>
        page.webmcp.callTool('readRecords', {}, {timeout: 3000});

    await expect(header).toHaveAttribute('aria-sort', 'ascending');
    await expect(names).toHaveText(['Ada', 'Bruno']);
    await page.getByRole('textbox', {name: 'Filter records'}).focus();
    await page.keyboard.press('Tab');
    await expect(sort).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(header).toHaveAttribute('aria-sort', 'descending');
    await expect(names).toHaveText(['Farah', 'Elias']);
    expect(await snapshot()).toMatchObject({
        content: [
            {
                type: 'text',
                text: '{"query":"","direction":"desc","page":0,"size":2,"total":6,"ids":["farah","elias"]}',
            },
        ],
    });

    const result: unknown = await page.webmcp.callTool(
        'sortRecords',
        {column: 'name', direction: 'asc'},
        {timeout: 3000},
    );
    expect(result).not.toMatchObject({isError: true});
    await expect(header).toHaveAttribute('aria-sort', 'ascending');
    await expect(names).toHaveText(['Ada', 'Bruno']);
    await expect(sort).toBeFocused();
    await page.keyboard.press('Space');
    await expect(header).toHaveAttribute('aria-sort', 'descending');
    await expect(names).toHaveText(['Farah', 'Elias']);
    expect(await snapshot()).toMatchObject({
        content: [
            {
                type: 'text',
                text: '{"query":"","direction":"desc","page":0,"size":2,"total":6,"ids":["farah","elias"]}',
            },
        ],
    });
});
