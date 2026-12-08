const fs = require('node:fs'), assert = require('node:assert/strict'), { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true });
  fs.mkdirSync('build/community-ranking', { recursive: true });
  try {
    for (const width of [1440, 390]) {
      const page = await browser.newPage({ viewport: { width, height: 940 } }), errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.addInitScript(() => localStorage.setItem('dikongkong_token', 'fixture'));
      const groups = Array.from({ length: 35 }, (_, n) => ({ id: `g${n}`, name: n < 32 ? `低空星球#城市${n}飞友群` : `航拍交流群${n}`, avatar: '', regionLabel: '测试地区' }));
      const defaults = groups.slice(0, 32).map(g => g.id);
      let saved = { useDefault: true, circleIds: [...defaults] }, failNext = false;
      await page.route('**/api/**', async route => {
        const req = route.request(), url = new URL(req.url());
        if (req.resourceType() === 'script') return route.fulfill({ contentType: 'text/javascript', body: '' });
        let data = {};
        if (url.pathname.endsWith('/community-passphrases/admin/circles')) {
          if (req.method() === 'PUT') {
            if (failNext) { failNext = false; return route.fulfill({ status: 500, json: { success: false, message: { zh: '测试保存失败' } } }); }
            const body = req.postDataJSON();
            saved = { useDefault: body.useDefault, circleIds: body.useDefault ? [...defaults] : body.circleIds };
          }
          const filtered = groups.filter(g => g.name.includes(url.searchParams.get('keyword') || ''));
          const p = Number(url.searchParams.get('page') || 0), size = Number(url.searchParams.get('size') || 30);
          data = { ...saved, defaultCircleIds: defaults, items: filtered.slice(p * size, (p + 1) * size), page: p, total: filtered.length };
        } else if (url.pathname.endsWith('/community-passphrases/admin')) {
          data = { date: '2026-11-25', config: { firstCount: 100, firstReward: 0.5, laterReward: 0.2 }, wordCount: 0, stock: { remaining: 100 } };
        } else if (url.pathname.endsWith('/community-passphrases/admin/words')) data = { items: [], page: 1, size: 10, total: 0, nextSerial: 1 };
        return route.fulfill({ json: { success: true, data } });
      });
      await page.goto('http://127.0.0.1:5198/admin/flp-pool#community-passphrase');
      const component = page.locator('.ranking-settings');
      await component.getByText('默认城市群 · 32 个群').waitFor();
      await component.getByRole('button', { name: '选择排名群' }).click();
      const modal = page.locator('.ant-modal-content').filter({ hasText: '选择排名群' });
      await modal.getByText('已选择 32 个群', { exact: true }).waitFor();
      await modal.locator('.ant-table-tbody input[type=checkbox]').first().uncheck();
      await modal.getByText('已选择 31 个群', { exact: true }).waitFor();
      await modal.locator('.ant-pagination-item-2').click();
      await modal.getByText('航拍交流群34', { exact: true }).waitFor();
      await modal.getByPlaceholder('搜索群名称').fill('航拍');
      await page.waitForResponse(r => r.url().includes('keyword=') && r.url().includes('page=0'));
      await modal.locator('.ant-table-row').filter({ hasText: '航拍交流群33' }).locator('input[type=checkbox]').check();
      await modal.getByText('已选择 32 个群', { exact: true }).waitFor();
      await modal.screenshot({ path: `build/community-ranking/admin-selection-${width}.png` });
      failNext = true;
      await modal.getByRole('button', { name: '保存配置', exact: true }).click();
      await page.getByText('测试保存失败', { exact: true }).waitFor();
      assert.equal(await modal.isVisible(), true);
      await modal.getByRole('button', { name: '保存配置', exact: true }).click();
      await modal.waitFor({ state: 'hidden' });
      assert.equal(saved.useDefault, false); assert.equal(saved.circleIds.includes('g0'), false);
      assert.equal(saved.circleIds.includes('g33'), true); assert.equal(saved.circleIds.includes('g31'), true);
      await page.reload();
      await component.getByText('自定义社群 · 32 个群').waitFor();
      await component.getByRole('button', { name: '选择排名群' }).click();
      await modal.getByText('已选择 32 个群', { exact: true }).waitFor();
      await modal.getByText('默认城市群', { exact: true }).click();
      await modal.getByRole('button', { name: '保存配置', exact: true }).click();
      await modal.waitFor({ state: 'hidden' });
      assert.equal(saved.useDefault, true); assert.deepEqual(saved.circleIds, defaults);
      assert.deepEqual(errors, []);
      await page.close();
    }
    console.log('PASS: default scope, cross-page/search selection, save failure, persistence, restore defaults, desktop/mobile UI');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1 });
