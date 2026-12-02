import { t } from '../i18n/translate.js';
import { editor } from '../editor/elements.js';
import { highlightReading } from '../editor/editor-controller.js';
import { sharedWeavingNote } from './share-mode.js';

(() => {
  const speech = window.speechSynthesis;
  const Utterance = window.SpeechSynthesisUtterance;
  const start = document.querySelector('#read-start');
  const trigger = start.closest('.read-aloud__trigger');
  const controls = document.querySelector('#read-controls');
  const pause = document.querySelector('#read-pause');
  const stop = document.querySelector('#read-stop');
  const rate = document.querySelector('#read-rate');
  const voiceSelect = document.querySelector('#read-voice');
  const status = document.querySelector('#read-status');
  const newNote = document.querySelector('#new-note');
  const openFile = document.querySelector('#open-file');
  const voiceKey = 'manuscript-note.read-voice.v1';
  const rateKey = 'manuscript-note.read-rate.v1';
  const sentenceSegmenter = new Intl.Segmenter('ko', { granularity: 'sentence' });
  let voiceId = '';
  let voices = [];
  let usedEditor = false;
  let queue = [];
  let current = null;
  let offset = 0;
  let paused = false;
  let statusTimer;

  try {
    voiceId = localStorage.getItem(voiceKey) ?? '';
    const savedRate = localStorage.getItem(rateKey);
    if ([...rate.options].some(option => option.value === savedRate)) rate.value = savedRate;
  } catch {
    // The controls remain available when storage is disabled.
  }

  function savePreference(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      // The current choice remains available for this visit.
    }
  }

  function report(message) {
    clearTimeout(statusTimer);
    status.textContent = message;
    if (message) statusTimer = setTimeout(() => { status.textContent = ''; }, 4500);
  }

  function refreshVoices() {
    voices = speech.getVoices().filter(voice => /^ko(?:[-_]|$)/i.test(voice.lang));
    voiceSelect.options.length = 1;
    for (const voice of voices) {
      const option = document.createElement('option');
      option.value = voice.voiceURI;
      option.textContent = voice.localService
        ? voice.name
        : t('reading.onlineVoice', { name: voice.name });
      voiceSelect.add(option);
    }
    voiceSelect.value = voices.some(voice => voice.voiceURI === voiceId) ? voiceId : '';
  }

  function speechChunks(text, from) {
    const title = from === 0 && /^<([^<>\r\n]+)>(?=\r?\n|$)/u.exec(text);
    // Keep the original offsets for the reading highlight.
    const spokenText = title ? ` ${title[1]} ${text.slice(title[0].length)}` : text;
    const chunks = [];
    for (const { segment, index } of sentenceSegmenter.segment(spokenText)) {
      let rest = segment.trim();
      let start = from + index + segment.length - segment.trimStart().length;
      while (rest.length > 160) {
        let end = rest.lastIndexOf(' ', 160);
        if (end < 40) end = /^[\uDC00-\uDFFF]$/.test(rest[160]) ? 159 : 160;
        chunks.push({ text: rest.slice(0, end), start });
        const tail = rest.slice(end);
        rest = tail.trimStart();
        start += end + tail.length - rest.length;
      }
      if (rest) chunks.push({ text: rest, start });
    }
    return chunks;
  }

  function finish(message = '') {
    const restoreFocus = controls.contains(document.activeElement);
    queue = [];
    current = null;
    offset = 0;
    paused = false;
    editor.readOnly = sharedWeavingNote;
    newNote.disabled = false;
    openFile.disabled = false;
    highlightReading();
    controls.hidden = true;
    trigger.hidden = false;
    pause.textContent = t('reading.pause');
    if (restoreFocus) start.focus();
    report(message);
  }

  function speakNext() {
    if (!queue.length) {
      finish();
      return;
    }
    const chunk = queue[0];
    const utterance = new Utterance(chunk.text.slice(offset));
    const startingOffset = offset;
    const voice = voices.find(item => item.voiceURI === voiceId);
    utterance.lang = voice?.lang ?? 'ko-KR';
    if (voice) utterance.voice = voice;
    utterance.rate = Number(rate.value);
    current = utterance;
    highlightReading(chunk.start + offset, chunk.start + chunk.text.length);

    utterance.onboundary = event => {
      const nextOffset = startingOffset + event.charIndex;
      if (
        current !== utterance ||
        !Number.isInteger(nextOffset) ||
        nextOffset < offset ||
        nextOffset >= chunk.text.length
      )
        return;
      offset = nextOffset;
      if (event.name === 'sentence') return;
      const rest = chunk.text.slice(offset);
      const word = /\S+/u.exec(rest);
      if (!word) return;
      const start = chunk.start + offset + word.index;
      const length = event.charLength > 0 ? event.charLength : word[0].length;
      highlightReading(start, Math.min(start + length, chunk.start + chunk.text.length));
    };
    utterance.onend = () => {
      if (current !== utterance) return;
      current = null;
      offset = 0;
      queue.shift();
      if (!paused || !queue.length) speakNext();
    };
    utterance.onerror = () => {
      if (current === utterance) finish(t('reading.playbackFailed'));
    };
    try {
      speech.speak(utterance);
    } catch {
      finish(t('reading.startFailed'));
    }
  }

  function restartCurrent() {
    if (!current) return;
    current = null;
    speech.cancel();
    if (speech.paused) speech.resume();
    speakNext();
  }

  editor.addEventListener('focus', () => { usedEditor = true; });
  start.addEventListener('click', () => {
    if (!speech || !Utterance) {
      report(t('reading.unsupported'));
      return;
    }
    const from = usedEditor ? editor.selectionStart : 0;
    const to =
      editor.selectionStart === editor.selectionEnd
        ? editor.value.length
        : editor.selectionEnd;
    queue = speechChunks(editor.value.slice(from, to), from);
    if (!queue.length) {
      report(t('reading.empty'));
      return;
    }
    report('');
    editor.readOnly = true;
    newNote.disabled = true;
    openFile.disabled = true;
    trigger.hidden = true;
    controls.hidden = false;
    pause.focus({ preventScroll: true });
    if (speech.paused) speech.resume();
    speakNext();
  });

  pause.addEventListener('click', () => {
    paused = !paused;
    pause.textContent = paused ? t('reading.resume') : t('reading.pause');
    if (paused) speech.pause();
    else if (!current) {
      speech.resume();
      speakNext();
    } else if (Number(rate.value) !== current.rate) {
      restartCurrent();
    } else speech.resume();
  });
  stop.addEventListener('click', () => {
    finish();
    speech.cancel();
  });
  rate.addEventListener('change', () => {
    savePreference(rateKey, rate.value);
    if (!paused) restartCurrent();
  });
  voiceSelect.addEventListener('change', () => {
    voiceId = voiceSelect.value;
    savePreference(voiceKey, voiceId);
  });

  if (speech && Utterance) {
    refreshVoices();
    speech.addEventListener('voiceschanged', refreshVoices);
    window.addEventListener('pagehide', () => { if (current) speech.cancel(); });
  } else {
    voiceSelect.disabled = true;
  }
})();
