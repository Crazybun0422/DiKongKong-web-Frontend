import { setText } from './language.js';

export function initAndroidDownload(openDialog) {
  const button = document.getElementById('download-app');
  const label = document.getElementById('download-label');
  const status = document.getElementById('android-version');
  const copy = document.getElementById('copy-android-link');
  let current = null, loading = false;
  async function load() {
    if (loading) return;
    loading = true;
    button.setAttribute('aria-busy', 'true');
    setText(label, '获取安装包…', 'Checking for updates…');
    setText(status, '仅支持 Android · 正在获取版本信息', 'Android only · Checking for updates…');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch('/api/android/app-releases/latest', { cache: 'no-store', signal: controller.signal });
      if (!response.ok) throw new Error();
      const result = await response.json();
      if (!result.success) throw new Error();
      current = result.data;
      if (!current) {
        setText(label, '刷新安装包', 'Check again');
        setText(status, '仅支持 Android · 安装包即将上线', 'Android only · Coming soon');
        button.removeAttribute('href'); return;
      }
      // Only link to immutable, published releases on our own server.
      if (!/^\/api\/android\/app-releases\/\d+\/(?:download|versions\/\d+\/[a-f0-9]{64}\.apk)$/.test(current.downloadUrl) || !(current.sizeBytes > 0)) throw new Error();
      button.href = current.downloadUrl;
      button.download = `LowLatitudePlanet-${current.versionCode}.apk`;
      setText(label, '下载 Android APK', 'Download Android APK');
      const version = `v${current.versionName} · ${(current.sizeBytes / 1024 / 1024).toFixed(1)} MB`;
      setText(status, version + ' · 仅支持 Android', version + ' · Android only');
    } catch {
      current = null; button.removeAttribute('href');
      setText(label, '重新获取安装包', 'Try again');
      setText(status, '版本信息暂未获取，点击重试', 'Version unavailable. Tap to retry.');
    } finally { clearTimeout(timeout); loading = false; button.setAttribute('aria-busy', 'false'); }
  }
  button.addEventListener('click', event => {
    if (loading || !current) { event.preventDefault(); if (!loading) load(); return; }
    const wechat = /MicroMessenger/i.test(navigator.userAgent);
    const apple = /iPhone|iPad|iPod/i.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
    if (!wechat && !apple) return; // Stream/resume the APK through the browser, without buffering it in JS.
    event.preventDefault();
    if (apple) {
      setText(document.getElementById('android-download-title'), '仅支持 Android', 'Android only');
      setText(document.getElementById('android-download-tip'),
        '此安装包适用于安卓手机。iOS 版本正在筹备，你也可以通过微信体验低空星球小程序。',
        'This APK is for Android phones. While the iOS app is in development, you can use our WeChat Mini Program.');
    }
    copy.hidden = apple;
    setText(copy, '复制下载地址', 'Copy download link');
    openDialog('android-download-dialog', button);
  });
  button.tabIndex = 0;
  button.addEventListener('keydown', event => { if (event.key === 'Enter' && !button.hasAttribute('href')) { event.preventDefault(); button.click(); } });
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(new URL(current.downloadUrl, location.origin).href);
      setText(copy, '已复制，请在浏览器中打开', 'Link copied. Open in a browser.');
    } catch { setText(copy, '请点击右上角，在浏览器中打开', 'Use the top-right menu to open in a browser.'); }
  });
  load();
}
