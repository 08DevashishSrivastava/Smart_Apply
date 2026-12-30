import { api, getSettings, ApiError } from "./api.js";
import { h, toast, icon, setChildren } from "./ui.js";
import overview from "./views/overview.js";
import profile from "./views/profile.js";
import job from "./views/job.js";
import assist from "./views/assist.js";
import settings from "./views/settings.js";

const VIEWS = { overview, profile, job, assist, settings };
const viewEl = document.getElementById("view");
const conn = document.getElementById("conn");
const connText = document.getElementById("conn-text");
let current = null;
let renderToken = 0;

export const ctx = {
  cache: {},
  go,
  setConn,
  async profile(force = false) {
    if (!force && ctx.cache.profile) return ctx.cache.profile;
    ctx.cache.profile = await api("/profile");
    return ctx.cache.profile;
  },
  invalidate(...keys) {
    keys.forEach((k) => delete ctx.cache[k]);
  },
  async webAppUrl() {
    const { webUrl } = await getSettings();
    return webUrl || "";
  },
};

function setConn(state, text) {
  conn.className = `conn ${state}`;
  connText.textContent = text;
}

async function go(name) {
  if (!VIEWS[name]) name = "overview";
  current = name;
  const my = ++renderToken;
  document.querySelectorAll("#tabs button").forEach((b) => {
    const on = b.dataset.view === name;
    b.classList.toggle("active", on);
    b.setAttribute("aria-selected", String(on));
  });
  await chrome.storage.local.set({ lastView: name });
  const root = h("div", { "data-testid": `ext-view-${name}` });
  viewEl.replaceChildren(root);
  try {
    await VIEWS[name](root, ctx, () => my === renderToken);
  } catch (e) {
    if (my !== renderToken) return;
    root.replaceChildren(h("div", { class: "alert err", "data-testid": "ext-view-error" }, String(e.message || e)));
  }
}

async function checkConnection() {
  const { apiBase, token } = await getSettings();
  if (!apiBase) return setConn("warn", "Not configured");
  if (!token) return setConn("warn", "Not paired");
  try {
    await api("/auth/verify");
    setConn("ok", "Connected");
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) setConn("err", "Token expired");
    else setConn("err", "Offline");
  }
}

document.getElementById("tabs").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-view]");
  if (b && b.dataset.view !== current) go(b.dataset.view);
});

chrome.runtime.onMessage.addListener((msg, sender) => {
  if (sender.id !== chrome.runtime.id || !msg || msg.type !== "SA_FIELDS_CHANGED") return;
  if (current === "assist" && ctx.onFieldsChanged) ctx.onFieldsChanged(msg);
});

window.addEventListener("unhandledrejection", (e) => toast(String(e.reason?.message || e.reason || "Unexpected error"), "err"));

const themeBtn = document.getElementById("theme-toggle");
let currentTheme = "dark";
function applyTheme(t) {
  currentTheme = t === "light" ? "light" : "dark";
  document.documentElement.dataset.theme = currentTheme;
  if (themeBtn) setChildren(themeBtn, icon(currentTheme === "dark" ? "sun" : "moon"));
}
if (themeBtn) {
  themeBtn.addEventListener("click", async () => {
    const next = currentTheme === "dark" ? "light" : "dark";
    applyTheme(next);
    await chrome.storage.local.set({ theme: next });
  });
}

(async () => {
  const { lastView, theme } = await chrome.storage.local.get(["lastView", "theme"]);
  applyTheme(theme || "dark");
  const { apiBase, token } = await getSettings();
  checkConnection();
  go(!apiBase || !token ? "settings" : lastView || "overview");
})();
