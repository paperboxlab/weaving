import { t } from '../i18n/translate.js';
(() => {
  const gain = 0.273;
  const preference = 'manuscript-note.writing-sound.v1';
  const toggle = document.querySelector('#writing-sound');
  const editor = document.querySelector('#editor');
  const grid = document.querySelector('#grid');
  const Audio = window.AudioContext ?? window.webkitAudioContext;

  try {
    toggle.checked = localStorage.getItem(preference) !== 'off';
  } catch {
    // The switch still works for the current visit.
  }

  if (!Audio) {
    toggle.disabled = true;
    toggle.checked = false;
    toggle.title = t('settings.soundUnavailable');
    return;
  }

  let audio;
  let volume;
  let texture;
  let lastStroke = -Infinity;

  function unlock() {
    if (!toggle.checked) return;
    try {
      if (!audio) {
        audio = new Audio();
        volume = audio.createGain();
        volume.gain.value = gain;
        volume.connect(audio.destination);
        texture = audio.createBuffer(1, Math.ceil(audio.sampleRate * 0.35), audio.sampleRate);
        const samples = texture.getChannelData(0);
        let previous = 0;
        for (let index = 0; index < samples.length; index++) {
          previous = 0.48 * previous + 0.52 * (Math.random() * 2 - 1);
          samples[index] = previous * (0.72 + 0.28 * Math.sin(index * 0.085));
        }
      }
      if (audio.state !== 'running') void audio.resume().catch(() => {});
    } catch {
      // Audio availability should never interrupt writing.
    }
  }

  function playStroke(event) {
    if (!toggle.checked || !texture || audio.state !== 'running') return;
    if (event.inputType !== 'insertText' && event.inputType !== 'insertCompositionText') return;
    if (!event.data?.trim()) return;
    const now = audio.currentTime;
    if (now - lastStroke < 0.032) return;
    lastStroke = now;

    const duration = 0.045 + Math.random() * 0.032;
    const stroke = audio.createBufferSource();
    stroke.buffer = texture;
    stroke.playbackRate.value = 0.9 + Math.random() * 0.2;

    const filter = audio.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1300 + Math.random() * 700, now);
    filter.frequency.exponentialRampToValueAtTime(850, now + duration);
    filter.Q.value = 0.7;

    const envelope = audio.createGain();
    envelope.gain.setValueAtTime(0.001, now);
    envelope.gain.linearRampToValueAtTime(0.65, now + 0.008);
    envelope.gain.exponentialRampToValueAtTime(0.001, now + duration);
    stroke.connect(filter).connect(envelope).connect(volume);
    stroke.start(now, Math.random() * 0.22);
    stroke.stop(now + duration);
  }

  toggle.addEventListener('change', () => {
    try {
      localStorage.setItem(preference, toggle.checked ? 'on' : 'off');
    } catch {
      // The current setting remains usable.
    }
    if (volume) volume.gain.value = toggle.checked ? gain : 0;
    if (toggle.checked) unlock();
  });

  grid.addEventListener('pointerup', unlock);
  editor.addEventListener('focus', unlock);
  editor.addEventListener('keydown', unlock);
  editor.addEventListener('input', playStroke);
})();
