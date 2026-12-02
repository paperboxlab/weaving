const openAbout = document.querySelector('#open-about');
const aboutDialog = document.querySelector('#about-app');

openAbout.addEventListener('click', () => aboutDialog.showModal());

let closeTimer;
let startedOnBackdrop = false;

function finishClose() {
  clearTimeout(closeTimer);
  aboutDialog.close();
  aboutDialog.classList.remove('about-dialog--closing');
}

function requestClose(event) {
  event.preventDefault();
  if (!aboutDialog.open || aboutDialog.classList.contains('about-dialog--closing')) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    finishClose();
    return;
  }
  aboutDialog.classList.add('about-dialog--closing');
  closeTimer = setTimeout(finishClose, 270);
}

function isBackdrop(event) {
  if (event.target !== aboutDialog) return false;
  const { left, top, right, bottom } = aboutDialog.getBoundingClientRect();
  return event.clientX < left || event.clientX > right
    || event.clientY < top || event.clientY > bottom;
}

aboutDialog.querySelector('form').addEventListener('submit', requestClose);
aboutDialog.addEventListener('cancel', requestClose);
aboutDialog.addEventListener('pointerdown', event => { startedOnBackdrop = isBackdrop(event); });
aboutDialog.addEventListener('pointercancel', () => { startedOnBackdrop = false; });
aboutDialog.addEventListener('click', event => {
  if (startedOnBackdrop && isBackdrop(event)) requestClose(event);
  startedOnBackdrop = false;
});
aboutDialog.addEventListener('transitionend', event => {
  if (event.target === aboutDialog && event.propertyName === 'transform' && !event.pseudoElement
    && aboutDialog.classList.contains('about-dialog--closing')) finishClose();
});
