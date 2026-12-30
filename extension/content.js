// SmartApply universal content script: Google Forms, ATS portals, Shadow DOM, ARIA controls, and verified autofill.
// Never clicks Submit, Apply, Next, or consequential navigation controls.
(() => {
  if (window.__smartapply) return;

  const SKIP_TYPES = new Set(["hidden", "submit", "button", "reset", "image", "password", "search", "range", "color"]);
  const UNSAFE_BTN_RE = /\b(submit|apply|next|continue|finish|send application|clear form)\b/i;
  const MAX_FIELDS = 250;
  let seq = 0;
  let observer = null;
  let observerTimer = null;
  let stopTimer = null;
  let lastUrl = location.href;
  let lastScanSignature = "";
  const highlighted = new Set();
  const registry = new Map();

  const clean = (s, n = 300) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);
  const norm = (s) => clean(s, 300).toLowerCase();
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  function detectPlatform() {
    const h = location.hostname.toLowerCase();
    const p = location.pathname.toLowerCase();
    if ((h.includes("docs.google.com") && p.includes("/forms")) || document.querySelector(".Qr7Oae[role='listitem'], .freebirdFormviewerComponentsQuestionBaseRoot, form[action*='formResponse']")) {
      return "google-forms";
    }
    if (h.includes("forms.office.com") || h.includes("forms.microsoft.com") || document.querySelector("[data-automation-id='questionItem']")) {
      return "microsoft-forms";
    }
    if (h.includes("linkedin.com") || document.querySelector(".jobs-easy-apply-modal")) return "linkedin";
    if (h.includes("internshala.com")) return "internshala";
    if (h.includes("unstop.com")) return "unstop";
    if (h.includes("naukri.com")) return "naukri";
    if (h.includes("indeed.com") || document.querySelector("[data-testid^='ia-']")) return "indeed";
    if (h.includes("myworkdayjobs.com") || document.querySelector("[data-automation-id^='formField-']")) return "workday";
    if (h.includes("greenhouse.io") || document.querySelector("#application_form")) return "greenhouse";
    if (h.includes("lever.co") || document.querySelector(".application-form")) return "lever";
    return "generic";
  }

  function isSmartApplyUi(el) {
    return !!(el && (el.id === "smartapply-panel-root" || el.dataset?.smartapplyPanel === "true" || el.closest?.("#smartapply-panel-root, [data-smartapply-panel='true']")));
  }

  function queryAllDeep(selector, root = document, out = [], seen = new WeakSet(), depth = 0) {
    if (!root || depth > 8 || out.length > 2000) return out;
    if (root.querySelectorAll) {
      for (const el of root.querySelectorAll(selector)) {
        if (isSmartApplyUi(el)) continue;
        if (!seen.has(el)) {
          seen.add(el);
          out.push(el);
        }
      }
      for (const host of root.querySelectorAll("*")) {
        if (isSmartApplyUi(host)) continue;
        if (host.shadowRoot) queryAllDeep(selector, host.shadowRoot, out, seen, depth + 1);
      }
    }
    return out;
  }

  function visible(el) {
    if (!el || !el.isConnected) return false;
    if (el.closest("[aria-hidden='true'], [hidden], template")) return false;
    const style = getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden") return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }

  function radioOrCheckVisible(el) {
    if (visible(el)) return true;
    const lab = (el.labels && el.labels[0]) || el.closest("label, [role='radio'], [role='checkbox']");
    return !!(lab && visible(lab));
  }

  function textOf(node) {
    return node ? clean(node.innerText || node.textContent || "") : "";
  }

  function cleanQuestionHeading(el) {
    if (!el) return "";
    const clone = el.cloneNode(true);
    clone.querySelectorAll("[aria-hidden='true'], .vnumgf, .M7eMe > span.vnumgf").forEach((n) => {
      if (/\*|required/i.test(n.textContent || "")) n.remove();
    });
    return clean(clone.innerText || clone.textContent || "").replace(/\s*\*$/, "").trim();
  }

  function labelFor(el) {
    if (el.labels && el.labels.length) return clean(Array.from(el.labels).map(textOf).join(" "));
    const by = el.getAttribute("aria-labelledby");
    if (by) {
      const root = el.getRootNode();
      const getById = (id) => (root && root.getElementById ? root.getElementById(id) : null) || document.getElementById(id);
      const t = by.split(/\s+/).map((id) => textOf(getById(id))).join(" ");
      if (t.trim()) return clean(t);
    }
    const wrap = el.closest("label");
    if (wrap) return textOf(wrap);
    const msItem = el.closest("[data-automation-id='questionItem']");
    if (msItem) {
      const qt = msItem.querySelector("[data-automation-id='questionTitle']");
      if (qt) return cleanQuestionHeading(qt);
    }
    const wdField = el.closest("[data-automation-id^='formField-']");
    if (wdField) {
      const wl = wdField.querySelector("label, [data-automation-id='formLabel']");
      if (wl) return cleanQuestionHeading(wl);
    }
    const container = el.closest(".fb-dash-form-element, .application-question, .form-group, .field, .input-group, [class*='form-field'], [class*='question']");
    if (container && !container.querySelectorAll("input:not([type=hidden]):not([type=radio]):not([type=checkbox]), select, textarea").length > 1) {
      const lbl = container.querySelector("label, legend, .label, .question-title, [role='heading']");
      if (lbl && !lbl.contains(el)) return cleanQuestionHeading(lbl);
    }
    return "";
  }

  function descriptionFor(el) {
    const descId = el.getAttribute("aria-describedby");
    if (descId) {
      const root = el.getRootNode();
      const getById = (id) => (root && root.getElementById ? root.getElementById(id) : null) || document.getElementById(id);
      const t = descId.split(/\s+/).map((id) => textOf(getById(id))).filter(Boolean).join(" ");
      if (t) return clean(t, 400);
    }
    const container = el.closest("[data-automation-id='questionItem'], [data-automation-id^='formField-'], .form-group, .field");
    if (container) {
      const sub = container.querySelector("[data-automation-id='questionSubtitle'], .help-block, .hint, .description, small");
      if (sub) return textOf(sub);
    }
    return "";
  }

  function sectionTitleFor(el) {
    const fs = el.closest("fieldset");
    if (fs) {
      const lg = fs.querySelector("legend");
      if (lg) return textOf(lg);
    }
    let node = el.closest("section, form, [role='form'], .section") || el.parentElement;
    if (node) {
      const h = node.querySelector("h2, h3, h4, .section-title");
      if (h && !h.contains(el)) return textOf(h);
    }
    return "";
  }

  function nearbyText(el) {
    const fs = el.closest("fieldset");
    if (fs) {
      const lg = fs.querySelector("legend");
      if (lg) return textOf(lg);
    }
    let node = el;
    for (let i = 0; i < 4 && node; i++) {
      let prev = node.previousElementSibling;
      while (prev) {
        const t = textOf(prev);
        if (t && t.length < 200 && !prev.querySelector("input,select,textarea,[role=radiogroup],[role=listbox]")) return t;
        prev = prev.previousElementSibling;
      }
      node = node.parentElement;
      if (node) {
        const own = Array.from(node.childNodes).filter((c) => c.nodeType === 3).map((c) => c.textContent).join(" ");
        if (clean(own)) return clean(own, 200);
      }
    }
    return "";
  }

  function dataHintFor(el) {
    const attrs = ["data-qa", "data-test", "data-testid", "data-field", "data-name", "data-automation-id"];
    return clean(attrs.map((a) => el.getAttribute(a)).filter(Boolean).join(" "), 200);
  }

  function nextKey(el, prefix = "f") {
    if (el && el.dataset && el.dataset.smartapplyKey) return el.dataset.smartapplyKey;
    const k = `${prefix}${++seq}`;
    if (el && el.dataset) el.dataset.smartapplyKey = k;
    return k;
  }

  function optionLabel(input) {
    return clean(labelFor(input) || input.getAttribute("aria-label") || input.dataset?.value || input.dataset?.answerValue || input.value, 200);
  }

  // ---------------- Google Forms Adapter ----------------
  function scanGoogleForms(claimed) {
    const fields = [];
    let currentSection = "";
    const candidates = document.querySelectorAll("[role='listitem'], .m7w29c, .N0gd6");
    for (const node of candidates) {
      if (fields.length >= MAX_FIELDS) break;
      if (node.matches(".m7w29c, .N0gd6") && !node.matches("[role='listitem']")) {
        const secT = textOf(node.querySelector("[role='heading'], .M7eMe, .F9yp7e"));
        if (secT) currentSection = secT;
        continue;
      }
      if (!visible(node)) continue;

      const headingEl = node.querySelector("[role='heading'], .M7eMe, .HoXoMd");
      if (!headingEl) continue;
      const rawHeading = textOf(headingEl);
      const title = cleanQuestionHeading(headingEl) || rawHeading;
      if (!title) continue;

      // Skip standalone section header listitems with no form control
      const rg = node.querySelector("[role='radiogroup']");
      const ariaRadios = Array.from(node.querySelectorAll("[role='radio']")).filter(visible);
      const ariaChecks = Array.from(node.querySelectorAll("[role='checkbox']")).filter(visible);
      const listbox = node.querySelector("[role='listbox']");
      const nativeChecks = Array.from(node.querySelectorAll("input[type='checkbox']")).filter(radioOrCheckVisible);
      const nativeRadios = Array.from(node.querySelectorAll("input[type='radio']")).filter(radioOrCheckVisible);
      const nativeSelect = node.querySelector("select");
      const textInput = Array.from(node.querySelectorAll("textarea, input:not([type='hidden']):not([type='button']):not([type='submit']):not([type='radio']):not([type='checkbox'])"))
        .find((inp) => visible(inp) && !inp.closest("[role='radio'], [role='checkbox'], .H2Gmcc"));
      const editable = !textInput ? node.querySelector("[contenteditable='true']") : null;

      if (!rg && !ariaRadios.length && !ariaChecks.length && !listbox && !nativeChecks.length && !nativeRadios.length && !nativeSelect && !textInput && !editable) {
        currentSection = title;
        continue;
      }

      const descEl = node.querySelector(".gubaDc, [id^='i.desc.']");
      const description = descEl && descEl !== headingEl ? textOf(descEl) : "";
      const required = Boolean(node.querySelector("[aria-required='true'], .vnumgf")) || /\*\s*$/.test(rawHeading);
      const key = nextKey(node, "gf");

      // Mark inner elements as claimed so generic scanner doesn't duplicate them
      node.querySelectorAll("input, select, textarea, [role='radiogroup'], [role='radio'], [role='checkbox'], [role='listbox'], [contenteditable='true']")
        .forEach((el) => claimed.add(el));

      if (ariaRadios.length || rg) {
        const items = ariaRadios.length ? ariaRadios : Array.from(rg.querySelectorAll("[role='radio']")).filter(visible);
        const options = items.map((r) => {
          const lab = clean(r.getAttribute("aria-label") || r.dataset.value || textOf(r));
          return { value: clean(r.dataset.value || lab), label: lab };
        }).filter((o) => o.label);
        const checked = items.find((r) => r.getAttribute("aria-checked") === "true");
        const cur = checked ? clean(checked.dataset.value || checked.getAttribute("aria-label") || textOf(checked)) : "";
        registry.set(key, { kind: "aria-radio", container: node, items });
        fields.push({
          key, tag: "div", type: "radio", label: title, name: "", id: "", placeholder: "", aria_label: title,
          nearby: "", description, section_title: currentSection, platform: "google-forms",
          options, required, readonly: false, disabled: false, current_value: cur, maxlength: null,
        });
        continue;
      }

      if (ariaChecks.length) {
        const options = ariaChecks.map((c) => {
          const lab = clean(c.getAttribute("aria-label") || c.dataset.answerValue || c.dataset.value || textOf(c));
          return { value: clean(c.dataset.answerValue || c.dataset.value || lab), label: lab };
        }).filter((o) => o.label);
        const cur = ariaChecks
          .filter((c) => c.getAttribute("aria-checked") === "true")
          .map((c) => clean(c.dataset.answerValue || c.dataset.value || c.getAttribute("aria-label") || textOf(c)))
          .join(",");
        registry.set(key, { kind: "aria-checkbox", container: node, items: ariaChecks });
        fields.push({
          key, tag: "div", type: "checkbox", label: title, name: "", id: "", placeholder: "", aria_label: title,
          nearby: "", description, section_title: currentSection, platform: "google-forms",
          options, required, readonly: false, disabled: false, current_value: cur, maxlength: null,
        });
        continue;
      }

      if (nativeChecks.length) {
        const options = nativeChecks.map((c) => ({ value: clean(c.value || optionLabel(c)), label: optionLabel(c) }));
        const cur = nativeChecks.filter((c) => c.checked).map((c) => clean(c.value || optionLabel(c))).join(",");
        registry.set(key, { kind: "native-group", container: node, items: nativeChecks, type: "checkbox" });
        fields.push({
          key, tag: "input", type: "checkbox", label: title, name: clean(nativeChecks[0].name), id: "", placeholder: "", aria_label: title,
          nearby: "", description, section_title: currentSection, platform: "google-forms",
          options: nativeChecks.length === 1 ? [] : options, required, readonly: false, disabled: nativeChecks.every((c) => c.disabled),
          current_value: cur, maxlength: null,
        });
        continue;
      }

      if (nativeRadios.length) {
        const options = nativeRadios.map((r) => ({ value: clean(r.value || optionLabel(r)), label: optionLabel(r) }));
        const checked = nativeRadios.find((r) => r.checked);
        registry.set(key, { kind: "native-group", container: node, items: nativeRadios, type: "radio" });
        fields.push({
          key, tag: "input", type: "radio", label: title, name: clean(nativeRadios[0].name), id: "", placeholder: "", aria_label: title,
          nearby: "", description, section_title: currentSection, platform: "google-forms",
          options, required, readonly: false, disabled: nativeRadios.every((r) => r.disabled),
          current_value: checked ? clean(checked.value) : "", maxlength: null,
        });
        continue;
      }

      if (listbox) {
        const rawOpts = Array.from(listbox.querySelectorAll("[role='option']"));
        const options = rawOpts
          .filter((o) => o.getAttribute("aria-disabled") !== "true" && (o.dataset.value || !/^(choose|select)/i.test(textOf(o))))
          .map((o) => ({ value: clean(o.dataset.value || textOf(o)), label: clean(textOf(o) || o.dataset.value) }))
          .filter((o) => o.label);
        const sel = rawOpts.find((o) => o.getAttribute("aria-selected") === "true" && (o.dataset.value || !/^(choose|select)/i.test(textOf(o))));
        const cur = sel ? clean(sel.dataset.value || textOf(sel)) : "";
        registry.set(key, { kind: "aria-listbox", container: node, el: listbox });
        fields.push({
          key, tag: "select", type: "listbox", label: title, name: "", id: "", placeholder: "", aria_label: title,
          nearby: "", description, section_title: currentSection, platform: "google-forms",
          options, required, readonly: false, disabled: listbox.getAttribute("aria-disabled") === "true",
          current_value: cur, maxlength: null,
        });
        continue;
      }

      if (nativeSelect) {
        const options = Array.from(nativeSelect.options).slice(0, 300).map((o) => ({ value: clean(o.value), label: clean(o.textContent) }));
        const cur = nativeSelect.selectedIndex > 0 || (nativeSelect.selectedIndex === 0 && nativeSelect.options[0]?.value) ? clean(nativeSelect.value) : "";
        registry.set(key, { kind: "native-single", container: node, el: nativeSelect });
        fields.push({
          key, tag: "select", type: "select", label: title, name: clean(nativeSelect.name), id: clean(nativeSelect.id),
          placeholder: "", aria_label: title, nearby: "", description, section_title: currentSection, platform: "google-forms",
          options, required, readonly: false, disabled: !!nativeSelect.disabled, current_value: cur, maxlength: null,
        });
        continue;
      }

      const targetEl = textInput || editable;
      if (targetEl) {
        const isCe = targetEl.isContentEditable && !["INPUT", "TEXTAREA"].includes(targetEl.tagName);
        const tag = isCe ? "contenteditable" : targetEl.tagName.toLowerCase();
        const type = isCe ? "contenteditable" : tag === "textarea" ? "textarea" : (targetEl.getAttribute("type") || "text").toLowerCase();
        registry.set(key, { kind: isCe ? "contenteditable" : "native-single", container: node, el: targetEl });
        fields.push({
          key, tag, type, label: title, name: clean(targetEl.getAttribute?.("name")), id: clean(targetEl.id),
          placeholder: clean(targetEl.getAttribute?.("placeholder")), aria_label: clean(targetEl.getAttribute?.("aria-label") || title),
          nearby: "", description, section_title: currentSection, platform: "google-forms",
          options: [], required, readonly: !!targetEl.readOnly, disabled: !!targetEl.disabled,
          current_value: clean(isCe ? textOf(targetEl) : targetEl.value, 500),
          maxlength: targetEl.maxLength > 0 ? targetEl.maxLength : null,
        });
      }
    }
    return fields;
  }

  // ---------------- Universal Descriptor & Collectors ----------------
  function describeNative(el, platform) {
    const tag = el.tagName.toLowerCase();
    const type = tag === "input" ? (el.getAttribute("type") || "text").toLowerCase() : tag === "select" ? "select" : "textarea";
    const key = nextKey(el);
    registry.set(key, { kind: "native-single", container: el, el });
    const d = {
      key, tag, type,
      label: labelFor(el),
      name: clean(el.getAttribute("name"), 200),
      id: clean(el.id, 200),
      placeholder: clean(el.getAttribute("placeholder")),
      aria_label: clean(el.getAttribute("aria-label")),
      nearby: "",
      description: descriptionFor(el),
      section_title: sectionTitleFor(el),
      autocomplete: clean(el.getAttribute("autocomplete"), 80),
      platform,
      options: [],
      required: el.required || el.getAttribute("aria-required") === "true",
      readonly: !!el.readOnly,
      disabled: !!el.disabled,
      multiple: !!el.multiple,
      current_value: "",
      maxlength: el.maxLength > 0 ? el.maxLength : null,
    };
    if (!d.label && !d.aria_label) d.nearby = clean(`${nearbyText(el)} ${dataHintFor(el)}`);
    if (tag === "select") {
      d.options = Array.from(el.options).slice(0, 300).map((o) => ({ value: clean(o.value), label: clean(o.textContent) }));
      d.current_value = el.multiple
        ? Array.from(el.selectedOptions).map((o) => clean(o.value)).filter(Boolean).join(",")
        : (el.selectedIndex > 0 || (el.selectedIndex === 0 && el.options[0]?.value) ? clean(el.value) : "");
    } else {
      d.current_value = clean(el.value, 500);
    }
    return d;
  }

  function describeNativeGroup(inputs, type, platform) {
    const first = inputs[0];
    const fs = first.closest("fieldset");
    const msItem = first.closest("[data-automation-id='questionItem']");
    const groupLabel = (msItem && cleanQuestionHeading(msItem.querySelector("[data-automation-id='questionTitle']")))
      || (fs && textOf(fs.querySelector("legend")))
      || clean(first.closest("[role='radiogroup'],[role='group']")?.getAttribute("aria-label"))
      || nearbyText(first);
    const key = nextKey(first);
    inputs.forEach((i) => (i.dataset.smartapplyGroup = key));
    registry.set(key, { kind: "native-group", container: fs || first.parentElement || first, items: inputs, type });
    const single = inputs.length === 1 && type === "checkbox";
    return {
      key, tag: "input", type,
      label: single ? optionLabel(first) : groupLabel,
      name: clean(first.name, 200),
      id: "", placeholder: "", aria_label: "",
      nearby: single ? groupLabel : "",
      description: descriptionFor(first),
      section_title: sectionTitleFor(first),
      platform,
      options: single ? [] : inputs.map((i) => ({ value: clean(i.value || optionLabel(i)), label: optionLabel(i) })),
      required: inputs.some((i) => i.required || i.getAttribute("aria-required") === "true"),
      readonly: false,
      disabled: inputs.every((i) => i.disabled),
      current_value: inputs.filter((i) => i.checked).map((i) => clean(i.value)).join(","),
      maxlength: null,
    };
  }

  function collect() {
    registry.clear();
    const platform = detectPlatform();
    const claimed = new WeakSet();
    const fields = [];

    if (platform === "google-forms") {
      fields.push(...scanGoogleForms(claimed));
    }

    const groups = new Map();
    const pending = [];
    const nativeEls = queryAllDeep("input, select, textarea");
    for (const el of nativeEls) {
      if (fields.length + pending.length >= MAX_FIELDS) break;
      if (claimed.has(el)) continue;
      const tag = el.tagName.toLowerCase();
      const type = tag === "input" ? (el.getAttribute("type") || "text").toLowerCase() : tag;
      if (SKIP_TYPES.has(type)) continue;
      if (type === "radio" || type === "checkbox") {
        if (!radioOrCheckVisible(el)) continue;
        claimed.add(el);
        const formIdx = el.form ? Array.from(document.forms).indexOf(el.form) : -1;
        const g = `${type}:${el.name || nextKey(el)}:${formIdx}`;
        if (!groups.has(g)) {
          groups.set(g, []);
          pending.push({ group: g, type });
        }
        groups.get(g).push(el);
        continue;
      }
      if (!visible(el)) continue;
      claimed.add(el);
      pending.push({ el });
    }
    for (const o of pending) {
      fields.push(o.el ? describeNative(o.el, platform) : describeNativeGroup(groups.get(o.group), o.type, platform));
    }

    // Custom ARIA controls & contenteditable outside native inputs
    const customEls = queryAllDeep("[role='radiogroup'], [role='listbox'], [role='combobox'], [contenteditable='true'], [contenteditable=''], [role='group']");
    for (const el of customEls) {
      if (fields.length >= MAX_FIELDS) break;
      if (claimed.has(el) || !visible(el)) continue;
      if (el.querySelector("input, select, textarea")) {
        // If wrapping native input already claimed, skip except combobox input
        const innerNative = el.querySelector("input, select, textarea");
        if (innerNative && claimed.has(innerNative)) continue;
      }
      const role = (el.getAttribute("role") || "").toLowerCase();
      if (role === "radiogroup") {
        const items = Array.from(el.querySelectorAll("[role='radio']")).filter(visible);
        if (!items.length) continue;
        const key = nextKey(el, "ar");
        items.forEach((i) => claimed.add(i));
        claimed.add(el);
        const options = items.map((r) => ({ value: clean(r.dataset.value || r.getAttribute("aria-label") || textOf(r)), label: clean(r.getAttribute("aria-label") || textOf(r)) }));
        const checked = items.find((r) => r.getAttribute("aria-checked") === "true");
        registry.set(key, { kind: "aria-radio", container: el, items });
        fields.push({
          key, tag: "div", type: "radio",
          label: clean(el.getAttribute("aria-label") || labelFor(el) || nearbyText(el)),
          name: "", id: clean(el.id), placeholder: "", aria_label: clean(el.getAttribute("aria-label")),
          nearby: nearbyText(el), description: descriptionFor(el), section_title: sectionTitleFor(el), platform,
          options, required: el.getAttribute("aria-required") === "true", readonly: false, disabled: false,
          current_value: checked ? clean(checked.dataset.value || checked.getAttribute("aria-label") || textOf(checked)) : "", maxlength: null,
        });
      } else if (role === "group") {
        const items = Array.from(el.querySelectorAll("[role='checkbox']")).filter(visible);
        if (!items.length) continue;
        const key = nextKey(el, "ac");
        items.forEach((i) => claimed.add(i));
        claimed.add(el);
        const options = items.map((c) => ({ value: clean(c.dataset.value || c.getAttribute("aria-label") || textOf(c)), label: clean(c.getAttribute("aria-label") || textOf(c)) }));
        const cur = items.filter((c) => c.getAttribute("aria-checked") === "true").map((c) => clean(c.dataset.value || c.getAttribute("aria-label") || textOf(c))).join(",");
        registry.set(key, { kind: "aria-checkbox", container: el, items });
        fields.push({
          key, tag: "div", type: "checkbox",
          label: clean(el.getAttribute("aria-label") || labelFor(el) || nearbyText(el)),
          name: "", id: clean(el.id), placeholder: "", aria_label: clean(el.getAttribute("aria-label")),
          nearby: nearbyText(el), description: descriptionFor(el), section_title: sectionTitleFor(el), platform,
          options, required: el.getAttribute("aria-required") === "true", readonly: false, disabled: false,
          current_value: cur, maxlength: null,
        });
      } else if (role === "listbox" || role === "combobox") {
        const ctrlId = el.getAttribute("aria-controls") || el.getAttribute("aria-owns");
        const optContainer = (ctrlId && document.getElementById(ctrlId)) || el;
        const rawOpts = Array.from(optContainer.querySelectorAll("[role='option']"));
        const options = rawOpts
          .filter((o) => o.getAttribute("aria-disabled") !== "true")
          .map((o) => ({ value: clean(o.dataset?.value || textOf(o)), label: clean(textOf(o)) }))
          .filter((o) => o.label && !/^(choose|select)/i.test(o.label));
        const key = nextKey(el, "lb");
        claimed.add(el);
        const sel = rawOpts.find((o) => o.getAttribute("aria-selected") === "true");
        registry.set(key, { kind: "aria-listbox", container: el, el, optContainer });
        fields.push({
          key, tag: "select", type: "listbox",
          label: clean(el.getAttribute("aria-label") || labelFor(el) || nearbyText(el)),
          name: "", id: clean(el.id), placeholder: clean(el.getAttribute("placeholder")),
          aria_label: clean(el.getAttribute("aria-label")),
          nearby: nearbyText(el), description: descriptionFor(el), section_title: sectionTitleFor(el), platform,
          options, required: el.getAttribute("aria-required") === "true", readonly: false,
          disabled: el.getAttribute("aria-disabled") === "true",
          current_value: sel ? clean(sel.dataset?.value || textOf(sel)) : "", maxlength: null,
        });
      } else if (el.isContentEditable && !["INPUT", "TEXTAREA"].includes(el.tagName)) {
        const key = nextKey(el, "ce");
        claimed.add(el);
        registry.set(key, { kind: "contenteditable", container: el, el });
        fields.push({
          key, tag: "contenteditable", type: "contenteditable",
          label: clean(el.getAttribute("aria-label") || labelFor(el) || nearbyText(el)),
          name: "", id: clean(el.id), placeholder: clean(el.getAttribute("data-placeholder") || el.getAttribute("placeholder")),
          aria_label: clean(el.getAttribute("aria-label")),
          nearby: nearbyText(el), description: descriptionFor(el), section_title: sectionTitleFor(el), platform,
          options: [], required: el.getAttribute("aria-required") === "true", readonly: false, disabled: false,
          current_value: clean(textOf(el), 500), maxlength: null,
        });
      }
    }

    lastScanSignature = `${fields.length}:${fields.map((f) => f.label).join("|")}`;
    return fields;
  }

  // ---------------- Reliable Verified Autofill ----------------
  function isUnsafeControl(el) {
    if (!el) return true;
    if (el.tagName === "INPUT" && ["submit", "reset", "button"].includes((el.type || "").toLowerCase())) return true;
    if (el.tagName === "BUTTON" && el.type === "submit") return true;
    const txt = norm(el.getAttribute?.("aria-label") || el.innerText || el.value || "");
    if (el.tagName === "BUTTON" && UNSAFE_BTN_RE.test(txt)) return true;
    return false;
  }

  function findEntry(key) {
    if (registry.has(key)) {
      const entry = registry.get(key);
      if (entry.el?.isConnected || entry.container?.isConnected || entry.items?.[0]?.isConnected) {
        return entry;
      }
    }
    const el = document.querySelector(`[data-smartapply-key="${CSS.escape(key)}"]`);
    if (!el) return null;
    const group = el.dataset.smartapplyGroup ? Array.from(document.querySelectorAll(`[data-smartapply-group="${CSS.escape(key)}"]`)) : [];
    if (group.length) return { kind: "native-group", container: el.parentElement || el, items: group, type: (el.type || "").toLowerCase() };
    return { kind: el.isContentEditable && !["INPUT", "TEXTAREA"].includes(el.tagName) ? "contenteditable" : "native-single", container: el, el };
  }

  function setNativeValue(el, value) {
    const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : el.tagName === "SELECT" ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, "value").set;
    el.focus({ preventScroll: true });
    setter.call(el, value);
    try {
      el.dispatchEvent(new InputEvent("input", { bubbles: true, data: value, inputType: "insertText" }));
    } catch {
      el.dispatchEvent(new Event("input", { bubbles: true }));
    }
    el.dispatchEvent(new Event("change", { bubbles: true }));
    el.dispatchEvent(new Event("blur", { bubbles: true }));
  }

  function clickCheckable(input, want) {
    if (isUnsafeControl(input)) return;
    if (input.checked === want) return;
    input.click();
    if (input.checked !== want) {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "checked").set;
      setter.call(input, want);
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    }
  }

  async function fillOne({ key, value }) {
    const entry = findEntry(key);
    if (!entry) return { key, ok: false, reason: "Field no longer exists on the page. Rescan." };

    try {
      if (entry.kind === "aria-radio") {
        const want = norm(value);
        const match = entry.items.find((r) => norm(r.dataset.value) === want || norm(r.getAttribute("aria-label")) === want || norm(textOf(r)) === want);
        if (!match || isUnsafeControl(match)) return { key, ok: false, reason: "Matching option not found on the page." };
        if (match.getAttribute("aria-checked") !== "true") match.click();
        await wait(30);
        const ok = match.getAttribute("aria-checked") === "true";
        mark(match, ok);
        return { key, ok, reason: ok ? "" : "The site did not accept this selection." };
      }

      if (entry.kind === "aria-checkbox") {
        const wants = (Array.isArray(value) ? value : String(value).split(",")).map(norm).filter(Boolean);
        const matches = entry.items.filter((c) => {
          const cand = [c.dataset.answerValue, c.dataset.value, c.getAttribute("aria-label"), textOf(c)].map(norm);
          return cand.some((x) => x && wants.includes(x));
        });
        if (!matches.length) return { key, ok: false, reason: "No matching checkbox option found on the page." };
        for (const m of matches) {
          if (isUnsafeControl(m)) continue;
          if (m.getAttribute("aria-checked") !== "true") m.click();
        }
        await wait(40);
        const ok = matches.every((m) => m.getAttribute("aria-checked") === "true");
        mark(matches[0], ok);
        return { key, ok, reason: ok ? "" : "The site blocked this checkbox selection." };
      }

      if (entry.kind === "aria-listbox") {
        const lb = entry.el;
        const want = norm(value);
        const findOpt = () => {
          const roots = [entry.optContainer, lb, document.querySelector(".OA0qNb"), document];
          for (const root of roots) {
            if (!root) continue;
            const opts = Array.from(root.querySelectorAll("[role='option']"));
            const found = opts.find((o) => norm(o.dataset?.value) === want || norm(textOf(o)) === want);
            if (found) return found;
          }
          return null;
        };
        let opt = findOpt();
        if (!opt || !visible(opt)) {
          lb.click();
          await wait(90);
          opt = findOpt();
        }
        if (!opt || isUnsafeControl(opt)) return { key, ok: false, reason: "Option not available in dropdown." };
        opt.click();
        await wait(60);
        const ok = opt.getAttribute("aria-selected") === "true" || norm(textOf(lb)).includes(want);
        mark(lb, ok);
        return { key, ok, reason: ok ? "" : "Could not verify dropdown selection." };
      }

      if (entry.kind === "native-group") {
        const group = entry.items;
        const type = entry.type;
        if (group.every((i) => i.disabled)) return { key, ok: false, reason: "Field is disabled." };
        const wants = (Array.isArray(value) ? value : String(value).split(",")).map(norm).filter(Boolean);
        const matches = group.filter((i) => wants.includes(norm(i.value)) || wants.includes(norm(optionLabel(i))));
        if (!matches.length) return { key, ok: false, reason: "No matching option found on the page." };
        if (type === "radio") clickCheckable(matches[0], true);
        else matches.forEach((m) => clickCheckable(m, true));
        const ok = matches.every((m) => m.checked);
        mark(matches[0], ok);
        return { key, ok, reason: ok ? "" : "The site blocked this selection." };
      }

      const el = entry.el;
      if (!el || !el.isConnected) return { key, ok: false, reason: "Field no longer exists on the page." };
      if (isUnsafeControl(el)) return { key, ok: false, reason: "Blocked unsafe control." };
      if (el.disabled || el.readOnly) return { key, ok: false, reason: "Field is read-only or disabled." };

      if (entry.kind === "contenteditable") {
        const str = String(value ?? "");
        el.focus({ preventScroll: true });
        el.textContent = str;
        try {
          el.dispatchEvent(new InputEvent("input", { bubbles: true, data: str, inputType: "insertText" }));
        } catch {
          el.dispatchEvent(new Event("input", { bubbles: true }));
        }
        el.dispatchEvent(new Event("change", { bubbles: true }));
        el.dispatchEvent(new Event("blur", { bubbles: true }));
        const ok = clean(textOf(el)) === clean(str);
        mark(el, ok);
        return { key, ok, reason: ok ? "" : "Could not verify contenteditable value." };
      }

      const type = (el.getAttribute("type") || "").toLowerCase();
      if (el.tagName === "SELECT") {
        if (el.multiple && Array.isArray(value)) {
          const wants = value.map(norm);
          let any = false;
          for (const o of el.options) {
            const pick = wants.includes(norm(o.value)) || wants.includes(norm(o.textContent));
            o.selected = pick;
            if (pick) any = true;
          }
          el.dispatchEvent(new Event("change", { bubbles: true }));
          mark(el, any);
          return { key, ok: any, reason: any ? "" : "No matching multi-select option." };
        }
        const v = norm(value);
        const opt = Array.from(el.options).find((o) => norm(o.value) === v) || Array.from(el.options).find((o) => norm(o.textContent) === v);
        if (!opt) return { key, ok: false, reason: "Option not available in this dropdown." };
        setNativeValue(el, opt.value);
        const ok = el.value === opt.value;
        mark(el, ok);
        return { key, ok, reason: ok ? "" : "The site reset this dropdown." };
      }

      if (type === "checkbox") {
        clickCheckable(el, true);
        mark(el, el.checked);
        return { key, ok: el.checked, reason: el.checked ? "" : "The site blocked this checkbox." };
      }

      const str = String(value ?? "");
      setNativeValue(el, str);
      const ok = el.value === str || (el.maxLength > 0 && el.value === str.slice(0, el.maxLength));
      mark(el, ok);
      return { key, ok, reason: ok ? "" : "The site rejected or reformatted this value. Check it manually." };
    } catch (e) {
      return { key, ok: false, reason: "Could not modify this field." };
    }
  }

  function mark(el, ok) {
    if (!el || !el.style) return;
    el.style.setProperty("outline", ok ? "2px solid rgba(16,185,129,.75)" : "2px solid rgba(239,68,68,.75)", "important");
    el.style.setProperty("outline-offset", "2px", "important");
    highlighted.add(el);
  }

  function highlight(keys) {
    clearHighlights();
    let first = null;
    for (const k of keys || []) {
      const entry = findEntry(k);
      const target = entry?.el || entry?.items?.[0] || entry?.container;
      if (target) {
        target.style.setProperty("outline", "2px dashed rgba(245,158,11,.85)", "important");
        target.style.setProperty("outline-offset", "2px", "important");
        highlighted.add(target);
        if (!first) first = target;
      }
    }
    if (first) first.scrollIntoView({ block: "center", behavior: "smooth" });
    return true;
  }

  function clearHighlights() {
    highlighted.forEach((el) => {
      if (el && el.style) {
        el.style.removeProperty("outline");
        el.style.removeProperty("outline-offset");
      }
    });
    highlighted.clear();
    return true;
  }

  const JOB_SELECTORS = [
    ".jobs-description__content", ".jobs-box__html-content", "#job-details",
    "[data-automation-id='jobPostingDescription']",
    "#content .job__description", ".job__description", "#app_body .content", ".job-post-content",
    ".posting-page .section-wrapper", ".posting .content", "[data-qa='job-description']",
    "[class*='jobDescription']", "[class*='job-description']", "[id*='job-description']", "[itemprop='description']",
  ];
  const JOB_WORDS = /(responsibilit|requirement|qualification|experience|skills|you will|we are looking|about the role|what you'll do)/gi;

  function extractJob() {
    let text = "";
    for (const sel of JOB_SELECTORS) {
      const n = document.querySelector(sel);
      if (n && textOf(n).length > 200) {
        text = (n.innerText || "").trim();
        break;
      }
    }
    if (!text) {
      let best = null;
      let bestScore = 0;
      for (const n of document.querySelectorAll("main, article, section, div")) {
        if (isSmartApplyUi(n)) continue;
        const t = n.innerText || "";
        if (t.length < 300 || t.length > 40000) continue;
        const hits = (t.match(JOB_WORDS) || []).length;
        const score = hits * 1000 - t.length / 50;
        if (hits >= 2 && score > bestScore) {
          best = n;
          bestScore = score;
        }
      }
      text = best ? best.innerText.trim() : "";
    }
    const meta = (p) => document.querySelector(`meta[property='${p}'], meta[name='${p}']`)?.content || "";
    const h1 = textOf(document.querySelector("h1"));
    const company = clean(
      meta("og:site_name") || textOf(document.querySelector(".job-details-jobs-unified-top-card__company-name, .topcard__org-name-link, [data-automation-id='company'], .company-name")),
      200,
    );
    return { text: text.slice(0, 45000), title: clean(h1 || meta("og:title") || document.title, 200), company, url: location.href };
  }

  function hasFormRelevantMutation(mutations) {
    for (const m of mutations) {
      if (isSmartApplyUi(m.target)) continue;
      for (const list of [m.addedNodes, m.removedNodes]) {
        for (const n of list) {
          if (n.nodeType !== 1 || isSmartApplyUi(n)) continue;
          if (n.matches?.("input, select, textarea, [role='listitem'], [role='radiogroup'], [role='listbox'], [role='checkbox'], [contenteditable]")) return true;
          if (n.querySelector?.("input, select, textarea, [role='listitem'], [role='radiogroup'], [role='listbox'], [role='checkbox'], [contenteditable]")) return true;
        }
      }
    }
    return false;
  }

  function watch() {
    if (observer) return;
    observer = new MutationObserver((mutations) => {
      if (!hasFormRelevantMutation(mutations) && location.href === lastUrl) return;
      clearTimeout(observerTimer);
      observerTimer = setTimeout(() => {
        const prevSig = lastScanSignature;
        const fields = collect();
        const navigated = location.href !== lastUrl;
        lastUrl = location.href;
        if (!navigated && lastScanSignature === prevSig) return;
        chrome.runtime.sendMessage({ type: "SA_FIELDS_CHANGED", count: fields.length, navigated }).catch(() => {});
      }, 650);
    });
    observer.observe(document.body || document.documentElement, { childList: true, subtree: true });
    clearTimeout(stopTimer);
    stopTimer = setTimeout(unwatch, 5 * 60 * 1000);
  }

  function unwatch() {
    if (observer) observer.disconnect();
    observer = null;
    clearTimeout(observerTimer);
    clearTimeout(stopTimer);
  }

  window.__smartapply = {
    scan: () => {
      const fields = collect();
      if (fields.length) watch();
      return { fields, url: location.href, title: document.title, platform: detectPlatform(), top: window === window.top };
    },
    fill: async (items) => {
      if (!Array.isArray(items)) return [];
      const out = [];
      for (const item of items.slice(0, MAX_FIELDS)) {
        out.push(await fillOne(item));
      }
      return out;
    },
    highlight,
    clearHighlights,
    extractJob,
    unwatch,
  };
})();
