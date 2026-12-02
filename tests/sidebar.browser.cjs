// Run with Playwright installed, or supply GPF_PLAYWRIGHT_PATH to its module.
const { chromium } = require(process.env.GPF_PLAYWRIGHT_PATH || 'playwright');
const assert = require('node:assert/strict');
const path = require('node:path');

(async () => {
  const extension = path.resolve(__dirname, '..');
  const context = await chromium.launchPersistentContext('', {
    executablePath: process.env.GPF_CHROMIUM_PATH || undefined,
    headless: true,
    ignoreDefaultArgs: ['--disable-extensions'],
    args: ['--disable-extensions-except=' + extension, '--load-extension=' + extension]
  });
  try {
    const errors = [];
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    await context.route('https://gemini.google.com/**', route => route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html><head><style>
        body { margin:0; background:#131314; color:#e3e3e3; font:14px Arial; }
        side-navigation-v2 { display:flex; width:308px; min-height:100vh; background:#1e1f20; }
        #rail { flex:0 0 88px; }
        #history { width:220px; min-width:0; }
        header { padding:24px 8px; }
        ul { list-style:none; margin:0; padding:0 8px; }
        a { display:block; padding:10px; color:inherit; text-decoration:none; }
        .collapsed { width:88px; }
        .collapsed #history { display:none; }
      </style></head><body class="dark-theme">
        <side-navigation-v2><div id="rail">Gemini</div><section id="history">
        <header><a href="/u/1/app">New chat</a><p>Library</p><p>Notebooks</p></header>
        <h3>All</h3><ul><li><a href="/u/1/app/alpha">Silent Chat Test</a></li>
        <li><a href="/app/beta">Another chat</a></li></ul></section></side-navigation-v2>
        <main><model-response><a href="/app/private">Transcript link</a></model-response></main>
      </body></html>`
    }));
    await page.goto('https://gemini.google.com/u/1/app/alpha');
    const tree = page.locator('gemini-project-folders');
    await tree.getByRole('heading', { name: 'Projects' }).waitFor();
    assert.equal(await tree.evaluate(node => node.parentElement.id), 'history');
    const panelBounds = await tree.boundingBox();
    const headerBounds = await page.locator('header').boundingBox();
    assert(panelBounds.x >= 88 && panelBounds.width >= 180);
    assert(panelBounds.y >= headerBounds.y + headerBounds.height);
    assert(await tree.getByRole('button', { name: 'Create your first project' }).isVisible());

    await page.getByRole('link', { name: 'Silent Chat Test' }).focus();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Create project', exact: true }).click();
    await dialog.getByLabel('Project name').fill('Research');
    await dialog.getByRole('button', { name: 'Create & move', exact: true }).click();
    await dialog.waitFor({ state: 'hidden' });
    const research = tree.locator('.select').filter({ hasText: 'Research' });
    await research.waitFor();
    await research.click();
    assert(await page.getByRole('link', { name: 'Silent Chat Test' }).isVisible());
    assert(!(await page.getByRole('link', { name: 'Another chat' }).isVisible()));

    await page.evaluate(() => document.querySelector('side-navigation-v2').classList.add('collapsed'));
    await tree.waitFor({ state: 'detached' });
    await page.evaluate(() => document.querySelector('side-navigation-v2').classList.remove('collapsed'));
    await tree.waitFor({ state: 'visible' });
    assert.equal(await tree.count(), 1);
    await page.evaluate(() => document.querySelector('gemini-project-folders').remove());
    await tree.waitFor({ state: 'visible' });
    assert.equal(await tree.evaluate(node => node.parentElement.id), 'history');
    await page.evaluate(() => {
      const sidebar = document.querySelector('side-navigation-v2');
      sidebar.replaceWith(sidebar.cloneNode(true));
    });
    await tree.getByRole('heading', { name: 'Projects' }).waitFor();
    assert.equal(await tree.count(), 1);
    assert.equal(await tree.evaluate(node => node.parentElement.id), 'history');
    await page.getByRole('link', { name: 'Transcript link' }).hover();
    assert.equal(await page.locator('gemini-project-action').count(), 0);
    assert.deepEqual(errors, []);
    if (process.env.GPF_SCREENSHOT_PATH) await page.screenshot({ path: process.env.GPF_SCREENSHOT_PATH });
    console.log('Passed sidebar column placement, empty state, create-and-assign, filtering, collapse/expand, remount, clone cleanup, and transcript exclusion.');
  } finally {
    await context.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
