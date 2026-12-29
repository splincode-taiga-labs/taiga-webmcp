import {expect, test} from '@playwright/test';

test('the application API replays concurrent and later retries without booking twice', async ({
    context,
    page,
}) => {
    // All state is in the test runner, not the browser or WebMCP helper.
    const operations = new Map<string, {message: string; result: Promise<string>}>();
    let commits = 0;
    let calls = 0;
    let principal = 'customer-1';
    let release!: () => void;
    const commitGate = new Promise<void>((resolve) => {
        release = resolve;
    });

    await context.route('**/api/agent-idempotency', async (route) => {
        const input = route.request().postDataJSON() as {
            message?: unknown;
            request_id?: unknown;
        };

        if (
            !input ||
            typeof input.message !== 'string' ||
            !input.message.trim() ||
            typeof input.request_id !== 'string' ||
            !input.request_id.trim()
        ) {
            await route.fulfill({status: 400});
            return;
        }

        calls++;
        // In a real API the principal comes from authenticated server context.
        const key = JSON.stringify([principal, 'book', input.request_id]);
        const existing = operations.get(key);

        if (existing && existing.message !== input.message) {
            await route.fulfill({status: 409});
            return;
        }

        const operation = existing ?? {
            message: input.message,
            result: commitGate.then(() =>
                JSON.stringify({booking_id: `booking-${++commits}`}),
            ),
        };

        // Reserve before awaiting; concurrent callers join the same result.
        operations.set(key, operation);
        await route.fulfill({
            contentType: 'application/json',
            body: await operation.result,
        });
    });

    const url = '/__fixtures__/webmcp-lifecycle/#/agent-idempotency';
    const other = await context.newPage();

    for (const client of [page, other]) {
        await client.goto(url);
        await expect
            .poll(async () => (await client.webmcp.tools()).map(({name}) => name))
            .toContain('message_agent');
    }

    const args = {message: 'Book Thursday 18:00', request_id: 'operation-1'};
    const first: Promise<unknown> = page.webmcp.callTool('message_agent', args);
    const concurrent: Promise<unknown> = other.webmcp.callTool('message_agent', args);
    const both = Promise.all([first, concurrent]);

    try {
        await expect.poll(() => calls).toBe(2);
        expect(commits).toBe(0);
    } finally {
        release();
    }

    const [original, replay] = await both;
    expect(original).toMatchObject({
        content: [{type: 'text', text: '{"booking_id":"booking-1"}'}],
    });
    expect(replay).toEqual(original);
    expect(commits).toBe(1);

    await other.reload();
    await expect
        .poll(async () => (await other.webmcp.tools()).map(({name}) => name))
        .toContain('message_agent');
    expect(await other.webmcp.callTool('message_agent', args)).toEqual(original);
    expect(
        await other.webmcp.callTool('message_agent', {
            ...args,
            message: 'Different appointment',
        }),
    ).toMatchObject({isError: true});
    await expect(other.getByTestId('booking-result')).toHaveText(
        '{"booking_id":"booking-1"}',
    );
    expect(commits).toBe(1);

    // The same caller-supplied key under another authenticated identity is independent.
    principal = 'customer-2';
    expect(await other.webmcp.callTool('message_agent', args)).toMatchObject({
        content: [{type: 'text', text: '{"booking_id":"booking-2"}'}],
    });
    expect(commits).toBe(2);
    expect(calls).toBe(5);
});
