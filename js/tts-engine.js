// Shared speech playback: one queue, a pause between items (3 s by default), safe cancelling.
export const RATES = [0.2, 0.3, 0.5, 0.6, 0.8, 1];
export const DEFAULT_RATE = 0.8;
export const PAUSE_MS = 3000;

export const findVoice = (voices, lang) =>
  voices.find(voice => voice.lang.replace("_", "-") === lang);

// options() is read for every utterance, so a new speed or voice applies mid-playback.
export function createSpeaker({
  options = () => ({}),
  synth = globalThis.speechSynthesis,
  Utterance = globalThis.SpeechSynthesisUtterance,
  timers = globalThis
} = {}) {
  const supported = Boolean(synth && Utterance);
  let token = 0;
  let timer = null;
  let current = null; // keeps a reference so onend is not lost

  function stop() {
    token++;
    timers.clearTimeout(timer);
    synth?.cancel();
  }

  function utter(text, overrides, done) {
    const mine = token;
    // A short delay after cancel() stops Chrome from cutting off the next utterance.
    timer = timers.setTimeout(() => {
      if (mine !== token) return;
      current = new Utterance(text);
      const { rate = DEFAULT_RATE, lang, voice } = { ...options(), ...overrides };
      current.rate = rate;
      if (voice) current.voice = voice;
      if (lang) current.lang = lang;
      let finished = false;
      current.onend = current.onerror = () => {
        if (finished || mine !== token) return;
        finished = true;
        done?.();
      };
      synth.speak(current);
    }, 40);
  }

  return {
    supported,
    stop,
    speak(text, overrides = {}) {
      stop();
      if (supported) utter(text, overrides);
    },
    // The pause starts only after an item has finished being read.
    play(items, { textOf = item => item, optionsOf = () => ({}), pauseMs = () => PAUSE_MS, onItem, onPause, onDone } = {}) {
      stop();
      if (!supported) return;
      const mine = token;
      const step = index => {
        if (mine !== token) return;
        onItem?.(items[index], index);
        utter(textOf(items[index], index), optionsOf(items[index], index), () => {
          if (index + 1 >= items.length) return onDone?.();
          onPause?.(index + 1);
          timer = timers.setTimeout(() => step(index + 1), pauseMs());
        });
      };
      if (items.length) step(0);
    }
  };
}
