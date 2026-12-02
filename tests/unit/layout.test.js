import { describe, expect, it } from 'vitest';
import { cellAtOffset, layoutWeavingNote } from '../../src/editor/layout-model.js';
import { createParagraphLayout } from '../../src/editor/paragraph-layout.js';

const ruleNames = [
  'paragraphIndent', 'skipWrapSpace', 'autoPunctuation', 'packCharacters', 'keepParentheses',
];
const paragraphs = [
  '', '\n\n', '첫 문단\n\n다음 문단\n', '첫 줄\r\n123\n끝',
  '가'.repeat(19) + '“인용.”\n끝',
  '가'.repeat(9) + '(괄호) 12,345 3.14 abc AB 👩‍💻',
];

describe.each([10, 20])('%i칸 원고지', columns => {
  it('문단을 추가하거나 지운 뒤에도 전체 배치와 같은 결과를 낸다', () => {
    const arrange = createParagraphLayout();
    for (let mask = 0; mask < 2 ** ruleNames.length; mask++) {
      const rules = Object.fromEntries(
        ruleNames.map((name, bit) => [name, Boolean(mask & (1 << bit))])
      );
      for (const paragraph of paragraphs) {
        const original = '첫 문단\n' + paragraph + '\n마지막 문단';
        const edited = '첫 문단\n새 문장!\n' + paragraph + '\n마지막 문단';
        for (const text of [original, edited, original, paragraph]) {
          const expected = layoutWeavingNote(text, columns, rules);
          const actual = arrange(text, columns, rules);
          expect(actual.nextCellIndex).toBe(expected.nextCellIndex);
          expect(actual.characterCount).toBe(expected.characterCount);
          for (let offset = 0; offset <= text.length; offset++) {
            expect(actual.cellAtOffset(offset)).toBe(cellAtOffset(expected.cellByOffset, offset));
            expect(actual.exactCellAtOffset(offset)).toBe(expected.cellByOffset.get(offset));
            expect(actual.caretPercentAtOffset(offset)).toBe(
              expected.caretPercentByOffset.get(offset)
            );
          }
          for (let index = 0; index <= expected.nextCellIndex + columns; index++) {
            expect(actual.entryAtCell(index)).toEqual(expected.cellEntries[index]);
            expect(actual.indentOffsetAtCell(index)).toBe(expected.indentOffsetByCell.get(index));
            expect(actual.rowEndOffsetAtCell(index)).toBe(
              expected.endOffsetByRow[Math.floor(index / columns)]
            );
            expect(actual.hasWrapSpaceAtCell(index)).toBe(expected.wrapSpaceMarkers.has(index));
          }
        }
      }
    }
  }, 15000);
});
