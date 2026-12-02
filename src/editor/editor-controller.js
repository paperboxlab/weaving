import { t } from '../i18n/translate.js';
import { editor, grid, format } from './elements.js';
import { formats } from './formats.js';
import { createParagraphLayout } from './paragraph-layout.js';
import { createGridView } from './grid-view.js';
import openingPassages from '../i18n/ko/opening-passages.json' with { type: 'json' };
import { sharedWeavingNote } from '../features/share-mode.js';
import { weavingNoteRepository } from '../storage/weaving-note-repository.js';

const count = document.querySelector('#count');
const pageTotal = document.querySelector('#page-total');
const saveState = document.querySelector('#save-state');
const autosave = document.querySelector('#autosave');
const paragraphIndent = document.querySelector('#paragraph-indent');
const skipWrapSpace = document.querySelector('#skip-wrap-space');
const autoPunctuation = document.querySelector('#auto-punctuation');
const packCharacters = document.querySelector('#pack-characters');
const keepParentheses = document.querySelector('#keep-parentheses');
const showWrapSpaces = document.querySelector('#show-wrap-spaces');
let printing = false;
const arrangeParagraphs = createParagraphLayout();
let layout;
let composing = false;
let mouseSelection = null;
try {
  if (!sharedWeavingNote) editor.value = weavingNoteRepository.readText();
  const savedFormat = weavingNoteRepository.readFormat();
  if (Object.hasOwn(formats, savedFormat)) format.value = savedFormat;
  autosave.checked = weavingNoteRepository.isAutosaveEnabled();
} catch {
  saveState.textContent = t('file.autosaveUnavailable');
}

const startWriting = document.querySelector('#start-writing');
let openingPassage = startWriting && !sharedWeavingNote && !editor.value
  ? pickOpeningPassage()
  : '';


const view = createGridView({ editor, grid, count, pageTotal, startWriting });
export const { revealCell, highlightReading, setSearchResults } = view;

function pickOpeningPassage() {
  return openingPassages[Math.floor(Math.random() * openingPassages.length)];
}

export function showOpeningPassage() {
  openingPassage = pickOpeningPassage();
  renderText();
  startWriting.focus({ preventScroll: true });
}


function renderText() {
  const pageFormat = formats[format.value];
  const showPassage = Boolean(openingPassage && !editor.value && !printing);
  const rules = {
    paragraphIndent: paragraphIndent.checked,
    skipWrapSpace: skipWrapSpace.checked,
    autoPunctuation: autoPunctuation.checked,
    packCharacters: packCharacters.checked,
    keepParentheses: keepParentheses.checked,
    showWrapSpaces: showWrapSpaces.checked,
  };
  layout = arrangeParagraphs(
    showPassage ? openingPassage : editor.value,
    pageFormat.columns,
    rules
  );
  const capacity = pageFormat.columns * pageFormat.rows;
  const pages = showPassage
    ? Math.ceil(layout.nextCellIndex / capacity)
    : Math.floor(layout.nextCellIndex / capacity) + 1;
  view.draw(layout, rules, pages, showPassage);
}

export function cellForOffset(offset) {
  return layout.cellAtOffset(offset);
}

export function offsetForCell(index) {
  return layout.indentOffsetAtCell(index) ?? layout.entryAtCell(index)?.index
    ?? layout.rowEndOffsetAtCell(index) ?? editor.value.length;
}

function offsetAtPointer(cell, clientX) {
  const index = Number(cell.dataset.cell);
  const entry = layout.entryAtCell(index);
  if (!entry || layout.indentOffsetAtCell(index) !== undefined) return offsetForCell(index);

  const bounds = cell.getBoundingClientRect();
  if (!bounds.width || !Number.isFinite(clientX)) return entry.end;
  const fraction = (clientX - bounds.left) / bounds.width;
  if (entry.markOffset !== undefined) {
    if (entry.middle !== undefined && fraction >= .25 && fraction < .62) return entry.middle;
    if (fraction >= (entry.middle === undefined ? 0.35 : 0.62) && fraction < 0.86)
      return entry.markOffset;
    return fraction < .5 ? entry.index : entry.end;
  }
  if (entry.middle !== undefined && fraction >= .25 && fraction < .75) return entry.middle;
  return fraction < .5 ? entry.index : entry.end;
}

function save() {
  if (sharedWeavingNote || !autosave.checked) return;
  try {
    weavingNoteRepository.writeText(editor.value);
    saveState.textContent = '';
  } catch {
    saveState.textContent = t('file.autosaveFailed');
  }
}

autosave.addEventListener('change', () => {
  saveState.textContent = '';
  if (autosave.checked && !composing) save();
  try {
    weavingNoteRepository.writeAutosave(autosave.checked);
  } catch {
    saveState.textContent = t('file.autosavePreferenceFailed');
  }
});

export function applyFormat() {
  view.resetFormat(formats[format.value], format.value === '100' ? '6.3cqi' : '3.15cqi');
  renderText();
}

function selectTo(anchor, head) {
  editor.setSelectionRange(
    Math.min(anchor, head),
    Math.max(anchor, head),
    head < anchor ? 'backward' : 'forward'
  );
  view.renderSelection();
}

grid.addEventListener('pointerdown', event => {
  if (event.pointerType !== 'mouse' || event.button !== 0) return;
  const cell = event.target.closest('.weaving-note__cell');
  if (!cell) return;
  event.preventDefault();
  const offset = openingPassage ? 0 : offsetAtPointer(cell, event.clientX);
  const anchor = event.shiftKey && document.activeElement === editor
    ? editor.selectionDirection === 'backward' ? editor.selectionEnd : editor.selectionStart
    : offset;
  mouseSelection = anchor;
  selectTo(anchor, offset);
  editor.focus({ preventScroll: true });
});

grid.addEventListener('pointermove', event => {
  if (mouseSelection === null || event.pointerType !== 'mouse' || !event.buttons) return;
  const cell = event.target.closest('.weaving-note__cell');
  if (!cell) return;
  selectTo(mouseSelection, offsetAtPointer(cell, event.clientX));
});

window.addEventListener('pointerup', () => { mouseSelection = null; });
window.addEventListener('blur', () => { mouseSelection = null; });

grid.addEventListener('click', event => {
  if (event.pointerType === 'mouse') return;
  const cell = event.target.closest('.weaving-note__cell');
  if (!cell) return;
  const offset = openingPassage ? 0 : offsetAtPointer(cell, event.clientX);
  selectTo(offset, offset);
  editor.focus({ preventScroll: true });
});

function adjacentOffset(offset, direction) {
  const origin = cellForOffset(offset);
  const inner = layout.caretPercentAtOffset(offset);
  for (let next = offset + direction; next >= 0 && next <= editor.value.length; next += direction) {
    const cell = layout.exactCellAtOffset(next);
    if (
      cell === undefined || (cell === origin && layout.caretPercentAtOffset(next) === inner)
    ) continue;
    // A newline after a full row shares the next row's first visual position.
    if (direction > 0 && layout.exactCellAtOffset(next + 1) === cell
        && layout.caretPercentAtOffset(next + 1) === layout.caretPercentAtOffset(next)) continue;
    return next;
  }
  return offset;
}

editor.addEventListener('keydown', event => {
  if (event.isComposing || composing || event.altKey || event.ctrlKey || event.metaKey) return;

  const { columns } = formats[format.value];
  const moves = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns };
  const delta = moves[event.key];
  if (!delta) return;
  event.preventDefault();

  const backward = editor.selectionDirection === 'backward';
  const anchor = backward ? editor.selectionEnd : editor.selectionStart;
  const head = backward ? editor.selectionStart : editor.selectionEnd;
  let next;
  if (Math.abs(delta) === 1) {
    if (!event.shiftKey && anchor !== head) {
      next = delta < 0 ? editor.selectionStart : editor.selectionEnd;
    } else {
      next = adjacentOffset(head, delta);
    }
  } else {
    const target = Math.max(0, Math.min(layout.nextCellIndex, cellForOffset(head) + delta));
    next = offsetForCell(target);
  }
  selectTo(event.shiftKey ? anchor : next, next);
});

editor.addEventListener('input', () => {
  openingPassage = '';
  renderText();
  if (!composing) save();
});
editor.addEventListener('compositionstart', () => { composing = true; });
editor.addEventListener('compositionend', () => {
  composing = false;
  renderText();
  save();
});
startWriting?.addEventListener('click', () => editor.focus({ preventScroll: true }));
editor.addEventListener('focus', () => {
  if (openingPassage) {
    openingPassage = '';
    renderText();
  } else {
    view.renderSelection();
  }
});
editor.addEventListener('blur', () => view.renderSelection());
document.addEventListener('selectionchange', () => {
  if (document.activeElement === editor) view.renderSelection();
});
format.addEventListener('change', () => {
  applyFormat();
  try {
    weavingNoteRepository.writeFormat(format.value);
  } catch {
    // The selected format still applies to the current visit.
  }
});

function refreshLayout() {
  renderText();
  grid.dispatchEvent(new Event('weaving-note-layout'));
}

function preparePrint() {
  if (printing) return;
  printing = true;
  view.setPrinting(true);
  if (openingPassage) renderText();
  view.showAllPages();
}

window.addEventListener('beforeprint', preparePrint);
window.addEventListener('afterprint', () => {
  printing = false;
  view.setPrinting(false);
  if (openingPassage) renderText();
  view.syncPages();
  view.renderSelection(false);
});

for (const toggle of [
  paragraphIndent,
  skipWrapSpace,
  autoPunctuation,
  packCharacters,
  keepParentheses,
  showWrapSpaces,
]) {
  const defaultChecked = toggle.defaultChecked;
  const key = `manuscript-note.${toggle.id}.v1`;
  try {
    const saved = localStorage.getItem(key);
    toggle.checked = saved === null ? defaultChecked : saved === 'on';
  } catch {
    // The default remains available without browser storage.
  }
  toggle.addEventListener('change', () => {
    try {
      localStorage.setItem(key, toggle.checked ? 'on' : 'off');
    } catch {
      // The selection still applies to the current visit.
    }
    refreshLayout();
  });
}

applyFormat();
