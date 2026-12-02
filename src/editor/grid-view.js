import { t } from '../i18n/translate.js';

const lowPunctuation = '.,，。';

export function createGridView({ editor, grid, count, pageTotal, startWriting }) {
  let layout;
  let rules;
  let pageFormat;
  let printing = false;
  const cells = new Map();
  const mounted = new Map();
  let pageFrame = 0;
  let showingPassage = false;
  let highlights = [];
  let searchMarks = new Map();
  let currentMatch = -1;

  function cellForOffset(offset) {
    return layout.cellAtOffset(offset);
  }

  let readingRange = null;

  function highlightReading(from, to = from) {
    readingRange = from < to ? { from, to } : null;
    if (readingRange) revealCell(cellForOffset(from));
    paintDecorations();
  }

  function paintDecorations() {
    for (const [index, cell] of cells) {
      const match = searchMarks.get(index);
      cell.classList.toggle('weaving-note__cell--found', match !== undefined);
      cell.classList.toggle(
        'weaving-note__cell--found-current',
        match !== undefined && match === currentMatch
      );
      const entry = layout.entryAtCell(index);
      cell.classList.toggle('weaving-note__cell--reading', Boolean(readingRange && entry
        && entry.index < readingRange.to && entry.end > readingRange.from));
    }
  }

  function mountPage(index) {
    if (mounted.has(index) || !grid.children[index]) return;
    const { columns, rows } = pageFormat;
    const page = grid.children[index];
    const fragment = document.createDocumentFragment();
    const entries = [];
    for (let line = 0; line < rows; line++) {
      const row = document.createElement('div');
      row.className = 'weaving-note__row';
      for (let column = 0; column < columns; column++) {
        const position = index * columns * rows + line * columns + column;
        const cell = document.createElement('span');
        cell.className = 'weaving-note__cell';
        cell.dataset.cell = position;
        paintCell(cell, position);
        cells.set(position, cell);
        entries.push(position);
        row.append(cell);
      }
      fragment.append(row);
    }
    page.append(fragment);
    mounted.set(index, entries);
  }

  function unmountPage(index) {
    for (const position of mounted.get(index)) cells.delete(position);
    const page = grid.children[index];
    while (page.children.length > 1) page.lastElementChild.remove();
    mounted.delete(index);
  }

  function syncPages() {
    if (printing || !grid.firstElementChild) return;
    const bounds = grid.getBoundingClientRect();
    const pageHeight = grid.firstElementChild.getBoundingClientRect().height;
    const step = pageHeight + (parseFloat(getComputedStyle(grid).rowGap) || 22);
    const first = Math.max(0, Math.floor(-bounds.top / step) - 1);
    const last = Math.min(
      grid.children.length - 1,
      Math.floor((window.innerHeight - bounds.top) / step) + 1
    );
    const { columns, rows } = pageFormat;
    const cursor =
      editor.selectionDirection === 'backward' ? editor.selectionStart : editor.selectionEnd;
    const cursorPage = document.activeElement === editor
      ? Math.floor(cellForOffset(cursor) / (columns * rows))
      : -1;
    for (const index of mounted.keys()) {
      if ((index < first || index > last) && index !== cursorPage) unmountPage(index);
    }
    for (let index = first; index <= last; index++) mountPage(index);
    if (cursorPage >= 0) mountPage(cursorPage);
    paintDecorations();
  }

  function schedulePages() {
    if (pageFrame) return;
    pageFrame = requestAnimationFrame(() => {
      pageFrame = 0;
      syncPages();
      renderSelection(false);
    });
  }

  function revealCell(index, center = false) {
    const { columns, rows } = pageFormat;
    const page = Math.floor(index / (columns * rows));
    mountPage(page);
    const cell = cells.get(index);
    if (!cell) return;
    const bounds = cell.getBoundingClientRect();
    if (center || bounds.bottom > window.innerHeight || bounds.top < 0) {
      cell.scrollIntoView({ block: 'center' });
      schedulePages();
    }
    return cell;
  }

  function paintCell(cell, index) {
    const entry = layout.entryAtCell(index);
    const character = entry?.segment ?? '';
    if (cell.dataset.mark !== entry?.mark || cell.textContent !== character + (entry?.mark ?? '')) {
      cell.textContent = character;
      delete cell.dataset.mark;
      if (entry?.mark) {
        const mark = document.createElement('span');
        mark.className = entry.raisedMark
          ? 'weaving-note__mark weaving-note__mark--raised'
          : 'weaving-note__mark';
        mark.textContent = entry.mark;
        cell.append(mark);
        cell.dataset.mark = entry.mark;
      }
    }
    cell.classList.toggle(
      'weaving-note__cell--wrap-space',
      rules.showWrapSpaces && layout.hasWrapSpaceAtCell(index)
    );
    cell.classList.toggle('weaving-note__cell--packed', entry?.middle !== undefined);
    cell.classList.toggle(
      'weaving-note__cell--numeric',
      rules.packCharacters && entry?.type === 'digit'
    );
    cell.classList.toggle('weaving-note__cell--punct-open', entry?.quote === 'open');
    cell.classList.toggle('weaving-note__cell--punct-close', entry?.quote === 'close');
    cell.classList.toggle(
      'weaving-note__cell--punct-low',
      rules.autoPunctuation && Boolean(character && lowPunctuation.includes(character))
    );
  }

  function renderSelection(reveal = true) {
    const focused = document.activeElement === editor;
    const { selectionStart, selectionEnd, selectionDirection } = editor;
    const head = selectionDirection === 'backward' ? selectionStart : selectionEnd;
    const cursor = focused ? cellForOffset(head) : null;
    const cell = cursor === null ? null : reveal ? revealCell(cursor) : cells.get(cursor);

    if (cell) {
      const bounds = cell.getBoundingClientRect();
      const gridBounds = grid.getBoundingClientRect();
      const left = `${bounds.left - gridBounds.left}px`;
      const top = `${bounds.top - gridBounds.top}px`;
      if (editor.style.left !== left) editor.style.left = left;
      if (editor.style.top !== top) editor.style.top = top;
    }

    for (const highlight of highlights)
      highlight.classList.remove(
        'weaving-note__cell--active',
        'weaving-note__cell--caret',
        'weaving-note__cell--caret-inner',
        'weaving-note__cell--selected'
      );
    highlights = [];
    if (!focused) return;

    const collapsed = selectionStart === selectionEnd;
    if (!collapsed) {
      const start = cellForOffset(selectionStart);
      const end = cellForOffset(selectionEnd);
      for (const [index, selected] of cells) {
        const entry = layout.entryAtCell(index);
        if (entry
          ? entry.index >= selectionEnd || entry.end <= selectionStart
          : index < start || index >= end
        ) continue;
        selected.classList.add('weaving-note__cell--selected');
        highlights.push(selected);
      }
    }
    if (!cell) return;
    cell.classList.add(collapsed ? 'weaving-note__cell--caret' : 'weaving-note__cell--active');
    const caretPercent = layout.caretPercentAtOffset(head);
    if (collapsed && caretPercent !== undefined) {
      cell.classList.add('weaving-note__cell--caret-inner');
      cell.style.setProperty('--caret-position', `${caretPercent}%`);
    }
    highlights.push(cell);
  }

  function draw(nextLayout, nextRules, pages, showPassage) {
    layout = nextLayout;
    rules = nextRules;
    const pageStructureChanged = grid.children.length !== pages || showingPassage !== showPassage;
    showingPassage = showPassage;
    grid.classList.toggle('weaving-note__grid--sample', showPassage);
    if (startWriting) startWriting.hidden = !showPassage;
    while (grid.children.length < pages) {
      const page = document.createElement('div');
      page.className = 'weaving-note__page';
      const number = document.createElement('span');
      number.className = 'weaving-note__page-number';
      const label = document.createElement('span');
      label.className = 'weaving-note__page-label';
      label.textContent = 'NO';
      const value = document.createElement('span');
      value.className = 'weaving-note__page-value';
      value.textContent = grid.children.length + 1;
      number.append(label, value);
      page.append(number);
      grid.append(page);
    }
    while (grid.children.length > pages) {
      const index = grid.children.length - 1;
      if (mounted.has(index)) unmountPage(index);
      grid.lastElementChild.remove();
    }
    if (pageStructureChanged) syncPages();
    for (const [index, cell] of cells) paintCell(cell, index);
    paintDecorations();
    count.textContent = t('editor.characterTotal', {
      count: (showPassage ? 0 : layout.characterCount).toLocaleString('ko-KR'),
    });
    pageTotal.textContent = t('editor.pageTotal', { count: pages.toLocaleString('ko-KR') });
    renderSelection();
  }

  function resetFormat(nextFormat, characterSize) {
    pageFormat = nextFormat;
    grid.style.setProperty('--columns', pageFormat.columns);
    grid.style.setProperty('--rows', pageFormat.rows);
    grid.style.setProperty('--character-size', characterSize);
    grid.replaceChildren();
    cells.clear();
    mounted.clear();
  }

  function setSearchResults(marks, activeMatch) {
    searchMarks = marks;
    currentMatch = activeMatch;
    paintDecorations();
  }

  function setPrinting(active) { printing = active; }

  function showAllPages() {
    for (let index = 0; index < grid.children.length; index++) mountPage(index);
  }

  window.addEventListener('scroll', schedulePages, { passive: true });
  window.addEventListener('resize', schedulePages);

  return { draw, resetFormat, revealCell, renderSelection, highlightReading,
    setSearchResults, setPrinting, showAllPages, syncPages };
}
