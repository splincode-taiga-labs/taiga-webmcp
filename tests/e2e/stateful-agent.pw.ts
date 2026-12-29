import {expect, test} from '@playwright/test';

test('message_agent resumes an application-owned conversation after a new visit', async ({
    context,
    page,
}) => {
    // The test runner simulates the application server, outside the browser page.
    const conversations = new Map<string, string>();
    const requests: unknown[] = [];
    let available = false;
    await context.route('**/api/stateful-agent', async (route) => {
        const input = route.request().postDataJSON() as {
            message: string;
            conversation_id?: string;
        };

        requests.push(input);

        const id = input.conversation_id ?? 'fixture-conversation';
        if (input.conversation_id && !conversations.has(id)) {
            await route.fulfill({status: 404});
            return;
        }

        if (!input.conversation_id) {
            conversations.set(id, input.message);
        }

        await route.fulfill({
            json: {
                conversation_id: id,
                message: available
                    ? `Available: ${conversations.get(id)}`
                    : 'No openings today. Try again tomorrow.',
            },
        });
    });

    const url = '/__fixtures__/webmcp-lifecycle/#/stateful-agent';

    await page.goto(url);
    await expect
        .poll(async () => (await page.webmcp.tools()).map(({name}) => name))
        .toContain('message_agent');
    const tool = (await page.webmcp.tools()).find(({name}) => name === 'message_agent');
    expect(tool?.inputSchema).toMatchObject({
        required: ['message'],
        additionalProperties: false,
        properties: {conversation_id: {type: 'string'}},
    });

    const first = {
        conversation_id: 'fixture-conversation',
        message: 'No openings today. Try again tomorrow.',
    };
    const request = 'Thursday after 5, no fee';
    expect(await page.webmcp.callTool('message_agent', {message: request})).toMatchObject(
        {
            content: [{type: 'text', text: JSON.stringify(first)}],
        },
    );
    await expect(page.getByTestId('agent-reply')).toHaveText(first.message);

    // A brand new document has no previous page state; only the backend retains the request.
    available = true;
    const second = await context.newPage();
    await second.goto(url);
    await expect
        .poll(async () => (await second.webmcp.tools()).map(({name}) => name))
        .toContain('message_agent');
    await expect(second.getByTestId('agent-reply')).toBeEmpty();

    expect(
        await second.webmcp.callTool('message_agent', {
            message: 'Any openings now?',
            conversation_id: first.conversation_id,
        }),
    ).toMatchObject({
        content: [
            {
                type: 'text',
                text: JSON.stringify({
                    conversation_id: first.conversation_id,
                    message: `Available: ${request}`,
                }),
            },
        ],
    });
    await expect(second.getByTestId('agent-reply')).toHaveText(`Available: ${request}`);
    expect(requests).toEqual([
        {message: request},
        {message: 'Any openings now?', conversation_id: first.conversation_id},
    ]);

    expect(
        await second.webmcp.callTool('message_agent', {
            message: 'Again',
            conversation_id: 'missing',
        }),
    ).toMatchObject({isError: true});
    await expect(second.getByTestId('agent-reply')).toHaveText(`Available: ${request}`);
});
