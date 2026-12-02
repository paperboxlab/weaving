import { t } from '../i18n/translate.js';
import { versionRepository } from '../storage/version-repository.js';
import { editor } from '../editor/elements.js';
import { sharedWeavingNote } from './share-mode.js';

(() => {
  if (sharedWeavingNote) return;

  const dialog = document.querySelector('#version-history');
  const open = document.querySelector('#open-versions');
  const keep = document.querySelector('#keep-version');
  const removeAll = document.querySelector('#delete-all-versions');
  const status = document.querySelector('#versions-status');
  const empty = document.querySelector('#versions-empty');
  const list = document.querySelector('#versions-list');
  const preview = document.querySelector('#version-preview');
  const previewTitle = document.querySelector('#version-preview-title');
  const previewText = document.querySelector('#version-text');
  const name = document.querySelector('#version-name');
  const confirmation = document.querySelector('#version-confirmation');
  const confirmationMessage = document.querySelector('#version-confirmation-message');
  const cancel = document.querySelector('#cancel-version-action');
  const confirm = document.querySelector('#confirm-version-action');
  const date = new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeStyle: 'short' });
  let selectedId;
  let pending;
  let busy = false;

  function snapshot(text) {
    return { id: crypto.randomUUID(), time: Date.now(), text, name: '' };
  }

  function label(version) {
    return version.name || date.format(version.time);
  }

  function render(versions) {
    const selected = versions.find(version => version.id === selectedId);
    list.replaceChildren();
    for (const version of versions) {
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.className = 'button dialog__button';
      button.type = 'button';
      button.dataset.versionId = version.id;
      button.setAttribute('aria-pressed', String(version === selected));
      button.textContent = label(version);
      const snippet = document.createElement('span');
      const excerpt = version.text.trim().replace(/\s+/gu, ' ');
      snippet.textContent = excerpt.slice(0, 64) + (excerpt.length > 64 ? '…' : '');
      if (version.name) snippet.prepend(date.format(version.time) + ' · ');
      button.append(snippet);
      item.append(button);
      list.append(item);
    }
    empty.hidden = versions.length > 0;
    keep.disabled = editor.readOnly || !editor.value.trim();
    removeAll.disabled = !versions.length;
    preview.hidden = !selected;
    if (selected) {
      previewTitle.textContent = label(selected);
      previewText.textContent = selected.text;
      previewText.scrollTop = 0;
      name.value = selected.name;
    }
  }

  async function run(operation) {
    if (busy) return;
    busy = true;
    try {
      const update = () => operation(versionRepository.read());
      if (navigator.locks) await navigator.locks.request(versionRepository.storageKey, update);
      else update();
    } catch {
      status.textContent = t('version.storageError');
    } finally {
      busy = false;
    }
  }

  function clearConfirmation() {
    pending = undefined;
    confirmation.hidden = true;
  }

  function ask(action, message, buttonLabel, trigger) {
    pending = { action, id: selectedId, trigger };
    confirmationMessage.textContent = message;
    confirm.textContent = buttonLabel;
    confirmation.hidden = false;
    cancel.focus();
  }

  open.addEventListener('click', () => {
    selectedId = undefined;
    clearConfirmation();
    status.textContent = '';
    dialog.showModal();
    void run(render);
  });

  keep.addEventListener('click', () => void run(versions => {
    const text = editor.value;
    if (!text.trim() || editor.readOnly) return;
    if (versions[0]?.text === text) {
      status.textContent = t('version.duplicate');
      return;
    }
    const version = snapshot(text);
    versions.unshift(version);
    versionRepository.write(versions);
    selectedId = version.id;
    clearConfirmation();
    render(versions);
    status.textContent = t('version.kept');
  }));

  list.addEventListener('click', event => {
    const button = event.target.closest('button[data-version-id]');
    if (!button) return;
    void run(versions => {
      selectedId = button.dataset.versionId;
      clearConfirmation();
      render(versions);
      const selectedButton = [...list.querySelectorAll('button')].find(
        item => item.dataset.versionId === selectedId
      );
      selectedButton?.focus();
      status.textContent = '';
    });
  });

  document.querySelector('#save-version-name').addEventListener(
    'click',
    () =>
      void run(versions => {
        const version = versions.find(item => item.id === selectedId);
        if (!version) return;
        version.name = name.value.trim();
        versionRepository.write(versions);
        clearConfirmation();
        render(versions);
        status.textContent = t('version.renamed');
      })
  );

  removeAll.addEventListener('click', event => {
    ask('all', t('version.confirmDeleteAll'), t('version.deleteAll'), event.currentTarget);
  });
  document.querySelector('#delete-version').addEventListener('click', event => {
    ask(
      'delete',
      t('version.confirmDelete', { name: previewTitle.textContent }),
      t('common.delete'),
      event.currentTarget
    );
  });
  document.querySelector('#restore-version').addEventListener('click', event => {
    ask(
      'restore',
      t('version.confirmRestore', { name: previewTitle.textContent }),
      t('version.confirmRestoreButton'),
      event.currentTarget
    );
  });
  cancel.addEventListener('click', () => {
    const trigger = pending?.trigger;
    clearConfirmation();
    trigger?.focus();
  });

  confirm.addEventListener('click', () => {
    const operation = pending;
    if (!operation) return;
    void run(versions => {
      if (!dialog.open || pending !== operation) return;
      const selected = versions.find(version => version.id === operation.id);
      if (operation.action !== 'all' && !selected) {
        clearConfirmation();
        render(versions);
        status.textContent = t('version.alreadyDeleted');
        return;
      }
      if (operation.action === 'restore') {
        if (editor.readOnly) {
          status.textContent = t('version.stopReadingFirst');
          return;
        }
        const text = editor.value;
        if (text && text !== selected.text && versions[0]?.text !== text) {
          versions.unshift(snapshot(text));
          versionRepository.write(versions);
        }
        editor.value = selected.text;
        editor.setSelectionRange(0, 0);
        editor.dispatchEvent(new Event('input', { bubbles: true }));
        dialog.close();
        editor.focus({ preventScroll: true });
        window.scrollTo(0, 0);
        return;
      }
      const remaining =
        operation.action === 'all' ? [] : versions.filter(version => version !== selected);
      versionRepository.write(remaining);
      selectedId = undefined;
      clearConfirmation();
      render(remaining);
      (
        list.querySelector('button') ??
        (keep.disabled ? dialog.querySelector('form button') : keep)
      ).focus();
      status.textContent =
        operation.action === 'all' ? t('version.deletedAll') : t('version.deleted');
    });
  });
})();
