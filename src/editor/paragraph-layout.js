import { cellAtOffset, layoutWeavingNote } from './layout-model.js';

function paragraphAt(paragraphs, position, startKey) {
  let first = 0;
  let end = paragraphs.length;
  while (first + 1 < end) {
    const middle = (first + end) >>> 1;
    if (paragraphs[middle][startKey] <= position) first = middle;
    else end = middle;
  }
  return paragraphs[first];
}

export function createParagraphLayout() {
  let previousRules;
  let cachedParagraphs = new Map();

  return function arrange(text, columns, rules) {
    const ruleKey = JSON.stringify([columns, rules]);
    if (ruleKey !== previousRules) {
      cachedParagraphs.clear();
      previousRules = ruleKey;
    }

    // Match the model's LF breaks. A CRLF grapheme stays within its original block.
    const lines = text.split(/(?<!\r)\n/);
    const paragraphs = [];
    const nextCache = new Map();
    let textStart = 0;
    let cellStart = 0;
    let characterCount = 0;

    for (const [index, line] of lines.entries()) {
      const hasBreak = index < lines.length - 1;
      const paragraphText = hasBreak ? line + '\n' : line;
      let layout = nextCache.get(paragraphText) ?? cachedParagraphs.get(paragraphText);
      if (!layout) layout = layoutWeavingNote(paragraphText, columns, rules, hasBreak);
      nextCache.set(paragraphText, layout);
      paragraphs.push({ textStart, cellStart, layout });
      textStart += paragraphText.length;
      cellStart += layout.nextCellIndex;
      characterCount += layout.characterCount;
    }
    cachedParagraphs = nextCache;

    function atText(offset) {
      return paragraphAt(paragraphs, offset, 'textStart');
    }

    function atCell(index) {
      return paragraphAt(paragraphs, index, 'cellStart');
    }

    return {
      nextCellIndex: cellStart,
      characterCount,
      cellAtOffset(offset) {
        const paragraph = atText(Math.min(text.length, offset));
        return (
          paragraph.cellStart +
          cellAtOffset(paragraph.layout.cellByOffset, offset - paragraph.textStart)
        );
      },
      exactCellAtOffset(offset) {
        const paragraph = atText(offset);
        const cell = paragraph.layout.cellByOffset.get(offset - paragraph.textStart);
        return cell === undefined ? undefined : paragraph.cellStart + cell;
      },
      caretPercentAtOffset(offset) {
        const paragraph = atText(offset);
        return paragraph.layout.caretPercentByOffset.get(offset - paragraph.textStart);
      },
      entryAtCell(index) {
        const paragraph = atCell(index);
        const entry = paragraph.layout.cellEntries[index - paragraph.cellStart];
        if (!entry || !paragraph.textStart) return entry;
        const start = paragraph.textStart;
        const shifted = { ...entry, index: entry.index + start, end: entry.end + start };
        if (entry.middle !== undefined) shifted.middle += start;
        if (entry.markOffset !== undefined) shifted.markOffset += start;
        return shifted;
      },
      indentOffsetAtCell(index) {
        const paragraph = atCell(index);
        const offset = paragraph.layout.indentOffsetByCell.get(index - paragraph.cellStart);
        return offset === undefined ? undefined : paragraph.textStart + offset;
      },
      rowEndOffsetAtCell(index) {
        const paragraph = atCell(index);
        const row = Math.floor((index - paragraph.cellStart) / columns);
        const offset = paragraph.layout.endOffsetByRow[row];
        return offset === undefined ? undefined : paragraph.textStart + offset;
      },
      hasWrapSpaceAtCell(index) {
        const paragraph = atCell(index);
        return paragraph.layout.wrapSpaceMarkers.has(index - paragraph.cellStart);
      },
    };
  };
}
