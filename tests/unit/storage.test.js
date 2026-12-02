// @vitest-environment jsdom
import { beforeEach, expect, it } from 'vitest';
import { weavingNoteRepository } from '../../src/storage/weaving-note-repository.js';
import { versionRepository } from '../../src/storage/version-repository.js';

beforeEach(() => localStorage.clear());

it('이름 변경 전에 저장된 원고와 설정, 버전 기록을 읽는다', () => {
  const snapshot = { id: 'draft', time: 0, text: '첫 원고', name: '초고' };
  localStorage.setItem('manuscript-note.text.v1', '작성 중인 원고');
  localStorage.setItem('manuscript-note.format.v1', '100');
  localStorage.setItem('manuscript-note.autosave.v1', 'off');
  localStorage.setItem('manuscript-note.versions.v1', JSON.stringify([snapshot]));

  expect(weavingNoteRepository.readText()).toBe('작성 중인 원고');
  expect(weavingNoteRepository.readFormat()).toBe('100');
  expect(weavingNoteRepository.isAutosaveEnabled()).toBe(false);
  expect(versionRepository.read()).toEqual([snapshot]);
});

it('본문, 용지, 자동저장 설정을 각각 저장한다', () => {
  expect(weavingNoteRepository.readText()).toBe('');
  expect(weavingNoteRepository.readFormat()).toBeNull();
  expect(weavingNoteRepository.isAutosaveEnabled()).toBe(true);

  weavingNoteRepository.writeText('초고\n둘째 문단');
  weavingNoteRepository.writeFormat('400');
  weavingNoteRepository.writeAutosave(false);
  expect(weavingNoteRepository.readText()).toBe('초고\n둘째 문단');
  expect(weavingNoteRepository.readFormat()).toBe('400');
  expect(weavingNoteRepository.isAutosaveEnabled()).toBe(false);

  weavingNoteRepository.clearText();
  weavingNoteRepository.writeAutosave(true);
  expect(weavingNoteRepository.readText()).toBe('');
  expect(weavingNoteRepository.readFormat()).toBe('400');
  expect(weavingNoteRepository.isAutosaveEnabled()).toBe(true);
});

it('버전 목록을 보관하고 비우며 잘못된 저장값을 감지한다', () => {
  const snapshot = { id: 'draft', time: 0, text: '첫 원고', name: '초고' };
  expect(versionRepository.read()).toEqual([]);
  versionRepository.write([snapshot]);
  expect(versionRepository.read()).toEqual([snapshot]);

  versionRepository.write([]);
  expect(localStorage.getItem(versionRepository.storageKey)).toBeNull();
  localStorage.setItem(versionRepository.storageKey, '{}');
  expect(() => versionRepository.read()).toThrow('Invalid version history');
});
