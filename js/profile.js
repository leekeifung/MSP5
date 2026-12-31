// The student's display name. It is typed on the dashboard and kept in this browser and
// the family's Firestore, never in the repository.
import { STUDENT_KEY } from "./config.js";
import { browserStorage } from "./tracker.js";

export function createProfile(storage, { now = () => Date.now(), studentKey = STUDENT_KEY } = {}) {
  const KEY = `msp5:${studentKey}:profile`;
  const listeners = new Set();
  let memory = { name: "", updatedAt: 0 };

  function get() {
    try {
      const data = JSON.parse(storage.getItem(KEY));
      if (typeof data?.name === "string") return data;
    } catch { /* unreadable or unavailable storage: fall back to memory */ }
    return memory;
  }

  function write(data) {
    memory = data;
    try {
      storage.setItem(KEY, JSON.stringify(data));
    } catch { /* quota or private mode: kept in memory for this page */ }
    listeners.forEach(listener => listener(data));
  }

  return {
    get,
    onChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    setName(name) {
      write({ name: String(name).trim().slice(0, 80), updatedAt: Math.max(now(), get().updatedAt + 1) });
    },
    // Takes the cloud copy only when it is newer than this device's.
    importProfile(data) {
      if (typeof data?.name !== "string" || !(data.updatedAt > get().updatedAt)) return false;
      write({ name: data.name, updatedAt: data.updatedAt });
      return true;
    }
  };
}

export const profile = typeof window === "undefined" ? null : createProfile(browserStorage());
