// Tiny DOM helpers. Untrusted strings only ever go through textContent / attributes.
export function safeText(v, fallback = "") {
  if (v === null || v === undefined) return fallback;
  return String(v);
}

export function setChildren(el, ...children) {
  const nodes = [];
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    nodes.push(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  el.replaceChildren(...nodes);
  return el;
}

export function appendChildren(el, ...children) {
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export function h(tag, attrs = {}, ...children) {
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

const PATHS = {
  check: "M5 12.5l4 4 10-10",
  alert: "M12 8v5M12 16.5v.5M10.3 3.9L2.4 17.5A2 2 0 004.1 20.5h15.8a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z",
  x: "M6 6l12 12M18 6L6 18",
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
};

export function icon(name) {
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

let toastTimer;
export function toast(msg, kind = "") {
  const t = document.getElementById("toast");
  t.textContent = msg;
  t.className = `toast show ${kind}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.className = "toast"), 2600);
}

export function alertBox(kind, text, testid, action) {
  return h("div", { class: `alert ${kind}`, "data-testid": testid }, icon(kind === "ok" ? "check" : kind === "info" ? "info" : "alert"),
    h("div", { class: "grow" }, text, action ? h("div", { style: "margin-top:6px" }, action) : null));
}

export function skeleton(lines = 4) {
  return h("div", { class: "stack", "data-testid": "ext-loading" }, Array.from({ length: lines }, (_, i) => h("div", { class: "skel", style: `width:${90 - i * 12}%` })));
}

export async function busy(btn, fn) {
  const label = Array.from(btn.childNodes).map((n) => n.cloneNode(true));
  btn.disabled = true;
  btn.replaceChildren(h("span", { class: "spin" }), "Working");
  try {
    return await fn();
  } finally {
    btn.disabled = false;
    btn.replaceChildren(...label);
  }
}

export function ring(score) {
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
  t.setAttribute("fill", "#F3F5F7");
  t.setAttribute("font-size", "15");
  t.setAttribute("font-family", "JetBrains Mono, monospace");
  t.textContent = `${score}`;
  svg.append(t);
  return svg;
}
