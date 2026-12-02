(() => {
  const header = document.querySelector('.site-header');
  const sheet = document.querySelector('.weaving-note');
  const threshold = 8;
  let lastScroll = Math.max(0, window.scrollY);
  let frame = 0;

  function update() {
    frame = 0;
    const scroll = Math.max(0, window.scrollY);
    const overlapsSheet = sheet.getBoundingClientRect().top < header.offsetHeight;
    header.classList.toggle('site-header--overlap', overlapsSheet);

    const delta = scroll - lastScroll;
    if (!overlapsSheet || Math.abs(delta) >= threshold) {
      header.classList.toggle('site-header--hidden', overlapsSheet && delta > 0);
      lastScroll = scroll;
    }
  }

  window.addEventListener('scroll', () => {
    if (!frame) frame = requestAnimationFrame(update);
  }, { passive: true });
  window.addEventListener('pageshow', update);
  new ResizeObserver(update).observe(header);
  update();
})();
