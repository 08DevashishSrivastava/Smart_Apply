import { api, ApiError } from "../api.js";
import { AI_TIMEOUT_MS } from "../config.js";
import { h, icon, toast, alertBox, busy, safeText, setChildren } from "../ui.js";
import { run, activeTab, embeddedOrigins } from "../tab.js";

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

function splitKey(k) {
  const i = k.indexOf("|");
  return { frameId: Number(k.slice(0, i)), key: k.slice(i + 1) };
}

async function fillKeys(items) {
  const byFrame = new Map();
  for (const it of items) {
    const { frameId, key } = splitKey(it.key);
    if (!byFrame.has(frameId)) byFrame.set(frameId, []);
    byFrame.get(frameId).push({ key, value: it.value });
  }
  const out = [];
  for (const [frameId, list] of byFrame) {
    const { results } = await run("fill", list, { frameIds: [frameId] });
    for (const r of results[0]?.result || []) out.push({ ...r, key: `${frameId}|${r.key}` });
  }
  return out;
}

function answerPanel(question, fieldKey, onInsert) {
  const box = h("div", { class: "stack", style: "margin-top:8px" });
  const gen = async (btn) => {
    await busy(btn, async () => {
      try {
        const { lastJob } = await chrome.storage.session.get("lastJob");
        const r = await api("/ai/application-answer", {
          method: "POST",
          timeout: AI_TIMEOUT_MS,
          body: { question: safeText(question).slice(0, 1000), job_analysis_id: lastJob?.id || null, max_words: 150 },
        });
        const ta = h("textarea", { class: "input", rows: "7", "data-testid": "ext-answer-text" });
        ta.value = safeText(r.answer);
        setChildren(box,
          ...(r.warnings || []).map((w) => alertBox("warn", safeText(w), "ext-answer-warning")),
          (r.unsupported_claims || []).length
            ? h("div", { class: "chips" }, r.unsupported_claims.map((c) => h("span", { class: "chip bad", title: safeText(c.reason) }, safeText(c.claim))))
            : null,
          r.answer ? ta : null,
          r.answer
            ? h("div", { class: "row wrap" },
                h("span", { class: `badge ${r.grounded ? "high" : "medium"}`, "data-testid": "ext-answer-grounded" }, r.grounded ? "grounded" : "needs review"),
                h("span", { class: "grow" }),
                h("button", {
                  class: "btn",
                  "data-testid": "ext-answer-copy",
                  onclick: async () => {
                    try {
                      await navigator.clipboard.writeText(ta.value);
                      toast("Copied to clipboard", "ok");
                    } catch {
                      toast("Clipboard blocked by the browser", "err");
                    }
                  },
                }, icon("copy"), "Copy"),
                fieldKey
                  ? h("button", { class: "btn primary", "data-testid": "ext-answer-insert", onclick: (e) => busy(e.currentTarget, () => onInsert(ta.value)) }, "Insert into field")
                  : null)
            : null,
        );
      } catch (e) {
        box.replaceChildren(alertBox("err", safeText(e.message, "Failed to generate answer"), "ext-answer-error",
          h("button", { class: "btn", onclick: (ev) => gen(ev.currentTarget) }, "Retry")));
      }
    });
  };
  const btn = h("button", { class: "btn", "data-testid": "ext-answer-generate", onclick: (e) => gen(e.currentTarget) }, icon("spark"), "Generate grounded answer");
  box.append(btn);
  return box;
}

export default async function assist(root, ctx, alive) {
  let tab;
  try {
    tab = await activeTab();
  } catch (e) {
    root.append(alertBox("warn", safeText(e.message), "ext-assist-restricted"));
    return;
  }
  const stateKey = `scan:${tab.id}`;
  let state = (await chrome.storage.session.get(stateKey))[stateKey] || null;
  const selected = new Set();
  const edits = {};
  const fillResults = {};
  const list = h("div", {});
  const head = h("div", {});
  const changed = h("div", {});
  const footer = h("div", { class: "sticky" });

  const persist = () => chrome.storage.session.set({ [stateKey]: state });

  const currentValueFor = (m) => {
    if (edits[m.key] !== undefined) return edits[m.key];
    if (m.value === null || m.value === undefined) return "";
    return m.value;
  };

  const hasFillableValue = (m) => {
    const v = currentValueFor(m);
    if (Array.isArray(v)) return v.length > 0;
    return String(v).trim().length > 0;
  };

  ctx.onFieldsChanged = (msg) => {
    changed.replaceChildren(alertBox(
      "info",
      msg.navigated ? "The page changed. Rescan to pick up the new form." : `The form changed (${msg.count} fields now). Rescan to include new fields.`,
      "ext-assist-changed",
      h("button", { class: "btn", onclick: (e) => scan(e.currentTarget) }, icon("refresh"), "Rescan Form"),
    ));
  };

  async function scan(btn) {
    await busy(btn, async () => {
      changed.replaceChildren();
      head.querySelector("[data-testid='ext-assist-error']")?.remove();
      try {
        const { results, blockedFrames } = await run("scan", null, { allFrames: true });
        const fields = [];
        let platform = "generic";
        for (const r of results) {
          if (r.result?.platform) platform = r.result.platform;
          for (const f of r.result?.fields || []) fields.push({ ...f, key: `${r.frameId}|${f.key}` });
        }
        let blockedOrigins = [];
        if (blockedFrames) {
          blockedOrigins = await embeddedOrigins().catch(() => []);
        }
        if (!fields.length) {
          state = { url: tab.url, platform, blockedOrigins, fields: [], mapped: [] };
          await persist();
          draw();
          return;
        }
        const res = await api("/form/map", { method: "POST", body: { fields: fields.slice(0, 300), page_url: tab.url, platform } });
        if (!res || !Array.isArray(res.fields)) throw new Error("Server returned an empty or invalid form mapping response.");
        const meta = Object.fromEntries(fields.map((f) => [f.key, { required: f.required, type: f.type, tag: f.tag, options: f.options || [] }]));
        state = {
          url: tab.url,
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
        await persist();
        selected.clear();
        Object.keys(edits).forEach((k) => delete edits[k]);
        Object.keys(fillResults).forEach((k) => delete fillResults[k]);
        state.mapped.filter((m) => m.recommended && hasFillableValue(m)).forEach((m) => selected.add(m.key));
        draw();
      } catch (e) {
        const retry = e instanceof ApiError && e.status === 401
          ? h("button", { class: "btn", onclick: () => ctx.go("settings") }, "Open settings")
          : h("button", { class: "btn", onclick: (ev) => scan(ev.currentTarget) }, "Retry");
        head.append(alertBox("err", safeText(e.message, "Scan failed."), "ext-assist-error", retry));
      }
    });
  }

  async function fillItems(items, btn) {
    if (!items.length) return toast("Select at least one field with a value");
    await busy(btn, async () => {
      try {
        const res = await fillKeys(items);
        res.forEach((r) => (fillResults[r.key] = r));
        const ok = res.filter((r) => r.ok).length;
        const failed = res.length - ok;
        toast(failed ? `${ok} filled, ${failed} could not be filled` : `${ok} field(s) filled and verified. Review, then submit yourself.`, failed ? "err" : "ok");
        draw();
      } catch (e) {
        toast(safeText(e.message, "Fill failed"), "err");
      }
    });
  }

  async function fillSelected(btn) {
    const items = state.mapped
      .filter((m) => selected.has(m.key) && hasFillableValue(m))
      .map((m) => ({ key: m.key, value: currentValueFor(m) }));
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

  function card(m) {
    const editableField = !PROTECTED_STATUS.has(m.status);
    const isChoice = m.tag === "select" || ((m.type === "radio" || m.type === "checkbox" || m.type === "listbox") && (m.options || []).length > 0);
    const res = fillResults[m.key];
    const cls = ["field", selected.has(m.key) ? "sel" : "", res ? (res.ok ? "done" : "fail") : ""].filter(Boolean).join(" ");

    const cb = editableField
      ? h("input", {
          type: "checkbox",
          checked: selected.has(m.key),
          disabled: !hasFillableValue(m) && !selected.has(m.key),
          "aria-label": `Select ${safeText(m.label, "field")}`,
          "data-testid": `ext-field-check-${m.key}`,
          onchange: (e) => {
            if (e.target.checked && hasFillableValue(m)) selected.add(m.key);
            else selected.delete(m.key);
            draw();
          },
        })
      : null;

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
                  const keyVal = ov || ol;
                  if (e.target.checked) chosenSet.add(keyVal);
                  else { chosenSet.delete(ov); chosenSet.delete(ol); }
                  edits[m.key] = Array.from(chosenSet);
                  if (chosenSet.size > 0 && cb) cb.disabled = false;
                  if (chosenSet.size === 0 && cb) { selected.delete(m.key); cb.checked = false; cb.disabled = true; }
                  updateFooterCount();
                },
              }),
              ol);
          }));
      } else {
        const sel = h("select", {
          class: "input",
          "data-testid": `ext-field-value-${m.key}`,
          onchange: (e) => {
            edits[m.key] = e.target.value;
            if (cb) {
              cb.disabled = !e.target.value;
              if (e.target.value) { selected.add(m.key); cb.checked = true; }
              else { selected.delete(m.key); cb.checked = false; }
              updateFooterCount();
            }
          },
        },
        h("option", { value: "" }, "-- Choose option --"),
        ...opts.map((o) => {
          const ov = safeText(o.value || o.label);
          const ol = safeText(o.label || o.value);
          return h("option", { value: ov, selected: ov === safeText(cur) || ol === safeText(cur) }, ol);
        }));
        valueEl = sel;
      }
    }

    const catText = m.semantic_label && m.semantic_label !== "Unmatched"
      ? `${safeText(m.category)} · ${safeText(m.semantic_label)}`
      : safeText(m.category, "Unclassified");

    const badge = ["proposed", "prefilled"].includes(m.status)
      ? h("span", { class: `badge ${safeText(m.level, "low")}`, "data-testid": `ext-confidence-${m.key}` }, `${safeText(m.level, "low")} ${Math.round((m.confidence || 0) * 100)}%`)
      : h("span", { class: `badge ${m.status === "missing_data" ? "medium" : "low"}`, "data-testid": `ext-status-${m.key}` }, STATUS_LABEL[m.status] || safeText(m.status));

    const fillBadge = res
      ? h("span", { class: `badge ${res.ok ? "high" : "low"}`, "data-testid": `ext-fill-status-${m.key}` }, res.ok ? "filled & verified" : "fill failed")
      : null;

    const statusMsg = res
      ? (res.ok ? "Filled and verified on the page." : safeText(res.reason, "Could not fill field."))
      : safeText(m.explanation || m.reason);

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
      m.status === "question"
        ? answerPanel(safeText(m.original_label || m.label), m.key, async (text) => {
            const [r] = await fillKeys([{ key: m.key, value: text }]);
            fillResults[m.key] = r;
            toast(r && r.ok ? "Answer inserted. Review it before submitting." : safeText(r?.reason, "Could not insert"), r && r.ok ? "ok" : "err");
            draw();
          })
        : null,
      h("div", { class: "row", style: "margin-top:4px" },
        h("button", {
          class: "btn ghost",
          style: "height:22px;padding:0 6px;font-size:11px",
          "data-testid": `ext-show-${m.key}`,
          onclick: () => {
            const { frameId, key } = splitKey(m.key);
            run("highlight", [key], { frameIds: [frameId] }).catch((e) => toast(safeText(e.message), "err"));
          },
        }, "Show on page")));
  }

  function draw() {
    if (!alive()) return;
    const scanBtn = h("button", { class: "btn primary block", "data-testid": "ext-assist-scan", onclick: (e) => scan(e.currentTarget) },
      icon("scan"), state ? "Rescan Form" : "Scan Form");
    head.replaceChildren(
      h("p", { class: "overline" }, "Application assistant"),
      alertBox("info", "SmartApply only fills fields you approve. It never clicks Submit, Apply, or Next.", "ext-assist-notice"),
      h("div", { style: "margin-top:8px" }, scanBtn));
    if (!state) { list.replaceChildren(); footer.replaceChildren(); return; }
    const mapped = state.mapped || [];
    if (!mapped.length) {
      const noFields = h("div", { class: "empty", "data-testid": "ext-assist-empty" },
        h("div", { class: "h" }, "No form fields found"),
        h("p", { class: "sub" }, "Open the application form itself (some portals require clicking Apply first). If the form is inside an embedded frame, grant access in Settings."));
      setChildren(list,
        state.blockedOrigins?.length ? alertBox("warn", `Embedded frame access needed for: ${state.blockedOrigins.join(", ")}. Allow embedded forms in Settings.`, "ext-assist-blocked-frames") : null,
        noFields,
      );
      footer.replaceChildren();
      return;
    }

    const ready = mapped.filter((m) => m.status === "proposed");
    const fillable = mapped.filter((m) => ["proposed", "prefilled"].includes(m.status));
    const questions = mapped.filter((m) => m.status === "question");
    const needsInput = mapped.filter((m) => !fillable.includes(m) && !questions.includes(m));
    const s = state.summary || {};
    const filledCount = Object.values(fillResults).filter((r) => r && r.ok).length;
    const failedCount = Object.values(fillResults).filter((r) => r && !r.ok).length;

    setChildren(list,
      state.url !== tab.url ? alertBox("info", "The page URL changed since the last scan. Rescan to refresh fields.", "ext-assist-stale") : null,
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
          h("button", {
            class: "btn ghost",
            style: "height:22px;font-size:11px;padding:0 6px",
            "data-testid": "ext-assist-select-ready",
            onclick: () => { ready.filter(hasFillableValue).forEach((m) => selected.add(m.key)); draw(); },
          }, "Select All Ready"),
          h("button", {
            class: "btn ghost",
            style: "height:22px;font-size:11px;padding:0 6px",
            "data-testid": "ext-assist-select-high",
            onclick: () => { fillable.filter((m) => m.level === "high" && hasFillableValue(m)).forEach((m) => selected.add(m.key)); draw(); },
          }, "Select High"),
          h("button", {
            class: "btn ghost",
            style: "height:22px;font-size:11px;padding:0 6px",
            "data-testid": "ext-assist-clear",
            onclick: () => { selected.clear(); draw(); },
          }, "Clear Selection"))),
      fillable.length ? [h("p", { class: "overline", style: "margin-top:8px" }, `Mapped fields (${fillable.length})`), h("div", { "data-testid": "ext-assist-fillable" }, fillable.map(card))] : null,
      questions.length ? [h("p", { class: "overline", style: "margin-top:12px" }, `Questions (${questions.length})`), ...questions.map(card)] : null,
      needsInput.length ? [h("p", { class: "overline", style: "margin-top:12px" }, `Needs your input / protected (${needsInput.length})`), h("div", { "data-testid": "ext-assist-manual" }, needsInput.map(card))] : null,
    );

    const readyWithVal = ready.filter(hasFillableValue);
    setChildren(footer,
      h("div", { class: "row", style: "gap:6px" },
        h("button", {
          class: "btn primary grow",
          "data-testid": "ext-assist-fill",
          disabled: selected.size === 0,
          onclick: (e) => fillSelected(e.currentTarget),
        }, `Fill Selected (${selected.size})`),
        readyWithVal.length
          ? h("button", {
              class: "btn",
              "data-testid": "ext-assist-fill-ready",
              onclick: (e) => fillAllReady(e.currentTarget),
            }, `Fill All Ready (${readyWithVal.length})`)
          : null),
    );
  }

  const qIn = h("textarea", { class: "input", rows: "2", placeholder: "Any application question, e.g. Why do you want to work here?", "data-testid": "ext-question-input", maxlength: "1000" });
  const free = h("div", {});
  const freeBtn = h("button", {
    class: "btn",
    "data-testid": "ext-question-start",
    onclick: () => {
      if (qIn.value.trim().length < 5) return toast("Type a question first");
      free.replaceChildren(answerPanel(qIn.value.trim(), null, null));
      free.querySelector("button").click();
    },
  }, icon("spark"), "Write answer");

  if (state) state.mapped?.filter((m) => m.recommended && hasFillableValue(m)).forEach((m) => selected.add(m.key));
  root.append(
    head,
    changed,
    list,
    footer,
    h("hr", { class: "sep" }),
    h("div", { class: "section" }, h("p", { class: "overline" }, "Generate answer"), h("div", { class: "card stack" }, qIn, h("div", { class: "row" }, freeBtn), free)),
  );
  draw();
}
