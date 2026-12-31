import { setText } from './language.js';

export function initHarmonyDownload(openDialog) {
  const button = document.getElementById('download-harmony');
  const label = document.getElementById('harmony-download-label');
  const status = document.getElementById('harmony-version');
  const copy = document.getElementById('copy-harmony-link');
  let current = null, loading = false;

  async function load() {
    if (loading) return;
    loading = true;
    current = null;
    button.removeAttribute('href');
    button.removeAttribute('download');
    button.setAttribute('aria-busy', 'true');
    setText(label, '获取安装包…', 'Checking for updates…');
    setText(status, '正在获取鸿蒙版本信息', 'Checking for HarmonyOS updates…');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch('/api/harmony/app-releases/latest', { cache: 'no-store', signal: controller.signal });
      if (!response.ok) throw new Error();
      const result = await response.json();
      if (!result.success) throw new Error();
      if (!result.data) {
        setText(label, '刷新安装包', 'Check again');
        setText(status, '鸿蒙安装包尚未发布', 'The HarmonyOS package is not available yet.');
        return;
      }
      const release = result.data;
      // Only use the published HAP on our own server; never an APK or an arbitrary URL.
      if (!/^\/api\/harmony\/app-releases\/\d+\/(?:download|versions\/\d+\/[a-f0-9]{64}\.hap)$/.test(release.downloadUrl)
          || !Number.isFinite(release.sizeBytes) || release.sizeBytes <= 0
          || !Number.isSafeInteger(release.versionCode) || release.versionCode <= 0
          || typeof release.versionName !== 'string' || !release.versionName.trim()) throw new Error();
      current = release;
      button.href = release.downloadUrl;
      button.download = `LowLatitudePlanet-Harmony-${release.versionCode}.hap`;
      setText(label, '下载鸿蒙 HAP', 'Download HAP');
      const version = `v${release.versionName} · ${(release.sizeBytes / 1024 / 1024).toFixed(1)} MB`;
      setText(status, version);
    } catch {
      setText(label, '重新获取安装包', 'Try again');
      setText(status, '版本信息暂未获取，点击重试', 'Version unavailable. Tap to retry.');
    } finally {
      clearTimeout(timeout);
      loading = false;
      button.setAttribute('aria-busy', 'false');
    }
  }

  button.addEventListener('click', event => {
    if (loading || !current) {
      event.preventDefault();
      if (!loading) load();
      return;
    }
    const wechat = /MicroMessenger/i.test(navigator.userAgent);
    const apple = /iPhone|iPad|iPod/i.test(navigator.userAgent)
      || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
    if (!wechat && !apple) return; // Browser streams the HAP, including resumable downloads.
    event.preventDefault();
    if (apple) {
      setText(document.getElementById('harmony-download-title'), '适用于原生鸿蒙', 'HarmonyOS only');
      setText(document.getElementById('harmony-download-tip'),
        'HAP 无法安装在 iPhone 或 iPad 上，可通过微信体验低空星球小程序。',
        'HAP files cannot be installed on iPhones or iPads. Try our WeChat Mini Program instead.');
    }
    copy.hidden = apple;
    setText(copy, '复制下载地址', 'Copy download link');
    openDialog('harmony-download-dialog', button);
  });
  button.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !button.hasAttribute('href')) { event.preventDefault(); button.click(); }
  });
  copy.addEventListener('click', async () => {
    if (!current) return;
    try {
      await navigator.clipboard.writeText(new URL(current.downloadUrl, location.origin).href);
      setText(copy, '已复制，请在浏览器中打开', 'Link copied. Open in a browser.');
    } catch { setText(copy, '请点击右上角，在浏览器中打开', 'Use the top-right menu to open in a browser.'); }
  });
  // Re-entering the tab picks up newly uploaded or switched releases, without polling.
  document.getElementById('tab-harmony').addEventListener('click', load);
  load();
}
