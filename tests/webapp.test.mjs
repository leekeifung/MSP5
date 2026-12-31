import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const read = path => readFileSync(new URL(path, root), "utf8");
const manifest = JSON.parse(read("manifest.webmanifest"));
const pages = ["index.html",
  ...readdirSync(new URL("app/", root)).filter(name => name.endsWith(".html")).map(name => `app/${name}`)];

// Width, height and colour type from the PNG header.
function png(path) {
  const data = readFileSync(new URL(path, root));
  assert.equal(data.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", `${path} PNG signature`);
  assert.equal(data.subarray(12, 16).toString("latin1"), "IHDR", path);
  return { width: data.readUInt32BE(16), height: data.readUInt32BE(20), colorType: data[25], data };
}

test("the manifest is valid and uses relative paths", () => {
  assert.equal(manifest.name, "MSP5 學習平台");
  assert.equal(manifest.short_name, "MSP5");
  assert.equal(manifest.start_url, "./index.html");
  assert.equal(manifest.scope, "./");
  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.orientation, "any");
  assert.match(read("css/theme.css"), new RegExp(`--bg:${manifest.background_color}`));
  assert.match(read("css/theme.css"), new RegExp(`--topbar:[^;]*${manifest.theme_color}`));
  for (const icon of manifest.icons) assert.ok(icon.src.startsWith("./"), icon.src);
});

test("every icon exists; PNGs have the declared size and no transparency", () => {
  for (const { src, sizes, type } of manifest.icons) {
    assert.ok(existsSync(new URL(src, root)), src);
    if (type !== "image/png") continue;
    const image = png(src);
    assert.equal(`${image.width}x${image.height}`, sizes, src);
  }
  const touch = png("assets/icons/apple-touch-icon.png");
  assert.deepEqual([touch.width, touch.height], [180, 180]);
  for (const name of ["apple-touch-icon", "icon-192", "icon-512"]) {
    const image = png(`assets/icons/${name}.png`);
    assert.equal(image.colorType, 2, `${name} must be opaque RGB`);
    assert.ok(!image.data.includes("tRNS"), name);
  }
});

test("the hub and every app page declare the web app settings", () => {
  assert.ok(pages.length >= 5);
  for (const page of pages) {
    const html = read(page);
    const base = page.startsWith("app/") ? "../" : "";
    for (const tag of [
      '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">',
      '<meta name="apple-mobile-web-app-capable" content="yes">',
      '<meta name="mobile-web-app-capable" content="yes">',
      '<meta name="apple-mobile-web-app-status-bar-style" content="default">',
      '<meta name="apple-mobile-web-app-title" content="MSP5">',
      `<meta name="theme-color" content="${manifest.theme_color}">`,
      `<link rel="manifest" href="${base}manifest.webmanifest">`,
      `<link rel="apple-touch-icon" sizes="180x180" href="${base}assets/icons/apple-touch-icon.png">`,
      `<link rel="icon" type="image/svg+xml" href="${base}assets/icons/icon.svg">`,
      `<script type="module" src="${base}js/pwa.js"></script>`
    ]) assert.equal(html.split(tag).length, 2, `${page}: ${tag}`);
    if (base) assert.match(html, /<a class="home-link" href="\.\.\/index\.html">← 返回(首頁)?<\/a>/, page);
  }
});

test("the service worker lists only files that exist, including every app file and unit", () => {
  const source = read("sw.js");
  const shell = [...source.match(/const SHELL = \[([\s\S]*?)\];/)[1].matchAll(/"([^"]+)"/g)].map(match => match[1]);
  for (const path of shell) assert.ok(existsSync(new URL(path, root)), path);
  for (const folder of ["app", "js", "css", "data/units"]) {
    for (const name of readdirSync(new URL(`${folder}/`, root))) {
      if (!name.startsWith(".")) assert.ok(shell.includes(`${folder}/${name}`), `${folder}/${name}`);
    }
  }
});
