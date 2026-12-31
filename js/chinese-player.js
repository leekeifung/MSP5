// Playback state and marking sheet for app/chinese-dictation.html (no DOM).
import { repeatEach } from "./chinese-logic.js";

// status: idle | speaking | waiting | paused | done. The pause and cancelling rules
// stay in tts-engine.js: the pause starts from onend, and a token drops stale callbacks.
export function createPlayer({ speaker, textOf, pauseMs, times = () => 1, onChange = () => {}, onRead = () => {} }) {
  let items = [];
  let index = 0;
  let status = "idle";
  let auto = false;    // moving on to the next item by itself
  let resume = null;   // where to carry on after pausing during a writing pause
  let ended = false;   // the whole list has been read
  let turn = 1;
  let wait = null;

  const busy = () => status === "speaking" || status === "waiting";
  const state = () => ({ items, item: items[index], index, status, auto, turn, wait });

  function set(next, detail = null) {
    status = next;
    wait = detail;
    onChange(state());
  }

  function run(start, continuous) {
    index = Math.max(0, Math.min(start, items.length - 1));
    resume = null;
    ended = false;
    if (!items.length || !speaker.supported) return set("idle");
    const first = index;
    const count = times();
    const queue = repeatEach(continuous ? items.slice(first) : [items[first]], count);
    auto = continuous;
    speaker.play(queue, {
      textOf,
      pauseMs,
      onItem: (item, position) => {
        index = first + Math.floor(position / count);
        turn = position % count + 1;
        resume = null;
        set("speaking");
      },
      onPause: next => {
        const repeat = queue[next] === queue[next - 1];
        if (!repeat) onRead(queue[next - 1]);
        resume = repeat ? index : index + 1;
        set("waiting", { ms: pauseMs(), repeat });
      },
      onDone: () => {
        onRead(queue.at(-1));
        ended = auto;
        auto = false;
        set("done");
      }
    });
  }

  function halt(next) {
    speaker.stop();
    set(next);
  }

  // Moving keeps a running dictation going; otherwise only the chosen item is read.
  const go = at => run(at, busy() && auto);

  return {
    state,
    load(list, at = 0) {
      speaker.stop();
      items = list;
      index = Math.max(0, Math.min(at, list.length - 1));
      auto = ended = false;
      resume = null;
      set("idle");
    },
    toggle() {
      if (busy()) return halt("paused");
      run(resume ?? (ended ? 0 : index), true);
    },
    pick: go, // tapping a chunk
    replay: () => go(index),
    next() { if (index < items.length - 1) go(index + 1); },
    prev() { if (index > 0) go(index - 1); },
    // Starts a continuous reading from this item.
    jump: at => run(at, true),
    stop() {
      auto = false;
      resume = null;
      halt("idle");
    }
  };
}

// 寫錯 marks can be taken back until they are saved (leaving 對卷, or leaving the page),
// because the tracker's counts can only go up. A saved mark counts once per attempt.
export function createMarkSheet(save) {
  const marks = new Map(); // text -> { item, saved }
  return {
    has: text => marks.has(text),
    saved: text => Boolean(marks.get(text)?.saved),
    count: () => marks.size,
    toggle(item) {
      const mark = marks.get(item.text);
      if (!mark) marks.set(item.text, { item, saved: false });
      else if (!mark.saved) marks.delete(item.text);
    },
    commit() {
      for (const mark of marks.values()) {
        if (mark.saved) continue;
        mark.saved = true;
        save(mark.item);
      }
    },
    reset() {
      this.commit();
      marks.clear();
    }
  };
}
