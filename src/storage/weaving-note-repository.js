// Keep the original keys so existing drafts and preferences stay accessible.
const noteKey = 'manuscript-note.text.v1';
const formatKey = 'manuscript-note.format.v1';
const autosaveKey = 'manuscript-note.autosave.v1';

export const weavingNoteRepository = {
  readText: () => localStorage.getItem(noteKey) ?? '',
  writeText: text => localStorage.setItem(noteKey, text),
  clearText: () => localStorage.removeItem(noteKey),
  readFormat: () => localStorage.getItem(formatKey),
  writeFormat: format => localStorage.setItem(formatKey, format),
  isAutosaveEnabled: () => localStorage.getItem(autosaveKey) !== 'off',
  writeAutosave: enabled => localStorage.setItem(autosaveKey, enabled ? 'on' : 'off'),
};
