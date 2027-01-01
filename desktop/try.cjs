// Opens a built app, saves invented data, closes it, and checks that everything is there again: `node desktop/try.cjs PATH-TO-APP`. Needs playwright-core.
const { _electron } = require('playwright-core');
const assert = require('node:assert/strict'), { mkdtempSync, readFileSync, rmSync } = require('node:fs'), { tmpdir } = require('node:os'), { join } = require('node:path');

const home = mkdtempSync(join(tmpdir(), 'los-')), [, , executablePath, ...args] = process.argv;
const open = async () => { const app = await _electron.launch({ executablePath, args, env: { ...process.env, LIFEOS_HOME: home } }), page = await app.firstWindow(); page.on('pageerror', e => { throw e; }); await page.getByText('Add reminder').waitFor(); return [app, page]; };
const go = async (page, path) => { await page.goto(`lifeos://app${path}`); await page.waitForTimeout(1500); };
const api = (page, body) => page.evaluate(async b => (await fetch('/api/setup', b && { method: 'PUT', body: JSON.stringify(b) })).json(), body);

(async () => {
  let [app, page] = await open();
  await page.getByText('Add reminder').click(); await page.waitForTimeout(500);
  await page.keyboard.type('Invented reminder tomorrow 5pm'); await page.keyboard.press('Enter'); await page.waitForTimeout(1500);
  await page.keyboard.press('?'); await page.waitForTimeout(500); assert.match(await page.innerText('dialog[open]'), process.platform === 'darwin' ? /Cmd\+Z/ : /Ctrl\+Z/); await page.keyboard.press('Escape');
  await go(page, '/setup/'); await page.screenshot({ path: 'setup.png' });
  assert.equal((await api(page, { USDA_API_KEY: 'invented-key' })).set?.USDA_API_KEY, true, 'the key was not saved');
  assert.ok(!readFileSync(join(home, 'connections')).includes('invented-key'), 'the key can be read in the file');
  await go(page, '/food/'); await page.screenshot({ path: 'food.png' });
  await go(page, '/habits/'); await page.locator('input[data-t=read]').first().check(); await page.waitForTimeout(1500); await page.screenshot({ path: 'habits.png' });
  await app.close();
  for (const d of ['Local Storage', 'IndexedDB']) rmSync(join(home, d), { recursive: true, force: true });   // only LifeOS's own file is left

  [app, page] = await open();
  assert.equal((await api(page)).set.USDA_API_KEY, true, 'the key did not come back');
  await go(page, '/#plan'); assert.match(await page.innerText('#main'), /Invented reminder/); await page.screenshot({ path: 'plan.png' });
  await go(page, '/habits/'); assert.ok(await page.locator('input[data-t=read]').first().isChecked(), 'the habit did not come back');
  await app.close(); console.log('Everything came back.');
})().catch(e => { console.error(e); process.exit(1); });
