// Run after a Vite build. Pass an alternate dist directory or the published origin for a deployment check.
import assert from 'node:assert/strict'
import path from 'node:path'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { preview } from 'vite'

const target = process.argv[2] || 'dist'
const live = target === 'https://skylane.cn'
const output = process.env.DOC_SCREENSHOTS
const guide = await readFile(new URL('../docs/api/airspace-mcp.md', import.meta.url), 'utf8')
const endpoint = 'https://skylane.cn/mcp'
const server = live ? null : await preview({
  build: { outDir: path.resolve(target) },
  preview: { host: '127.0.0.1', port: 0, open: false },
  logLevel: 'error',
})
const baseURL = live ? target : server.resolvedUrls.local[0]
const browser = await chromium.launch()
try {
  const context = await browser.newContext({ baseURL, reducedMotion: 'reduce' })
  if (live) {
    const get = accept => context.request.get('/mcp', { headers: { Accept: accept }, maxRedirects: 0 })
    const html = await get('text/html')
    assert.equal(html.status(), 302)
    assert.equal(html.headers().location, target + '/docs/api/mcp.html')
    for (const mime of ['text/plain', 'text/markdown']) {
      const response = await get(mime)
      assert.equal(response.status(), 200)
      assert.ok(response.headers()['content-type'].startsWith(mime))
      assert.equal((await response.text()).replace(/\r\n/g, '\n'), guide.replace(/\r\n/g, '\n'))
    }
    assert.equal((await get('text/event-stream')).status(), 405)
    const challenge = await context.request.post('/mcp', {
      headers: { Accept: 'application/json, text/event-stream' },
      data: { jsonrpc: '2.0', id: 1, method: 'initialize', params: {} },
      maxRedirects: 0,
    })
    assert.equal(challenge.status(), 401)
    assert.ok(challenge.headers()['www-authenticate'].includes('/.well-known/oauth-protected-resource/mcp'))
    assert.ok(challenge.headers().link.includes('/docs/api/airspace-mcp.md'))
  }
  const read = async (file, mime) => {
    const response = await context.request.get('/docs/api/' + file)
    assert.equal(response.status(), 200, file)
    if (mime) assert.match(response.headers()['content-type'], mime)
    return response.text()
  }
  const normalized = value => value.replace(/\r\n/g, '\n')
  for (const text of [await read('mcp.txt', /^text\/plain/), await read('airspace-mcp.md', live && /^text\/markdown/)]) {
    assert.equal(normalized(text), normalized(guide))
    assert.ok(text.startsWith('# 低空星球空域查询 MCP'))
    assert.ok(text.slice(0, 256).includes('https://skylane.cn/docs/api/airspace-mcp.md'))
  }
  const config = await read('workbuddy.json', /^application\/json/)
  const bridge = JSON.parse(config).mcpServers['skylane-airspace']
  assert.equal(bridge.type, 'stdio')
  assert.equal(bridge.command, 'npx')
  assert.deepEqual(bridge.args, ['-y', 'mcp-remote@0.21.1', endpoint, '--transport', 'http-only',
    '--host', '127.0.0.1', '--auth-timeout', '120', '--resource', endpoint])
  assert.ok(bridge.timeout > 120000)
  assert.ok(!bridge.headers && !bridge.env)
  const page = await context.newPage()
  const failures = []
  page.on('pageerror', error => failures.push(error.message))
  page.on('response', response => { if (response.status() >= 400) failures.push(response.url()) })
  // Keep copy tests off the system clipboard.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async text => { window.lastCopy = text } },
    })
  })
  for (const [index, file] of ['', 'plugin.html', 'mcp.html'].entries()) {
    await page.goto('/docs/api/' + file)
    const tabs = page.locator('.docs-tabs a')
    assert.deepEqual(await tabs.allTextContents(), ['API接入', '插件接入', 'MCP接入'])
    assert.equal(await tabs.nth(index).getAttribute('aria-current'), 'page')
    assert.equal(await page.locator('.docs-tabs [aria-current]').count(), 1)
    assert.deepEqual(await tabs.evaluateAll(links => links.map(link => new URL(link.href).pathname)),
      ['/docs/api/', '/docs/api/plugin.html', '/docs/api/mcp.html'])
    const ids = await page.locator('.docs-toc a').evaluateAll(links => links.map(link => link.hash))
    assert.ok(ids.length)
    assert.deepEqual(ids, await page.locator('article h2').evaluateAll(nodes => nodes.map(node => '#' + node.id)))
    if (index === 0) {
      const body = await page.locator('article').innerText()
      assert.ok(body.includes('SKYLANE_API_TOKEN') && !body.includes('YOUR_AUTH_TOKEN'))
    }
    if (index !== 1) {
      const lead = page.locator('article > p').first()
      assert.equal(await lead.locator('a[href$="/airspace-mcp.md"]').innerText(), 'airspace-mcp.md')
      assert.equal(await page.locator('head link[type="text/markdown"]').getAttribute('href'), 'https://skylane.cn/docs/api/airspace-mcp.md')
    }
    for (const width of [320, 360, 390, 700, 701, 768, 900, 901, 1024, 1440]) {
      await page.setViewportSize({ width, height: width < 701 ? 844 : 940 })
      if (index === 2 && [320, 390, 701].includes(width)) {
        await page.reload()
        assert.equal(await page.locator('.docs-toc').isVisible(), width > 700)
      }
      const errors = await page.evaluate(() => {
        const bad = [...document.querySelectorAll('.docs-tabs a,.docs-copy,article h1,article h2')]
          .filter(node => node.scrollWidth > node.clientWidth + 1).map(node => node.textContent)
        if (document.documentElement.scrollWidth > innerWidth) bad.push('body')
        return bad
      })
      assert.deepEqual(errors, [], file + ' ' + width + ' ' + errors)
      if (output && index === 2 && [320, 390, 768, 1440].includes(width)) {
        await page.screenshot({ path: path.join(output, String(width) + '.png') })
      }
    }
  }
  const snippets = page.locator('.docs-snippet')
  assert.equal(await snippets.count(), 7)
  for (const [i, snippet] of (await snippets.all()).entries()) {
    const content = (await snippet.locator('code').textContent()).trimEnd()
    if (i === 0) assert.equal(content, endpoint)
    if (i === 1) assert.ok(content.includes('tools/list') && content.includes('WorkBuddy'))
    if (i === 2) assert.equal(content, config.trimEnd())
    if (i > 4) assert.ok(JSON.parse(content).arguments)
    await snippet.locator('button').click()
    assert.equal(await page.evaluate(() => window.lastCopy), content)
  }
  await page.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject() })
  await snippets.first().locator('button').click()
  assert.equal(await page.evaluate(() => getSelection().toString().trim()), endpoint)
  await page.locator('a[href="#section-2"]').click()
  await page.waitForURL('**/mcp.html#section-2')
  const heading = await page.locator('#section-2').boundingBox()
  assert.ok(heading.y >= 0 && heading.y < 80, 'WorkBuddy section must be in view after jumping from the TOC')
  if (output) await page.screenshot({ path: path.join(output, 'workbuddy.png') })
  const raw = await read('mcp.html', /^text\/html/)
  for (const term of ['query_airspace', 'geocode_address', 'reverse_geocode', 'query_temporary_zones',
    '适飞空域', '管制空域', 'recheckRequired=true',
    'query_sky_glow', 'skyGlow.index', 'airspaceMap.mapMarkdown', 'skyGlow.mapMarkdown', 'mapUrl', 'mapExpiresAt', '4 台客户端', '每分钟最多 20 次', '每天最多 1000 次', '自行查询',
    '直接展开图片', 'Base64 数据解码为 PNG', 'content[1].data', 'content[2].data', '图片附件',
    '禁止访问', 'tools/list', 'WorkBuddy', 'mcp-remote@0.21.1']) assert.ok(raw.includes(term), term)
  assert.deepEqual(failures, [])
  console.log('Passed: 3 documents, 10 viewport widths, static text, JSON, TOCs, copy and fallback')
} finally {
  await browser.close()
  await server?.close()
}
