import './publicLanguage.css'

// The static homepage and Vue login page have separate entry points.
const preference = 'skylane.public.locale'

function preferredLanguage() {
  try {
    return localStorage.getItem(preference) === 'en' ? 'en' : 'zh-CN'
  } catch {
    return 'zh-CN'
  }
}

export function bindLanguageSwitch(button, render) {
  function apply(language) {
    document.documentElement.lang = language
    const isEnglish = language === 'en'
    button.textContent = isEnglish ? '中文' : 'EN'
    button.setAttribute('aria-label', isEnglish ? '切换到中文' : 'Switch to English')
    button.lang = isEnglish ? 'zh-CN' : 'en'
    render(language)
  }

  function toggle() {
    const language = document.documentElement.lang === 'en' ? 'zh-CN' : 'en'
    try {
      localStorage.setItem(preference, language)
    } catch {
      // Keep the switch functional on this page even when storage is unavailable.
    }
    apply(language)
  }

  function sync(event) {
    if (event.persisted || event.key === preference) apply(preferredLanguage())
  }

  apply(preferredLanguage())
  button.addEventListener('click', toggle)
  window.addEventListener('pageshow', sync)
  window.addEventListener('storage', sync)
  return () => {
    button.removeEventListener('click', toggle)
    window.removeEventListener('pageshow', sync)
    window.removeEventListener('storage', sync)
  }
}
