import {expect, test} from '@playwright/test';
import {tuiMultiSelect} from '@taiga-ui-labs/playwright';

test('keyboard and harness controls work without native WebMCP', async ({page}) => {
    await page.goto('/teams');
    const multi = tuiMultiSelect(page.getByTestId('teams-field'));
    await expect(page.webmcp.tools({timeout: 3000})).rejects.toThrow();
    await expect(multi.input).toHaveAccessibleName('Teams');
    await multi.input.focus();
    await multi.input.press('ArrowDown');
    await expect(multi.input).toHaveAttribute('aria-expanded', 'true');
    await multi.input.press('Escape');
    await expect(multi.input).toHaveAttribute('aria-expanded', 'false');
    await multi.selectOption('Platform');
    await expect(multi.chips).toHaveText(['Platform']);
});
