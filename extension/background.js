// SmartApply service worker: persistent per-tab panel orchestration, trusted API proxy, and lifecycle cleanup.
import { api, getSettings, saveSettings, clearToken, validApiBase, normalizeApiBase, deriveWebUrl, ApiError } from "./api.js";

const RESTRICTED = /^(chrome|edge|about|chrome-extension|devtools|view-source|chrome-search|file):/i;
const STORE_PAGES = /^https:\/\/(chrome\.google\.com\/webstore|chromewebstore\.google\.com)/i;
const TAB_LOCKS = new Map();

function withTabLock(tabId, fn) {
  const prev = TAB_LOCKS.get(tabId) || Promise.resolve();
  const next = prev.then(fn, fn).finally(() => {
    if (TAB_LOCKS.get(tabId) === next) TAB_LOCKS.delete(tabId);
  });
  TAB_LOCKS.set(tabId, next);
  return next;
}

function isRestrictedUrl(url) {
  return !url || RESTRICTED.test(url) || STORE_PAGES.test(url);
}

function originOf(url) {
  try {
    return new URL(url).origin;
  } catch {
    return "";
  }
}

function stateKey(tabId) {
  return `tabState:${tabId}`;
}

async function getTabState(tabId) {
  const res = await chrome.storage.session.get(stateKey(tabId));
  return res[stateKey(tabId)] || null;
}

async function setTabState(tabId, patch) {
  const prev = (await getTabState(tabId)) || {};
  const next = { ...prev, ...patch, updatedAt: Date.now() };
  await chrome.storage.session.set({ [stateKey(tabId)]: next });
  return next;
}

async function clearTabState(tabId) {
  await chrome.storage.session.remove([stateKey(tabId), `scan:${tabId}`]);
  await chrome.action.setBadgeText({ tabId, text: "" }).catch(() => {});
}

async function syncActionMode(tabId, url) {
  if (!tabId) return;
  const popup = isRestrictedUrl(url) ? "popup.html" : "";
  await chrome.action.setPopup({ tabId, popup }).catch(() => {});
}

async function injectPanel(tabId) {
  await chrome.scripting.executeScript({ target: { tabId }, files: ["content.js", "panel.js"] });
}

async function isPanelMounted(tabId) {
  try {
    const [res] = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => Boolean(window.__smartapplyPanel && document.getElementById("smartapply-panel-root")),
    });
    return Boolean(res?.result);
  } catch {
    return false;
  }
}

async function openOrRestorePanel(tab, { fromActionClick = false } = {}) {
  if (!tab || !tab.id) return;
  if (isRestrictedUrl(tab.url)) {
    await chrome.windows.create({ url: chrome.runtime.getURL("popup.html"), type: "popup", width: 420, height: 630 }).catch(() => {});
    return;
  }
  const existing = await getTabState(tab.id);
  const { theme } = await chrome.storage.local.get("theme");
  const baseState = existing || {
    open: true,
    minimized: false,
    activeView: "assist",
    url: tab.url || "",
    origin: originOf(tab.url),
    scrollTop: 0,
    scan: null,
    hadScan: false,
    selected: [],
    edits: {},
    editsByLabel: {},
    fillResults: {},
    answers: {},
    answersByLabel: {},
    freeQuestion: "",
    freeAnswer: null,
    lastJob: null,
    jobDraft: { text: "", title: "", company: "" },
    needsRescan: false,
  };
  const nextState = await setTabState(tab.id, {
    ...baseState,
    open: true,
    minimized: fromActionClick ? false : Boolean(baseState.minimized),
    url: tab.url || baseState.url,
    origin: originOf(tab.url) || baseState.origin,
  });

  const mounted = await isPanelMounted(tab.id);
  if (!mounted) {
    await injectPanel(tab.id);
  } else {
    await chrome.tabs.sendMessage(tab.id, {
      type: "SA_PANEL_ENSURE",
      state: nextState,
      theme: theme || "dark",
      focus: fromActionClick,
    }).catch(() => {});
  }
}

async function runFrameCmd(tabId, cmd, arg, { allFrames = true, frameIds } = {}) {
  let target = frameIds ? { tabId, frameIds } : { tabId, allFrames };
  let blockedFrames = false;
  try {
    await chrome.scripting.executeScript({ target, files: ["content.js"] });
  } catch (e) {
    if (frameIds || !allFrames) throw e;
    blockedFrames = true;
    target = { tabId };
    await chrome.scripting.executeScript({ target, files: ["content.js"] });
  }
  const results = await chrome.scripting.executeScript({
    target,
    func: async (c, a) => (window.__smartapply ? await window.__smartapply[c](a) : null),
    args: [cmd, arg ?? null],
  });
  return {
    blockedFrames,
    results: results.filter((r) => r && r.result !== null && r.result !== undefined),
  };
}

function base64ToUint8Array(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  if (reason === "install") await chrome.storage.local.set({ installedAt: Date.now() });
  await chrome.storage.session.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" });
  const tabs = await chrome.tabs.query({});
  for (const t of tabs) await syncActionMode(t.id, t.url);
});

chrome.runtime.onStartup.addListener(async () => {
  await chrome.storage.session.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" });
  const tabs = await chrome.tabs.query({});
  for (const t of tabs) await syncActionMode(t.id, t.url);
});

chrome.action.onClicked.addListener((tab) => {
  if (!tab?.id) return;
  withTabLock(tab.id, async () => {
    try {
      await openOrRestorePanel(tab, { fromActionClick: true });
    } catch {
      await chrome.windows.create({ url: chrome.runtime.getURL(`popup.html?tabId=${tab.id}`), type: "popup", width: 420, height: 630 }).catch(() => {});
    }
  });
});

chrome.tabs.onActivated.addListener(({ tabId }) => {
  withTabLock(tabId, async () => {
    const tab = await chrome.tabs.get(tabId).catch(() => null);
    if (!tab) return;
    await syncActionMode(tabId, tab.url);
    if (isRestrictedUrl(tab.url)) return;
    const st = await getTabState(tabId);
    if (!st || !st.open) return;
    const mounted = await isPanelMounted(tabId);
    if (!mounted) {
      try {
        await openOrRestorePanel(tab, { fromActionClick: false });
      } catch {
        // activeTab may require user click if tab was never activated with extension after restart
      }
    } else {
      const { theme } = await chrome.storage.local.get("theme");
      await chrome.tabs.sendMessage(tabId, { type: "SA_PANEL_ENSURE", state: st, theme: theme || "dark" }).catch(() => {});
    }
  });
});

chrome.tabs.onRemoved.addListener((tabId) => withTabLock(tabId, () => clearTabState(tabId)));

chrome.tabs.onUpdated.addListener((tabId, info, tab) => {
  withTabLock(tabId, async () => {
    const url = info.url || tab?.url || "";
    if (url) await syncActionMode(tabId, url);

    if (info.status === "loading") {
      const st = await getTabState(tabId);
      if (!st) {
        if (info.url) await clearTabState(tabId);
        return;
      }
      const nextOrigin = originOf(url);
      if (!nextOrigin || (st.origin && nextOrigin !== st.origin)) {
        await clearTabState(tabId);
        return;
      }
      await setTabState(tabId, {
        url: url || st.url,
        hadScan: Boolean(st.scan || st.hadScan),
        scan: null,
        fillResults: {},
        needsRescan: true,
      });
      await chrome.action.setBadgeText({ tabId, text: "" }).catch(() => {});
      return;
    }

    if (info.status === "complete" && url && !isRestrictedUrl(url)) {
      const st = await getTabState(tabId);
      if (st && st.open) {
        try {
          await openOrRestorePanel(tab, { fromActionClick: false });
        } catch {
          // If activeTab is unavailable after reload without host permission, keep state ready for click
        }
      }
    }
  });
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id || !msg || typeof msg.type !== "string") return false;

  if (msg.type === "SA_FIELDS_CHANGED" && sender.tab && Number.isInteger(msg.count)) {
    const text = msg.count > 0 ? String(Math.min(msg.count, 99)) : "";
    chrome.action.setBadgeBackgroundColor({ tabId: sender.tab.id, color: "#3B82F6" }).catch(() => {});
    chrome.action.setBadgeText({ tabId: sender.tab.id, text }).catch(() => {});
    chrome.tabs.sendMessage(sender.tab.id, { type: "SA_PANEL_FIELDS_CHANGED", count: msg.count, navigated: Boolean(msg.navigated) }).catch(() => {});
    sendResponse({ ok: true });
    return false;
  }

  if (msg.type === "SA_TAB_INFO" && !sender.tab) {
    chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
      sendResponse({ ok: true, restricted: isRestrictedUrl(tab?.url), url: tab?.url || "", tabId: tab?.id });
    });
    return true;
  }

  // Messages below serve the isolated in-page panel without exposing raw tokens to the webpage.
  if (!sender.tab) return false;
  const tabId = sender.tab.id;

  (async () => {
    try {
      if (msg.type === "SA_GET_CONFIG") {
        const s = await getSettings();
        const { theme } = await chrome.storage.local.get("theme");
        sendResponse({
          ok: true,
          apiBase: s.apiBase,
          webUrl: s.webUrl,
          hasToken: Boolean(s.token),
          tokenMasked: s.token ? `${s.token.slice(0, 6)}••••••` : "",
          theme: theme || "dark",
        });
        return;
      }

      if (msg.type === "SA_SAVE_SETTINGS") {
        const apiBase = normalizeApiBase(msg.apiBase);
        if (!validApiBase(apiBase)) {
          sendResponse({ ok: false, status: 400, error: "Enter a valid HTTPS server URL (http only for localhost / 127.0.0.1)." });
          return;
        }
        const token = typeof msg.token === "string" ? msg.token.trim() : undefined;
        if (token && !/^sa_[A-Za-z0-9_-]{20,}$/.test(token)) {
          sendResponse({ ok: false, status: 400, error: "That does not look like a SmartApply extension token." });
          return;
        }
        const patch = { apiBase, webUrl: deriveWebUrl(apiBase) };
        if (token) patch.token = token;
        await saveSettings(patch);
        await chrome.storage.local.remove("authError");
        sendResponse({ ok: true, apiBase: patch.apiBase, webUrl: patch.webUrl });
        return;
      }

      if (msg.type === "SA_SIGN_OUT") {
        try {
          await api("/extension/logout", { method: "POST" });
        } catch {
          // Local sign-out proceeds even if token is already invalid
        }
        await clearToken();
        sendResponse({ ok: true });
        return;
      }

      if (msg.type === "SA_SET_THEME") {
        const theme = msg.theme === "light" ? "light" : "dark";
        await chrome.storage.local.set({ theme });
        sendResponse({ ok: true, theme });
        return;
      }

      if (msg.type === "SA_API") {
        let form;
        if (msg.file && msg.file.base64) {
          form = new FormData();
          const bytes = base64ToUint8Array(msg.file.base64);
          form.append("file", new Blob([bytes], { type: msg.file.type || "application/octet-stream" }), msg.file.name || "resume");
        }
        const data = await api(msg.path, {
          method: msg.method || "GET",
          body: msg.body,
          form,
          timeout: msg.timeout,
          auth: msg.auth !== false,
        });
        sendResponse({ ok: true, data });
        return;
      }

      if (msg.type === "SA_TAB_STATE_GET") {
        const st = await getTabState(tabId);
        sendResponse({ ok: true, state: st });
        return;
      }

      if (msg.type === "SA_TAB_STATE_PATCH") {
        const st = await setTabState(tabId, msg.patch || {});
        if (msg.patch && msg.patch.open === false) {
          await chrome.action.setBadgeText({ tabId, text: "" }).catch(() => {});
        }
        sendResponse({ ok: true, state: st });
        return;
      }

      if (msg.type === "SA_SCAN_ALL_FRAMES") {
        const res = await runFrameCmd(tabId, "scan", null, { allFrames: true });
        let blockedOrigins = [];
        if (res.blockedFrames) {
          const [ifr] = await chrome.scripting.executeScript({
            target: { tabId },
            func: () => Array.from(document.querySelectorAll("iframe[src]")).map((f) => f.src).filter((s) => /^https?:/.test(s)),
          });
          const topOrig = originOf(sender.tab.url);
          blockedOrigins = [...new Set((ifr?.result || []).map(originOf))].filter((o) => o && o !== topOrig);
        }
        sendResponse({ ok: true, results: res.results, blockedFrames: res.blockedFrames, blockedOrigins });
        return;
      }

      if (msg.type === "SA_FILL_FRAMES") {
        const out = [];
        const byFrame = new Map();
        for (const it of msg.items || []) {
          const i = it.key.indexOf("|");
          const frameId = Number(it.key.slice(0, i));
          const key = it.key.slice(i + 1);
          if (!byFrame.has(frameId)) byFrame.set(frameId, []);
          byFrame.get(frameId).push({ key, value: it.value });
        }
        for (const [frameId, list] of byFrame) {
          const { results } = await runFrameCmd(tabId, "fill", list, { frameIds: [frameId] });
          for (const r of results[0]?.result || []) out.push({ ...r, key: `${frameId}|${r.key}` });
        }
        sendResponse({ ok: true, results: out });
        return;
      }

      if (msg.type === "SA_HIGHLIGHT_FRAME") {
        const k = String(msg.key || "");
        const i = k.indexOf("|");
        const frameId = Number(k.slice(0, i));
        const key = k.slice(i + 1);
        await runFrameCmd(tabId, "highlight", [key], { frameIds: [frameId] });
        sendResponse({ ok: true });
        return;
      }

      if (msg.type === "SA_EXTRACT_JOB") {
        const res = await runFrameCmd(tabId, "extractJob", null, { allFrames: true });
        sendResponse({ ok: true, results: res.results });
        return;
      }

      if (msg.type === "SA_REQUEST_EMBEDDED_PERMS") {
        const [ifr] = await chrome.scripting.executeScript({
          target: { tabId },
          func: () => Array.from(document.querySelectorAll("iframe[src]")).map((f) => f.src).filter((s) => /^https?:/.test(s)),
        });
        const topOrig = originOf(sender.tab.url);
        const origins = [...new Set((ifr?.result || []).map(originOf))].filter((o) => o && o !== topOrig);
        if (!origins.length) {
          sendResponse({ ok: true, empty: true, origins: [] });
          return;
        }
        const granted = await chrome.permissions.request({ origins: origins.map((o) => `${o}/*`) });
        sendResponse({ ok: true, granted, origins });
        return;
      }

      if (msg.type === "SA_CHECK_SITE_RELOAD_PERM") {
        const orig = originOf(sender.tab.url);
        const granted = orig ? await chrome.permissions.contains({ origins: [`${orig}/*`] }).catch(() => false) : false;
        sendResponse({ ok: true, granted, origin: orig });
        return;
      }

      if (msg.type === "SA_REQUEST_SITE_RELOAD_PERM") {
        const orig = originOf(sender.tab.url);
        if (!orig) {
          sendResponse({ ok: false, error: "Invalid site origin." });
          return;
        }
        const granted = await chrome.permissions.request({ origins: [`${orig}/*`] });
        sendResponse({ ok: true, granted, origin: orig });
        return;
      }

      sendResponse({ ok: false, error: "Unknown message type" });
    } catch (e) {
      const status = e instanceof ApiError ? e.status : 0;
      const code = e instanceof ApiError ? e.code : "error";
      sendResponse({ ok: false, status, code, error: String(e?.message || e || "Unexpected error") });
    }
  })();
  return true;
});
