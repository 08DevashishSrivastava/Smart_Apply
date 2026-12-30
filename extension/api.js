import { DEFAULT_API_BASE, DEFAULT_WEB_URL, REQUEST_TIMEOUT_MS } from "./config.js";

export class ApiError extends Error {
  constructor(message, status = 0, code = "network") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function normalizeApiBase(url) {
  return (url || "").trim().replace(/\/+$/, "").replace(/\/api$/i, "");
}

export function deriveWebUrl(apiBase) {
  const clean = normalizeApiBase(apiBase);
  if (!clean) return DEFAULT_WEB_URL;
  try {
    const u = new URL(clean);
    if ((u.hostname === "127.0.0.1" || u.hostname === "localhost") && u.port === "8000") {
      return `${u.protocol}//${u.hostname}:5173`;
    }
    return clean;
  } catch {
    return DEFAULT_WEB_URL || clean;
  }
}

export async function getSettings() {
  const s = await chrome.storage.local.get(["apiBase", "webUrl", "token"]);
  const apiBase = normalizeApiBase(s.apiBase || DEFAULT_API_BASE || "");
  const webUrl = normalizeApiBase(s.webUrl || deriveWebUrl(apiBase) || DEFAULT_WEB_URL || "");
  return { apiBase, webUrl, token: s.token || "" };
}

export async function saveSettings({ apiBase, webUrl, token }) {
  const patch = {};
  if (apiBase !== undefined) patch.apiBase = normalizeApiBase(apiBase);
  if (webUrl !== undefined) patch.webUrl = normalizeApiBase(webUrl);
  if (token !== undefined) patch.token = token.trim();
  await chrome.storage.local.set(patch);
}

export async function clearToken() {
  await chrome.storage.local.remove("token");
}

export function validApiBase(url) {
  try {
    const u = new URL(normalizeApiBase(url));
    const local = ["localhost", "127.0.0.1"].includes(u.hostname);
    return u.protocol === "https:" || (u.protocol === "http:" && local);
  } catch {
    return false;
  }
}

export async function api(path, { method = "GET", body, form, timeout = REQUEST_TIMEOUT_MS, auth = true } = {}) {
  const { apiBase, token } = await getSettings();
  if (!apiBase) throw new ApiError("Set your SmartApply server URL in Settings.", 0, "not_configured");
  if (!validApiBase(apiBase)) throw new ApiError("Server URL must use HTTPS (http is allowed only for localhost).", 0, "insecure");
  if (auth && !token) throw new ApiError("Pair the extension with your account in Settings.", 401, "not_paired");
  const headers = {};
  if (auth) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  let res;
  try {
    res = await fetch(`${apiBase}/api${path}`, { method, headers, body: payload, signal: ctrl.signal, credentials: "omit" });
  } catch (e) {
    if (e.name === "AbortError") throw new ApiError("The request timed out. Check your connection and retry.", 0, "timeout");
    throw new ApiError("Cannot reach the SmartApply server. Check the URL in Settings or try again.", 0, "network");
  } finally {
    clearTimeout(timer);
  }
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) {
    const msg = (data && data.detail && typeof data.detail === "string" ? data.detail : null) || `Request failed (${res.status}).`;
    if (res.status === 401) await chrome.storage.local.set({ authError: msg });
    throw new ApiError(msg, res.status, (data && data.code) || "error");
  }
  return data;
}
