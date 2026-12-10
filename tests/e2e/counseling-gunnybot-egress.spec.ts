/**
 * Handoff of 22 Oct 26, D-10: GunnyBot on a counseling draft, with the
 * network log open. The acceptance line reads "zero requests leave the
 * app's origin, or the warning displays first". This test holds both:
 * every request the page makes while a worksheet is drafted, the panel
 * opened, a question sent and the proofread checklist opened stays on
 * the app's own origin, and the panel states what leaves before a send
 * is possible. With no API key the send is refused in the browser.
 *
 * POA&M 05: GunnyBot is built in only with GENAI_ENABLED=true at build
 * time. Run this spec with the same variable set as the build under test:
 *   GENAI_ENABLED=true npm run build && GENAI_ENABLED=true npm run test:e2e
 * The first test exercises the assistant and runs only against such a
 * build. The second holds the default build (every deployed build): no
 * GunnyBot control, the notice in Settings, and nothing leaves the origin.
 */
import { test, expect } from '@playwright/test';
import { enterApp, collectErrors } from './helpers';

const ORIGIN = new URL(process.env.E2E_BASE_URL ?? 'http://127.0.0.1:4173/').origin;
const GENAI_BUILD = process.env.GENAI_ENABLED === 'true';

test('GunnyBot on a counseling worksheet: the scope line shows, review is closed, nothing leaves the origin', async ({ page }) => {
  test.skip(!GENAI_BUILD, 'GunnyBot is built in only with GENAI_ENABLED=true; the default build is held by the next test');
  const errors = collectErrors(page);
  const offOrigin: string[] = [];
  page.on('request', (req) => {
    const url = req.url();
    if (url.startsWith('data:') || url.startsWith('blob:') || url.startsWith(ORIGIN)) return;
    offOrigin.push(`${req.method()} ${url}`);
  });

  await enterApp(page);
  await page.getByRole('button', { name: 'Counseling Worksheets', exact: true }).first().click();
  await page.getByRole('button', { name: 'Counseling Worksheet', exact: true }).first().click();
  await expect(page.getByTestId('counseling-step-2')).toBeVisible();

  // Counseling content a tester would worry about: a name and an EDIPI.
  await page.getByLabel('Last name').first().fill('PLACEHOLDER');
  await page.getByLabel('EDIPI').first().fill('1234567890');

  // The panel, from the header button. The scope line is visible before
  // anything can be sent, and names the worksheet.
  await page.getByRole('button', { name: 'Open GunnyBot assistant' }).click();
  const panel = page.getByRole('dialog', { name: 'GunnyBot' });
  await expect(panel).toBeVisible();
  await expect(panel.getByTestId('gunnybot-scope')).toHaveText(/Counseling Worksheet is not sent/);
  await expect(panel.getByTestId('gunnybot-destination')).toHaveText(/^Sends to /);

  // A send with no key stops in the browser.
  await panel.getByPlaceholder('Ask a format or policy question...').fill('What goes in block 12?');
  await panel.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText('Add your API key', { exact: true })).toBeVisible();
  await panel.getByRole('button', { name: 'Close' }).click();
  await expect(panel).toBeHidden();

  // The proofread checklist: the review is closed on a worksheet.
  await page.getByRole('button', { name: 'Review', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Proofread' }).click();
  const proofread = page.getByRole('dialog').filter({ hasText: 'GunnyBot review' });
  await expect(proofread).toBeVisible();
  await expect(proofread.getByTestId('gunnybot-review-closed')).toHaveText(/none of its fields are sent/);
  await expect(proofread.getByRole('button', { name: /Run GunnyBot review/ })).toHaveCount(0);

  expect(offOrigin, offOrigin.join('\n')).toEqual([]);
  expect(errors, errors.join('\n')).toEqual([]);
});

test('default build: no GunnyBot control, the notice in Settings, stored assistant settings cleared, nothing leaves the origin', async ({ page }) => {
  test.skip(GENAI_BUILD, 'holds the default build (GENAI_ENABLED unset)');
  const errors = collectErrors(page);
  const offOrigin: string[] = [];
  page.on('request', (req) => {
    const url = req.url();
    if (url.startsWith('data:') || url.startsWith('blob:') || url.startsWith(ORIGIN)) return;
    offOrigin.push(`${req.method()} ${url}`);
  });
  // What an earlier build left behind: the saved proxy URL.
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('gunnybot.proxy.v1', JSON.stringify({ genaimil: 'http://helper.invalid/api' }));
      sessionStorage.setItem('gunnybot-key-genaimil', 'stale');
      sessionStorage.setItem('seeded', '1');
    }
  });

  await enterApp(page);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('gunnybot.proxy.v1'))).toBeNull();
  expect(await page.evaluate(() => sessionStorage.getItem('gunnybot-key-genaimil'))).toBeNull();

  await page.getByRole('button', { name: 'Counseling Worksheets', exact: true }).first().click();
  await page.getByRole('button', { name: 'Counseling Worksheet', exact: true }).first().click();
  await expect(page.getByTestId('counseling-step-2')).toBeVisible();
  await page.getByLabel('Last name').first().fill('PLACEHOLDER');
  await page.getByLabel('EDIPI').first().fill('1234567890');

  await expect(page.getByRole('button', { name: 'Open GunnyBot assistant' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Review', exact: true }).click();
  await expect(page.getByRole('menuitem', { name: /GunnyBot/ })).toHaveCount(0);
  await page.getByRole('menuitem', { name: 'Proofread' }).click();
  const proofread = page.getByRole('dialog').filter({ hasText: 'Proofread' });
  await expect(proofread).toBeVisible();
  await expect(proofread.getByText(/GunnyBot/)).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(proofread).toBeHidden();

  await page.getByRole('button', { name: 'Settings and feedback' }).click();
  await expect(page.getByRole('menuitem', { name: /GunnyBot/ })).toHaveCount(0);
  await page.getByRole('menuitem', { name: 'Settings' }).click();
  const settings = page.getByRole('dialog', { name: 'Settings' });
  await expect(settings).toBeVisible();
  await settings.getByRole('tab', { name: 'Assistant' }).click();
  const notice = settings.getByTestId('gunnybot-notice');
  await expect(notice.getByRole('heading', { name: 'GunnyBot helper not yet available' })).toBeVisible();
  await expect(notice).toContainText('The helper is not available for download until this app is approved for official use.');
  await expect(notice).toContainText('How it would work: the helper runs only on your computer, talks only to GenAI.mil, and keeps your key in memory only.');
  const panel = settings.getByRole('tabpanel');
  await expect(panel.locator('input, textarea, select, a, button')).toHaveCount(0);
  await expect(panel).not.toContainText(/proxy|API key|Test connection|SSNs/i);

  expect(offOrigin, offOrigin.join('\n')).toEqual([]);
  expect(errors, errors.join('\n')).toEqual([]);
});
