// Firestore sync for tracker records. localStorage stays the source for the page;
// this module merges cloud changes in and pushes local differences out.
import { FIREBASE_CONFIG, STUDENT_KEY } from "./config.js";
import { tracker, merge } from "./tracker.js";
import { profile } from "./profile.js";

const SDK = "https://www.gstatic.com/firebasejs/12.0.0";
const listeners = new Set();
let status = { state: "local", message: "只儲存在本機（未設定雲端）" };
let api = null;

function setStatus(state, message) {
  status = { state, message };
  listeners.forEach(listener => listener(status));
}

export function onStatus(listener) {
  listeners.add(listener);
  listener(status);
}

const stable = value => JSON.stringify(value, (key, item) =>
  item && typeof item === "object" && !Array.isArray(item)
    ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b)))
    : item);

// A failed import() may be remembered by the browser, so do not try loading while offline.
function whenOnline() {
  if (globalThis.navigator?.onLine !== false) return Promise.resolve();
  setStatus("waiting", "離線中：恢復網絡後自動連接雲端");
  return new Promise(resolve => addEventListener("online", resolve, { once: true }));
}

async function start() {
  if (!FIREBASE_CONFIG.apiKey) return;
  await whenOnline();
  setStatus("connecting", "正在連接雲端…");
  const [app, auth, store] = await Promise.all([
    import(`${SDK}/firebase-app.js`),
    import(`${SDK}/firebase-auth.js`),
    import(`${SDK}/firebase-firestore.js`)
  ]);
  const firebase = app.initializeApp(FIREBASE_CONFIG);
  const session = auth.getAuth(firebase);
  const db = store.getFirestore(firebase);
  const items = store.collection(db, "students", STUDENT_KEY, "items");
  let remote = new Map();
  let ready = false;
  let stop = null;
  let stopProfile = null;
  let remoteProfile = null;
  const profileDoc = store.doc(db, "students", STUDENT_KEY, "profile", "main");

  const fail = error => setStatus("error", `雲端同步失敗，紀錄仍保存在本機（${error.code || error.message}）`);

  function push(ids) {
    if (!ready) return;
    const local = tracker.raw();
    for (const id of ids) {
      if (!local[id]) continue;
      const merged = merge(local[id], remote.get(id));
      if (stable(merged) === stable(remote.get(id))) continue;
      remote.set(id, merged);
      store.setDoc(store.doc(items, id), merged).catch(fail);
    }
  }
  tracker.onChange(push);

  // remoteProfile stays null until the server has answered.
  function pushProfile() {
    const local = profile.get();
    if (!remoteProfile || !(local.updatedAt > (remoteProfile.updatedAt || 0))) return;
    remoteProfile = local;
    store.setDoc(profileDoc, local).catch(fail);
  }
  profile.onChange(pushProfile);

  auth.onAuthStateChanged(session, user => {
    stop?.();
    stop = null;
    stopProfile?.();
    stopProfile = null;
    remoteProfile = null;
    ready = false;
    remote = new Map();
    if (!user) {
      setStatus("signed-out", "未登入：紀錄只儲存在本機");
      return;
    }
    stop = store.onSnapshot(items, { includeMetadataChanges: true }, snapshot => {
      remote = new Map(snapshot.docs.map(item => [item.id, item.data()]));
      // A cache-only snapshot may be incomplete, so wait for the server before writing.
      if (snapshot.metadata.fromCache) {
        tracker.importRecords([...remote.values()]);
        setStatus("offline", "離線中：恢復網絡後自動同步");
        return;
      }
      ready = true;
      tracker.importRecords([...remote.values()]);
      push(Object.keys(tracker.raw()));
      setStatus("synced", `雲端已同步（${user.email}）`);
    }, fail);
    stopProfile = store.onSnapshot(profileDoc, { includeMetadataChanges: true }, snapshot => {
      profile.importProfile(snapshot.data());
      if (snapshot.metadata.fromCache) return;
      remoteProfile = snapshot.data() || { updatedAt: 0 };
      pushProfile();
    }, fail);
  });

  api = {
    signIn: (email, password) => auth.signInWithEmailAndPassword(session, email, password),
    signOut: () => auth.signOut(session)
  };
}

export const configured = Boolean(FIREBASE_CONFIG.apiKey);
export const started = start().catch(() => setStatus("error", "未能載入雲端元件，紀錄仍保存在本機（請稍後重新整理頁面）"));
export async function signIn(email, password) {
  await started;
  if (!api) throw new Error("雲端未能使用");
  return api.signIn(email, password);
}
export async function signOut() {
  await started;
  return api?.signOut();
}
