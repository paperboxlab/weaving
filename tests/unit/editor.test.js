// @vitest-environment jsdom
import { fireEvent, screen } from '@testing-library/dom';
import userEvent from '@testing-library/user-event';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import html from '../../index.html?raw';
import openingPassages from '../../src/i18n/ko/opening-passages.json' with { type: 'json' };
import { t } from '../../src/i18n/translate.js';
import { weavingNoteRepository } from '../../src/storage/weaving-note-repository.js';

beforeAll(async () => {
  const markup = html.replace(/\{\{t:([\w.]+)\}\}/g, (_, key) => t(key));
  document.body.innerHTML = new DOMParser().parseFromString(markup, 'text/html').body.innerHTML;
  vi.stubGlobal('requestAnimationFrame', () => 1);
  HTMLElement.prototype.scrollIntoView = vi.fn();
  await import('../../src/features/find.js');
  await import('../../src/features/settings.js');
});

afterAll(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  document.body.replaceChildren();
});

it('실제 예시 산문의 제목을 꺾쇠와 함께 원고지 첫 줄에 그린다', async () => {
  const { showOpeningPassage } = await import('../../src/editor/editor-controller.js');
  const random = vi.spyOn(Math, 'random');
  try {
    for (const [index, passage] of openingPassages.entries()) {
      random.mockReturnValue((index + 0.5) / openingPassages.length);
      showOpeningPassage();
      const title = passage.split('\n')[0];
      expect(title).toMatch(/^<[^<>]+>$/);
      const firstRow = document.querySelector('#grid .weaving-note__row');
      expect(firstRow?.textContent.trim()).toBe(title);
      expect(firstRow?.nextElementSibling?.textContent.trim()).toBe('');
    }
  } finally {
    random.mockRestore();
  }
});

it('예시 산문에서 글쓰기를 시작하고 한글 조합이 끝난 뒤 저장한다', async () => {
  const user = userEvent.setup();
  const editor = screen.getByRole('textbox', { name: t('editor.body') });
  const start = screen.getByRole('button', { name: t('editor.start') });
  expect(weavingNoteRepository.readText()).toBe('');
  await user.click(start);
  expect(start.hidden).toBe(true);
  expect(document.activeElement).toBe(editor);

  fireEvent.compositionStart(editor);
  fireEvent.input(editor, { target: { value: 'ㅋ' }, isComposing: true });
  expect(weavingNoteRepository.readText()).toBe('');
  fireEvent.input(editor, { target: { value: '커피. 커피!' }, isComposing: true });
  fireEvent.compositionEnd(editor, { data: '커피. 커피!' });
  expect(weavingNoteRepository.readText()).toBe('커피. 커피!');
});

it('검색어를 즉시 찾고 Enter와 Shift+Enter로 결과를 이동한다', async () => {
  const user = userEvent.setup();
  const editor = screen.getByRole('textbox', { name: t('editor.body') });
  editor.focus();
  fireEvent.input(editor, { target: { value: '커피. 커피!' } });
  await user.keyboard('{Control>}f{/Control}');
  const search = screen.getByRole('searchbox', { name: t('find.input') });
  await user.type(search, '커피');
  expect(screen.getByText('1 / 2')).toBeTruthy();
  await user.keyboard('{Enter}');
  expect(screen.getByText('2 / 2')).toBeTruthy();
  await user.keyboard('{Shift>}{Enter}{/Shift}');
  expect(screen.getByText('1 / 2')).toBeTruthy();
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('searchbox')).toBeNull();
  expect(document.activeElement).toBe(editor);
});

it('종이색을 바꾸고 자동저장을 꺼도 마지막 저장본을 유지한다', async () => {
  const user = userEvent.setup();
  const editor = screen.getByRole('textbox', { name: t('editor.body') });
  fireEvent.input(editor, { target: { value: '마지막으로 저장한 원고' } });

  // jsdom does not supply modal or media-query behavior.
  const dialog = document.querySelector('#settings-panel');
  dialog.showModal = () => { dialog.open = true; };
  dialog.close = () => { dialog.open = false; };
  vi.stubGlobal('matchMedia', () => ({ matches: true }));

  await user.click(screen.getByRole('button', { name: t('settings.title') }));
  const settings = screen.getByRole('dialog', { name: t('settings.title') });
  await user.selectOptions(
    screen.getByRole('combobox', { name: t('settings.paperColor') }),
    '#FFFAF0'
  );
  expect(document.documentElement.style.getPropertyValue('--paper-color')).toBe('#FFFAF0');
  expect(localStorage.getItem('manuscript-note.paper-color.v1')).toBe('#FFFAF0');
  await user.click(screen.getByRole('switch', { name: t('settings.autosave') }));
  expect(weavingNoteRepository.isAutosaveEnabled()).toBe(false);

  await user.click(screen.getByRole('button', { name: t('settings.close') }));
  expect(settings.open).toBe(false);
  fireEvent.input(editor, { target: { value: '저장하지 않은 수정안' } });
  expect(weavingNoteRepository.readText()).toBe('마지막으로 저장한 원고');
});
