// Installed web app support: registers the service worker and shows the hub's install guide.
const local = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
if ("serviceWorker" in navigator && (location.protocol === "https:" || local)) {
  navigator.serviceWorker.register(new URL("../sw.js", import.meta.url), { updateViaCache: "none" })
    .catch(error => console.warn("MSP5: offline support is unavailable", error));
}

// The guide starts hidden, so it never flashes inside the installed app.
const standalone = navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
const guide = document.getElementById("installGuide");
if (guide) guide.hidden = standalone;
