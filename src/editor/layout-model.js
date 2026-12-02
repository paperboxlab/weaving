export const graphemeSegmenter = new Intl.Segmenter('ko', { granularity: 'grapheme' });

const openingQuotes = '“‘「『';
const closingQuotes = '”’」』';
const lineEndPunctuation = '.,，。?!？！';

function quoteSide(segment, text, index) {
  if (openingQuotes.includes(segment)) return 'open';
  if (closingQuotes.includes(segment)) return 'close';
  if (segment !== '"' && segment !== "'") return '';
  const before = text[index - 1] ?? '';
  const after = text[index + 1] ?? '';
  if (segment === "'" && /[a-z]/i.test(before) && /[a-z]/i.test(after)) return '';
  return !before || /\s|[(（[{]/u.test(before) ? 'open' : 'close';
}

function parentheticalWidths(text, columns, packCharacters, autoPunctuation) {
  const widths = new Map();
  for (const match of text.matchAll(/\([^()\n]*\)|（[^（）\n]*）/g)) {
    const compact = packCharacters ? match[0].replace(/[0-9]{2}|[a-z]{2}/g, '가') : match[0];
    let width = Array.from(graphemeSegmenter.segment(compact)).length;
    if (autoPunctuation) width += (match[0].match(/[?!？！](?=[^\s)）”’」』])/g) ?? []).length;
    if (width <= columns) widths.set(match.index, width);
  }
  return widths;
}

function numericSeparators(text) {
  const separators = new Set();
  for (const { 0: token, index } of text.matchAll(/[0-9]+(?:,[0-9]+)*/g)) {
    if (!/^[0-9]{1,3}(?:,[0-9]{3})+$/.test(token)) continue;
    for (let i = token.indexOf(','); i >= 0; i = token.indexOf(',', i + 1)) {
      separators.add(index + i);
    }
  }
  return separators;
}

export function layoutWeavingNote(text, columns, {
  paragraphIndent, skipWrapSpace, autoPunctuation, packCharacters, keepParentheses,
}, endsWithParagraphBreak = false) {
  const cellEntries = [];
  const cellByOffset = new Map();
  const caretPercentByOffset = new Map();
  const endOffsetByRow = [];
  const indentOffsetByCell = new Map();
  const wrapSpaceMarkers = new Set();
  let nextCellIndex = 0;
  let length = 0;
  let trailingWrap = false;
  let pendingType = '';
  let paragraphStart = true;
  const separators = packCharacters ? numericSeparators(text) : null;
  const groups = keepParentheses
    ? parentheticalWidths(text, columns, packCharacters, autoPunctuation)
    : null;

  for (const { segment, index } of graphemeSegmenter.segment(text)) {
    if (segment === '\n') {
      if (paragraphStart && paragraphIndent) indentOffsetByCell.set(nextCellIndex++, index);
      pendingType = '';
      paragraphStart = true;
      const row = Math.floor((nextCellIndex - Number(trailingWrap)) / columns);
      endOffsetByRow[row] = index;
      if (trailingWrap && paragraphIndent) {
        // Before an explicit newline, keep the caret on the full row.
        cellByOffset.set(index, nextCellIndex - 1);
        caretPercentByOffset.set(index, 100);
      } else {
        cellByOffset.set(index, nextCellIndex);
      }
      if (!trailingWrap) nextCellIndex += columns - nextCellIndex % columns;
      trailingWrap = false;
      continue;
    }
    length++;
    if (paragraphStart) {
      if (paragraphIndent) indentOffsetByCell.set(nextCellIndex++, index);
      paragraphStart = false;
    } else if (
      skipWrapSpace && trailingWrap && segment === ' ' && /\S/u.test(text[index - 1] ?? '')
    ) {
      // Keep the separator in the text, without using the next row's first cell.
      wrapSpaceMarkers.add(nextCellIndex - 1);
      cellByOffset.set(index, nextCellIndex);
      pendingType = '';
      continue;
    }

    if (separators?.has(index)) {
      if (pendingType === 'digit') {
        cellByOffset.set(index, nextCellIndex - 1);
        caretPercentByOffset.set(index, 50);
      } else {
        cellByOffset.set(index, nextCellIndex);
      }
      continue;
    }

    const quote = autoPunctuation ? quoteSide(segment, text, index) : '';
    const previous = cellEntries[nextCellIndex - 1];
    const followsPrevious = previous?.end === index;
    const decimal =
      packCharacters &&
      segment === '.' &&
      followsPrevious &&
      previous.type === 'digit' &&
      /^[0-9]$/.test(text[index + 1] ?? '');
    const quoteAndPeriod = autoPunctuation && followsPrevious && (
      (quote === 'close' && '.。'.includes(previous.segment))
      || ('.。'.includes(segment) && previous.quote === 'close')
    );
    const lineEnd =
      autoPunctuation &&
      trailingWrap &&
      followsPrevious &&
      lineEndPunctuation.includes(segment);
    if (previous && !previous.mark && (decimal || quoteAndPeriod || lineEnd)) {
      cellByOffset.set(index, nextCellIndex - 1);
      caretPercentByOffset.set(index, previous.middle === undefined ? 67 : 77);
      previous.mark = segment;
      previous.raisedMark = quote === 'close';
      previous.markOffset = index;
      previous.end = index + segment.length;
      pendingType = '';
      continue;
    }

    const groupWidth = groups?.get(index);
    const column = nextCellIndex % columns;
    if (groupWidth && column && column + groupWidth > columns) {
      endOffsetByRow[Math.floor(nextCellIndex / columns)] = index;
      nextCellIndex += columns - column;
    }

    const type = /^[0-9]$/.test(segment) ? 'digit' : /^[a-z]$/.test(segment) ? 'lowercase' : '';
    if (type && type === pendingType) {
      const entry = cellEntries[nextCellIndex - 1];
      cellByOffset.set(index, nextCellIndex - 1);
      caretPercentByOffset.set(index, 50);
      entry.segment += segment;
      entry.end = index + segment.length;
      entry.middle = index;
      pendingType = '';
      continue;
    }
    cellByOffset.set(index, nextCellIndex);
    cellEntries[nextCellIndex++] = { segment, index, end: index + segment.length, type, quote };
    trailingWrap = nextCellIndex % columns === 0;
    pendingType = packCharacters ? type : '';
    const next = text[index + segment.length];
    if (autoPunctuation && '?!？！'.includes(segment) && next && !/\s/u.test(next)
        && !closingQuotes.includes(next) && !')）?!？！"'.includes(next) && !trailingWrap) {
      nextCellIndex++;
      pendingType = '';
    }
  }
  if (!endsWithParagraphBreak && paragraphIndent && paragraphStart) {
    indentOffsetByCell.set(nextCellIndex++, text.length);
  }
  cellByOffset.set(text.length, nextCellIndex);

  return {
    cellEntries,
    cellByOffset,
    caretPercentByOffset,
    endOffsetByRow,
    indentOffsetByCell,
    wrapSpaceMarkers,
    nextCellIndex,
    characterCount: length,
  };
}

export function cellAtOffset(cellByOffset, offset) {
  while (offset > 0 && !cellByOffset.has(offset)) offset--;
  return cellByOffset.get(offset) ?? 0;
}
