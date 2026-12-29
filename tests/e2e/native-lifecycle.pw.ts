import {expect, test} from '@playwright/test';

const fixture = '/__fixtures__/webmcp-lifecycle/';

test('route teardown cancels an already running native tool call before its mutation', async ({
    page,
}) => {
    await page.goto(fixture);
    await page.getByRole('link', {name: 'Open pending route'}).click();

    const names = async () => (await page.webmcp.tools()).map(({name}) => name);
    await expect.poll(names).toContain('filterPendingRoute');
    const phase = page.getByTestId('phase');
    const state = page.getByTestId('route-value');
    const invoke = async (query: string) =>
        page.webmcp.callTool('filterPendingRoute', {query}).then(
            (result: unknown) => ({result}),
            () => ({result: null}),
        );

    const completed = invoke('previous');
    await expect(phase).toHaveText('pending');
    await page.getByRole('button', {name: 'Release pending call'}).click();
    expect(await completed).toMatchObject({
        result: {content: [{type: 'text', text: 'Filter updated'}]},
    });
    await expect(state).toHaveText('previous');

    const pending = invoke('must not commit');
    await expect(phase).toHaveText('pending');
    await page.getByRole('link', {name: 'Return home'}).click();
    await expect(page.getByRole('heading', {name: 'Home route'})).toBeVisible();
    await expect.poll(names).not.toContain('filterPendingRoute');

    await page.getByRole('button', {name: 'Release pending call'}).click();
    await expect(phase).toHaveText('canceled');
    await expect(state).toHaveText('previous');
    // Chromium may reject the native call once the tool is unregistered.
    const {result} = await pending;
    if (result !== null) {
        expect(result).toMatchObject({
            content: [{type: 'text', text: 'Tool operation canceled'}],
            isError: true,
        });
    }
});

test('two uniquely named component tools isolate state and unregister independently', async ({
    page,
}) => {
    await page.goto(fixture);
    const names = async () => (await page.webmcp.tools()).map(({name}) => name).sort();

    await expect.poll(names).toEqual(['filterFirstComponent', 'filterSecondComponent']);
    const first = page.getByTestId('first-value');
    const second = page.getByTestId('second-value');

    await Promise.all([
        page.webmcp.callTool('filterFirstComponent', {query: 'first only'}),
        page.webmcp.callTool('filterSecondComponent', {query: 'second only'}),
    ]);
    await expect(first).toHaveText('first only');
    await expect(second).toHaveText('second only');

    const toggle = page.getByRole('button', {name: 'Toggle first component'});
    await toggle.click();
    await expect.poll(names).toEqual(['filterSecondComponent']);
    await expect(second).toHaveText('second only');
    await page.webmcp.callTool('filterSecondComponent', {query: 'still active'});

    await toggle.click();
    await expect.poll(names).toEqual(['filterFirstComponent', 'filterSecondComponent']);
    await expect(first).toHaveText('');
    await expect(second).toHaveText('still active');
});

test('a pending call from an earlier route visit cannot affect the next visit', async ({
    page,
}) => {
    await page.goto(fixture);
    const open = page.getByRole('link', {name: 'Open pending route'});
    const home = page.getByRole('link', {name: 'Return home'});
    const release = page.getByRole('button', {name: 'Release pending call'});
    const phase = page.getByTestId('phase');
    const state = page.getByTestId('route-value');
    const names = async () => (await page.webmcp.tools()).map(({name}) => name);
    const invoke = async (query: string) =>
        page.webmcp.callTool('filterPendingRoute', {query}).then(
            (result: unknown) => ({result}),
            () => ({result: null}),
        );

    await open.click();
    await expect.poll(names).toContain('filterPendingRoute');
    const old = invoke('obsolete');
    await expect(phase).toHaveText('pending');

    await home.click();
    await expect.poll(names).not.toContain('filterPendingRoute');
    await open.click();
    await expect.poll(names).toContain('filterPendingRoute');
    const current = invoke('current');
    await expect(page.getByTestId('pending-count')).toHaveText('2');

    await release.click();
    await expect(phase).toHaveText('canceled');
    await expect(state).toHaveText('');
    const {result} = await old;
    if (result !== null) {
        expect(result).toMatchObject({isError: true});
    }

    await release.click();
    expect(await current).toMatchObject({
        result: {content: [{type: 'text', text: 'Filter updated'}]},
    });
    await expect(state).toHaveText('current');
    await expect(page.getByTestId('pending-count')).toHaveText('0');
});
