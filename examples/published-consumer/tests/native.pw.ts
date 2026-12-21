import {expect, test, type Page} from '@playwright/test';
import {tuiMultiSelect} from '@taiga-ui-labs/playwright';

const SET = 'setDemoTeams';
const READ = 'readDemoTeams';
const TOOLS = [READ, SET];
const AVAILABLE = ['platform', 'design', 'operations'];

function registered(page: Page): Promise<string[]> {
  return page.webmcp.tools({timeout: 3000}).then((tools) => tools.map(({name}) => name).sort());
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

test('disabled and stale options reject mixed requests without partial updates', async ({page}) => {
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

  await page.getByRole('button', {name: 'Remove Design Systems from available teams'}).click();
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

test('route navigation unregisters both tools and remounts clean state', async ({page}) => {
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

test('two mounted controls resolve their own popup and do not share selection', async ({page}) => {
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
      {type: 'text', text: 'Form submission failed:\ntitle: This example title is reserved.'},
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
