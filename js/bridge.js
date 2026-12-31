// Added to each existing app with one <script type="module"> tag.
// Sends the app's mistakes and flags to the shared tracker without changing the app.
import { tracker } from "./tracker.js";
import "./cloud-sync.js";
import { recordMap, profileList, j5Items } from "./adapters.js";

const PAGES = {
  "MS-P5-Chinese-29Sept26-Dictation": ["chinese", "第一課《紫煙斗》", "purple-smoking-pipe-dictation-v1", recordMap],
  "MSP5-Dictation2": ["chinese", "第二課《文房四寶》", "wen-fang-si-bao-dictation-v1", recordMap],
  "MS-P5-Dictation2": ["chinese", "第二課《文房四寶》", "wen-fang-si-bao-dictation-v1", recordMap],
  "MSP5-Dictation3": ["chinese", "第三課《參觀白金漢宮》", "chinese-buckingham-lesson6-storage-v1", profileList],
  "MS-P5-Dictation3": ["chinese", "第三課《參觀白金漢宮》", "chinese-buckingham-lesson6-storage-v1", profileList],
  "MS-P5-Dictation4": ["chinese", "《輝煌的皇宮——北京故宮》", "chinese-palace-beijing-lesson13-storage-v1", profileList],
  "ExamTerm1": ["humanities", "第一次評估 人文科", "humanities-words-one-v1-local", profileList],
  "MS-5-Dictation-Dec": ["english", "J.5 Dictation: Verb Table 4", "j5_dictation_table4_sad_v1", j5Items],
  "MS-5-Dictation-Oct22": ["english", "View of Hong Kong"],
  "MS-5-Dictation-Oct": ["english", "Housework Heroes"],
  "MS-5-Dictation-Sep": ["english", "An interview with Farmer Lam"],
  "Recite": ["christian", "金句默寫"],
  "Speed": ["maths", "速算"]
};

const file = decodeURIComponent(location.pathname.split("/").pop()).replace(/\.html$/, "");
// Shared app pages (app/dictation.html) describe their lesson in window.MSP5_PAGE.
const [subject, lesson, storageKey, adapter] = window.MSP5_PAGE || PAGES[file] || ["chinese", document.title];
const reported = new Map();

// Used by the small hooks inside apps that do not save their own mistakes.
window.MSP5 = {
  wrong(text, answer = "", extra = {}) {
    if (!text || !String(answer).trim()) return;
    // Pressing Check again with the same answer does not count twice.
    if (reported.get(text) === answer) return;
    reported.set(text, answer);
    tracker.wrong({ subject, lesson, text, lastAnswer: String(answer), ...extra }, file);
  },
  correct(text) {
    reported.delete(text);
  },
  flag(text, on = true, extra = {}) {
    if (text) tracker.flag({ subject, lesson, text, ...extra }, on);
  }
};

let lastRaw = null;
function collect() {
  if (!adapter) return;
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw || raw === lastRaw) return;
    lastRaw = raw;
    for (const entry of adapter(JSON.parse(raw))) {
      if (entry.text) tracker.observe(storageKey, { subject, lesson, ...entry });
    }
  } catch (error) {
    console.warn("MSP5: could not read this page's records", error);
  }
}

function addButton() {
  const host = document.createElement("div");
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `
    <style>
      :host { all: initial; display: block; font-family: system-ui, "PingFang HK", sans-serif; }
      .dock { position: fixed; right: 0; top: 45%; z-index: 2147483000; display: flex; flex-direction: column;
        align-items: flex-end; gap: 8px; }
      .tab { writing-mode: vertical-rl; padding: 12px 8px; border: 0; border-radius: 12px 0 0 12px; background: #4f46e5; color: #fff;
        font: 700 14px system-ui, sans-serif; cursor: pointer; box-shadow: 0 2px 8px #0004; }
      dialog { width: min(420px, 90vw); border: 0; border-radius: 14px; padding: 18px; box-shadow: 0 10px 40px #0005; }
      textarea { box-sizing: border-box; width: 100%; font: 18px system-ui, sans-serif; padding: 8px; }
      menu { display: flex; gap: 8px; justify-content: flex-end; padding: 0; flex-wrap: wrap; }
      button, a { box-sizing: border-box; min-height: 44px; padding: 8px 14px; font: 15px system-ui, sans-serif; }
      a.tab { min-height: 0; background: #0f172a; text-decoration: none; }
      .space { display: none; }
      /* Phones and tablets: a side tab covers the text, so sit in the bottom corner instead.
         A page with its own bottom bar moves it with the two --msp5-tab-* properties. */
      @media (max-width: 1024px) {
        .dock { flex-direction: row; top: auto; right: var(--msp5-tab-right, max(10px, env(safe-area-inset-right)));
          bottom: calc(var(--msp5-tab-bottom, 12px) + env(safe-area-inset-bottom)); }
        .tab, a.tab { writing-mode: horizontal-tb; display: inline-flex; align-items: center; min-height: 44px;
          padding: 8px 14px; border-radius: 999px; }
        /* Room to scroll the last line of the page clear of the button. */
        .space { display: block; height: calc(68px + env(safe-area-inset-bottom)); }
      }
      @media print { .dock, .space { display: none; } }
    </style>
    <div class="space"></div>
    <div class="dock"><button type="button" class="tab">🤔 不認識</button></div>
    <dialog>
      <form method="dialog">
        <p>不認識 / 不明白的字詞或問題：</p>
        <textarea rows="3" maxlength="1000" aria-label="不認識的字詞或問題"></textarea>
        <menu>
          <a href="../app/dashboard.html">📊 紀錄總覽</a>
          <button value="cancel">取消</button>
          <button value="save">加入紀錄</button>
        </menu>
      </form>
    </dialog>`;
  // Older standalone lessons have no header link, and an installed app has no Back button.
  // The app/ pages (window.MSP5_PAGE) have their own link in the header.
  if (!window.MSP5_PAGE) {
    const home = document.createElement("a");
    home.className = "tab";
    home.href = new URL("../index.html", import.meta.url).href;
    home.textContent = "🏠 返回首頁";
    root.querySelector(".dock").prepend(home);
  }
  const tab = root.querySelector("button.tab");
  const dialog = root.querySelector("dialog");
  const input = root.querySelector("textarea");
  let selected = "";
  // Read the selection before the tap on the button clears it.
  tab.addEventListener("pointerdown", () => { selected = String(window.getSelection()).trim(); });
  tab.addEventListener("click", () => {
    input.value = selected;
    selected = "";
    dialog.returnValue = "";
    dialog.showModal();
  });
  dialog.addEventListener("close", () => {
    const text = input.value.trim();
    if (dialog.returnValue === "save" && text) window.MSP5.flag(text, true, { kind: "不認識" });
  });
  document.body.append(host);
  clearBottomBar(host);
}

// Older lesson pages have their own player bar fixed to the bottom; keep the button above it.
function clearBottomBar(host) {
  const bar = document.querySelector(".audio-bar, .audio-status-bar");
  if (!bar) return;
  const place = () => {
    const box = bar.getBoundingClientRect();
    if (getComputedStyle(bar).position === "fixed" && box.height && box.bottom > innerHeight / 2) {
      host.style.setProperty("--msp5-tab-bottom", `${Math.ceil(innerHeight - box.top) + 8}px`);
    } else {
      host.style.removeProperty("--msp5-tab-bottom");
    }
  };
  new ResizeObserver(place).observe(bar);
  addEventListener("resize", place);
}

// A page with its own 不認識 controls opts out of the floating button.
if (!document.body.hasAttribute("data-msp5-no-button")) addButton();
collect();
setInterval(collect, 2000);
addEventListener("pagehide", collect);
document.addEventListener("visibilitychange", collect);
