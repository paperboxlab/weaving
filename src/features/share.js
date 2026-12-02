import { t } from '../i18n/translate.js';
import { editor, format } from '../editor/elements.js';
import { formats } from '../editor/formats.js';
import { graphemeSegmenter } from '../editor/layout-model.js';
import { applyFormat } from '../editor/editor-controller.js';
import {
  appearanceSelects,
  appearanceToggles,
  applyAppearance,
  appearanceSelectValue,
} from './settings.js';
import { sharePrefix, sharedWeavingNote } from './share-mode.js';

(() => {
  const maxLinkLength = 2000;
  const maxDocumentBytes = 128 * 1024;
  const originalHash = location.hash;
  const layoutToggles = ['paragraph-indent', 'skip-wrap-space', 'auto-punctuation',
    'pack-characters', 'keep-parentheses'];

  const dialog = document.querySelector('#share-weaving-note');
  const includeAppearance = document.querySelector('#share-appearance');
  const urlField = document.querySelector('#share-url');
  const status = document.querySelector('#share-status');
  const copy = document.querySelector('#share-copy');
  const writeNewNote = document.querySelector('#write-new-note');
  const sharedStatus = document.querySelector('#shared-status');
  const editorUrl = new URL(location.href);
  editorUrl.search = '';
  editorUrl.hash = '';
  let generation = 0;

  window.addEventListener('hashchange', () => {
    if (
      location.hash !== originalHash &&
      (sharedWeavingNote || location.hash.startsWith(sharePrefix))
    ) {
      location.reload();
    }
  });

  if (sharedWeavingNote) {
    document.documentElement.classList.add('shared-weaving-note');
    document.querySelector('#editor').readOnly = true;
    document.querySelector('.weaving-note').hidden = true;
    const writeUrl = new URL(editorUrl);
    writeUrl.searchParams.set('write', 'new');
    writeNewNote.href = writeUrl.href;
    writeNewNote.hidden = false;
    sharedStatus.hidden = false;
    sharedStatus.textContent = t('share.loadingShared');
    document.title = t('share.sharedTitle');
    document.addEventListener('DOMContentLoaded', loadSharedNote, { once: true });
  }

  async function compress(data) {
    const stream = new Blob([data]).stream().pipeThrough(new CompressionStream('deflate'));
    const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
    if (bytes.length > maxLinkLength) return '';
    return btoa(String.fromCharCode(...bytes))
      .replaceAll('+', '-')
      .replaceAll('/', '_')
      .replace(/=+$/, '');
  }

  async function decompress(encoded) {
    if (!/^[A-Za-z0-9_-]+$/.test(encoded) || encoded.length > maxLinkLength) throw new Error();
    const binary = atob(encoded.replaceAll('-', '+').replaceAll('_', '/'));
    const bytes = Uint8Array.from(binary, character => character.charCodeAt(0));
    const reader = new Blob([bytes])
      .stream()
      .pipeThrough(new DecompressionStream('deflate'))
      .getReader();
    const chunks = [];
    let size = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxDocumentBytes) {
        await reader.cancel();
        throw new Error();
      }
      chunks.push(value);
    }
    return JSON.parse(await new Blob(chunks).text());
  }

  async function loadSharedNote() {
    try {
      const [version, text, paperSize, options, , appearance] = await decompress(
        originalHash.slice(sharePrefix.length)
      );
      if (version !== 1 || typeof text !== 'string' || typeof paperSize !== 'string'
        || !Object.hasOwn(formats, paperSize)
        || !Array.isArray(options)) throw new Error();
      format.value = paperSize;
      layoutToggles.forEach((id, index) => {
        document.getElementById(id).checked = options[index] === true;
      });
      if (Array.isArray(appearance)) {
        [...appearanceSelects, ...appearanceToggles].forEach((id, index) => {
          const control = document.getElementById(id);
          const value = appearance[index];
          if (control.type === 'checkbox') {
            if (typeof value !== 'boolean') return;
            control.checked = value;
          } else {
            const selected = appearanceSelectValue(control, value);
            if (![...control.options].some(option => option.value === selected)) return;
            control.value = selected;
          }
          applyAppearance(control);
        });
      }
      document.querySelector('#show-wrap-spaces').checked = false;
      editor.value = text;
      editor.setSelectionRange(0, 0);
      document.querySelector('.weaving-note').hidden = false;
      applyFormat();
      sharedStatus.textContent = t('share.readOnly');
    } catch {
      sharedStatus.textContent = t('share.invalidLink');
    }
  }

  async function updateLink() {
    const request = ++generation;
    copy.disabled = true;
    urlField.disabled = true;
    try {
      const options = layoutToggles.map(id => document.getElementById(id).checked);
      if (!editor.value.trim()) {
        showLinkError(t('share.empty'));
        return;
      }
      const text = editor.value;
      const paperSize = format.value;
      const appearance = includeAppearance.checked ? [
        ...appearanceSelects.map(id => document.getElementById(id).value),
        ...appearanceToggles.map(id => document.getElementById(id).checked),
      ] : null;
      const encoder = new TextEncoder();
      const url = new URL(editorUrl);

      async function makeLink(body) {
        // Keep the retired first-page slot so version 1 links retain their shape.
        const payload = [1, body, paperSize, options, []];
        if (appearance) payload.push(appearance);
        const data = encoder.encode(JSON.stringify(payload));
        const encoded = data.byteLength <= maxDocumentBytes ? await compress(data) : '';
        if (!encoded) return '';
        url.hash = sharePrefix + encoded;
        return url.href.length <= maxLinkLength ? url.href : '';
      }

      const link = await makeLink(text);
      if (request !== generation || !dialog.open) return;
      if (!link) {
        const characters = Array.from(graphemeSegmenter.segment(text), ({ segment }) => segment);
        const characterCount = characters.filter(segment => segment !== '\n').length;
        const total = characterCount.toLocaleString('ko-KR');
        if (!await makeLink('')) {
          if (request === generation && dialog.open) {
            showLinkError(t('share.addressTooLong', { total }));
          }
          return;
        }
        let fits = 0;
        let exceeds = Math.min(characters.length, maxDocumentBytes + 1);
        while (exceeds - fits > 1 && request === generation && dialog.open) {
          const middle = Math.floor((fits + exceeds) / 2);
          if (await makeLink(characters.slice(0, middle).join(''))) fits = middle;
          else exceeds = middle;
        }
        if (request !== generation || !dialog.open) return;
        const limit = characters.slice(0, fits).filter(segment => segment !== '\n').length;
        const excess = characterCount - limit;
        showLinkError(
          excess
            ? t('share.textTooLong', {
                total,
                limit: limit.toLocaleString('ko-KR'),
                excess: excess.toLocaleString('ko-KR'),
              })
            : t('share.tooManyBreaks', { total })
        );
        return;
      }
      urlField.value = link;
      urlField.hidden = false;
      urlField.disabled = false;
      copy.disabled = false;
      status.textContent = '';
    } catch {
      if (request === generation && dialog.open) {
        showLinkError(t('share.unsupported'));
      }
    }
  }

  function showLinkError(message) {
    urlField.hidden = true;
    urlField.value = '';
    status.textContent = message;
  }

  document.querySelector('#share-file').addEventListener('click', () => {
    showLinkError(t('share.generating'));
    dialog.showModal();
    void updateLink();
  });
  includeAppearance.addEventListener('change', updateLink);

  copy.addEventListener('click', async () => {
    const request = generation;
    try {
      await navigator.clipboard.writeText(urlField.value);
      if (request === generation && dialog.open) status.textContent = t('share.copied');
    } catch {
      if (request !== generation || !dialog.open) return;
      urlField.focus();
      urlField.select();
      status.textContent = t('share.manualCopy');
    }
  });
})();
