import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { createServer, preview } from 'vite';
import { chromium } from 'playwright';

const outDir = process.env.PUBLIC_BUILD;
const screenshots = process.env.PUBLIC_SCREENSHOTS;
if (screenshots) await mkdir(screenshots, { recursive: true });
const options = { host: '127.0.0.1', port: 0 };
const server = outDir
  ? await preview({ build: { outDir }, preview: options })
  : await createServer({ server: options });
if (!outDir) await server.listen();
const origin = 'http://127.0.0.1:' + server.httpServer.address().port;
const browser = await chromium.launch();
try {
  const context = await browser.newContext({ reducedMotion: 'reduce', locale: 'en-US' });
  let loginError = { zh: '用户名或密码错误', en: 'Invalid username or password' };
  let releaseCount = 0;
  let failRelease = false;
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (!url.pathname.startsWith('/api/')) return route.continue();
    if (url.pathname === '/api/auth/login') {
      return route.fulfill({ status: 401, json: { success: false, message: loginError } });
    }
    if (url.pathname.endsWith('/app-releases/latest')) {
      releaseCount++;
      if (failRelease) return route.fulfill({ status: 503 });
      const data = { versionName: '1.7', versionCode: 7, sizeBytes: 2097152,
        downloadUrl: url.pathname.replace('latest', '7/download') };
      return route.fulfill({ json: { success: true, data } });
    }
    return route.fulfill({ json: { success: true, data: {} } });
  });

  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const button = page.locator('.language-switch');
  const verifyLayout = async (name, lang) => {
    for (const width of [320, 351, 375, 390, 481, 540, 721, 768, 821, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      // Let responsive CSS and the framework's resize observer finish before measuring.
      await page.waitForFunction(() => !document.getAnimations().some(a => a instanceof CSSTransition));
      const issues = await page.evaluate(() => {
        const problems = [];
        if (document.documentElement.scrollWidth > innerWidth) problems.push('horizontal scroll');
        for (const el of document.querySelectorAll('header a, header button, header nav, .auth-actions, h1, .app-tab, .button, .auth-entry, .admin-entry, .ant-btn')) {
          const box = el.getBoundingClientRect();
          if (!box.width) continue;
          if (box.left < -1 || box.right > innerWidth + 1 || (!el.matches('.api-entry, .admin-entry') && el.scrollWidth > el.clientWidth + 1))
            problems.push(el.className + ' overflow ' + el.textContent);
        }
        const header = document.querySelector('header');
        for (const link of document.querySelectorAll('.api-entry, .admin-entry')) {
          const icon = link.querySelector('svg').getBoundingClientRect();
          if (icon.right > innerWidth || icon.left < link.querySelector('span').getBoundingClientRect().right - 1) problems.push('arrow overlaps label');
        }
        if (header.firstElementChild.getBoundingClientRect().right > header.lastElementChild.getBoundingClientRect().left)
          problems.push('header overlap');
        for (const el of document.querySelectorAll('header a, .admin-entry, .app-tab, .ant-btn, .game-play, .app-panel .button')) {
          if (el.matches('.brand, .auth-brand') && document.documentElement.lang === 'en') continue;
          const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
          while (walker.nextNode()) {
            if (!walker.currentNode.textContent.trim()) continue;
            const range = document.createRange();
            range.selectNodeContents(walker.currentNode);
            if (range.getClientRects().length > 1) problems.push('wrapped label ' + el.textContent);
          }
        }
        if (document.documentElement.lang === 'zh-CN') {
          for (const el of document.querySelectorAll('.game-copy p > span, .mini-copy p > span')) {
            const range = document.createRange();
            range.selectNodeContents(el);
            if (range.getClientRects().length > 1) problems.push('split phrase ' + el.textContent);
          }
        }
        return problems;
      });
      assert.deepEqual(issues, [], [name, lang, width, ...issues].join(' '));
      if (screenshots && [320, 390, 1440].includes(width)) {
        await page.screenshot({ path: screenshots + '/' + [name, lang, width].join('-') + '.png', fullPage: true });
      }
    }
  };

  await page.goto(origin);
  await page.locator('#download-app[href]').waitFor();
  const zh = await page.locator('main').innerText();
  assert.match(zh, /让飞行，/);
  await verifyLayout('home', 'zh');
  await page.locator('#tab-harmony').click();
  await page.locator('#download-harmony[href]').waitFor();
  const count = releaseCount;
  await button.click();
  assert.match(await page.title(), /Low Altitude Planet/);
  assert.equal(await page.locator('#tab-harmony').getAttribute('aria-selected'), 'true');
  assert.equal(await page.locator('#harmony-download-label').textContent(), 'Download HAP');
  assert.equal(await page.locator('#admin-entry').innerText(), 'Admin sign-in');
  assert.equal(await page.locator('#download-app').getAttribute('href'), '/api/android/app-releases/7/download');
  assert.match(await page.locator('#android-version').textContent(), /v1.7.*Android only/);
  assert.doesNotMatch(await page.locator('main').textContent(), /\p{Script=Han}/u);
  assert.match(await page.locator('#mini p').innerText(), /Explore airspace, meet pilots and share photos\./);
  assert.equal(releaseCount, count);
  await verifyLayout('home', 'en');
  await page.locator('#show-code').click();
  assert.match(await page.locator('#code-dialog[open]').innerText(), /Save WeChat code/);
  await page.locator('#code-dialog .dialog-close').click();
  await page.locator('#tab-ios').click();
  await page.locator('[data-app]').click();
  assert.match(await page.locator('#download-dialog[open]').innerText(), /iOS app/);
  await page.locator('#download-dialog .dialog-dismiss').click();
  await page.locator('#tab-android').click();
  await button.click();
  assert.equal(await page.locator('main').innerText(), zh);
  await button.click();
  await page.locator('#admin-entry').click();
  await page.waitForURL('**/admin/login');
  await page.locator('.auth-entry').waitFor();
  assert.equal(await page.locator('#entry-title').innerText(), 'Welcome back');
  assert.match(await page.title(), /Admin Console/);
  await verifyLayout('login', 'en');
  await button.click();
  assert.equal(await page.locator('.auth-entry h2').innerText(), '欢迎回来');
  await verifyLayout('login', 'zh');
  const user = page.locator('input[type=text]');
  const password = page.locator('input[type=password]');
  const submit = page.locator('button[type=submit]');
  await user.fill('layout-test');
  await submit.click();
  await page.getByText('请输入密码', { exact: true }).waitFor();
  await button.click();
  await page.getByText('Enter password', { exact: true }).waitFor();
  assert.equal(await user.inputValue(), 'layout-test');
  await password.fill('dummy');
  await button.click();
  assert.equal(await password.inputValue(), 'dummy');
  await submit.click();
  await page.getByText(loginError.zh, { exact: true }).waitFor();
  await button.click();
  await submit.click();
  await page.getByText(loginError.en, { exact: true }).waitFor();
  loginError = { zh: '请先完成滑动验证码', en: 'Please complete the captcha first' };
  await submit.click();
  await page.getByText('Slide to verify', { exact: true }).waitFor();
  await page.locator('.close-btn').click();
  await page.reload();
  await page.getByText('Welcome back', { exact: true }).waitFor();
  await page.locator('.back-home').click();
  await page.locator('#download-app[href]').waitFor();
  assert.equal(await page.locator('html').getAttribute('lang'), 'en');
  failRelease = true;
  await page.reload();
  await page.getByText('Try again', { exact: true }).first().waitFor();
  await button.click();
  assert.equal(await page.locator('#download-label').innerText(), '重新获取安装包');
  failRelease = false;
  await page.locator('#download-app').click();
  await page.locator('#download-app[href]').waitFor();
  await page.locator('#admin-entry').click();
  await page.getByText('欢迎回来', { exact: true }).waitFor();
  // Start a fresh visit with the saved language in two mobile browser environments.
  await button.click();
  for (const agent of ['Android MicroMessenger', 'iPhone MicroMessenger']) {
    const mobile = await context.newPage();
    mobile.setDefaultTimeout(8000);
    await mobile.setViewportSize({ width: 320, height: 720 });
    await mobile.addInitScript(value => Object.defineProperty(navigator, 'userAgent', { value }), agent);
    await mobile.goto(origin);
    for (const platform of ['android', 'harmony']) {
      await mobile.locator('#tab-' + platform).click();
      await mobile.locator(platform === 'android' ? '#download-app[href]' : '#download-harmony[href]').click();
      const dialog = mobile.locator('dialog[open]');
      assert.match(await dialog.innerText(), agent.startsWith('iPhone') ? /only/ : /Open in Browser/);
      assert.equal(await dialog.locator('.primary').isVisible(), agent.startsWith('Android'));
      await dialog.locator('.dialog-dismiss').click();
    }
    await mobile.close();
  }
  assert.deepEqual(errors, []);
  console.log('PASS: homepage and sign-in in both languages, 11 widths, form, captcha, downloads, dialogs, navigation and reload (mock APIs).');
} finally {
  await browser.close();
  if (outDir) server.httpServer.close();
  else await server.close();
}
