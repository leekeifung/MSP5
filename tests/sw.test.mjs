import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../sw.js", import.meta.url), "utf8");
const hub = "https://example.test/MSP5/index.html";
const current = source.match(/const CACHE = "([^"]+)";/)[1];

// Runs sw.js with a fake worker scope.
function worker(fetch) {
  const handlers = {};
  const store = new Map();
  const deleted = [];
  const cache = {
    put: async (request, response) => store.set(request.url, response),
    match: async (request, { ignoreSearch } = {}) =>
      store.get(ignoreSearch ? request.url.split("?")[0] : request.url)
  };
  const self = {
    location: new URL("https://example.test/MSP5/sw.js"),
    addEventListener: (type, handler) => { handlers[type] = handler; },
    skipWaiting() {},
    clients: { claim: async () => {} }
  };
  const caches = {
    open: async () => cache,
    keys: async () => ["msp2-pwa-v2", "msp5-old", current],
    delete: async key => deleted.push(key)
  };
  new Function("self", "caches", "fetch", source)(self, caches, fetch);
  return {
    deleted,
    request(url, { method = "GET", mode = "cors" } = {}) {
      let answer = null;
      handlers.fetch({ request: { url, method, mode }, respondWith: value => { answer = value; } });
      return answer;
    },
    async activate() {
      let done;
      handlers.activate({ waitUntil: value => { done = value; } });
      await done;
    }
  };
}

test("the service worker leaves cloud requests, writes and other sites alone", () => {
  const sw = worker(() => assert.fail("must not fetch"));
  for (const url of ["https://firestore.googleapis.com/v1/x", "https://www.gstatic.com/firebasejs/x.js",
    "https://identitytoolkit.googleapis.com/v1/x", "https://example.test/MSP2/index.html"]) {
    assert.equal(sw.request(url), null, url);
  }
  assert.equal(sw.request(hub, { method: "POST" }), null);
});

test("the network wins when online; the cache and a way home serve offline", async () => {
  let online = true;
  let version = 1;
  const sw = worker(async () => {
    if (!online) throw new TypeError("offline");
    return new Response(`v${version}`);
  });
  assert.equal(await (await sw.request(hub)).text(), "v1");
  version = 2;
  assert.equal(await (await sw.request(hub)).text(), "v2", "a new release is not masked by the cache");
  online = false;
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(await (await sw.request(`${hub}?from=app`, { mode: "navigate" })).text(), "v2");
  const missing = await sw.request("https://example.test/MSP5/maths/Speed.html", { mode: "navigate" });
  assert.match(await missing.text(), /返回首頁/);
});

test("activation removes only old MSP5 caches", async () => {
  const sw = worker(() => {});
  await sw.activate();
  assert.deepEqual(sw.deleted, ["msp5-old"]);
});
