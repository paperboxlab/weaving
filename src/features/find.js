import { t } from '../i18n/translate.js';
import { editor, grid, format } from '../editor/elements.js';
import {
  cellForOffset,
  offsetForCell,
  revealCell,
  setSearchResults,
} from '../editor/editor-controller.js';

(() => {
  const panel = document.querySelector('#find-panel');
  const query = document.querySelector('#find-query');
  const status = document.querySelector('#find-count');
  const previous = document.querySelector('#find-prev');
  const next = document.querySelector('#find-next');
  const close = document.querySelector('#find-close');
  const regexCharacters = new Set('.*+?^${}()|[]\\');
  let results = [];
  let currentMatch = -1;
  const searchMarks = new Map();
  let returnFocus;
  let queryComposing = false;
  let searchedQuery = '';
  let revealed = false;

  function showResult(reveal) {
    const total = results.length;
    previous.disabled = next.disabled = total < 2;
    status.textContent = !query.value
      ? ''
      : total
      ? `${currentMatch + 1} / ${total}`
      : t('find.noResults');
    if (reveal && total) {
      revealed = true;
      revealCell(results[currentMatch], true);
    }
    setSearchResults(searchMarks, currentMatch);
  }

  function find(reveal, keepResult = false) {
    searchedQuery = query.value;
    searchMarks.clear();
    const index = keepResult ? currentMatch : 0;
    results = [];
    if (query.value) {
      const escaped = Array.from(query.value, char =>
        regexCharacters.has(char) ? '\\' + char : char
      ).join('');
      for (const match of editor.value.matchAll(new RegExp(escaped, 'giu'))) {
        const start = match.index;
        const end = start + match[0].length;
        results.push(cellForOffset(start));
        for (let offset = start; offset < end; offset++) {
          searchMarks.set(cellForOffset(offset), results.length - 1);
        }
      }
    }
    currentMatch = Math.min(Math.max(index, 0), results.length - 1);
    showResult(reveal);
  }

  function navigate(delta) {
    if (!results.length) return;
    currentMatch = (currentMatch + delta + results.length) % results.length;
    showResult(true);
  }

  function dismiss() {
    panel.hidden = true;
    searchMarks.clear();
    const target = results[currentMatch];
    currentMatch = -1;
    setSearchResults(searchMarks, currentMatch);
    if (returnFocus === editor) {
      if (revealed && target !== undefined) {
        const offset = offsetForCell(target);
        editor.setSelectionRange(offset, offset);
      }
      editor.focus({ preventScroll: true });
    } else if (returnFocus && returnFocus !== document.body) {
      returnFocus.focus({ preventScroll: true });
    } else {
      query.blur();
    }
  }

  document.addEventListener('keydown', event => {
    if (event.isComposing) return;
    if (
      (event.metaKey || event.ctrlKey) &&
      !event.altKey &&
      !event.shiftKey &&
      event.key.toLowerCase() === 'f'
    ) {
      event.preventDefault();
      if (panel.hidden) {
        returnFocus = document.activeElement;
        revealed = false;
        panel.hidden = false;
        find(false);
      }
      query.focus({ preventScroll: true });
      query.select();
    } else if (!panel.hidden && event.key === 'Escape') {
      event.preventDefault();
      dismiss();
    }
  });

  query.addEventListener('compositionstart', () => { queryComposing = true; });
  query.addEventListener('compositionend', () => {
    queryComposing = false;
    if (query.value !== searchedQuery) find(true);
  });
  query.addEventListener('input', () => {
    if (query.value !== searchedQuery) find(true);
  });
  query.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.isComposing || queryComposing) return;
    event.preventDefault();
    navigate(event.shiftKey ? -1 : 1);
  });
  previous.addEventListener('click', () => navigate(-1));
  next.addEventListener('click', () => navigate(1));
  close.addEventListener('click', dismiss);
  editor.addEventListener('input', () => { if (!panel.hidden) find(false, true); });
  format.addEventListener('change', () => { if (!panel.hidden) find(false, true); });
  grid.addEventListener('weaving-note-layout', () => { if (!panel.hidden) find(false, true); });
})();
