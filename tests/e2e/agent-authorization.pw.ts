import {expect, test} from '@playwright/test';

test('a resumed conversation requires current access and approval of the exact offer', async ({
    context,
    page,
}) => {
    // The test runner simulates an authenticated application server. Neither identity nor
    // consent are read from agent arguments.
    let principal = 'owner';
    let revoked = false;
    let version = 1;
    let fee = 0;
    let approved = {version, fee};
    let commits = 0;
    const conversation = 'saved-conversation';

    await context.route('**/api/agent-authorization/**', async (route) => {
        const input = route.request().postDataJSON() as {
            conversation_id?: unknown;
            message?: unknown;
            version?: unknown;
            fee?: unknown;
        };

        if (
            !input ||
            input.conversation_id !== conversation ||
            principal !== 'owner' ||
            revoked
        ) {
            await route.fulfill({status: 403});
            return;
        }

        if (route.request().url().endsWith('/approve')) {
            if (input.version !== version || input.fee !== fee) {
                await route.fulfill({status: 409});
                return;
            }

            approved = {version, fee};
            await route.fulfill({status: 204});
            return;
        }

        if (input.message !== 'Book') {
            await route.fulfill({status: 400});
            return;
        }

        if (approved.version !== version || approved.fee !== fee) {
            await route.fulfill({
                status: 409,
                json: {
                    message: 'Approval required',
                    quote: {conversation_id: conversation, version, fee},
                },
            });
            return;
        }

        commits++;
        await route.fulfill({json: {message: 'Booked'}});
    });

    await page.goto('/__fixtures__/webmcp-lifecycle/#/agent-authorization');
    await expect
        .poll(async () => (await page.webmcp.tools()).map(({name}) => name))
        .toContain('message_agent');
    const tool = (await page.webmcp.tools()).find(({name}) => name === 'message_agent');

    expect(tool?.inputSchema).toMatchObject({
        required: ['message', 'conversation_id'],
        additionalProperties: false,
    });
    expect(tool?.inputSchema).not.toHaveProperty('properties.confirmed');

    const args = {message: 'Book', conversation_id: conversation};
    const denied = {content: [{type: 'text', text: 'Access denied'}], isError: true};

    principal = 'other-user';
    expect(await page.webmcp.callTool('message_agent', args)).toMatchObject(denied);
    principal = 'owner';
    expect(
        await page.webmcp.callTool('message_agent', {
            ...args,
            conversation_id: 'missing',
        }),
    ).toMatchObject(denied);

    // Terms changed since the saved authorization; no write can take place.
    version = 2;
    fee = 15;
    expect(await page.webmcp.callTool('message_agent', args)).toMatchObject({
        isError: true,
    });
    await expect(page.getByText('Current fee: 15 USD (offer 2)')).toBeVisible();
    expect(commits).toBe(0);

    // The offer changes even between presentation and a human approving it.
    version = 3;
    fee = 20;
    await page.getByRole('button', {name: 'Approve current fee'}).click();
    await expect(page.getByTestId('approval-result')).toHaveText('Approval rejected');
    expect(await page.webmcp.callTool('message_agent', args)).toMatchObject({
        isError: true,
    });
    await expect(page.getByText('Current fee: 20 USD (offer 3)')).toBeVisible();
    expect(commits).toBe(0);

    await page.getByRole('button', {name: 'Approve current fee'}).click();
    await expect(page.getByTestId('approval-result')).toHaveText('Approved');

    // Access is checked again after approval, even with the same conversation ID.
    revoked = true;
    expect(await page.webmcp.callTool('message_agent', args)).toMatchObject(denied);
    await expect(page.getByRole('button', {name: 'Approve current fee'})).toHaveCount(0);
    expect(commits).toBe(0);

    revoked = false;
    expect(await page.webmcp.callTool('message_agent', args)).toMatchObject({
        content: [{type: 'text', text: '{"message":"Booked"}'}],
    });
    await expect(page.getByTestId('authorization-result')).toHaveText('Booked');
    expect(commits).toBe(1);

    // Revocation also applies to the next visit, not just tool registration.
    revoked = true;
    await page.reload();
    await expect
        .poll(async () => (await page.webmcp.tools()).map(({name}) => name))
        .toContain('message_agent');
    expect(await page.webmcp.callTool('message_agent', args)).toMatchObject(denied);
    expect(commits).toBe(1);
});
