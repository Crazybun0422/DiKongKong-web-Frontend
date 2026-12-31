import { bindLanguageSwitch } from '../i18n/publicLanguage.js';

// Keep the Chinese HTML usable without JavaScript. Only translate text leaves,
// never replace an icon, a line break, or an interactive element.
const text = new Map();

export function setText(element, zh, en = zh) {
  text.set(element, { 'zh-CN': zh, en });
  element.textContent = document.documentElement.lang === 'en' ? en : zh;
}

export function initLanguage() {
  for (const element of document.querySelectorAll('[data-en]')) {
    text.set(element, { 'zh-CN': element.textContent, en: element.dataset.en });
  }
  const attributes = [];
  for (const name of ['aria-label', 'alt', 'content', 'download']) {
    const translated = 'data-en-' + name;
    for (const element of document.querySelectorAll('[' + translated + ']')) {
      attributes.push({ element, name, 'zh-CN': element.getAttribute(name), en: element.getAttribute(translated) });
    }
  }
  bindLanguageSwitch(document.querySelector('.language-switch'), language => {
    for (const [element, copy] of text) {
      if (element.textContent !== copy[language]) element.textContent = copy[language];
    }
    for (const attr of attributes) attr.element.setAttribute(attr.name, attr[language]);
  });
}
