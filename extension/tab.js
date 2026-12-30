// Active-tab helpers built on chrome.scripting (activeTab grant). No persistent host access required.
const RESTRICTED = /^(chrome|edge|about|chrome-extension|devtools|view-source|chrome-search):/i;
const STORE_PAGES = /^https:\/\/(chrome\.google\.com\/webstore|chromewebstore\.google\.com)/i;

export class TabError extends Error {}

export async function activeTab() {
  // ?tabId= lets the popup be opened as a detached page bound to a tab (also used by automated tests).
  const forced = Number(new URLSearchParams(location.search).get("tabId"));
  const tab = forced ? await chrome.tabs.get(forced).catch(() => null) : (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
  if (!tab || !tab.id) throw new TabError("No active tab found.");
  if (!tab.url || RESTRICTED.test(tab.url) || STORE_PAGES.test(tab.url))
    throw new TabError("SmartApply cannot run on browser or extension pages. Open a job posting or application form.");
  if (/^file:/i.test(tab.url)) throw new TabError("Local files are not supported. Open the page over http(s).");
  return tab;
}

export async function run(cmd, arg, { allFrames = true, frameIds } = {}) {
  const tab = await activeTab();
  let target = frameIds ? { tabId: tab.id, frameIds } : { tabId: tab.id, allFrames };
  let blockedFrames = false;
  try {
    try {
      await chrome.scripting.executeScript({ target, files: ["content.js"] });
    } catch (e) {
      if (frameIds || !allFrames) throw e;
      blockedFrames = true;
      target = { tabId: tab.id };
      await chrome.scripting.executeScript({ target, files: ["content.js"] });
    }
    const results = await chrome.scripting.executeScript({
      target,
      func: async (c, a) => (window.__smartapply ? await window.__smartapply[c](a) : null),
      args: [cmd, arg ?? null],
    });
    return { tab, blockedFrames, results: results.filter((r) => r && r.result !== null && r.result !== undefined) };
  } catch (e) {
    const m = String(e && e.message ? e.message : e);
    if (/Cannot access|permission|host/i.test(m)) throw new TabError("Chrome blocked access to this page. Click the SmartApply icon again on the page, or allow access in Settings.");
    if (/No tab|closed/i.test(m)) throw new TabError("The tab was closed or navigated. Try again.");
    throw new TabError("Could not read this page. Reload the page and try again.");
  }
}

export async function embeddedOrigins() {
  const tab = await activeTab();
  const [r] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: () => Array.from(document.querySelectorAll("iframe[src]")).map((f) => f.src).filter((s) => /^https?:/.test(s)),
  });
  const top = new URL(tab.url).origin;
  return [...new Set((r?.result || []).map((s) => new URL(s).origin))].filter((o) => o !== top);
}
