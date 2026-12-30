import { api, saveSettings, getSettings, clearToken, validApiBase, normalizeApiBase, deriveWebUrl } from "../api.js";
import { h, icon, toast, alertBox, busy } from "../ui.js";
import { embeddedOrigins } from "../tab.js";

export default async function settings(root, ctx, alive) {
  const s = await getSettings();
  const urlIn = h("input", { class: "input", value: s.apiBase, placeholder: "http://127.0.0.1:8000", "data-testid": "ext-settings-api-url", spellcheck: "false" });
  const tokIn = h("input", { class: "input mono", type: "password", value: s.token, placeholder: "sa_...", autocomplete: "off", "data-testid": "ext-settings-token" });
  const status = h("div", {});

  const makeWebHref = (base) => `${deriveWebUrl(base) || s.webUrl}/settings`;
  const openWebLink = h("a", { href: makeWebHref(s.apiBase), target: "_blank", rel: "noopener", "data-testid": "ext-settings-open-web" }, icon("external"), " Open web app Settings");
  const openWebBtn = h("a", { class: "btn", href: makeWebHref(s.apiBase), target: "_blank", rel: "noopener", "data-testid": "ext-settings-get-token" }, icon("external"), "Get token in web app");

  urlIn.addEventListener("input", () => {
    const href = makeWebHref(urlIn.value);
    openWebLink.setAttribute("href", href);
    openWebBtn.setAttribute("href", href);
  });

  async function save(btn) {
    const apiBase = normalizeApiBase(urlIn.value);
    urlIn.value = apiBase;
    if (!validApiBase(apiBase)) {
      status.replaceChildren(alertBox("err", "Enter a valid HTTPS server URL (http only for localhost / 127.0.0.1).", "ext-settings-error"));
      return;
    }
    const token = tokIn.value.trim();
    if (token && !/^sa_[A-Za-z0-9_-]{20,}$/.test(token)) {
      status.replaceChildren(alertBox("err", "That does not look like a SmartApply extension token.", "ext-settings-error"));
      return;
    }
    await saveSettings({ apiBase, webUrl: deriveWebUrl(apiBase), token });
    await chrome.storage.local.remove("authError");
    ctx.invalidate("profile");
    await busy(btn, async () => {
      try {
        await api("/health", { auth: false });
        if (!token) {
          ctx.setConn("warn", "Not paired");
          status.replaceChildren(alertBox("warn", "Server reachable. Sign in to the web app under Settings, generate a token, and paste it above.", "ext-settings-status", openWebBtn));
          return;
        }
        await api("/auth/verify");
        ctx.setConn("ok", "Connected");
        status.replaceChildren(alertBox("ok", "Paired and connected.", "ext-settings-status"));
        toast("Extension paired", "ok");
      } catch (e) {
        ctx.setConn("err", e.status === 401 ? "Token invalid" : "Offline");
        status.replaceChildren(alertBox("err", e.message, "ext-settings-status"));
      }
    });
  }

  async function signOut(btn) {
    await busy(btn, async () => {
      try {
        await api("/extension/logout", { method: "POST" });
      } catch {
        /* token may already be invalid; local sign-out still proceeds */
      }
      await clearToken();
      tokIn.value = "";
      ctx.invalidate("profile");
      ctx.setConn("warn", "Not paired");
      status.replaceChildren(alertBox("info", "Signed out. The token was revoked on the server.", "ext-settings-status"));
    });
  }

  async function allowFrames(btn) {
    await busy(btn, async () => {
      try {
        const origins = await embeddedOrigins();
        if (!origins.length) return toast("This page has no embedded forms from other sites.");
        const granted = await chrome.permissions.request({ origins: origins.map((o) => `${o}/*`) });
        toast(granted ? `Access granted for ${origins.length} embedded site(s)` : "Permission not granted", granted ? "ok" : "err");
      } catch (e) {
        toast(e.message, "err");
      }
    });
  }

  const saveBtn = h("button", { class: "btn primary", "data-testid": "ext-settings-save", onclick: (e) => save(e.currentTarget) }, "Save and test");
  tokIn.addEventListener("keydown", (e) => {
    if (e.key === "Enter") save(saveBtn);
  });

  root.append(
    h("div", { class: "section" },
      h("p", { class: "overline" }, "Connection"),
      h("div", { class: "card stack" },
        h("div", {}, h("label", { class: "f" }, "Server URL"), urlIn),
        h("div", {}, h("label", { class: "f" }, "Extension token"), tokIn,
          h("div", { class: "muted", style: "font-size:11px;margin-top:4px" }, "Create a token in the web app under Settings. Tokens expire and can be revoked any time.")),
        h("div", { class: "row wrap" },
          saveBtn,
          h("button", { class: "btn ghost danger", "data-testid": "ext-settings-signout", onclick: (e) => signOut(e.currentTarget) }, "Sign out")),
        status)),
    h("div", { class: "section" },
      h("p", { class: "overline" }, "Page access"),
      h("div", { class: "card stack" },
        h("p", { class: "sub" }, "SmartApply only reads the tab you open it on. Some portals load the form from another site in a frame; grant access for those sites only when needed."),
        h("button", { class: "btn", "data-testid": "ext-settings-allow-frames", onclick: (e) => allowFrames(e.currentTarget) }, "Allow embedded forms on this page"))),
    h("div", { class: "section" },
      h("p", { class: "overline" }, "About"),
      h("div", { class: "card stack" },
        h("p", { class: "sub" }, "SmartApply never submits applications. You review every value and press Submit yourself."),
        openWebLink,
        h("div", { class: "muted mono", style: "font-size:11px" }, `v${chrome.runtime.getManifest().version}`))),
  );

  if (s.apiBase && validApiBase(s.apiBase) && !s.token) {
    try {
      await api("/health", { auth: false, timeout: 4000 });
      if (!alive()) return;
      ctx.setConn("warn", "Not paired");
      status.replaceChildren(alertBox("info", `Server reachable at ${s.apiBase}. Generate a token in the web app Settings and paste it above.`, "ext-settings-status", openWebBtn));
    } catch (e) {
      if (!alive()) return;
      ctx.setConn("err", "Offline");
      status.replaceChildren(alertBox("warn", `SmartApply server at ${s.apiBase} is not reachable right now. Start the backend server or verify the URL.`, "ext-settings-status"));
    }
  }
}
