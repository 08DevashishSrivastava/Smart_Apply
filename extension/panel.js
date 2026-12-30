// SmartApply persistent floating in-page panel (Shadow DOM isolated).
// Injected on demand by the service worker; communicates exclusively via chrome.runtime.sendMessage.
(() => {
  if (window.__smartapplyPanel) {
    window.__smartapplyPanel.ensure();
    return;
  }

  // Clean up any orphaned container from a dead extension context
  document.getElementById("smartapply-panel-root")?.remove();

  const ROOT_ID = "smartapply-panel-root";
  const STATUS_LABEL = {
    sensitive: "Answer yourself",
    consent: "Your decision",
    unsupported: "Manual",
    question: "Question",
    missing_data: "Not in profile",
    unmatched: "Review / Manual",
    skipped: "Read-only",
    prefilled: "Already filled",
  };
  const PROTECTED_STATUS = new Set(["sensitive", "consent", "unsupported", "skipped", "question"]);
  const EDITABLE_KEYS = [
    "full_name", "first_name", "last_name", "email", "phone", "location",
    "headline", "summary", "links", "skills", "education", "experience",
    "projects", "certifications",
  ];
  const PATHS = {
    check: "M5 12.5l4 4 10-10",
    alert: "M12 8v5M12 16.5v.5M10.3 3.9L2.4 17.5A2 2 0 004.1 20.5h15.8a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z",
    x: "M6 6l12 12M18 6L6 18",
    minus: "M5 12h14",
    expand: "M4 14h6v6M20 10h-6V4M14 10l6-6M10 14l-6 6",
    info: "M12 11v5M12 8v.5M12 21a9 9 0 100-18 9 9 0 000 18z",
    upload: "M12 16V4M7 9l5-5 5 5M5 20h14",
    scan: "M4 8V5a1 1 0 011-1h3M16 4h3a1 1 0 011 1v3M20 16v3a1 1 0 01-1 1h-3M8 20H5a1 1 0 01-1-1v-3M7 12h10",
    spark: "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z",
    copy: "M9 9h10v10H9zM5 15V5h10",
    file: "M6 3h8l4 4v14H6zM14 3v4h4",
    refresh: "M20 11a8 8 0 10-2.3 5.7M20 5v6h-6",
    external: "M14 4h6v6M20 4l-9 9M18 14v6H4V6h6",
    trash: "M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3",
    sun: "M12 3v2M12 19v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M3 12h2M19 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4M12 8a4 4 0 100 8 4 4 0 000-8z",
    moon: "M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z",
    settings: "M12 15a3 3 0 100-6 3 3 0 000 6z M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 11-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 11-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 110-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 112.83-2.83l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 114 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 112.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9a1.65 1.65 0 001.51 1H21a2 2 0 110 4h-.09a1.65 1.65 0 00-1.51 1z",
  };

  const CSS = `
    :host {
      all: initial;
      position: fixed;
      top: 16px;
      right: 16px;
      z-index: 2147483647;
      font-family: "IBM Plex Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      color-scheme: dark;
    }
    :host([data-theme="dark"]) {
      --bg: #090a0c;
      --surface: #111317;
      --subtle: #171a21;
      --overlay: #1e222b;
      --border: #222631;
      --border-active: #3b4254;
      --text: #f3f5f7;
      --text-2: #9ca3af;
      --muted: #64748b;
      --accent: #3b82f6;
      --accent-hover: #2563eb;
      --accent-subtle: rgba(59, 130, 246, 0.14);
      --warn: #f59e0b;
      --warn-subtle: rgba(245, 158, 11, 0.14);
      --warn-text: #fde68a;
      --danger: #ef4444;
      --danger-subtle: rgba(239, 68, 68, 0.14);
      --danger-text: #fecaca;
      --ok: #10b981;
      --ok-subtle: rgba(16, 185, 129, 0.14);
      --ok-text: #a7f3d0;
      --info-text: #bfdbfe;
      --shadow: 0 18px 48px rgba(0, 0, 0, 0.55);
    }
    :host([data-theme="light"]) {
      color-scheme: light;
      --bg: #f8fafc;
      --surface: #ffffff;
      --subtle: #f1f5f9;
      --overlay: #e2e8f0;
      --border: #e2e8f0;
      --border-active: #cbd5e1;
      --text: #0f172a;
      --text-2: #475569;
      --muted: #64748b;
      --accent: #2563eb;
      --accent-hover: #1d4ed8;
      --accent-subtle: rgba(37, 99, 235, 0.1);
      --warn: #d97706;
      --warn-subtle: rgba(217, 119, 6, 0.1);
      --warn-text: #92400e;
      --danger: #dc2626;
      --danger-subtle: rgba(220, 38, 38, 0.1);
      --danger-text: #991b1b;
      --ok: #059669;
      --ok-subtle: rgba(5, 150, 105, 0.1);
      --ok-text: #065f46;
      --info-text: #1e40af;
      --shadow: 0 18px 42px rgba(15, 23, 42, 0.18);
    }
    * { box-sizing: border-box; }
    .shell {
      width: 400px;
      max-width: calc(100vw - 24px);
      height: min(600px, calc(100vh - 32px));
      background: var(--bg);
      color: var(--text);
      border: 1px solid var(--border-active);
      border-radius: 10px;
      box-shadow: var(--shadow);
      display: flex;
      flex-direction: column;
      overflow: hidden;
      font: 12.5px/1.45 "IBM Plex Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }
    .shell.hidden { display: none !important; }
    .mini {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 7px 10px;
      background: var(--surface);
      color: var(--text);
      border: 1px solid var(--border-active);
      border-radius: 999px;
      box-shadow: var(--shadow);
      font: 12px/1.2 "IBM Plex Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      cursor: default;
    }
    .mini.hidden { display: none !important; }
    button, input, textarea, select { font: inherit; color: inherit; }
    svg { width: 14px; height: 14px; flex: none; }
    .topbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 8px 10px;
      border-bottom: 1px solid var(--border);
      background: var(--surface);
      cursor: grab;
      user-select: none;
    }
    .topbar:active { cursor: grabbing; }
    .brand { display: flex; align-items: center; gap: 6px; font-weight: 600; letter-spacing: -0.01em; font-size: 13px; }
    .logo { width: 17px; height: 17px; color: var(--accent); }
    .conn { display: flex; align-items: center; gap: 5px; color: var(--text-2); font-size: 11px; }
    .conn .dot { width: 6px; height: 6px; border-radius: 50%; background: var(--muted); }
    .conn.ok .dot { background: var(--ok); }
    .conn.err .dot { background: var(--danger); }
    .conn.warn .dot { background: var(--warn); }
    .win-btns { display: flex; align-items: center; gap: 3px; }
    .icon-btn {
      width: 24px; height: 24px;
      display: inline-flex; align-items: center; justify-content: center;
      background: transparent; border: 1px solid transparent; border-radius: 6px;
      color: var(--text-2); cursor: pointer; padding: 0;
    }
    .icon-btn:hover { background: var(--subtle); color: var(--text); border-color: var(--border); }
    .icon-btn.danger:hover { background: var(--danger-subtle); color: var(--danger); }

    .tabs { display: flex; gap: 2px; padding: 6px 8px; border-bottom: 1px solid var(--border); background: var(--bg); }
    .tabs button {
      flex: 1; background: none; border: 0; padding: 6px 4px; border-radius: 6px;
      color: var(--text-2); cursor: pointer; font-size: 12px;
      display: flex; align-items: center; justify-content: center; transition: background-color .15s, color .15s;
    }
    .tabs button[data-view="settings"] { flex: 0 0 32px; }
    .tabs button:hover { background: var(--subtle); color: var(--text); }
    .tabs button.active { background: var(--overlay); color: var(--text); font-weight: 500; }
    .tabs button:focus-visible, .btn:focus-visible, .icon-btn:focus-visible, input:focus-visible, textarea:focus-visible, select:focus-visible {
      outline: 2px solid var(--accent); outline-offset: 1px;
    }

    .view { flex: 1; overflow-y: auto; overflow-x: hidden; padding: 12px; position: relative; }
    .view::-webkit-scrollbar { width: 6px; }
    .view::-webkit-scrollbar-thumb { background: var(--border-active); border-radius: 3px; }
    .section { margin-bottom: 14px; }
    .overline { font-size: 10.5px; text-transform: uppercase; letter-spacing: .09em; color: var(--muted); margin: 0 0 6px; font-weight: 600; }
    .h { font-size: 14px; font-weight: 600; margin: 0 0 2px; letter-spacing: -0.01em; }
    .sub { color: var(--text-2); margin: 0; }
    .muted { color: var(--muted); }
    .mono { font-family: "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace; font-variant-numeric: tabular-nums; }
    .card { background: var(--surface); border: 1px solid var(--border); border-radius: 6px; padding: 10px; }
    .card + .card { margin-top: 8px; }
    .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .stat .label { color: var(--muted); font-size: 11px; }
    .stat .value { font-size: 18px; font-weight: 600; margin-top: 2px; font-family: "JetBrains Mono", monospace; letter-spacing: -0.02em; }
    .stat .meta { font-size: 11px; color: var(--text-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .bar { height: 4px; background: var(--subtle); border-radius: 2px; overflow: hidden; margin-top: 6px; }
    .bar > span { display: block; height: 100%; background: var(--accent); transition: width .4s ease; }

    .row { display: flex; align-items: center; gap: 8px; }
    .row.between { justify-content: space-between; }
    .stack > * + * { margin-top: 8px; }
    .wrap { flex-wrap: wrap; }
    .grow { flex: 1; min-width: 0; }
    .ellipsis { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

    .btn {
      display: inline-flex; align-items: center; justify-content: center; gap: 6px;
      height: 28px; padding: 0 10px; border-radius: 6px; border: 1px solid var(--border-active);
      background: var(--subtle); color: var(--text); cursor: pointer; font-size: 12px; font-weight: 500;
      transition: background-color .15s, border-color .15s; white-space: nowrap; text-decoration: none;
    }
    .btn:hover { background: var(--overlay); }
    .btn.primary { background: var(--accent); border-color: var(--accent); color: #fff; }
    .btn.primary:hover { background: var(--accent-hover); }
    .btn.ghost { background: transparent; border-color: transparent; color: var(--text-2); }
    .btn.ghost:hover { color: var(--text); background: var(--subtle); }
    .btn.danger { color: var(--danger); }
    .btn.danger:hover { background: var(--danger-subtle); border-color: var(--danger); }
    .btn.block { width: 100%; }
    .btn[disabled] { opacity: .5; cursor: not-allowed; }
    .btn .spin { width: 12px; height: 12px; border: 1.5px solid currentColor; border-right-color: transparent; border-radius: 50%; animation: sa-spin .7s linear infinite; }
    @keyframes sa-spin { to { transform: rotate(360deg); } }

    label.f { display: block; font-size: 11px; color: var(--text-2); margin-bottom: 3px; }
    .input, textarea.input, select.input {
      width: 100%; background: var(--bg); border: 1px solid var(--border);
      border-radius: 6px; padding: 6px 8px; font-size: 12px; color: var(--text);
    }
    .input:hover, select.input:hover { border-color: var(--border-active); }
    .input:focus, select.input:focus { border-color: var(--accent); outline: none; }
    textarea.input { resize: vertical; min-height: 64px; line-height: 1.45; }

    .chips { display: flex; flex-wrap: wrap; gap: 4px; }
    .chip { display: inline-flex; align-items: center; gap: 4px; padding: 2px 7px; border-radius: 4px; border: 1px solid var(--border-active); background: var(--subtle); font-size: 11px; max-width: 100%; }
    .chip button { background: none; border: 0; padding: 0; color: var(--muted); cursor: pointer; line-height: 1; }
    .chip button:hover { color: var(--danger); }
    .chip.ok { border-color: rgba(16,185,129,.35); background: var(--ok-subtle); color: var(--ok-text); }
    .chip.warn { border-color: rgba(245,158,11,.35); background: var(--warn-subtle); color: var(--warn-text); }
    .chip.bad { border-color: rgba(239,68,68,.35); background: var(--danger-subtle); color: var(--danger-text); }

    .badge { font-family: "JetBrains Mono", monospace; font-size: 10px; padding: 1px 6px; border-radius: 4px; border: 1px solid; white-space: nowrap; }
    .badge.high { color: var(--ok); border-color: rgba(16,185,129,.35); background: var(--ok-subtle); }
    .badge.medium { color: var(--warn); border-color: rgba(245,158,11,.35); background: var(--warn-subtle); }
    .badge.low { color: var(--text-2); border-color: var(--border-active); background: var(--subtle); }
    .badge.info { color: var(--accent); border-color: rgba(59,130,246,.35); background: var(--accent-subtle); }

    .alert { display: flex; gap: 8px; padding: 8px 10px; border-radius: 6px; border: 1px solid var(--border); background: var(--surface); font-size: 12px; color: var(--text-2); }
    .alert svg { margin-top: 2px; }
    .alert.warn { border-color: rgba(245,158,11,.35); background: var(--warn-subtle); color: var(--warn-text); }
    .alert.err { border-color: rgba(239,68,68,.35); background: var(--danger-subtle); color: var(--danger-text); }
    .alert.ok { border-color: rgba(16,185,129,.35); background: var(--ok-subtle); color: var(--ok-text); }
    .alert.info { border-color: rgba(59,130,246,.3); background: var(--accent-subtle); color: var(--info-text); }

    .empty { text-align: left; padding: 16px 12px; border: 1px dashed var(--border-active); border-radius: 6px; color: var(--text-2); }
    .empty .h { color: var(--text); }
    .skel { background: linear-gradient(90deg, var(--subtle), var(--overlay), var(--subtle)); background-size: 200% 100%; animation: sa-sh 1.2s infinite; border-radius: 4px; height: 12px; }
    @keyframes sa-sh { from { background-position: 200% 0; } to { background-position: -200% 0; } }

    .field { border: 1px solid var(--border); background: var(--surface); border-radius: 6px; padding: 8px; }
    .field + .field { margin-top: 6px; }
    .field.sel { border-color: rgba(59,130,246,.55); }
    .field.done { border-color: rgba(16,185,129,.55); }
    .field.fail { border-color: rgba(239,68,68,.55); }
    .field .top { display: flex; align-items: flex-start; gap: 8px; }
    .field .name { font-weight: 500; font-size: 12px; overflow-wrap: anywhere; }
    .field .why { font-size: 11px; color: var(--muted); margin-top: 2px; }
    .field .val { margin-top: 6px; }
    .field input[type="checkbox"] { margin: 2px 0 0; accent-color: var(--accent); width: 14px; height: 14px; flex: none; }
    .req { color: var(--danger); margin-left: 2px; }

    .sticky { position: sticky; bottom: -12px; background: linear-gradient(transparent, var(--bg) 30%); padding: 12px 0 10px; margin-top: 8px; }
    .ring { width: 64px; height: 64px; }
    .ring circle { fill: none; stroke-width: 6; }
    .score { display: flex; align-items: center; gap: 12px; }
    .list { margin: 0; padding-left: 16px; color: var(--text-2); }
    .list li + li { margin-top: 3px; }
    hr.sep { border: 0; border-top: 1px solid var(--border); margin: 12px 0; }
    .toast {
      position: fixed; bottom: 14px; right: 26px; max-width: 340px;
      padding: 8px 10px; border-radius: 6px; background: var(--overlay);
      border: 1px solid var(--border-active); color: var(--text); font-size: 12px;
      opacity: 0; transform: translateY(6px); pointer-events: none; transition: opacity .18s, transform .18s; z-index: 20;
    }
    .toast.show { opacity: 1; transform: none; }
    .toast.err { border-color: rgba(239,68,68,.55); }
    .toast.ok { border-color: rgba(16,185,129,.55); }
    a { color: var(--accent); text-decoration: none; }
    a:hover { text-decoration: underline; }
  `;

  function safeText(v, fallback = "") {
    if (v === null || v === undefined) return fallback;
    return String(v);
  }

  function appendChildren(el, ...children) {
    for (const c of children.flat(Infinity)) {
      if (c === null || c === undefined || c === false) continue;
      el.append(c instanceof Node ? c : document.createTextNode(String(c)));
    }
    return el;
  }

  function setChildren(el, ...children) {
    const nodes = [];
    for (const c of children.flat(Infinity)) {
      if (c === null || c === undefined || c === false) continue;
      nodes.push(c instanceof Node ? c : document.createTextNode(String(c)));
    }
    el.replaceChildren(...nodes);
    return el;
  }

  function h(tag, attrs = {}, ...children) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === false || v === null || v === undefined) continue;
      if (k === "class") el.className = v;
      else if (k === "style") el.setAttribute("style", v);
      else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
      else if (k === "value") el.value = v;
      else if (k === "checked") el.checked = !!v;
      else el.setAttribute(k, v === true ? "" : String(v));
    }
    appendChildren(el, ...children);
    return el;
  }

  function icon(name) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
    p.setAttribute("d", PATHS[name] || PATHS.info);
    p.setAttribute("fill", "none");
    p.setAttribute("stroke", "currentColor");
    p.setAttribute("stroke-width", "1.7");
    p.setAttribute("stroke-linecap", "round");
    p.setAttribute("stroke-linejoin", "round");
    svg.append(p);
    return svg;
  }

  function ring(score) {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 64 64");
    svg.setAttribute("class", "ring");
    const c = 2 * Math.PI * 26;
    const color = score >= 75 ? "#10B981" : score >= 50 ? "#F59E0B" : "#EF4444";
    for (const [stroke, dash] of [["#222631", c], [color, (c * score) / 100]]) {
      const circ = document.createElementNS(ns, "circle");
      circ.setAttribute("cx", "32");
      circ.setAttribute("cy", "32");
      circ.setAttribute("r", "26");
      circ.setAttribute("stroke", stroke);
      circ.setAttribute("stroke-dasharray", `${dash} ${c}`);
      circ.setAttribute("transform", "rotate(-90 32 32)");
      circ.setAttribute("stroke-linecap", "round");
      svg.append(circ);
    }
    const t = document.createElementNS(ns, "text");
    t.setAttribute("x", "32");
    t.setAttribute("y", "37");
    t.setAttribute("text-anchor", "middle");
    t.setAttribute("fill", "currentColor");
    t.setAttribute("font-size", "15");
    t.setAttribute("font-family", "JetBrains Mono, monospace");
    t.textContent = `${score}`;
    svg.append(t);
    return svg;
  }

  function alertBox(kind, text, testid, action) {
    return h("div", { class: `alert ${kind}`, "data-testid": testid }, icon(kind === "ok" ? "check" : kind === "info" ? "info" : "alert"),
      h("div", { class: "grow" }, safeText(text), action ? h("div", { style: "margin-top:6px" }, action) : null));
  }

  function skeleton(lines = 4) {
    return h("div", { class: "stack", "data-testid": "ext-loading" }, Array.from({ length: lines }, (_, i) => h("div", { class: "skel", style: `width:${90 - i * 12}%` })));
  }

  async function busy(btn, fn) {
    const label = Array.from(btn.childNodes).map((n) => n.cloneNode(true));
    btn.disabled = true;
    setChildren(btn, h("span", { class: "spin" }), "Working");
    try {
      return await fn();
    } finally {
      btn.disabled = false;
      btn.replaceChildren(...label);
    }
  }

  async function bg(msg) {
    const res = await chrome.runtime.sendMessage(msg);
    if (!res) throw new Error("Extension background worker unavailable.");
    if (!res.ok) {
      const err = new Error(res.error || "Request failed.");
      err.status = res.status || 0;
      err.code = res.code || "error";
      throw err;
    }
    return res;
  }

  async function api(path, opts = {}) {
    const res = await bg({ type: "SA_API", path, ...opts });
    return res.data;
  }

  // Create Shadow DOM host
  const host = document.createElement("div");
  host.id = ROOT_ID;
  host.dataset.smartapplyPanel = "true";
  host.dataset.theme = "dark";
  const shadow = host.attachShadow({ mode: "open" });

  // Stop key propagation from panel inputs so webpage hotkeys do not hijack typing
  for (const evName of ["keydown", "keyup", "keypress"]) {
    shadow.addEventListener(evName, (e) => {
      const t = e.target;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT")) {
        e.stopPropagation();
      }
    });
  }

  const styleEl = document.createElement("style");
  styleEl.textContent = CSS;

  const connDot = h("span", { class: "dot" });
  const connText = h("span", { id: "conn-text" }, "Checking");
  const connEl = h("div", { class: "conn", id: "conn", "data-testid": "ext-connection-status" }, connDot, connText);

  const themeIcon = icon("sun");
  const themeBtn = h("button", { class: "icon-btn", "data-testid": "ext-theme-toggle", "aria-label": "Toggle light or dark theme", title: "Toggle theme" }, themeIcon);
  const minBtn = h("button", { class: "icon-btn", "data-testid": "ext-panel-minimize", "aria-label": "Minimize panel", title: "Minimize" }, icon("minus"));
  const closeBtn = h("button", { class: "icon-btn danger", "data-testid": "ext-panel-close", "aria-label": "Close SmartApply panel", title: "Close" }, icon("x"));

  const logoSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  logoSvg.setAttribute("class", "logo");
  logoSvg.setAttribute("viewBox", "0 0 24 24");
  logoSvg.setAttribute("aria-hidden", "true");
  logoSvg.innerHTML = '<path d="M5 4h9l5 5v11H5z" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M8.5 13.5l2.2 2.2 4.8-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>';

  const topbar = h("header", { class: "topbar", "data-testid": "ext-panel-header" },
    h("div", { class: "brand" }, logoSvg, h("span", {}, "SmartApply")),
    h("div", { class: "row", style: "gap:6px" }, connEl,
      h("div", { class: "win-btns" }, themeBtn, minBtn, closeBtn)));

  const tabsEl = h("nav", { class: "tabs", role: "tablist", id: "tabs" },
    h("button", { role: "tab", "data-view": "overview", "data-testid": "ext-nav-overview" }, "Overview"),
    h("button", { role: "tab", "data-view": "profile", "data-testid": "ext-nav-profile" }, "Profile"),
    h("button", { role: "tab", "data-view": "job", "data-testid": "ext-nav-job" }, "Job"),
    h("button", { role: "tab", "data-view": "assist", "data-testid": "ext-nav-assist" }, "Assistant"),
    h("button", { role: "tab", "data-view": "settings", "data-testid": "ext-nav-settings", "aria-label": "Settings" }, icon("settings")),
  );

  const viewEl = h("main", { class: "view", id: "view", tabindex: "-1" });
  const toastEl = h("div", { class: "toast", role: "status", "aria-live": "polite" });

  const shell = h("section", {
    class: "shell",
    role: "dialog",
    "aria-label": "SmartApply AI Assistant",
    "data-testid": "ext-panel-shell",
  }, topbar, tabsEl, viewEl);

  const miniCount = h("span", { class: "badge info", style: "display:none" });
  const restoreBtn = h("button", { class: "icon-btn", "data-testid": "ext-panel-restore", "aria-label": "Restore SmartApply panel", title: "Restore" }, icon("expand"));
  const closeMiniBtn = h("button", { class: "icon-btn danger", "data-testid": "ext-panel-close-min", "aria-label": "Close SmartApply panel", title: "Close" }, icon("x"));
  const miniBar = h("div", { class: "mini hidden", "data-testid": "ext-panel-minimized-bar" },
    h("span", { style: "font-weight:600;color:var(--accent)" }, "S"),
    h("span", { style: "font-weight:500" }, "SmartApply"),
    miniCount,
    restoreBtn,
    closeMiniBtn);

  shadow.append(styleEl, shell, miniBar, toastEl);
  (document.documentElement || document.body).appendChild(host);

  let toastTimer = null;
  function toast(msg, kind = "") {
    toastEl.textContent = safeText(msg);
    toastEl.className = `toast show ${kind}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (toastEl.className = "toast"), 2600);
  }

  let currentTheme = "dark";
  function applyTheme(theme) {
    currentTheme = theme === "light" ? "light" : "dark";
    host.dataset.theme = currentTheme;
    setChildren(themeBtn, icon(currentTheme === "dark" ? "sun" : "moon"));
  }

  themeBtn.addEventListener("click", async () => {
    const next = currentTheme === "dark" ? "light" : "dark";
    applyTheme(next);
    await bg({ type: "SA_SET_THEME", theme: next }).catch(() => {});
  });

  // Draggable panel header
  let dragging = false;
  let dragDX = 0;
  let dragDY = 0;
  topbar.addEventListener("mousedown", (e) => {
    if (e.target.closest("button")) return;
    dragging = true;
    const rect = host.getBoundingClientRect();
    dragDX = e.clientX - rect.left;
    dragDY = e.clientY - rect.top;
    host.style.right = "auto";
    host.style.left = `${rect.left}px`;
    host.style.top = `${rect.top}px`;
  });
  window.addEventListener("mousemove", (e) => {
    if (!dragging) return;
    const maxX = Math.max(8, window.innerWidth - host.offsetWidth - 8);
    const maxY = Math.max(8, window.innerHeight - 60);
    const x = Math.min(Math.max(8, e.clientX - dragDX), maxX);
    const y = Math.min(Math.max(8, e.clientY - dragDY), maxY);
    host.style.left = `${x}px`;
    host.style.top = `${y}px`;
  });
  window.addEventListener("mouseup", () => (dragging = false));

  // Tab state managed with background.js
  let tabState = {
    open: true,
    minimized: false,
    activeView: "assist",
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
    jobDraft: { text: "", title: "", company: "", url: "" },
    needsRescan: false,
  };

  let patchTimer = null;
  let pendingPatch = {};
  function patchState(patch, immediate = false) {
    Object.assign(tabState, patch);
    Object.assign(pendingPatch, patch);
    if (immediate) {
      clearTimeout(patchTimer);
      const send = pendingPatch;
      pendingPatch = {};
      return bg({ type: "SA_TAB_STATE_PATCH", patch: send }).catch(() => {});
    }
    clearTimeout(patchTimer);
    patchTimer = setTimeout(() => {
      const send = pendingPatch;
      pendingPatch = {};
      bg({ type: "SA_TAB_STATE_PATCH", patch: send }).catch(() => {});
    }, 180);
  }

  function updateVisibility() {
    if (!tabState.open) {
      host.style.display = "none";
      return;
    }
    host.style.display = "block";
    shell.classList.toggle("hidden", !!tabState.minimized);
    miniBar.classList.toggle("hidden", !tabState.minimized);
    const count = tabState.scan?.mapped?.length || 0;
    if (count > 0) {
      miniCount.style.display = "inline-block";
      miniCount.textContent = `${count} fields`;
    } else {
      miniCount.style.display = "none";
    }
    if (!tabState.minimized && tabState.scrollTop > 0) {
      requestAnimationFrame(() => (viewEl.scrollTop = tabState.scrollTop));
    }
  }

  minBtn.addEventListener("click", () => {
    patchState({ minimized: true, scrollTop: viewEl.scrollTop }, true);
    updateVisibility();
  });

  restoreBtn.addEventListener("click", () => {
    patchState({ minimized: false }, true);
    updateVisibility();
  });

  async function closePanel() {
    await patchState({ open: false, minimized: false, scrollTop: viewEl.scrollTop }, true);
    updateVisibility();
  }
  closeBtn.addEventListener("click", closePanel);
  closeMiniBtn.addEventListener("click", closePanel);

  shell.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !e.target.closest("input, textarea, select")) {
      patchState({ minimized: true, scrollTop: viewEl.scrollTop }, true);
      updateVisibility();
    }
  });

  let scrollTimer = null;
  viewEl.addEventListener("scroll", () => {
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(() => patchState({ scrollTop: viewEl.scrollTop }), 200);
  });

  function setConn(state, text) {
    connEl.className = `conn ${state}`;
    connText.textContent = safeText(text);
  }

  const cache = {};
  const ctx = {
    cache,
    go,
    setConn,
    async profile(force = false) {
      if (!force && cache.profile) return cache.profile;
      cache.profile = await api("/profile");
      return cache.profile;
    },
    invalidate(...keys) {
      keys.forEach((k) => delete cache[k]);
    },
    async config() {
      return bg({ type: "SA_GET_CONFIG" });
    },
  };

  async function checkConnection() {
    try {
      const cfg = await ctx.config();
      if (!cfg.apiBase) { setConn("warn", "Not configured"); return cfg; }
      if (!cfg.hasToken) { setConn("warn", "Not paired"); return cfg; }
      await api("/auth/verify");
      setConn("ok", "Connected");
      return cfg;
    } catch (e) {
      if (e.status === 401) setConn("err", "Token expired");
      else setConn("err", "Offline");
      return null;
    }
  }

  function labelOccKey(m, idxMap) {
    const base = safeText(m.normalized_label || m.original_label || m.label).toLowerCase();
    const n = (idxMap[base] || 0);
    idxMap[base] = n + 1;
    return `${base}#${n}`;
  }

  // ---------------- Views ----------------
  async function renderOverview(root, alive) {
    root.append(skeleton(6));
    let data;
    try {
      data = await api("/overview");
    } catch (e) {
      if (!alive()) return;
      const actions = [h("button", { class: "btn", onclick: () => go("overview"), "data-testid": "ext-overview-retry" }, "Retry")];
      if (e.code === "not_paired" || e.code === "not_configured" || e.status === 401) {
        actions.unshift(h("button", { class: "btn primary", onclick: () => go("settings"), "data-testid": "ext-overview-settings" }, "Open Settings"));
      }
      setChildren(root, alertBox("err", e.message, "ext-overview-error", h("div", { class: "row wrap" }, ...actions)));
      return;
    }
    if (!alive()) return;
    const stat = (label, value, meta, testid, pct) =>
      h("div", { class: "card stat", "data-testid": testid },
        h("div", { class: "label" }, label),
        h("div", { class: "value" }, value),
        meta ? h("div", { class: "meta", title: meta }, meta) : null,
        pct !== undefined ? h("div", { class: "bar" }, h("span", { style: `width:${pct}%` })) : null);
    const latest = data.latest_analysis;
    const a = data.assistant || {};
    const pct = data.profile_completion ?? 0;
    const latestScore = latest && latest.score !== undefined && latest.score !== null ? `${latest.score}%` : "-";
    setChildren(root,
      h("div", { class: "section" },
        h("p", { class: "overline" }, "Overview"),
        h("div", { class: "grid2" },
          stat("Profile completion", `${pct}%`, data.has_profile ? "Based on 11 profile checks" : "No profile yet", "ext-stat-completion", pct),
          stat("Resume", data.resume ? "Parsed" : "None", data.resume?.filename || "Upload in Profile", "ext-stat-resume"),
          stat("Skills", String(data.skills_count ?? 0), `${data.experience_years ?? 0} yrs experience`, "ext-stat-skills"),
          stat("Latest match", latestScore, latest ? [latest.title, latest.company].filter(Boolean).join(" at ") : "No analysis yet", "ext-stat-match"),
        )),
      h("div", { class: "section" },
        h("p", { class: "overline" }, "Application assistant"),
        h("div", { class: "card stack", "data-testid": "ext-assistant-status" },
          h("div", { class: "row between" }, h("span", {}, "AI answers"), h("span", { class: `badge ${a.ai_configured ? "high" : "low"}` }, a.ai_configured ? "available" : "not configured")),
          h("div", { class: "row between" }, h("span", {}, "Saved answers"), h("span", { class: "mono" }, String(data.answers_count ?? 0))),
          h("div", { class: "row between" }, h("span", {}, "Job analyses"), h("span", { class: "mono" }, String(data.analyses_count ?? 0))))),
      !data.has_profile ? alertBox("warn", "Your profile is empty. Upload a resume so SmartApply can map fields and write answers.", "ext-overview-empty",
        h("button", { class: "btn primary", onclick: () => go("profile"), "data-testid": "ext-overview-goto-profile" }, icon("upload"), "Upload resume")) : null,
      h("div", { class: "grid2", style: "margin-top:12px" },
        h("button", { class: "btn", onclick: () => go("job"), "data-testid": "ext-overview-analyze" }, icon("scan"), "Analyze this job"),
        h("button", { class: "btn primary", onclick: () => go("assist"), "data-testid": "ext-overview-fill" }, icon("spark"), "Fill this form")),
    );
  }

  async function renderProfile(root, alive) {
    root.append(skeleton(6));
    let p;
    let cfg;
    try {
      [p, cfg] = await Promise.all([ctx.profile(), ctx.config()]);
    } catch (e) {
      if (!alive()) return;
      const actions = [h("button", { class: "btn", onclick: () => go("profile"), "data-testid": "ext-profile-retry" }, "Retry")];
      if (e.code === "not_paired" || e.code === "not_configured" || e.status === 401) {
        actions.unshift(h("button", { class: "btn primary", onclick: () => go("settings") }, "Open Settings"));
      }
      setChildren(root, alertBox("err", e.message, "ext-profile-error", h("div", { class: "row wrap" }, ...actions)));
      return;
    }
    if (!alive()) return;
    const webUrl = cfg?.webUrl || "";
    const editablePayload = (cur, patch = {}) => {
      const base = {};
      for (const k of EDITABLE_KEYS) base[k] = cur[k];
      return { ...base, ...patch };
    };
    const draw = (current) => {
      p = current;
      const fileIn = h("input", { type: "file", accept: ".pdf,.docx,.txt", style: "display:none", "data-testid": "ext-profile-resume-input" });
      const uploadBtn = h("button", { class: "btn primary", "data-testid": "ext-profile-upload" }, icon("upload"), p.resume ? "Replace" : "Upload resume");
      const skillIn = h("input", { class: "input", placeholder: "Add skill", maxlength: "60", "data-testid": "ext-profile-skill-input" });

      fileIn.addEventListener("change", async () => {
        const f = fileIn.files && fileIn.files[0];
        fileIn.value = "";
        if (!f) return;
        if (f.size > 5 * 1024 * 1024) return toast("File is larger than 5 MB.", "err");
        await busy(uploadBtn, async () => {
          try {
            const buf = await f.arrayBuffer();
            const bytes = new Uint8Array(buf);
            let bin = "";
            for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
            const r = await api("/resume/upload", {
              method: "POST",
              timeout: 120000,
              file: { name: f.name, type: f.type, base64: btoa(bin) },
            });
            cache.profile = r.profile;
            toast(`Parsed ${r.parse.skills_found} skills (${r.parse.method})`, "ok");
            if (alive()) draw(r.profile);
          } catch (e) {
            toast(e.message, "err");
          }
        });
      });
      uploadBtn.addEventListener("click", () => fileIn.click());

      const reparse = async (btn) => busy(btn, async () => {
        try {
          const r = await api("/profile/reparse", { method: "POST", timeout: 120000 });
          cache.profile = r.profile;
          toast("Profile re-extracted from resume", "ok");
          if (alive()) draw(r.profile);
        } catch (e) {
          toast(e.message, "err");
        }
      });

      const removeResume = async (btn) => busy(btn, async () => {
        try {
          await api("/resume", { method: "DELETE" });
          ctx.invalidate("profile");
          const fresh = await ctx.profile(true);
          toast("Resume deleted (profile kept)", "ok");
          if (alive()) draw(fresh);
        } catch (e) {
          toast(e.message, "err");
        }
      });

      const updateSkills = async (nextSkills) => {
        try {
          const updated = await api("/profile", { method: "PUT", body: editablePayload(p, { skills: nextSkills }) });
          cache.profile = updated;
          if (alive()) draw(updated);
        } catch (e) {
          toast(e.message, "err");
        }
      };

      const addSkill = async () => {
        const val = skillIn.value.trim();
        if (!val) return;
        const skills = p.skills || [];
        if (skills.some((s) => s.toLowerCase() === val.toLowerCase())) {
          skillIn.value = "";
          return;
        }
        skillIn.value = "";
        await updateSkills([...skills, val]);
        toast("Skill added", "ok");
      };
      skillIn.addEventListener("keydown", (e) => {
        if (e.key === "Enter") { e.preventDefault(); addSkill(); }
      });

      const links = p.links || {};
      const linkItems = [["LinkedIn", links.linkedin], ["GitHub", links.github], ["Portfolio", links.portfolio || links.website]].filter(([, u]) => !!u);
      const contact = [p.email, p.phone, p.location].filter(Boolean);
      const displayName = p.full_name || [p.first_name, p.last_name].filter(Boolean).join(" ") || p.email || "Candidate profile";
      const r = p.resume;

      setChildren(root,
        h("div", { class: "section" },
          h("div", { class: "row between", style: "margin-bottom:6px" },
            h("p", { class: "overline", style: "margin:0" }, "Profile"),
            h("span", { class: "badge info", "data-testid": "ext-profile-completion" }, `${p.completion ?? 0}% · ${p.total_experience_years ?? 0} yrs`)),
          h("div", { class: "card stack" },
            h("div", { class: "h", "data-testid": "ext-profile-name" }, displayName),
            p.headline ? h("p", { class: "sub" }, p.headline) : null,
            contact.length ? h("p", { class: "muted", style: "font-size:11.5px;margin:0;overflow-wrap:anywhere" }, contact.join(" · ")) : null,
            linkItems.length ? h("div", { class: "row wrap" }, linkItems.map(([label, href]) =>
              h("a", { href, target: "_blank", rel: "noopener", style: "font-size:11.5px;display:inline-flex;align-items:center;gap:4px" }, icon("external"), label))) : null,
            webUrl ? h("div", {}, h("a", { href: `${webUrl}/profile`, target: "_blank", rel: "noopener", "data-testid": "ext-profile-open-web", style: "font-size:11.5px;display:inline-flex;align-items:center;gap:4px" }, icon("external"), "Edit full profile in web app")) : null)),
        h("div", { class: "section" },
          h("p", { class: "overline" }, "Resume"),
          h("div", { class: "card stack" },
            fileIn,
            h("div", { class: "row" }, icon("file"),
              h("div", { class: "grow" },
                h("div", { class: "ellipsis", style: "font-weight:500", "data-testid": "ext-profile-resume-name" }, r ? (r.filename || "Resume") : "No resume uploaded"),
                h("div", { class: "muted", style: "font-size:11px" }, r ? `${Math.round((r.size || 0) / 1024)} KB · ${r.method || "parsed"}` : "PDF, DOCX or TXT (max 5 MB)"))),
            h("div", { class: "row wrap" },
              uploadBtn,
              r ? h("button", { class: "btn", "data-testid": "ext-profile-reparse", onclick: (e) => reparse(e.currentTarget) }, icon("refresh"), "Re-extract") : null,
              r ? h("button", { class: "btn ghost danger", "data-testid": "ext-profile-remove-resume", "aria-label": "Remove resume", onclick: (e) => removeResume(e.currentTarget) }, icon("trash")) : null))),
        h("div", { class: "section" },
          h("p", { class: "overline" }, `Skills (${(p.skills || []).length})`),
          h("div", { class: "card stack" },
            (p.skills || []).length
              ? h("div", { class: "chips", "data-testid": "ext-profile-skills" }, (p.skills || []).map((s) =>
                  h("span", { class: "chip" }, s,
                    h("button", { type: "button", "aria-label": `Remove ${s}`, onclick: () => updateSkills((p.skills || []).filter((x) => x !== s)) }, "×"))))
              : h("p", { class: "muted", style: "margin:0" }, "No skills yet."),
            h("div", { class: "row" }, skillIn, h("button", { class: "btn", "data-testid": "ext-profile-skill-add", onclick: addSkill }, "Add")))),
        (p.experience || []).length ? h("div", { class: "section" },
          h("p", { class: "overline" }, `Experience (${p.experience.length})`),
          h("div", { class: "stack" }, p.experience.slice(0, 4).map((e) =>
            h("div", { class: "card" },
              h("div", { style: "font-weight:500" }, [e.title, e.company].filter(Boolean).join(" · ") || "Role"),
              (e.start || e.end) ? h("div", { class: "muted", style: "font-size:11px" }, [e.start, e.end].filter(Boolean).join(" - ")) : null)))) : null,
        (p.education || []).length ? h("div", { class: "section" },
          h("p", { class: "overline" }, `Education (${p.education.length})`),
          h("div", { class: "stack" }, p.education.slice(0, 4).map((ed) =>
            h("div", { class: "card" },
              h("div", { style: "font-weight:500" }, ed.institution || "Education"),
              (ed.degree || ed.field) ? h("div", { class: "sub", style: "font-size:11.5px" }, [ed.degree, ed.field].filter(Boolean).join(" · ")) : null,
              (ed.start || ed.end) ? h("div", { class: "muted", style: "font-size:11px" }, [ed.start, ed.end].filter(Boolean).join(" - ")) : null)))) : null,
      );
    };
    draw(p);
  }

  function renderJobAnalysisResult(a) {
    const m = a.match;
    const bd = m.breakdown;
    const chips = (items, cls, testid) => items.length ? h("div", { class: "chips", "data-testid": testid }, items.map((s) => h("span", { class: `chip ${cls}` }, s))) : h("span", { class: "muted" }, "None");
    const part = (label, v) => h("div", { class: "row between" }, h("span", { class: "sub" }, label), h("span", { class: "mono" }, v === null || v === undefined ? "n/a" : `${v}%`));
    return h("div", { class: "stack", "data-testid": "ext-job-result" },
      h("div", { class: "card" },
        h("div", { class: "score" }, ring(m.score),
          h("div", { class: "grow" },
            h("div", { class: "h", "data-testid": "ext-job-title" }, a.title || "Untitled role"),
            h("p", { class: "sub" }, [a.company, a.location].filter(Boolean).join(" · ") || "Company not detected"),
            h("p", { class: "muted", style: "font-size:11px;margin:2px 0 0" }, a.method === "ai" ? "Requirements extracted by AI" : "Requirements extracted by rules"))),
        !m.has_profile ? alertBox("warn", "Your profile is empty, so the score is 0. Upload a resume first.", "ext-job-noprofile") : null,
        h("div", { class: "stack", style: "margin-top:8px" }, part("Required skills", bd.required), part("Preferred skills", bd.preferred), part("Experience", bd.experience))),
      a.summary ? h("div", { class: "card" }, h("p", { class: "overline" }, "Summary"), h("p", { class: "sub" }, a.summary)) : null,
      h("div", { class: "card stack" },
        h("p", { class: "overline" }, "Matched"), chips(m.matched_skills, "ok", "ext-job-matched"),
        m.partial_skills.length ? [h("p", { class: "overline" }, "Partial"), chips(m.partial_skills, "warn", "ext-job-partial")] : null,
        h("p", { class: "overline" }, "Missing"), chips(m.missing_skills, "bad", "ext-job-missing")),
      m.gaps.length ? h("div", { class: "card" }, h("p", { class: "overline" }, "Skill gaps"),
        h("ul", { class: "list", "data-testid": "ext-job-gaps" }, m.gaps.map((g) => h("li", {}, h("strong", {}, g.skill), ` (${g.priority}) ${g.note}`)))) : null,
      m.experience.required_years ? h("p", { class: "muted" }, `Requires ${m.experience.required_years}+ years. Your profile: ${m.experience.candidate_years} years.`) : null,
    );
  }

  async function renderJob(root) {
    const draft = tabState.jobDraft || { text: "", title: "", company: "", url: "" };
    const ta = h("textarea", { class: "input", rows: "6", placeholder: "Paste a job description, or extract it from the current page.", "data-testid": "ext-job-text", maxlength: "50000" });
    ta.value = safeText(draft.text);
    const titleIn = h("input", { class: "input", placeholder: "Job title (optional)", "data-testid": "ext-job-title-input", value: safeText(draft.title) });
    const companyIn = h("input", { class: "input", placeholder: "Company (optional)", "data-testid": "ext-job-company-input", value: safeText(draft.company) });
    const out = h("div", {});
    const counter = h("span", { class: "muted mono", style: "font-size:11px" }, `${ta.value.length} chars`);
    let pageUrl = safeText(draft.url);

    const saveDraft = () => patchState({ jobDraft: { text: ta.value, title: titleIn.value, company: companyIn.value, url: pageUrl } });
    ta.addEventListener("input", () => { counter.textContent = `${ta.value.length} chars`; saveDraft(); });
    titleIn.addEventListener("input", saveDraft);
    companyIn.addEventListener("input", saveDraft);

    async function extract(btn) {
      await busy(btn, async () => {
        try {
          const { results } = await bg({ type: "SA_EXTRACT_JOB" });
          const best = results.map((r) => r.result).sort((a, b) => (b?.text?.length || 0) - (a?.text?.length || 0))[0];
          if (!best || (best.text || "").length < 100) {
            setChildren(out, alertBox("warn", "No job description found on this page. Paste it manually instead.", "ext-job-extract-empty"));
            return;
          }
          ta.value = best.text;
          titleIn.value = best.title || "";
          companyIn.value = best.company || "";
          pageUrl = best.url || "";
          counter.textContent = `${ta.value.length} chars`;
          saveDraft();
          toast("Job description extracted", "ok");
        } catch (e) {
          setChildren(out, alertBox("err", e.message, "ext-job-extract-error"));
        }
      });
    }

    async function analyze(btn) {
      if (ta.value.trim().length < 50) {
        setChildren(out, alertBox("warn", "Job description must be at least 50 characters.", "ext-job-validation"));
        return;
      }
      await busy(btn, async () => {
        try {
          const a = await api("/job/analyze", {
            method: "POST",
            timeout: 120000,
            body: { text: ta.value.trim(), title: titleIn.value.trim(), company: companyIn.value.trim(), url: pageUrl },
          });
          if (!a || !a.match) throw new Error("Server returned an invalid job analysis response.");
          patchState({ lastJob: { id: a.id, title: a.title, company: a.company, analysis: a } }, true);
          setChildren(out, renderJobAnalysisResult(a));
        } catch (e) {
          setChildren(out, alertBox("err", e.message, "ext-job-error",
            h("button", { class: "btn", onclick: (ev) => analyze(ev.currentTarget) }, "Retry")));
        }
      });
    }

    appendChildren(root,
      h("div", { class: "section" },
        h("p", { class: "overline" }, "Job analysis"),
        h("div", { class: "card stack" },
          h("button", { class: "btn block", "data-testid": "ext-job-extract", onclick: (e) => extract(e.currentTarget) }, icon("scan"), "Extract from this page"),
          ta, h("div", { class: "grid2" }, titleIn, companyIn),
          h("div", { class: "row between" }, counter,
            h("button", { class: "btn primary", "data-testid": "ext-job-analyze", onclick: (e) => analyze(e.currentTarget) }, icon("spark"), "Analyze match")))),
      out,
    );
    if (tabState.lastJob?.analysis) {
      setChildren(out, h("p", { class: "overline" }, "Last analysis on this tab"), renderJobAnalysisResult(tabState.lastJob.analysis));
    }
  }

  // ---------------- Assistant View (Per-Tab Persistent State) ----------------
  let onFieldsChangedHook = null;

  async function renderAssist(root, alive) {
    let state = tabState.scan || null;
    const selected = new Set(tabState.selected || []);
    const edits = { ...(tabState.edits || {}) };
    const fillResults = { ...(tabState.fillResults || {}) };
    const answers = { ...(tabState.answers || {}) };
    const list = h("div", {});
    const head = h("div", {});
    const changed = h("div", {});
    const footer = h("div", { class: "sticky" });

    const saveAssist = (extra = {}, immediate = false) => {
      const idxMap = {};
      const editsByLabel = { ...(tabState.editsByLabel || {}) };
      const answersByLabel = { ...(tabState.answersByLabel || {}) };
      for (const m of state?.mapped || []) {
        const lkey = labelOccKey(m, idxMap);
        if (edits[m.key] !== undefined) editsByLabel[lkey] = edits[m.key];
        if (answers[m.key]) answersByLabel[lkey] = answers[m.key];
      }
      return patchState({
        scan: state,
        hadScan: Boolean(state || tabState.hadScan),
        selected: Array.from(selected),
        edits,
        editsByLabel,
        fillResults,
        answers,
        answersByLabel,
        ...extra,
      }, immediate);
    };

    const currentValueFor = (m) => {
      if (edits[m.key] !== undefined) return edits[m.key];
      if (m.value === null || m.value === undefined) return "";
      return m.value;
    };
    const hasFillableValue = (m) => {
      const v = currentValueFor(m);
      return Array.isArray(v) ? v.length > 0 : String(v).trim().length > 0;
    };

    onFieldsChangedHook = (msg) => {
      setChildren(changed, alertBox(
        "info",
        msg.navigated ? "The page changed. Rescan to pick up the new form." : `The form changed (${msg.count} fields now). Rescan to include new fields.`,
        "ext-assist-changed",
        h("button", { class: "btn", onclick: (e) => scan(e.currentTarget) }, icon("refresh"), "Rescan Form"),
      ));
    };

    function answerPanel(question, fieldKey, labelKey, onInsert, savedAns) {
      const box = h("div", { class: "stack", style: "margin-top:8px" });
      const drawResult = (r) => {
        const ta = h("textarea", { class: "input", rows: "7", "data-testid": "ext-answer-text" });
        ta.value = safeText(r.answer);
        ta.addEventListener("input", () => {
          r.answer = ta.value;
          if (fieldKey) {
            answers[fieldKey] = r;
            saveAssist();
          } else {
            patchState({ freeAnswer: r });
          }
        });
        setChildren(box,
          ...(r.warnings || []).map((w) => alertBox("warn", safeText(w), "ext-answer-warning")),
          (r.unsupported_claims || []).length
            ? h("div", { class: "chips" }, r.unsupported_claims.map((c) => h("span", { class: "chip bad", title: safeText(c.reason) }, safeText(c.claim))))
            : null,
          r.answer ? ta : null,
          r.answer ? h("div", { class: "row wrap" },
            h("span", { class: `badge ${r.grounded ? "high" : "medium"}`, "data-testid": "ext-answer-grounded" }, r.grounded ? "grounded" : "needs review"),
            h("span", { class: "grow" }),
            h("button", {
              class: "btn",
              "data-testid": "ext-answer-copy",
              onclick: async () => {
                try { await navigator.clipboard.writeText(ta.value); toast("Copied to clipboard", "ok"); }
                catch { toast("Clipboard blocked by the browser", "err"); }
              },
            }, icon("copy"), "Copy"),
            fieldKey ? h("button", { class: "btn primary", "data-testid": "ext-answer-insert", onclick: (e) => busy(e.currentTarget, () => onInsert(ta.value)) }, "Insert into field") : null)
            : null,
        );
      };
      const gen = async (btn) => busy(btn, async () => {
        try {
          const r = await api("/ai/application-answer", {
            method: "POST",
            timeout: 90000,
            body: { question: safeText(question).slice(0, 1000), job_analysis_id: tabState.lastJob?.id || null, max_words: 150 },
          });
          if (fieldKey) {
            answers[fieldKey] = r;
            saveAssist({}, true);
          } else {
            patchState({ freeAnswer: r }, true);
          }
          drawResult(r);
        } catch (e) {
          setChildren(box, alertBox("err", safeText(e.message, "Failed to generate answer"), "ext-answer-error",
            h("button", { class: "btn", onclick: (ev) => gen(ev.currentTarget) }, "Retry")));
        }
      });
      if (savedAns && savedAns.answer) drawResult(savedAns);
      else box.append(h("button", { class: "btn", "data-testid": "ext-answer-generate", onclick: (e) => gen(e.currentTarget) }, icon("spark"), "Generate grounded answer"));
      return box;
    }

    async function scan(btn, { restoreFromLabels = false } = {}) {
      const runScan = async () => {
        changed.replaceChildren();
        head.querySelector("[data-testid='ext-assist-error']")?.remove();
        try {
          const { results, blockedOrigins } = await bg({ type: "SA_SCAN_ALL_FRAMES" });
          const fields = [];
          let platform = "generic";
          for (const r of results) {
            if (r.result?.platform) platform = r.result.platform;
            for (const f of r.result?.fields || []) fields.push({ ...f, key: `${r.frameId}|${f.key}` });
          }
          if (!fields.length) {
            state = { url: location.href, platform, blockedOrigins, fields: [], mapped: [] };
            selected.clear();
            await saveAssist({ needsRescan: false }, true);
            draw();
            return;
          }
          const res = await api("/form/map", { method: "POST", body: { fields: fields.slice(0, 300), page_url: location.href, platform } });
          if (!res || !Array.isArray(res.fields)) throw new Error("Server returned an empty or invalid form mapping response.");
          const meta = Object.fromEntries(fields.map((f) => [f.key, { required: f.required, type: f.type, tag: f.tag, options: f.options || [] }]));
          state = {
            url: location.href,
            platform,
            blockedOrigins,
            mapped: res.fields.filter(Boolean).map((m) => ({
              ...m,
              ...meta[m.key],
              value: m.value === null || m.value === undefined ? "" : m.value,
              label: safeText(m.original_label || m.label),
            })),
            summary: res.summary || {},
            has_profile: !!res.has_profile,
            at: Date.now(),
          };
          selected.clear();
          Object.keys(edits).forEach((k) => delete edits[k]);
          Object.keys(fillResults).forEach((k) => delete fillResults[k]);
          Object.keys(answers).forEach((k) => delete answers[k]);

          if (restoreFromLabels) {
            const idxMap = {};
            const prevEdits = tabState.editsByLabel || {};
            const prevAnswers = tabState.answersByLabel || {};
            for (const m of state.mapped) {
              const lk = labelOccKey(m, idxMap);
              if (prevEdits[lk] !== undefined) edits[m.key] = prevEdits[lk];
              if (prevAnswers[lk]) answers[m.key] = prevAnswers[lk];
            }
          }

          state.mapped.filter((m) => m.recommended && hasFillableValue(m)).forEach((m) => selected.add(m.key));
          await saveAssist({ needsRescan: false }, true);
          draw();
        } catch (e) {
          const retry = e.status === 401
            ? h("button", { class: "btn", onclick: () => go("settings") }, "Open settings")
            : h("button", { class: "btn", onclick: (ev) => scan(ev.currentTarget) }, "Retry");
          head.append(alertBox("err", safeText(e.message, "Scan failed."), "ext-assist-error", retry));
        }
      };
      if (btn) await busy(btn, runScan);
      else await runScan();
    }

    async function fillItems(items, btn) {
      if (!items.length) return toast("Select at least one field with a value");
      await busy(btn, async () => {
        try {
          const { results } = await bg({ type: "SA_FILL_FRAMES", items });
          results.forEach((r) => (fillResults[r.key] = r));
          const ok = results.filter((r) => r.ok).length;
          const failed = results.length - ok;
          await saveAssist({}, true);
          toast(failed ? `${ok} filled, ${failed} could not be filled` : `${ok} field(s) filled and verified. Review, then submit yourself.`, failed ? "err" : "ok");
          draw();
        } catch (e) {
          toast(safeText(e.message, "Fill failed"), "err");
        }
      });
    }

    async function fillSelected(btn) {
      const items = state.mapped.filter((m) => selected.has(m.key) && hasFillableValue(m)).map((m) => ({ key: m.key, value: currentValueFor(m) }));
      await fillItems(items, btn);
    }

    async function fillAllReady(btn) {
      const ready = state.mapped.filter((m) => m.status === "proposed" && hasFillableValue(m));
      ready.forEach((m) => selected.add(m.key));
      const items = ready.map((m) => ({ key: m.key, value: currentValueFor(m) }));
      await fillItems(items, btn);
    }

    function updateFooterCount() {
      const fillBtn = footer.querySelector("[data-testid='ext-assist-fill']");
      if (fillBtn) {
        fillBtn.disabled = selected.size === 0;
        fillBtn.textContent = `Fill Selected (${selected.size})`;
      }
    }

    function card(m, lk) {
      const editableField = !PROTECTED_STATUS.has(m.status);
      const isChoice = m.tag === "select" || ((m.type === "radio" || m.type === "checkbox" || m.type === "listbox") && (m.options || []).length > 0);
      const res = fillResults[m.key];
      const cls = ["field", selected.has(m.key) ? "sel" : "", res ? (res.ok ? "done" : "fail") : ""].filter(Boolean).join(" ");

      const cb = editableField ? h("input", {
        type: "checkbox",
        checked: selected.has(m.key),
        disabled: !hasFillableValue(m) && !selected.has(m.key),
        "aria-label": `Select ${safeText(m.label, "field")}`,
        "data-testid": `ext-field-check-${m.key}`,
        onchange: (e) => {
          if (e.target.checked && hasFillableValue(m)) selected.add(m.key);
          else selected.delete(m.key);
          saveAssist();
          draw();
        },
      }) : null;

      let valueEl = null;
      if (editableField && !isChoice) {
        const cur = safeText(currentValueFor(m));
        const multi = m.tag === "textarea" || m.type === "contenteditable" || cur.length > 60;
        valueEl = h(multi ? "textarea" : "input", {
          class: "input",
          rows: multi ? "3" : null,
          placeholder: m.status === "missing_data" || m.status === "unmatched" ? "Enter value manually..." : "",
          "data-testid": `ext-field-value-${m.key}`,
          oninput: (e) => {
            edits[m.key] = e.target.value;
            const hasVal = e.target.value.trim().length > 0;
            if (cb) {
              cb.disabled = !hasVal;
              if (!hasVal && selected.has(m.key)) {
                selected.delete(m.key);
                cb.checked = false;
                updateFooterCount();
              }
            }
            saveAssist();
          },
        });
        valueEl.value = cur;
      } else if (editableField && isChoice) {
        const opts = m.options || [];
        const cur = currentValueFor(m);
        if (m.type === "checkbox" && opts.length > 0) {
          const chosenSet = new Set((Array.isArray(cur) ? cur : safeText(cur).split(",")).map((s) => s.trim()).filter(Boolean));
          valueEl = h("div", { class: "stack", style: "gap:4px", "data-testid": `ext-field-value-${m.key}` },
            opts.map((o) => {
              const ov = safeText(o.value || o.label);
              const ol = safeText(o.label || o.value);
              return h("label", { class: "row", style: "font-size:11.5px;cursor:pointer;gap:6px" },
                h("input", {
                  type: "checkbox",
                  checked: chosenSet.has(ov) || chosenSet.has(ol),
                  onchange: (e) => {
                    const kv = ov || ol;
                    if (e.target.checked) chosenSet.add(kv);
                    else { chosenSet.delete(ov); chosenSet.delete(ol); }
                    edits[m.key] = Array.from(chosenSet);
                    if (chosenSet.size > 0 && cb) cb.disabled = false;
                    if (chosenSet.size === 0 && cb) { selected.delete(m.key); cb.checked = false; cb.disabled = true; }
                    saveAssist();
                    updateFooterCount();
                  },
                }), ol);
            }));
        } else {
          valueEl = h("select", {
            class: "input",
            "data-testid": `ext-field-value-${m.key}`,
            onchange: (e) => {
              edits[m.key] = e.target.value;
              if (cb) {
                cb.disabled = !e.target.value;
                if (e.target.value) { selected.add(m.key); cb.checked = true; }
                else { selected.delete(m.key); cb.checked = false; }
              }
              saveAssist();
              updateFooterCount();
            },
          },
          h("option", { value: "" }, "-- Choose option --"),
          ...opts.map((o) => {
            const ov = safeText(o.value || o.label);
            const ol = safeText(o.label || o.value);
            return h("option", { value: ov, selected: ov === safeText(cur) || ol === safeText(cur) }, ol);
          }));
        }
      }

      const catText = m.semantic_label && m.semantic_label !== "Unmatched" ? `${safeText(m.category)} · ${safeText(m.semantic_label)}` : safeText(m.category, "Unclassified");
      const badge = ["proposed", "prefilled"].includes(m.status)
        ? h("span", { class: `badge ${safeText(m.level, "low")}`, "data-testid": `ext-confidence-${m.key}` }, `${safeText(m.level, "low")} ${Math.round((m.confidence || 0) * 100)}%`)
        : h("span", { class: `badge ${m.status === "missing_data" ? "medium" : "low"}`, "data-testid": `ext-status-${m.key}` }, STATUS_LABEL[m.status] || safeText(m.status));
      const fillBadge = res ? h("span", { class: `badge ${res.ok ? "high" : "low"}`, "data-testid": `ext-fill-status-${m.key}` }, res.ok ? "filled & verified" : "fill failed") : null;
      const statusMsg = res ? (res.ok ? "Filled and verified on the page." : safeText(res.reason, "Could not fill field.")) : safeText(m.explanation || m.reason);

      return h("div", { class: cls, "data-testid": `ext-field-${m.key}` },
        h("div", { class: "top" }, cb,
          h("div", { class: "grow" },
            h("div", { class: "row between" },
              h("span", { class: "name" }, safeText(m.original_label || m.label, "(unlabeled field)"), m.required ? h("span", { class: "req" }, "*") : null),
              badge),
            h("div", { class: "row wrap", style: "margin-top:3px;gap:4px" },
              h("span", { class: "badge info", "data-testid": `ext-category-${m.key}` }, catText),
              m.evidence_source ? h("span", { class: "muted mono", style: "font-size:10.5px" }, safeText(m.evidence_source)) : null,
              fillBadge),
            statusMsg ? h("div", { class: "why" }, statusMsg) : null)),
        valueEl ? h("div", { class: "val" }, valueEl) : null,
        m.status === "question" ? answerPanel(safeText(m.original_label || m.label), m.key, lk, async (text) => {
          const { results } = await bg({ type: "SA_FILL_FRAMES", items: [{ key: m.key, value: text }] });
          const r = results[0];
          fillResults[m.key] = r;
          await saveAssist({}, true);
          toast(r && r.ok ? "Answer inserted. Review it before submitting." : safeText(r?.reason, "Could not insert"), r && r.ok ? "ok" : "err");
          draw();
        }, answers[m.key]) : null,
        h("div", { class: "row", style: "margin-top:4px" },
          h("button", {
            class: "btn ghost",
            style: "height:22px;padding:0 6px;font-size:11px",
            "data-testid": `ext-show-${m.key}`,
            onclick: () => bg({ type: "SA_HIGHLIGHT_FRAME", key: m.key }).catch((e) => toast(safeText(e.message), "err")),
          }, "Show on page")));
    }

    function draw() {
      if (!alive()) return;
      const scanBtn = h("button", { class: "btn primary block", "data-testid": "ext-assist-scan", onclick: (e) => scan(e.currentTarget) },
        icon("scan"), state ? "Rescan Form" : "Scan Form");
      setChildren(head,
        h("p", { class: "overline" }, "Application assistant"),
        alertBox("info", "SmartApply only fills fields you approve. It never clicks Submit, Apply, or Next.", "ext-assist-notice"),
        tabState.needsRescan && !state ? alertBox("warn", "Page was refreshed. Click Scan Form to detect live fields.", "ext-assist-refreshed") : null,
        h("div", { style: "margin-top:8px" }, scanBtn));
      if (!state) { list.replaceChildren(); footer.replaceChildren(); return; }
      const mapped = state.mapped || [];
      if (!mapped.length) {
        setChildren(list,
          state.blockedOrigins?.length ? alertBox("warn", `Embedded frame access needed for: ${state.blockedOrigins.join(", ")}. Allow embedded forms in Settings.`, "ext-assist-blocked-frames") : null,
          h("div", { class: "empty", "data-testid": "ext-assist-empty" },
            h("div", { class: "h" }, "No form fields found"),
            h("p", { class: "sub" }, "Open the application form itself. If the form is inside an embedded frame, grant access in Settings.")));
        footer.replaceChildren();
        return;
      }

      const idxMap = {};
      const lkeys = Object.fromEntries(mapped.map((m) => [m.key, labelOccKey(m, idxMap)]));
      const ready = mapped.filter((m) => m.status === "proposed");
      const fillable = mapped.filter((m) => ["proposed", "prefilled"].includes(m.status));
      const questions = mapped.filter((m) => m.status === "question");
      const needsInput = mapped.filter((m) => !fillable.includes(m) && !questions.includes(m));
      const s = state.summary || {};
      const filledCount = Object.values(fillResults).filter((r) => r && r.ok).length;
      const failedCount = Object.values(fillResults).filter((r) => r && !r.ok).length;

      setChildren(list,
        state.url !== location.href ? alertBox("info", "The page URL changed since the last scan. Rescan to refresh fields.", "ext-assist-stale") : null,
        state.blockedOrigins?.length ? alertBox("warn", `Some embedded frame(s) were skipped (${state.blockedOrigins.join(", ")}). Allow embedded forms in Settings if needed.`, "ext-assist-blocked-frames") : null,
        !state.has_profile ? alertBox("warn", "Your profile is empty, so no values can be proposed. Upload a resume in Profile or enter values manually below.", "ext-assist-noprofile") : null,
        h("div", { class: "card", style: "margin:10px 0 8px", "data-testid": "ext-assist-summary" },
          h("div", { class: "row wrap", style: "gap:4px" },
            h("span", { class: "badge info" }, `${s.total ?? mapped.length} detected`),
            h("span", { class: "badge high" }, `${s.ready ?? ready.length} ready`),
            h("span", { class: "badge medium" }, `${s.review ?? 0} review`),
            h("span", { class: "badge low" }, `${s.missing_data ?? 0} missing`),
            filledCount ? h("span", { class: "badge high", "data-testid": "ext-summary-filled" }, `${filledCount} filled`) : null,
            failedCount ? h("span", { class: "badge low", style: "color:var(--danger);border-color:rgba(239,68,68,.4)" }, `${failedCount} failed`) : null),
          h("div", { class: "row wrap", style: "margin-top:6px;gap:4px" },
            h("button", { class: "btn ghost", style: "height:22px;font-size:11px;padding:0 6px", "data-testid": "ext-assist-select-ready", onclick: () => { ready.filter(hasFillableValue).forEach((m) => selected.add(m.key)); saveAssist(); draw(); } }, "Select All Ready"),
            h("button", { class: "btn ghost", style: "height:22px;font-size:11px;padding:0 6px", "data-testid": "ext-assist-select-high", onclick: () => { fillable.filter((m) => m.level === "high" && hasFillableValue(m)).forEach((m) => selected.add(m.key)); saveAssist(); draw(); } }, "Select High"),
            h("button", { class: "btn ghost", style: "height:22px;font-size:11px;padding:0 6px", "data-testid": "ext-assist-clear", onclick: () => { selected.clear(); saveAssist(); draw(); } }, "Clear Selection"))),
        fillable.length ? [h("p", { class: "overline", style: "margin-top:8px" }, `Mapped fields (${fillable.length})`), h("div", { "data-testid": "ext-assist-fillable" }, fillable.map((m) => card(m, lkeys[m.key])))] : null,
        questions.length ? [h("p", { class: "overline", style: "margin-top:12px" }, `Questions (${questions.length})`), ...questions.map((m) => card(m, lkeys[m.key]))] : null,
        needsInput.length ? [h("p", { class: "overline", style: "margin-top:12px" }, `Needs your input / protected (${needsInput.length})`), h("div", { "data-testid": "ext-assist-manual" }, needsInput.map((m) => card(m, lkeys[m.key])))] : null,
      );

      const readyWithVal = ready.filter(hasFillableValue);
      setChildren(footer,
        h("div", { class: "row", style: "gap:6px" },
          h("button", { class: "btn primary grow", "data-testid": "ext-assist-fill", disabled: selected.size === 0, onclick: (e) => fillSelected(e.currentTarget) }, `Fill Selected (${selected.size})`),
          readyWithVal.length ? h("button", { class: "btn", "data-testid": "ext-assist-fill-ready", onclick: (e) => fillAllReady(e.currentTarget) }, `Fill All Ready (${readyWithVal.length})`) : null),
      );
    }

    const qIn = h("textarea", { class: "input", rows: "2", placeholder: "Any application question, e.g. Why do you want to work here?", "data-testid": "ext-question-input", maxlength: "1000" });
    qIn.value = safeText(tabState.freeQuestion);
    qIn.addEventListener("input", () => patchState({ freeQuestion: qIn.value }));
    const free = h("div", {});
    if (tabState.freeAnswer) free.append(answerPanel(tabState.freeQuestion || "", null, null, null, tabState.freeAnswer));
    const freeBtn = h("button", {
      class: "btn",
      "data-testid": "ext-question-start",
      onclick: () => {
        if (qIn.value.trim().length < 5) return toast("Type a question first");
        setChildren(free, answerPanel(qIn.value.trim(), null, null, null, null));
        free.querySelector("button").click();
      },
    }, icon("spark"), "Write answer");

    appendChildren(root, head, changed, list, footer,
      h("hr", { class: "sep" }),
      h("div", { class: "section" }, h("p", { class: "overline" }, "Generate answer"), h("div", { class: "card stack" }, qIn, h("div", { class: "row" }, freeBtn), free)));

    draw();

    // If page refreshed while panel had an active scan, rescan automatically instead of using stale field refs
    if (tabState.needsRescan && tabState.hadScan) {
      const cfg = await ctx.config().catch(() => null);
      if (cfg?.apiBase && cfg?.hasToken) {
        await scan(null, { restoreFromLabels: true });
        if (alive()) {
          setChildren(changed, alertBox("info", "Page refreshed — form rescanned with live page fields.", "ext-assist-rescanned"));
        }
      }
    }
  }

  async function renderSettings(root, alive) {
    const [s, permInfo] = await Promise.all([
      ctx.config(),
      bg({ type: "SA_CHECK_SITE_RELOAD_PERM" }).catch(() => ({ granted: false, origin: location.origin })),
    ]);
    if (!alive()) return;
    const urlIn = h("input", { class: "input", value: s.apiBase || "", placeholder: "http://127.0.0.1:8000", "data-testid": "ext-settings-api-url", spellcheck: "false" });
    const tokIn = h("input", { class: "input mono", type: "password", value: "", placeholder: s.hasToken ? `Saved (${s.tokenMasked})` : "sa_...", autocomplete: "off", "data-testid": "ext-settings-token" });
    const status = h("div", {});

    const makeWebHref = (base) => {
      const b = (base || "").trim().replace(/\/+$/, "").replace(/\/api$/i, "");
      if (b.includes("://127.0.0.1:8000") || b.includes("://localhost:8000")) return `${b.replace(":8000", ":5173")}/settings`;
      return `${b || s.webUrl || "http://127.0.0.1:5173"}/settings`;
    };
    const openWebLink = h("a", { href: makeWebHref(s.apiBase), target: "_blank", rel: "noopener", "data-testid": "ext-settings-open-web" }, icon("external"), " Open web app Settings");
    const openWebBtn = h("a", { class: "btn", href: makeWebHref(s.apiBase), target: "_blank", rel: "noopener", "data-testid": "ext-settings-get-token" }, icon("external"), "Get token in web app");

    urlIn.addEventListener("input", () => {
      const href = makeWebHref(urlIn.value);
      openWebLink.setAttribute("href", href);
      openWebBtn.setAttribute("href", href);
    });

    async function save(btn) {
      await busy(btn, async () => {
        try {
          await bg({ type: "SA_SAVE_SETTINGS", apiBase: urlIn.value, token: tokIn.value.trim() || undefined });
          ctx.invalidate("profile");
          await api("/health", { auth: false });
          const cfg = await ctx.config();
          if (!cfg.hasToken) {
            setConn("warn", "Not paired");
            setChildren(status, alertBox("warn", "Server reachable. Generate a token in web app Settings and paste it above.", "ext-settings-status", openWebBtn));
            return;
          }
          await api("/auth/verify");
          setConn("ok", "Connected");
          tokIn.value = "";
          tokIn.placeholder = `Saved (${cfg.tokenMasked})`;
          setChildren(status, alertBox("ok", "Paired and connected.", "ext-settings-status"));
          toast("Extension paired", "ok");
        } catch (e) {
          setConn("err", e.status === 401 ? "Token invalid" : "Offline");
          setChildren(status, alertBox("err", e.message, "ext-settings-status"));
        }
      });
    }

    async function signOut(btn) {
      await busy(btn, async () => {
        await bg({ type: "SA_SIGN_OUT" });
        tokIn.value = "";
        tokIn.placeholder = "sa_...";
        ctx.invalidate("profile");
        setConn("warn", "Not paired");
        setChildren(status, alertBox("info", "Signed out. The token was revoked on the server.", "ext-settings-status"));
      });
    }

    async function allowFrames(btn) {
      await busy(btn, async () => {
        try {
          const r = await bg({ type: "SA_REQUEST_EMBEDDED_PERMS" });
          if (r.empty) return toast("This page has no embedded forms from other sites.");
          toast(r.granted ? `Access granted for ${r.origins.length} embedded site(s)` : "Permission not granted", r.granted ? "ok" : "err");
        } catch (e) {
          toast(e.message, "err");
        }
      });
    }

    async function allowSiteReload(btn) {
      await busy(btn, async () => {
        try {
          const r = await bg({ type: "SA_REQUEST_SITE_RELOAD_PERM" });
          if (r.granted) {
            btn.textContent = "Reload persistence enabled for this site";
            btn.disabled = true;
            toast("SmartApply will auto-restore after page reloads on this site.", "ok");
          } else {
            toast("Permission not granted", "err");
          }
        } catch (e) {
          toast(e.message, "err");
        }
      });
    }

    const saveBtn = h("button", { class: "btn primary", "data-testid": "ext-settings-save", onclick: (e) => save(e.currentTarget) }, "Save and test");
    tokIn.addEventListener("keydown", (e) => { if (e.key === "Enter") save(saveBtn); });

    const reloadBtn = h("button", {
      class: "btn",
      disabled: !!permInfo.granted,
      "data-testid": "ext-settings-allow-reload",
      onclick: (e) => allowSiteReload(e.currentTarget),
    }, permInfo.granted ? "Reload persistence enabled for this site" : "Stay open after page reloads on this site");

    setChildren(root,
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
          h("p", { class: "sub" }, "SmartApply stays attached to this tab while switching tabs. Grant site reload access if you want it to auto-reopen immediately after a full browser refresh."),
          reloadBtn,
          h("button", { class: "btn", "data-testid": "ext-settings-allow-frames", onclick: (e) => allowFrames(e.currentTarget) }, "Allow embedded forms on this page"))),
      h("div", { class: "section" },
        h("p", { class: "overline" }, "About"),
        h("div", { class: "card stack" },
          h("p", { class: "sub" }, "SmartApply never submits applications. You review every value and press Submit yourself."),
          openWebLink,
          h("div", { class: "muted mono", style: "font-size:11px" }, `v${chrome.runtime.getManifest().version}`))),
    );

    if (s.apiBase && !s.hasToken) {
      try {
        await api("/health", { auth: false, timeout: 4000 });
        if (!alive()) return;
        setConn("warn", "Not paired");
        setChildren(status, alertBox("info", `Server reachable at ${s.apiBase}. Generate a token in web app Settings and paste it above.`, "ext-settings-status", openWebBtn));
      } catch {
        if (!alive()) return;
        setConn("err", "Offline");
        setChildren(status, alertBox("warn", `SmartApply server at ${s.apiBase} is not reachable right now.`, "ext-settings-status"));
      }
    }
  }

  let renderToken = 0;
  let rendering = false;
  async function go(name, { skipSave = false } = {}) {
    const validViews = new Set(["overview", "profile", "job", "assist", "settings"]);
    if (!validViews.has(name)) name = "assist";
    onFieldsChangedHook = null;
    const my = ++renderToken;
    rendering = true;
    tabsEl.querySelectorAll("button[data-view]").forEach((b) => {
      const on = b.dataset.view === name;
      b.classList.toggle("active", on);
      b.setAttribute("aria-selected", String(on));
    });
    if (!skipSave) patchState({ activeView: name, scrollTop: 0 }, true);
    const root = h("div", { "data-testid": `ext-view-${name}` });
    setChildren(viewEl, root);
    try {
      if (name === "overview") await renderOverview(root, () => my === renderToken);
      else if (name === "profile") await renderProfile(root, () => my === renderToken);
      else if (name === "job") await renderJob(root, () => my === renderToken);
      else if (name === "assist") await renderAssist(root, () => my === renderToken);
      else await renderSettings(root, () => my === renderToken);
      if (my === renderToken && tabState.scrollTop > 0) {
        requestAnimationFrame(() => (viewEl.scrollTop = tabState.scrollTop));
      }
    } catch (e) {
      if (my !== renderToken) return;
      setChildren(root, alertBox("err", safeText(e.message || e), "ext-view-error"));
    } finally {
      if (my === renderToken) rendering = false;
    }
  }

  tabsEl.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-view]");
    if (b && b.dataset.view !== tabState.activeView) {
      go(b.dataset.view);
    }
  });

  let booted = false;
  async function initFromState(nextState, theme, forceRender = false) {
    if (theme) applyTheme(theme);
    const prevView = tabState.activeView;
    const prevScan = tabState.scan;
    const wasOpen = tabState.open;
    const firstBoot = !booted;
    booted = true;
    tabState = { ...tabState, ...(nextState || {}) };
    updateVisibility();
    if (!tabState.open) return;
    if (!firstBoot && !forceRender && rendering) return;

    const cfg = await checkConnection();
    const targetView = (!cfg?.apiBase || !cfg?.hasToken) ? "settings" : (tabState.activeView || "assist");
    const needMountRender = firstBoot || forceRender || !wasOpen || !viewEl.firstElementChild || targetView !== prevView || tabState.needsRescan || Boolean(tabState.scan) !== Boolean(prevScan);
    if (needMountRender) {
      await go(targetView, { skipSave: true });
    }
  }

  chrome.runtime.onMessage.addListener((msg) => {
    if (!msg || typeof msg.type !== "string") return;
    if (msg.type === "SA_PANEL_INIT") {
      initFromState(msg.state, msg.theme, true);
    } else if (msg.type === "SA_PANEL_ENSURE") {
      initFromState(msg.state, msg.theme, false);
    } else if (msg.type === "SA_PANEL_FIELDS_CHANGED") {
      if (tabState.activeView === "assist" && onFieldsChangedHook) {
        onFieldsChangedHook(msg);
      }
    }
  });

  const boot = async () => {
    try {
      const [{ state }, cfg] = await Promise.all([bg({ type: "SA_TAB_STATE_GET" }), ctx.config()]);
      if (state && !booted) await initFromState(state, cfg?.theme, true);
    } catch {}
  };

  window.__smartapplyPanel = {
    ensure: async () => {
      try {
        const [{ state }, cfg] = await Promise.all([bg({ type: "SA_TAB_STATE_GET" }), ctx.config()]);
        if (cfg?.theme) applyTheme(cfg.theme);
        if (state) await initFromState(state, cfg?.theme, false);
      } catch {}
    },
    close: closePanel,
  };

  boot();
})();
