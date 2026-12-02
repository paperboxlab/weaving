export const appearanceSelects = ['paper-color', 'grid-color', 'font-scale'];
export const appearanceToggles = ['paper-texture', 'ink-bleed'];

const updatedGridColors = new Map([
  ['#72947D', '#76A58E'],
  ['#718CA8', '#00A4FF'],
  ['#9483A8', '#9747FF'],
]);

export function appearanceSelectValue(control, value) {
  return control.id === 'grid-color' ? updatedGridColors.get(value) ?? value : value;
}

export function applyAppearance(control) {
  const root = document.documentElement;
  if (control.type === 'checkbox') root.classList.toggle(control.id, control.checked);
  else root.style.setProperty(`--${control.id}`, control.value);
}

(() => {
  const panel = document.querySelector('#settings-panel');
  const open = document.querySelector('#open-settings');
  const note = document.querySelector('#editor');
  function positionHelp(helpButton, help) {
    const anchor = helpButton.getBoundingClientRect();
    const bounds = panel.getBoundingClientRect();
    const width = Math.min(280, panel.clientWidth - 32);
    const anchorCenter = anchor.left + anchor.width / 2;
    const left = Math.max(
      bounds.left + 16,
      Math.min(anchorCenter - width / 2, bounds.right - width - 16)
    );
    const above = anchor.top - 16;
    const below = window.innerHeight - anchor.bottom - 16;
    const openBelow = above < 190 && below > above;
    help.style.width = `${width}px`;
    help.style.left = `${left}px`;
    help.style.top = openBelow ? `${anchor.bottom + 7}px` : 'auto';
    help.style.bottom = openBelow ? 'auto' : `${window.innerHeight - anchor.top + 7}px`;
    help.dataset.side = openBelow ? 'below' : 'above';
    help.style.setProperty(
      '--help-arrow',
      `${Math.max(10, Math.min(width - 10, anchorCenter - left))}px`
    );
    help.style.setProperty('--help-max-height', `${Math.max(40, openBelow ? below : above)}px`);
  }

  const helpControls = Array.from(
    panel.querySelectorAll('.settings-panel__help-button'),
    helpButton => {
      const help = document.getElementById(helpButton.getAttribute('popovertarget'));
      const isOpen = () => Boolean(help.showPopover && help.matches(':popover-open'));
      let hoverCloseTimer;
      const cancelClose = () => clearTimeout(hoverCloseTimer);

      helpButton.addEventListener('pointerenter', event => {
        if (event.pointerType !== 'mouse') return;
        cancelClose();
        if (panel.open && !panel.classList.contains('settings-panel--closing') && !isOpen()) {
          help.showPopover?.({ source: helpButton });
        }
      });
      for (const element of [helpButton, help]) {
        element.addEventListener('pointerleave', event => {
          if (event.pointerType !== 'mouse') return;
          cancelClose();
          // Allow the pointer to cross the gap between the button and popover.
          hoverCloseTimer = setTimeout(() => help.hidePopover?.(), 220);
        });
      }
      help.addEventListener('pointerenter', cancelClose);
      help.addEventListener('beforetoggle', event => {
        if (event.newState === 'open') positionHelp(helpButton, help);
      });

      return {
        reposition() {
          if (isOpen()) positionHelp(helpButton, help);
        },
        close() {
          cancelClose();
          help.hidePopover?.();
        },
      };
    }
  );

  const repositionHelp = () => {
    if (panel.open) helpControls.forEach(control => control.reposition());
  };
  window.addEventListener('resize', repositionHelp);
  panel.addEventListener('scroll', repositionHelp);

  let returnToNote = false;
  let closeTimer;

  function finishClose() {
    clearTimeout(closeTimer);
    panel.close();
    panel.classList.remove('settings-panel--closing');
  }

  function requestClose() {
    if (!panel.open || panel.classList.contains('settings-panel--closing')) return;
    helpControls.forEach(control => control.close());
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      finishClose();
      return;
    }
    panel.classList.add('settings-panel--closing');
    // Close even if an interrupted or unsupported transition emits no event.
    closeTimer = setTimeout(finishClose, 270);
  }

  // Keep the editor focused until the dialog opens, so closing restores the caret.
  open.addEventListener('mousedown', event => {
    if (event.button === 0 && document.activeElement === note) event.preventDefault();
  });
  open.addEventListener('click', () => {
    returnToNote = document.activeElement === note;
    panel.showModal();
  });
  panel.addEventListener('close', () => {
    if (returnToNote) note.focus({ preventScroll: true });
    else open.focus({ preventScroll: true });
  });
  panel.querySelector('form').addEventListener('submit', event => {
    event.preventDefault();
    requestClose();
  });
  panel.addEventListener('cancel', event => {
    event.preventDefault();
    requestClose();
  });
  panel.addEventListener('transitionend', event => {
    if (event.target === panel && event.propertyName === 'transform' && !event.pseudoElement
        && panel.classList.contains('settings-panel--closing')) finishClose();
  });
  panel.addEventListener('keydown', event => {
    if (event.key === 'Escape') event.stopPropagation();
  });
  panel.addEventListener('click', event => {
    if (event.target !== panel) return;
    const bounds = panel.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right) requestClose();
  });

  function readPreference(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      // A failed read leaves the control at its default.
      return undefined;
    }
  }

  function writePreference(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      // The change applies until the page is reloaded.
    }
  }

  for (const name of appearanceSelects) {
    const select = document.getElementById(name);
    const key = `manuscript-note.${name}.v1`;
    const apply = () => applyAppearance(select);

    const saved = appearanceSelectValue(select, readPreference(key));
    if (Array.from(select.options).some(option => option.value === saved)) select.value = saved;
    apply();

    select.addEventListener('change', () => {
      apply();
      writePreference(key, select.value);
    });
  }
  for (const name of [...appearanceToggles, 'caret-blink']) {
    const toggle = document.getElementById(name);
    const key = `manuscript-note.${name}.v1`;
    const apply = () => applyAppearance(toggle);
    const saved = readPreference(key);
    if (saved !== undefined) toggle.checked = saved !== 'off';
    apply();

    toggle.addEventListener('change', () => {
      apply();
      writePreference(key, toggle.checked ? 'on' : 'off');
    });
  }
})();
