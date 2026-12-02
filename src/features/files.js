import { t } from '../i18n/translate.js';
import { editor } from '../editor/elements.js';
import { showOpeningPassage } from '../editor/editor-controller.js';
import { sharedWeavingNote } from './share-mode.js';
import { weavingNoteRepository } from '../storage/weaving-note-repository.js';

(() => {
  const picker = document.querySelector('#weaving-note-file');
  const confirmation = document.querySelector('#replace-weaving-note');
  const newNote = document.querySelector('#new-weaving-note');
  const status = document.querySelector('#file-status');
  let filename = t('file.defaultName');
  let pending;
  let busy = false;
  let statusTimer;
  let savingLocally = false;
  let showPassageAfterReset = false;

  function report(message) {
    clearTimeout(statusTimer);
    status.textContent = message;
    statusTimer = setTimeout(() => { status.textContent = ''; }, 5500);
  }

  async function download() {
    if (savingLocally) return;
    const text = editor.value;
    const name = filename;
    const file = new Blob([text], { type: 'text/plain;charset=utf-8' });

    if (window.top === window && typeof window.showSaveFilePicker === 'function') {
      savingLocally = true;
      try {
        const handle = await window.showSaveFilePicker({
          suggestedName: name,
          types: [{ description: t('file.textType'), accept: { 'text/plain': ['.txt'] } }],
        });
        const writable = await handle.createWritable();
        await writable.write(file);
        await writable.close();
        report(t('file.saved', { name: handle.name }));
        return;
      } catch (error) {
        if (error.name === 'AbortError') {
          report(t('file.saveCancelled'));
          return;
        }
        // Use a browser download if the system save dialog is unavailable.
      } finally {
        savingLocally = false;
      }
    }

    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }

  function applyFile(documentFile) {
    if (editor.readOnly) {
      report(t('file.stopReadingFirst'));
      return;
    }
    editor.value = documentFile.text;
    filename = documentFile.name;
    editor.setSelectionRange(0, 0);
    editor.dispatchEvent(new Event('input', { bubbles: true }));
    editor.focus({ preventScroll: true });
    window.scrollTo(0, 0);
    report(t('file.opened', { name: filename }));
  }

  function openText(text, name) {
    if (editor.readOnly) {
      report(t('file.stopReadingFirst'));
      return;
    }
    if (text.includes('\u0000')) throw new Error(t('file.requireUtf8'));
    const documentFile = { text, name: /\.txt$/i.test(name) ? name : `${name}.txt` };
    if (!editor.value || editor.value === text) {
      applyFile(documentFile);
      return;
    }
    pending = documentFile;
    confirmation.returnValue = 'cancel';
    confirmation.showModal();
  }

  async function run(operation) {
    if (busy || confirmation.open) return;
    busy = true;
    try {
      await operation();
    } catch (error) {
      report(error instanceof TypeError ? t('file.readWriteFailed') : error.message);
    } finally {
      busy = false;
    }
  }

  function confirmNewNote(fromShare = false) {
    if (editor.readOnly) return;
    showPassageAfterReset = fromShare;
    newNote.returnValue = 'cancel';
    newNote.showModal();
  }
  document.querySelector('#new-note').addEventListener('click', () => confirmNewNote());

  const url = new URL(location.href);
  if (!sharedWeavingNote && url.searchParams.get('write') === 'new') {
    url.searchParams.delete('write');
    history.replaceState(history.state, '', url);
    if (editor.value) confirmNewNote(true);
  }
  document.querySelector('#save-before-new').addEventListener('click', download);
  newNote.addEventListener('close', () => {
    const showPassage = showPassageAfterReset;
    showPassageAfterReset = false;
    if (newNote.returnValue !== 'clear' || editor.readOnly) return;
    try {
      weavingNoteRepository.clearText();
    } catch {
      report(t('file.clearFailed'));
      return;
    }
    editor.value = '';
    filename = t('file.defaultName');
    editor.setSelectionRange(0, 0);
    editor.dispatchEvent(new Event('input', { bubbles: true }));
    if (showPassage) showOpeningPassage();
    else editor.focus({ preventScroll: true });
    window.scrollTo(0, 0);
    report(t('file.started'));
  });

  document.querySelector('#save-file').addEventListener('click', () => {
    download();
  });
  document.querySelector('#open-file').addEventListener('click', () => {
    picker.click();
  });
  picker.addEventListener('change', () => {
    const file = picker.files[0];
    picker.value = '';
    if (!file) return;
    void run(async () => {
      if (!/\.txt$/i.test(file.name) && file.type !== 'text/plain') {
        throw new Error(t('file.requireTxt'));
      }
      const text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
      openText(text, file.name);
    });
  });
  confirmation.addEventListener('close', () => {
    const documentFile = pending;
    pending = undefined;
    if (confirmation.returnValue === 'replace' && documentFile) applyFile(documentFile);
  });
  document.querySelector('#backup-weaving-note').addEventListener('click', download);

})();
