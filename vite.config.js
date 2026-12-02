import { defineConfig } from 'vite';
import { defaultLocale, t } from './src/i18n/translate.js';

const escapedCharacters = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export default defineConfig({
  base: './',
  plugins: [{
    name: 'weaving-note-localized-html',
    transformIndexHtml(html) {
      return html.replaceAll('{{locale}}', defaultLocale).replace(
        /\{\{t:([a-zA-Z0-9.]+)\}\}/g,
        (_, key) => t(key).replace(/[&<>"']/g, character => escapedCharacters[character]),
      );
    },
  }],
});
