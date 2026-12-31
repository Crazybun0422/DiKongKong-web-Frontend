// Checks the built administration page with local mock accounts only.
import assert from 'node:assert/strict'
import path from 'node:path'
import { chromium } from 'playwright'
import { preview } from 'vite'

const outDir = path.resolve(process.argv[2] || 'dist')
const server = await preview({ build: { outDir }, preview: { host: '127.0.0.1', port: 0, open: false }, logLevel: 'error' })
const baseURL = server.resolvedUrls.local[0]
const browser = await chromium.launch()
const now = 1798719600
const grants = ['Doubao MCP Client', 'WorkBuddy', '第三台测试客户端', 'Desktop'].map((clientName, i) => ({
  clientName, connectionId: String(i + 1).repeat(64), host: '127.0.0.1:' + (31700 + i),
  grantedAt: now - 60 - i, expiresAt: now + 86400, lastUsedAt: i === 2 ? null : now - 30,
}))
const account = { uid: 1, code: 'TEST01', nickname: '飞行测试员', today: 14, total: 17,
  founder: true, blocked: false, number_label: 1, last_used: now - 30, connections: grants.slice() }
const settings = { enabled: true, minuteLimit: 20, dayLimit: 1000, mapEnabled: true, uomEnabled: true,
  djiEnabled: true, temporaryEnabled: true }
const changes = []
const errors = []
try {
  const page = await browser.newPage({ baseURL, viewport: { width: 1370, height: 820 }, reducedMotion: 'reduce' })
  page.on('pageerror', e => errors.push(e.message))
  page.setDefaultTimeout(7500)
  await page.addInitScript(() => localStorage.setItem('dikongkong_token', 'admin-test'))
  await page.route('**/*', async route => {
    const url = new URL(route.request().url())
    if (url.origin !== new URL(baseURL).origin) return route.abort()
    if (!url.pathname.startsWith('/api/')) return route.continue()
    if (url.pathname.startsWith('/api/auth/')) return route.fulfill({ json: { username: 'MCP 测试', skin: 'default' } })
    if (url.pathname === '/api/admin/mcp') {
      const latest = account.connections[0]
      return route.fulfill({ json: { settings, resource: 'https://skylane.cn/mcp', serverTime: now, maxConnections: 4,
        activeUsers: 1, mapReady: true, callbacks: [], uomVersion: 'fixture',
        metrics: [{ tool: 'query_sky_glow', outcome: 'OK', calls: 14, today: 14, duration: 1200 }],
        members: [{ ...account, client: latest?.clientName, host: latest?.host, granted: latest?.grantedAt, expires: latest?.expiresAt }] } })
    }
    if (url.pathname === '/api/admin/mcp/1/revoke' && route.request().method() === 'POST') {
      const id = url.searchParams.get('connectionId')
      changes.push(id)
      account.connections = account.connections.filter(c => c.connectionId !== id)
      return route.fulfill({ json: { success: true } })
    }
    return route.fulfill({ json: {} })
  })
  const shot = async name => {
    await page.evaluate(async () => {
      await document.fonts.ready
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      await Promise.all(document.getAnimations().filter(a => Number.isFinite(a.effect?.getComputedTiming().endTime))
        .map(a => a.finished.catch(() => {})))
    })
    if (process.env.MCP_SHOTS) await page.screenshot({ path: path.join(process.env.MCP_SHOTS, name + '.png') })
    const sizes = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth])
    console.log(name, sizes)
    if (sizes[0] > sizes[1]) console.log(await page.evaluate(() => [...document.querySelectorAll('body *')]
      .filter(n => n.getBoundingClientRect().right > innerWidth + 2).slice(0, 5)
      .map(n => [n.tagName, String(n.className).slice(0, 45), n.getBoundingClientRect().right])))
    assert.ok(sizes[0] <= sizes[1])
  }
  await page.goto('/admin/mcp')
  const row = page.locator('.ant-table-row').filter({ hasText: '飞行测试员' })
  await row.waitFor()
  assert.equal(await page.locator('.summary strong').first().textContent(), '1')
  await page.getByLabel('搜索用户授权').fill('workbuddy')
  await row.getByText('管理 4 台').click()
  const devices = page.locator('.mcp-device')
  await devices.nth(3).waitFor()
  await shot('admin-devices')
  await page.setViewportSize({ width: 375, height: 820 })
  await shot('admin-devices-375')
  const device = devices.filter({ hasText: '第三台测试客户端' })
  await device.getByText('解除授权').click()
  const dialog = page.locator('.ant-modal-confirm')
  await dialog.getByText(/第三台测试客户端/).waitFor()
  await dialog.getByRole('button', { name: '解除授权' }).click()
  await row.getByText('管理 3 台').waitFor()
  assert.deepEqual(changes, [grants[2].connectionId])
  assert.equal(await devices.count(), 3)
  await page.locator('.ant-modal-close').first().click()
  await page.getByText('调用统计', { exact: true }).click()
  await page.locator('.ant-table-row').filter({ hasText: '火烧云分布与指数' }).waitFor()
  await page.getByText('服务设置', { exact: true }).click()
  await page.getByText('每人每日上限', { exact: true }).waitFor()
  assert.deepEqual(await page.locator('input[role=spinbutton]').evaluateAll(rows =>
    rows.map(r => [r.value, r.getAttribute('aria-valuemax')])), [['20', '20'], ['1000', '1000']])
  await shot('admin-limits-375')
  assert.deepEqual(errors, [])
  console.log('PASS member count, all-client search, individual revocation, glow metrics, limit controls, narrow layout')
} finally {
  await browser.close()
  await server.close()
}
