const fs = require('fs'), assert = require('assert/strict'), { chromium } = require('playwright');

// Real admin UI with isolated APIs and Tencent SDK events.
(async () => {
  const browser = await chromium.launch();
  fs.mkdirSync('build/circle-coordinates', { recursive: true });
  try {
    for (const width of [1440, 390]) {
      const context = await browser.newContext({ viewport: { width, height: 950 } });
      const page = await context.newPage(), errors = [];
      let saved;
      page.on('pageerror', error => errors.push(error.message));
      await page.addInitScript(() => {
        localStorage.setItem('dikongkong_token', 'fixture');
        const state = window.mapFixture = { maps: [], markers: [] };
        class LatLng {
          constructor(lat, lng) { this.lat = lat; this.lng = lng; }
          getLat() { return this.lat; }
          getLng() { return this.lng; }
        }
        class Map {
          constructor(element, options) { this.options = options; this.events = {}; state.maps.push(this); element.textContent = '地图测试区域'; }
          panTo(position) { this.center = position; }
          setZoom(zoom) { this.zoom = zoom; }
          destroy() { this.destroyed = true; }
        }
        class Marker {
          constructor(options) { Object.assign(this, options); this.events = {}; state.markers.push(this); }
          setPosition(position) { this.position = position; }
          getPosition() { return this.position; }
          setMap(map) { this.map = map; }
        }
        const event = {
          addListener(target, name, callback) { target.events[name] = callback; return { target, name }; },
          removeListener(listener) { delete listener.target.events[listener.name]; },
        };
        window.qq = { maps: { LatLng, Map, Marker, event } };
      });
      const circle = {
        id: 'fixture-circle', name: '测试社群', category: 'REGIONAL_PILOTS', summary: '社群简介',
        description: '社群简介', entryRequirement: '社群简介', coverImage: 'cover.png', showcaseImages: [],
        groupQrImage: 'qr.png', entryMode: 'FREE', joinMethod: 'GROUP_QR', memberCount: 5,
        status: 'APPROVED', listed: true, longitude: 121.345678, latitude: 31.234567,
      };
      await page.route('**/api/**', route => {
        const request = route.request(), url = new URL(request.url());
        if (request.resourceType() === 'script') return route.fulfill({ contentType: 'text/javascript', body: '' });
        let data = { content: [], totalElements: 0, page: 0, size: 10 };
        if (url.pathname === '/api/admin/low-altitude-circles') data = { content: [circle], totalElements: 1, page: 0, size: 10 };
        else if (url.pathname === '/api/admin/low-altitude-circles/fixture-circle') { saved = request.postDataJSON(); Object.assign(circle, saved); data = circle; }
        return route.fulfill({ json: { success: true, data } });
      });
      await page.route('https://apis.map.qq.com/**', route => {
        const callback = new URL(route.request().url()).searchParams.get('callback');
        return route.fulfill({ contentType: 'text/javascript', body: `${callback}(${JSON.stringify({ status: 0, data: [{ title: '搜索测试地点', address: '测试地址', location: { lat: 0, lng: -74.123456 } }] })})` });
      });
      await page.goto('http://127.0.0.1:5194/admin/airspace');
      await page.getByRole('tab', { name: '低空有圈', exact: true }).click();
      await page.getByRole('button', { name: '编辑', exact: true }).click();
      const modal = page.locator('.ant-modal-content').filter({ hasText: '编辑低空有圈' });
      const picker = page.locator('.ant-modal-content').filter({ hasText: '选择社群位置' });
      await modal.waitFor();
      assert.equal(await modal.getByPlaceholder('经度', { exact: true }).count(), 0);
      assert.equal(await modal.locator('.circle-location-value').innerText(), '121.345678, 31.234567');
      await modal.getByRole('button', { name: /地图选点/ }).click();
      await page.waitForFunction(() => window.mapFixture.maps.length === 1);
      await page.evaluate(() => window.mapFixture.maps.at(-1).events.click({ latLng: new window.qq.maps.LatLng(40.123456, -74.123456) }));
      assert.equal(await picker.locator('.circle-location-value').innerText(), '-74.123456, 40.123456');
      await picker.getByRole('button', { name: '使用该位置', exact: true }).click();
      await picker.waitFor({ state: 'hidden' });
      assert.equal(await modal.locator('.circle-location-value').innerText(), '-74.123456, 40.123456');
      assert.equal(await page.evaluate(() => window.mapFixture.maps[0].destroyed), true);
      // Candidate changes must not be committed on cancellation.
      await modal.getByRole('button', { name: /地图选点/ }).click();
      await page.waitForFunction(() => window.mapFixture.maps.length === 2);
      await page.evaluate(() => window.mapFixture.markers.at(-1).events.dragend({ latLng: new window.qq.maps.LatLng(20, 110) }));
      await picker.getByRole('button', { name: /取\s*消/, exact: true }).click();
      await picker.waitFor({ state: 'hidden' });
      assert.equal(await modal.locator('.circle-location-value').innerText(), '-74.123456, 40.123456');
      // Search uses GCJ-02 and preserves zero and negative coordinates.
      await modal.getByRole('button', { name: /地图选点/ }).click();
      await page.waitForFunction(() => window.mapFixture.maps.length === 3);
      await picker.getByPlaceholder('搜索城市、地址或地点').fill('测试');
      await picker.getByRole('button', { name: /搜\s*索/, exact: true }).click();
      await picker.getByRole('button', { name: '搜索测试地点 · 测试地址', exact: true }).click();
      assert.equal(await picker.locator('.circle-location-value').innerText(), '-74.123456, 0.000000');
      await picker.screenshot({ path: `build/circle-coordinates/admin-picker-${width}.png` });
      await picker.getByRole('button', { name: '使用该位置', exact: true }).click();
      await picker.waitFor({ state: 'hidden' });
      await modal.screenshot({ path: `build/circle-coordinates/admin-${width}.png` });
      await modal.getByRole('button', { name: /保\s*存/ }).click();
      await modal.waitFor({ state: 'hidden' });
      assert.equal(saved.longitude, -74.123456); assert.equal(saved.latitude, 0);
      await page.getByRole('button', { name: '编辑', exact: true }).click();
      assert.equal(await modal.locator('.circle-location-value').innerText(), '-74.123456, 0.000000');
      assert.deepEqual(errors, []);
      await context.close();
    }
    console.log('PASS admin desktop/mobile: map click, marker drag, search, confirm/cancel, GCJ coordinates saved and restored.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
