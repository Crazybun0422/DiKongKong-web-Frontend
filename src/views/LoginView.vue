<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { messages } from '../i18n'
import { bindLanguageSwitch } from '../i18n/publicLanguage'
import AdminAuthPanel from '../components/AdminAuthPanel.vue'
import brandLogo from '../landing/assets/logo.png'
import planetImage from '../landing/assets/orbit-and-map-fallback-v4.webp'
import planetVideo from '../landing/assets/orbit-and-map-v4.mp4'

const planetPlaying = ref(false)
const languageSwitch = ref()
// Only the public login flow follows the homepage preference.
const { t, locale } = useI18n({ useScope: 'local', inheritLocale: false, locale: 'zh-CN', messages })
const previousLang = document.documentElement.lang
const previousTitle = document.title
let unbind
onMounted(() => {
  unbind = bindLanguageSwitch(languageSwitch.value, language => {
    locale.value = language
    document.title = t('loginPage.title')
  })
})
onBeforeUnmount(() => {
  unbind?.()
  document.documentElement.lang = previousLang
  document.title = previousTitle
})
</script>

<template>
  <div class="auth-page">
    <header class="auth-header">
      <a class="auth-brand" href="/"><img :src="brandLogo" alt="" /><span>{{ t('loginPage.brand') }}</span></a>
      <div class="auth-actions">
        <a class="back-home" href="/">{{ t('loginPage.home') }} <span aria-hidden="true">↗</span></a>
        <button ref="languageSwitch" type="button" class="language-switch" lang="en" aria-label="Switch to English">EN</button>
      </div>
    </header>
    <main class="auth-main">
      <div class="auth-planet" aria-hidden="true">
        <img :src="planetImage" alt="" :class="{ 'is-playing': planetPlaying }" />
        <video :src="planetVideo" autoplay muted loop playsinline preload="auto" disablepictureinpicture
          :class="{ 'is-playing': planetPlaying }" @playing="planetPlaying = true" @error="planetPlaying = false" />
      </div>
      <section class="auth-story" aria-labelledby="auth-title">
        <span class="auth-eyebrow">LOW ALTITUDE PLANET / ADMIN</span>
        <h1 id="auth-title">{{ t('loginPage.headline') }}<br /><span>{{ t('loginPage.highlight') }}</span></h1>
        <p>{{ t('loginPage.intro') }}<br />{{ t('loginPage.detail') }}</p>
      </section>
      <section class="auth-entry" aria-labelledby="entry-title">
        <span class="entry-badge"><i aria-hidden="true"></i> {{ t('loginPage.badge') }}</span>
        <h2 id="entry-title">{{ t('loginPage.welcome') }}</h2>
        <p class="entry-description">{{ t('loginPage.description') }}</p>
        <AdminAuthPanel />
        <p class="auth-note">{{ t('loginPage.note') }}</p>
      </section>
    </main>
    <footer class="auth-footer"><span>{{ t('loginPage.title') }}</span><a href="https://beian.miit.gov.cn/" target="_blank" rel="noopener">苏ICP备2025183953号-2</a></footer>
  </div>
</template>

<style scoped>
.auth-page { overflow-x: clip; min-height: 100vh; min-height: 100dvh; display: flex; flex-direction: column; width: min(1280px, calc(100% - 96px)); margin: auto; }
.auth-header { min-height: 98px; display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid var(--admin-line); gap: 16px; }
.auth-brand { display: flex; align-items: center; gap: 13px; color: var(--admin-text); font-size: 23px; font-weight: 650; letter-spacing: 2px; }
.auth-brand img { width: 48px; height: 48px; border-radius: 50%; }
.back-home { color: var(--admin-muted); display: flex; gap: 16px; align-items: center; min-height: 44px; font-size: 13px; }
.back-home span { color: var(--admin-lime); font-size: 22px; }
.auth-main { position: relative; isolation: isolate; flex: 1; display: grid; grid-template-columns: minmax(0, 1fr) 420px; align-items: center; gap: 8%; padding: 64px 0; }
.auth-story { position: relative; min-height: 490px; isolation: isolate; }
.auth-eyebrow { color: var(--admin-muted); font-size: 11px; letter-spacing: 3px; }
.auth-story h1 { font-size: clamp(40px, 4vw, 60px); line-height: 1.3; font-weight: 600; letter-spacing: -2px; margin: 26px 0 20px; }
.auth-story h1 span { color: var(--admin-lime); }
.auth-story p { font-size: 18px; line-height: 1.9; color: var(--admin-muted); }
.auth-planet { position: absolute; z-index: -1; width: 1040px; max-width: none; aspect-ratio: 4 / 3; left: 50%; top: 50%; transform: translate(-50%, -50%); opacity: .75; pointer-events: none; mask-image: radial-gradient(ellipse, black 40%, transparent 73%); }
.auth-planet img, .auth-planet video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; }
.auth-planet video { opacity: 0; }
.auth-planet video.is-playing { opacity: 1; }
.auth-planet img.is-playing { visibility: hidden; }
.auth-entry { background: var(--admin-surface); border: 1px solid var(--admin-border); border-radius: 16px; padding: 34px; }
.entry-badge { color: var(--admin-muted); font-size: 12px; display: flex; align-items: center; gap: 8px; }
.entry-badge i { width: 6px; height: 6px; border-radius: 50%; background: var(--admin-lime); }
.auth-entry h2 { font-size: 30px; font-weight: 550; margin: 26px 0 10px; }
.entry-description { color: var(--admin-muted); font-size: 13px; margin-bottom: 24px; }
.auth-note { color: var(--admin-muted); font-size: 11px; margin: 24px 0 0; padding-top: 20px; border-top: 1px solid var(--admin-line); }
.auth-footer { border-top: 1px solid var(--admin-line); display: flex; justify-content: space-between; gap: 12px; padding: 24px 0; color: var(--admin-muted); font-size: 12px; }
.auth-footer a { color: inherit; }
@media (max-width: 960px) { .auth-page { width: calc(100% - 48px); } .auth-main { gap: 32px; grid-template-columns: minmax(0,1fr) 380px; } .auth-story h1 { font-size: clamp(34px, 5.1vw, 40px); } }
@media (max-width: 720px) { .auth-page { width: calc(100% - 32px); } .auth-header { min-height: 76px; } .auth-brand { font-size: 18px; gap: 10px; } .auth-brand img { width: 40px; height: 40px; } .auth-main { grid-template-columns: minmax(0,1fr); gap: 28px; padding: 32px 0; } .auth-story { min-height: 0; } .auth-eyebrow { font-size: 9px; letter-spacing: 2px; } .auth-story h1 { font-size: 34px; margin: 16px 0 0; } .auth-story p, .auth-planet { display: none; } .auth-entry { padding: 24px; width: 100%; max-width: 460px; justify-self: center; } .auth-entry h2 { font-size: 26px; margin-top: 20px; } .auth-footer { flex-wrap: wrap; font-size: 11px; } }
.auth-actions { display: flex; align-items: center; gap: 28px; white-space: nowrap; }
.auth-brand img { flex: none; }
.auth-brand, .auth-story h1, .auth-footer > * { white-space: nowrap; }
.auth-brand:lang(en) { letter-spacing: 0; }
.auth-story h1:lang(en) { letter-spacing: -.035em; }
@media (max-width: 520px) {
  .auth-header { gap: 8px; }
  .auth-actions { gap: 12px; }
  .auth-brand:lang(en) { white-space: normal; font-size: 16px; line-height: 1.15; text-wrap: balance; }
  .back-home { gap: 5px; }
}
@media (max-width: 380px) {
  .auth-brand { font-size: 16px; gap: 6px; }
  .auth-brand img { width: 34px; height: 34px; }
  .auth-actions { gap: 8px; }
  .auth-actions .language-switch { min-width: 44px; padding-inline: 6px; }
  .auth-entry { padding-inline: 18px; }
}
</style>
