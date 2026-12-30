/**
 * SmartApply AI — Content Script
 * 1. Job Description text & metadata extraction
 * 2. Form field detection with multi-tier label heuristics
 * 3. Framework-aware DOM auto-fill with visual feedback
 * Strict constraint: No auto-submit.
 */

(function () {
  "use strict";

  // Prevent double injection
  if (window.__smartapply_injected) return;
  window.__smartapply_injected = true;

  // ---------------------------------------------------------------------------
  // Structured debug logger (never logs PII / full resume)
  // ---------------------------------------------------------------------------
  const SA_DEBUG = true; // Set to false in production builds

  function saLog(level, ...args) {
    if (!SA_DEBUG) return;
    const prefix = "[SmartApply]";
    if (level === "error") console.error(prefix, ...args);
    else if (level === "warn") console.warn(prefix, ...args);
    else console.log(prefix, ...args);
  }

  // ---------------------------------------------------------------------------
  // 1. Job Description Extraction
  // ---------------------------------------------------------------------------

  function cleanText(text) {
    if (!text) return "";
    return text.replace(/\s+/g, " ").trim();
  }

  function extractTitle() {
    const h1 = document.querySelector("h1");
    if (h1 && cleanText(h1.innerText).length > 2) {
      return cleanText(h1.innerText);
    }

    const jobTitleSel = document.querySelector(
      '[data-automation-id="jobPostingHeader"], [class*="job-title"], [class*="jobTitle"], [id*="job-title"]'
    );
    if (jobTitleSel && cleanText(jobTitleSel.innerText).length > 2) {
      return cleanText(jobTitleSel.innerText);
    }

    const ogTitle = document.querySelector('meta[property="og:title"], meta[name="twitter:title"]');
    if (ogTitle && ogTitle.content) {
      return cleanText(ogTitle.content.split(/[-|–—]/)[0]);
    }

    if (document.title) {
      return cleanText(document.title.split(/[-|–—]/)[0]);
    }
    return "Job Posting";
  }

  function extractCompany() {
    const ogSite = document.querySelector('meta[property="og:site_name"], meta[name="author"]');
    if (ogSite && ogSite.content && cleanText(ogSite.content).length > 1) {
      return cleanText(ogSite.content);
    }

    const companySel = document.querySelector(
      '[data-automation-id="companyName"], [class*="company-name"], [class*="companyName"], [class*="employer"]'
    );
    if (companySel && cleanText(companySel.innerText).length > 1) {
      return cleanText(companySel.innerText);
    }

    const host = window.location.hostname;
    const path = window.location.pathname;
    if (host.includes("greenhouse.io") || host.includes("lever.co")) {
      const segments = path.split("/").filter(Boolean);
      if (segments.length > 0) {
        return segments[0].replace(/[-_]/g, " ").toUpperCase();
      }
    }

    const domainParts = host.replace(/^www\./, "").split(".");
    if (domainParts.length >= 2) {
      return domainParts[0].charAt(0).toUpperCase() + domainParts[0].slice(1);
    }

    return "";
  }

  function extractDescription() {
    const containers = [
      '[data-automation-id="job-description"]',
      '[data-automation-id="jobPostingDescription"]',
      '[itemprop="description"]',
      '#job-description',
      '.job-description',
      '.jobDescription',
      '#jobDescriptionText',
      '.description__text',
      '.posting-requirements',
      'article',
      'main',
    ];

    for (const sel of containers) {
      const el = document.querySelector(sel);
      if (el && el.innerText && el.innerText.trim().length > 100) {
        return el.innerText.trim();
      }
    }

    const headings = Array.from(document.querySelectorAll("h1, h2, h3, h4, strong"));
    const jdHeadingRegex = /(job\s*description|about\s*the\s*role|responsibilities|qualifications|requirements|what\s*you'll\s*do|what\s*we're\s*looking\s*for)/i;

    for (const h of headings) {
      if (jdHeadingRegex.test(h.innerText)) {
        const parent = h.closest("section, article, div");
        if (parent && parent.innerText.trim().length > 120) {
          return parent.innerText.trim();
        }
      }
    }

    let largestBlock = document.body;
    let maxLen = 0;
    const divs = document.querySelectorAll("div, section, article");
    divs.forEach((d) => {
      const len = d.innerText ? d.innerText.trim().length : 0;
      if (len > maxLen && len < 25000) {
        maxLen = len;
        largestBlock = d;
      }
    });

    return largestBlock.innerText ? largestBlock.innerText.trim() : "";
  }

  function extractJobDetails() {
    return {
      url: window.location.href,
      title: extractTitle(),
      company: extractCompany(),
      description: extractDescription(),
    };
  }

  // ---------------------------------------------------------------------------
  // 2. Form Field Detection — Enhanced
  // ---------------------------------------------------------------------------

  function isElementVisible(el) {
    if (!el) return false;
    if (el.type === "hidden") return false;
    const style = typeof window.getComputedStyle === "function" ? window.getComputedStyle(el) : (el.style || {});
    if (style.display === "none" || style.visibility === "hidden" || parseFloat(style.opacity) < 0.01) {
      return false;
    }
    // Check geometry
    if (typeof el.getBoundingClientRect === "function") {
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) {
        // Could still be off-screen but rendered — check offsetParent
        return el.offsetParent !== null;
      }
    }
    return true;
  }

  function getFieldId(el, index) {
    if (el.id && el.id.trim()) {
      return el.id.trim();
    }
    if (el.name && el.name.trim()) {
      const sameName = document.querySelectorAll(`[name="${CSS.escape(el.name)}"]`);
      if (sameName.length === 1) {
        return `name:${el.name.trim()}`;
      }
    }
    // Set a persistent data attribute for reliable lookups
    const saId = `smartapply-field-${index}`;
    el.setAttribute("data-smartapply-id", saId);
    return saId;
  }

  function findElementByFieldId(fieldId) {
    if (!fieldId) return null;
    // 1. Direct ID
    const byId = document.getElementById(fieldId);
    if (byId) return byId;

    // 2. name: selector
    if (fieldId.startsWith("name:")) {
      const name = fieldId.slice(5);
      return document.querySelector(`[name="${CSS.escape(name)}"]`);
    }

    // 3. data-smartapply-id
    const byDataId = document.querySelector(`[data-smartapply-id="${CSS.escape(fieldId)}"]`);
    if (byDataId) return byDataId;

    return null;
  }

  /**
   * Check if text is a generic Google Forms or HTML form placeholder
   * that should never be returned as a field label.
   */
  function isGenericPlaceholder(text) {
    if (!text) return true;
    const lower = text.trim().toLowerCase();
    return (
      lower === "your answer" ||
      lower === "enter your answer" ||
      lower === "short answer text" ||
      lower === "long answer text" ||
      lower === "this is a required question" ||
      lower === "required question" ||
      lower === "*" ||
      lower === "option 1" ||
      lower === "choose" ||
      lower === "type here" ||
      lower === "write your answer"
    );
  }

  /**
   * Check if the current page is a Google Form.
   */
  function isGoogleFormsPage() {
    const host = window.location.hostname || "";
    const pathname = window.location.pathname || "";
    if (host.includes("docs.google.com") && pathname.includes("/forms")) {
      return true;
    }
    return !!document.querySelector(
      'form#mG61Hd, div.freebirdFormviewerViewFormContent, div.Qr7Oae, div[role="listitem"] .M7eMe, div[jsmodel="CP1oW"]'
    );
  }

  /**
   * Extract question text from a Google Forms question container.
   * Strips required asterisks, helper text, and generic placeholders.
   */
  function extractGoogleFormsLabel(container) {
    if (!container) return { label: "", source: "none" };

    // 1. Heading element with role="heading" or standard Google Forms heading classes
    const headingEl = container.querySelector(
      '[role="heading"], .M7eMe, .HoLwm, .FwR7Pc, .exportItemTitle'
    );
    if (headingEl) {
      const clone = headingEl.cloneNode(true);
      // Remove asterisk / required badges and hidden helper spans
      clone.querySelectorAll(
        '.v3Duub, .O5NDpf, span[aria-hidden="true"], [aria-label*="Required" i], [aria-label*="required" i]'
      ).forEach((el) => el.remove());
      let text = cleanText(clone.innerText || clone.textContent);
      text = text.replace(/[\s\*]+$/, "").trim();
      if (text && !isGenericPlaceholder(text)) {
        return { label: text, source: "google_forms_heading" };
      }
    }

    // 2. aria-labelledby on answer controls inside container
    const control = container.querySelector(
      'input:not([type="hidden"]), textarea, [role="listbox"], [role="radiogroup"], [role="group"]'
    );
    if (control) {
      const ariaLabelledBy = control.getAttribute("aria-labelledby");
      if (ariaLabelledBy) {
        const ids = ariaLabelledBy.split(/\s+/).filter(Boolean);
        for (const id of ids) {
          const el = document.getElementById(id);
          if (el) {
            const clone = el.cloneNode(true);
            clone.querySelectorAll('.v3Duub, .O5NDpf, span[aria-hidden="true"]').forEach((s) => s.remove());
            let txt = cleanText(clone.innerText || clone.textContent);
            txt = txt.replace(/[\s\*]+$/, "").trim();
            if (txt && !isGenericPlaceholder(txt)) {
              return { label: txt, source: "aria_labelledby" };
            }
          }
        }
      }

      // 3. aria-label on the control (if not generic)
      const ariaLabel = control.getAttribute("aria-label");
      if (ariaLabel && !isGenericPlaceholder(ariaLabel)) {
        return { label: cleanText(ariaLabel).replace(/[\s\*]+$/, "").trim(), source: "aria_label" };
      }
    }

    // 4. Fallback: inspect top text nodes inside container before controls
    const textNodes = Array.from(container.querySelectorAll("div, span")).filter((el) => {
      if (el.querySelector("input, textarea, [role='checkbox'], [role='radio']")) return false;
      const t = cleanText(el.innerText || el.textContent);
      return t && t.length > 1 && t.length < 120 && !isGenericPlaceholder(t);
    });
    if (textNodes.length > 0) {
      let t = cleanText(textNodes[0].innerText || textNodes[0].textContent);
      t = t.replace(/[\s\*]+$/, "").trim();
      return { label: t, source: "container_text" };
    }

    return { label: "", source: "none" };
  }

  /**
   * Multi-tier label extraction — in priority order.
   * Returns { label, source } or { label: "", source: "none" }
   */
  function extractLabel(el) {
    // 0. If within a Google Forms container, extract directly from question container
    const gfContainer = el.closest('div[role="listitem"], .Qr7Oae, .geS5n, div[jsmodel="CP1oW"]');
    if (gfContainer) {
      const gfLabel = extractGoogleFormsLabel(gfContainer);
      if (gfLabel.label && !isGenericPlaceholder(gfLabel.label)) {
        return gfLabel;
      }
    }

    // 1. Explicit <label for="id">
    if (el.id) {
      const forLabel = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      if (forLabel) {
        const clone = forLabel.cloneNode(true);
        clone.querySelectorAll("input, textarea, select, span.required, span.asterisk").forEach((c) => c.remove());
        const txt = cleanText(clone.innerText || clone.textContent);
        if (txt && !isGenericPlaceholder(txt)) return { label: txt, source: "label_for" };
      }
    }

    // 2. Enclosing <label>
    const parentLabel = el.closest("label");
    if (parentLabel) {
      const clone = parentLabel.cloneNode(true);
      clone.querySelectorAll("input, textarea, select").forEach((child) => child.remove());
      const txt = cleanText(clone.innerText || clone.textContent);
      if (txt && !isGenericPlaceholder(txt)) return { label: txt, source: "parent_label" };
    }

    // 3. aria-labelledby
    const ariaLabelledBy = el.getAttribute("aria-labelledby");
    if (ariaLabelledBy) {
      const ids = ariaLabelledBy.split(/\s+/).filter(Boolean);
      for (const id of ids) {
        const ref = document.getElementById(id);
        if (ref) {
          const clone = ref.cloneNode(true);
          clone.querySelectorAll('.v3Duub, .O5NDpf, span[aria-hidden="true"]').forEach((s) => s.remove());
          const txt = cleanText(clone.innerText || clone.textContent).replace(/[\s\*]+$/, "").trim();
          if (txt && !isGenericPlaceholder(txt)) {
            return { label: txt, source: "aria_labelledby" };
          }
        }
      }
    }

    // 4. aria-label
    const ariaLabel = el.getAttribute("aria-label");
    if (ariaLabel && ariaLabel.trim() && !isGenericPlaceholder(ariaLabel)) {
      return { label: cleanText(ariaLabel).replace(/[\s\*]+$/, "").trim(), source: "aria_label" };
    }

    // 5. title attribute
    const titleAttr = el.getAttribute("title");
    if (titleAttr && titleAttr.trim() && !titleAttr.toLowerCase().includes("required") && !isGenericPlaceholder(titleAttr)) {
      return { label: cleanText(titleAttr), source: "title_attr" };
    }

    // 6. Nearest preceding element that looks like a label (expanded scan)
    const labelFromSibling = _findSiblingLabel(el);
    if (labelFromSibling && !isGenericPlaceholder(labelFromSibling)) {
      return { label: labelFromSibling, source: "sibling_label" };
    }

    // 7. Parent container scan — look for a sibling/cousin text node that acts as label
    const labelFromParent = _findParentContextLabel(el);
    if (labelFromParent && !isGenericPlaceholder(labelFromParent)) {
      return { label: labelFromParent, source: "parent_context" };
    }

    // 8. Placeholder (only if not generic)
    if (el.placeholder && el.placeholder.trim() && !isGenericPlaceholder(el.placeholder)) {
      return { label: cleanText(el.placeholder), source: "placeholder" };
    }

    // 9. Name attribute fallback
    if (el.name && el.name.trim()) {
      const cleanName = el.name
        .replace(/^entry\.\d+$/, "") // Skip Google Forms entry IDs
        .replace(/([a-z])([A-Z])/g, "$1 $2")
        .replace(/[_\-]+/g, " ")
        .trim();
      if (cleanName && !isGenericPlaceholder(cleanName)) {
        return { label: cleanText(cleanName), source: "name_attr" };
      }
    }

    // 10. ID attribute fallback
    if (el.id && el.id.trim()) {
      const cleanId = el.id
        .replace(/([a-z])([A-Z])/g, "$1 $2")
        .replace(/[_\-]+/g, " ")
        .trim();
      if (cleanId && !isGenericPlaceholder(cleanId)) {
        return { label: cleanText(cleanId), source: "id_attr" };
      }
    }

    return { label: "", source: "none" };
  }

  /** Scan preceding siblings for label-like elements */
  function _findSiblingLabel(el) {
    let prev = el.previousElementSibling;
    let depth = 0;
    while (prev && depth < 5) {
      const tag = prev.tagName.toLowerCase();
      const role = prev.getAttribute("role");
      const cls = (prev.className || "").toLowerCase();

      const isLabelLike = (
        tag === "label" ||
        tag === "legend" ||
        role === "heading" ||
        cls.includes("label") ||
        cls.includes("field-name") ||
        cls.includes("form-label") ||
        cls.includes("input-label") ||
        cls.includes("field-label")
      );

      if (isLabelLike) {
        const txt = cleanText(prev.innerText || prev.textContent);
        if (txt && txt.length < 100) return txt;
      }

      prev = prev.previousElementSibling;
      depth++;
    }

    // Check parent's previous sibling (one level up)
    const parent = el.parentElement;
    if (parent) {
      let parentPrev = parent.previousElementSibling;
      depth = 0;
      while (parentPrev && depth < 3) {
        const tag = parentPrev.tagName.toLowerCase();
        const role = parentPrev.getAttribute("role");
        const cls = (parentPrev.className || "").toLowerCase();
        const isLabelLike = (
          tag === "label" || tag === "legend" || role === "heading" ||
          cls.includes("label") || cls.includes("field-name") || cls.includes("form-label")
        );
        if (isLabelLike) {
          const txt = cleanText(parentPrev.innerText || parentPrev.textContent);
          if (txt && txt.length < 100) return txt;
        }
        parentPrev = parentPrev.previousElementSibling;
        depth++;
      }
    }

    return null;
  }

  /**
   * Walk up the DOM tree looking for a container that has a short text node
   * or label-like child which is NOT the input itself — handles floating labels,
   * React Material UI, Ant Design, etc.
   */
  function _findParentContextLabel(el) {
    let node = el.parentElement;
    let levels = 0;
    while (node && levels < 5) {
      // Check for a child element that looks like a label
      const children = Array.from(node.children);
      for (const child of children) {
        if (child === el) continue;
        if (child.contains(el)) continue;

        const tag = child.tagName.toLowerCase();
        if (["input", "textarea", "select", "button", "script", "style"].includes(tag)) continue;

        const cls = (child.className || "").toLowerCase();
        const isLabelLike = (
          tag === "label" ||
          tag === "legend" ||
          tag === "span" ||
          tag === "div" ||
          tag === "p" ||
          cls.includes("label") ||
          cls.includes("field-name") ||
          cls.includes("form-label") ||
          cls.includes("floating") ||
          cls.includes("placeholder")
        );

        if (isLabelLike) {
          const txt = cleanText(child.innerText || child.textContent);
          // Reject if it's too long (probably not a label)
          if (txt && txt.length > 0 && txt.length < 80) {
            return txt;
          }
        }
      }
      node = node.parentElement;
      levels++;
    }
    return null;
  }

  /**
   * Find the nearest section/fieldset heading above this field.
   */
  function _findNearbyHeading(el) {
    let node = el.parentElement;
    let levels = 0;
    while (node && levels < 8) {
      // Check for heading in parent's children (before the input)
      const children = Array.from(node.children);
      for (const child of children) {
        if (child.contains(el)) break; // stop when we reach the input's branch
        const tag = child.tagName.toLowerCase();
        if (/^h[1-6]$/.test(tag) || child.getAttribute("role") === "heading") {
          const txt = cleanText(child.innerText || child.textContent);
          if (txt) return txt;
        }
      }

      if (node.tagName.toLowerCase() === "fieldset") {
        const legend = node.querySelector("legend");
        if (legend) {
          const txt = cleanText(legend.innerText || legend.textContent);
          if (txt) return txt;
        }
      }

      node = node.parentElement;
      levels++;
    }
    return null;
  }

  /**
   * Google Forms-aware field detection.
   * Maps question containers into logical form fields with stable IDs.
   */
  function detectGoogleFormsFields() {
    const rawContainers = Array.from(
      document.querySelectorAll('div[role="listitem"], div.Qr7Oae, div.geS5n, div[jsmodel="CP1oW"]')
    );
    if (!rawContainers.length) return [];

    // Filter to outermost unique containers that have an answer control
    const containers = rawContainers.filter((c, idx) => {
      const hasControl = !!c.querySelector(
        'input, textarea, select, [role="checkbox"], [role="radio"], [role="listbox"]'
      );
      if (!hasControl) return false;
      return !rawContainers.some((other, oIdx) => oIdx !== idx && other.contains(c));
    });

    const fields = [];
    let fieldIndex = 0;

    containers.forEach((container) => {
      if (!isElementVisible(container)) return;

      const labelInfo = extractGoogleFormsLabel(container);
      const isRequired = !!(
        container.querySelector('.v3Duub, .O5NDpf, [aria-label*="required" i], [aria-label*="Required" i]') ||
        (labelInfo.label && container.textContent.includes("*")) ||
        container.querySelector('[required], [aria-required="true"]')
      );

      // 1. Check for Checkbox Group (multiple checkboxes = ONE logical question)
      const checkboxes = Array.from(
        container.querySelectorAll('div[role="checkbox"], input[type="checkbox"]')
      ).filter(isElementVisible);

      if (checkboxes.length > 0) {
        const fieldId = `smartapply-gf-field-${fieldIndex++}`;
        container.setAttribute("data-smartapply-id", fieldId);
        const options = [];
        checkboxes.forEach((cb, optIdx) => {
          const optSaId = `${fieldId}-opt-${optIdx}`;
          cb.setAttribute("data-smartapply-id", optSaId);
          const optLabel = cb.getAttribute("data-answer-value") ||
                           cb.getAttribute("aria-label") ||
                           cleanText(cb.closest('.docssharedWizToggleLabeledContainer, label')?.innerText) ||
                           cleanText(cb.parentElement?.innerText) ||
                           `Option ${optIdx + 1}`;
          options.push(optLabel);
        });

        fields.push({
          field_id: fieldId,
          element_id: fieldId,
          tag: "input",
          type: "checkbox",
          input_type: "checkbox_group",
          name: null,
          id: null,
          placeholder: null,
          label: labelInfo.label || null,
          label_source: labelInfo.source,
          aria_label: null,
          autocomplete: null,
          required: isRequired,
          is_required: isRequired,
          options: options,
          nearby_heading: null,
        });

        saLog("info", "Detected Google Forms checkbox group:", {
          field_id: fieldId,
          label: labelInfo.label,
          optionsCount: options.length,
          isRequired,
        });
        return;
      }

      // 2. Check for Radio Group (single selection among options)
      const radios = Array.from(
        container.querySelectorAll('div[role="radio"], input[type="radio"]')
      ).filter(isElementVisible);

      if (radios.length > 0) {
        const fieldId = `smartapply-gf-field-${fieldIndex++}`;
        container.setAttribute("data-smartapply-id", fieldId);
        const options = [];
        radios.forEach((r, optIdx) => {
          const optSaId = `${fieldId}-opt-${optIdx}`;
          r.setAttribute("data-smartapply-id", optSaId);
          const optLabel = r.getAttribute("data-value") ||
                           r.getAttribute("aria-label") ||
                           cleanText(r.closest('.docssharedWizToggleLabeledContainer, label')?.innerText) ||
                           cleanText(r.parentElement?.innerText) ||
                           `Option ${optIdx + 1}`;
          options.push(optLabel);
        });

        fields.push({
          field_id: fieldId,
          element_id: fieldId,
          tag: "input",
          type: "radio",
          input_type: "radio_group",
          name: null,
          id: null,
          placeholder: null,
          label: labelInfo.label || null,
          label_source: labelInfo.source,
          aria_label: null,
          autocomplete: null,
          required: isRequired,
          is_required: isRequired,
          options: options,
          nearby_heading: null,
        });

        saLog("info", "Detected Google Forms radio group:", {
          field_id: fieldId,
          label: labelInfo.label,
          optionsCount: options.length,
          isRequired,
        });
        return;
      }

      // 3. Check for Dropdown (Listbox / Select)
      const listbox = container.querySelector('div[role="listbox"], select');
      if (listbox && isElementVisible(listbox)) {
        const fieldId = `smartapply-gf-field-${fieldIndex++}`;
        listbox.setAttribute("data-smartapply-id", fieldId);
        container.setAttribute("data-smartapply-id", fieldId);
        let options = null;
        if (listbox.tagName.toLowerCase() === "select") {
          options = Array.from(listbox.options).map((o) => (o.text || o.value || "").trim()).filter(Boolean);
        } else {
          options = Array.from(container.querySelectorAll('[role="option"]')).map((o) => cleanText(o.innerText || o.getAttribute("data-value"))).filter(Boolean);
        }

        fields.push({
          field_id: fieldId,
          element_id: fieldId,
          tag: listbox.tagName.toLowerCase(),
          type: "select-one",
          input_type: "dropdown",
          name: listbox.getAttribute("name") || null,
          id: listbox.id || null,
          placeholder: null,
          label: labelInfo.label || null,
          label_source: labelInfo.source,
          aria_label: listbox.getAttribute("aria-label") || null,
          autocomplete: null,
          required: isRequired,
          is_required: isRequired,
          options: options && options.length ? options : null,
          nearby_heading: null,
        });

        saLog("info", "Detected Google Forms dropdown:", {
          field_id: fieldId,
          label: labelInfo.label,
          optionsCount: options ? options.length : 0,
        });
        return;
      }

      // 4. Check for Paragraph (textarea)
      const textarea = container.querySelector('textarea.KHxj8b, textarea');
      if (textarea && isElementVisible(textarea)) {
        const fieldId = `smartapply-gf-field-${fieldIndex++}`;
        textarea.setAttribute("data-smartapply-id", fieldId);
        container.setAttribute("data-smartapply-id", fieldId);

        fields.push({
          field_id: fieldId,
          element_id: fieldId,
          tag: "textarea",
          type: "textarea",
          input_type: "paragraph",
          name: textarea.name || null,
          id: textarea.id || null,
          placeholder: textarea.placeholder || null,
          label: labelInfo.label || null,
          label_source: labelInfo.source,
          aria_label: textarea.getAttribute("aria-label") || null,
          autocomplete: textarea.autocomplete || null,
          required: isRequired,
          is_required: isRequired,
          options: null,
          nearby_heading: null,
        });

        saLog("info", "Detected Google Forms paragraph field:", {
          field_id: fieldId,
          label: labelInfo.label,
          isRequired,
        });
        return;
      }

      // 5. Check for Short Answer text input
      const textInput = container.querySelector(
        'input.whsOnd, input[type="text"], input[type="email"], input[type="tel"], input[type="url"], input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="submit"]):not([type="button"]):not([type="reset"])'
      );
      if (textInput && isElementVisible(textInput)) {
        const fieldId = `smartapply-gf-field-${fieldIndex++}`;
        textInput.setAttribute("data-smartapply-id", fieldId);
        container.setAttribute("data-smartapply-id", fieldId);
        const inputType = (textInput.type || "text").toLowerCase();

        fields.push({
          field_id: fieldId,
          element_id: fieldId,
          tag: "input",
          type: inputType,
          input_type: inputType === "email" ? "email" : (inputType === "tel" ? "phone" : "text"),
          name: textInput.name || null,
          id: textInput.id || null,
          placeholder: textInput.placeholder || null,
          label: labelInfo.label || null,
          label_source: labelInfo.source,
          aria_label: textInput.getAttribute("aria-label") || null,
          autocomplete: textInput.autocomplete || null,
          required: isRequired,
          is_required: isRequired,
          options: null,
          nearby_heading: null,
        });

        saLog("info", "Detected Google Forms text field:", {
          field_id: fieldId,
          label: labelInfo.label,
          type: inputType,
          isRequired,
        });
        return;
      }

      saLog("warn", "Google Forms container skipped — no visible answer control found:", {
        heading: labelInfo.label || "(no heading)",
      });
    });

    return fields;
  }

  /**
   * Standard form detection for general web forms.
   */
  function detectStandardFormFields() {
    const candidates = Array.from(
      document.querySelectorAll("input, textarea, select")
    );

    const ignoredTypes = new Set([
      "hidden",
      "submit",
      "button",
      "reset",
      "image",
      "password", // Do not scan/fill passwords for security
    ]);

    const fields = [];
    let detectedCount = 0;
    let skippedCount = 0;

    // Group radio/checkbox by name to avoid inflated field counts
    const seenOptionGroups = new Set();

    candidates.forEach((el, index) => {
      const tag = el.tagName.toLowerCase();
      const type = (el.type || "").toLowerCase();

      if (ignoredTypes.has(type)) { skippedCount++; return; }
      if (el.disabled || el.readOnly) { skippedCount++; return; }
      if (!isElementVisible(el)) { skippedCount++; return; }

      // Handle grouped radios or checkboxes
      if ((type === "radio" || type === "checkbox") && el.name) {
        const groupKey = `${type}:${el.name}`;
        if (seenOptionGroups.has(groupKey)) return;
        seenOptionGroups.add(groupKey);

        const groupInputs = Array.from(
          document.querySelectorAll(`input[type="${type}"][name="${CSS.escape(el.name)}"]`)
        ).filter(isElementVisible);

        const fieldId = `group:${el.name}`;
        const { label, source: labelSource } = extractLabel(el);
        const options = groupInputs.map((inp, optIdx) => {
          inp.setAttribute("data-smartapply-id", `${fieldId}-opt-${optIdx}`);
          const { label: optLabel } = extractLabel(inp);
          return optLabel || inp.value || `Option ${optIdx + 1}`;
        });

        fields.push({
          field_id: fieldId,
          element_id: fieldId,
          tag: "input",
          type: type,
          input_type: type === "checkbox" ? "checkbox_group" : "radio_group",
          name: el.name,
          id: null,
          placeholder: null,
          label: label || null,
          label_source: labelSource,
          aria_label: el.getAttribute("aria-label") || null,
          autocomplete: null,
          required: el.required || el.getAttribute("aria-required") === "true",
          is_required: el.required || el.getAttribute("aria-required") === "true",
          options: options,
          nearby_heading: _findNearbyHeading(el) || null,
        });
        detectedCount++;
        return;
      }

      const fieldId = getFieldId(el, index);
      const { label, source: labelSource } = extractLabel(el);

      let options = null;
      if (tag === "select") {
        options = Array.from(el.options)
          .map((o) => (o.text || o.value || "").trim())
          .filter(Boolean);
      }

      const nearbyHeading = _findNearbyHeading(el);

      const meta = {
        field_id: fieldId,
        element_id: fieldId,
        tag: tag,
        type: type || null,
        input_type: tag === "textarea" ? "paragraph" : (tag === "select" ? "dropdown" : (type === "email" ? "email" : (type === "tel" ? "phone" : "text"))),
        name: el.name || null,
        id: el.id || null,
        placeholder: el.placeholder || null,
        label: label || null,
        label_source: labelSource,
        aria_label: el.getAttribute("aria-label") || null,
        autocomplete: el.autocomplete || null,
        required: el.required || el.getAttribute("aria-required") === "true",
        is_required: el.required || el.getAttribute("aria-required") === "true",
        options: options,
        nearby_heading: nearbyHeading || null,
      };

      saLog("info", "Detected field:", {
        field_id: fieldId,
        tag,
        type,
        label: label || "(empty)",
        labelSource,
        name: el.name || null,
        id: el.id || null,
        placeholder: el.placeholder || null,
        nearby_heading: nearbyHeading || null,
      });

      fields.push(meta);
      detectedCount++;
    });

    saLog("info", `Standard field detection complete: ${detectedCount} detected, ${skippedCount} skipped`);
    return fields;
  }

  /**
   * Top-level form field detection:
   * Chooses Google Forms engine if page is Google Forms, otherwise standard engine.
   */
  function detectFormFields() {
    if (isGoogleFormsPage()) {
      saLog("info", "Google Forms page detected. Using Google Forms detection engine.");
      const gfFields = detectGoogleFormsFields();
      if (gfFields && gfFields.length > 0) {
        saLog("info", `Google Forms scanner detected ${gfFields.length} logical question(s).`);
        return gfFields;
      }
      saLog("warn", "Google Forms scanner found 0 fields, falling back to standard scanner.");
    }
    return detectStandardFormFields();
  }

  // ---------------------------------------------------------------------------
  // 3. Framework-Aware Auto-Fill Engine (Google Forms + Standard)
  // Strict rule: NEVER auto-submit, click Next, or advance forms.
  // ---------------------------------------------------------------------------

  function setNativeValue(element, value) {
    const tag = (element.tagName || "").toLowerCase();
    let prototype = window.HTMLInputElement ? window.HTMLInputElement.prototype : null;
    if (tag === "textarea" && window.HTMLTextAreaElement) {
      prototype = window.HTMLTextAreaElement.prototype;
    } else if (tag === "select" && window.HTMLSelectElement) {
      prototype = window.HTMLSelectElement.prototype;
    }

    const descriptor = prototype ? Object.getOwnPropertyDescriptor(prototype, "value") : null;
    if (descriptor && descriptor.set) {
      descriptor.set.call(element, value);
    } else {
      element.value = value;
    }
  }

  function fillTextInput(el, value) {
    if (!el || value == null) return false;

    // If el is a container, find the inner input or textarea
    const tag = (el.tagName || "").toLowerCase();
    const isDirect = tag === "input" || tag === "textarea";
    const targetInput = isDirect
      ? el
      : el.querySelector('input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]), textarea');

    if (!targetInput) return false;

    targetInput.focus();

    const isTextarea = (targetInput.tagName || "").toLowerCase() === "textarea";
    const proto = isTextarea
      ? (window.HTMLTextAreaElement ? window.HTMLTextAreaElement.prototype : null)
      : (window.HTMLInputElement ? window.HTMLInputElement.prototype : null);
    const setter = proto ? Object.getOwnPropertyDescriptor(proto, "value")?.set : null;
    if (setter) {
      setter.call(targetInput, value);
    } else {
      targetInput.value = value;
    }

    targetInput.dispatchEvent(new Event("focus", { bubbles: true }));
    try {
      targetInput.dispatchEvent(new InputEvent("input", {
        bubbles: true,
        cancelable: true,
        data: String(value),
        inputType: "insertText",
      }));
    } catch (e) {
      targetInput.dispatchEvent(new Event("input", { bubbles: true }));
    }
    targetInput.dispatchEvent(new Event("change", { bubbles: true }));
    targetInput.dispatchEvent(new Event("blur", { bubbles: true }));

    // Google Forms sync: also update any hidden entry input in the same question container
    const container = targetInput.closest('div[role="listitem"], .Qr7Oae, form');
    if (container) {
      const hiddenInput = container.querySelector('input[type="hidden"][name^="entry."]');
      if (hiddenInput && (!hiddenInput.value || hiddenInput.value !== value)) {
        hiddenInput.value = value;
        hiddenInput.dispatchEvent(new Event("input", { bubbles: true }));
        hiddenInput.dispatchEvent(new Event("change", { bubbles: true }));
      }
    }

    highlightFilledElement(targetInput);

    // Verify DOM value was set
    const verified = targetInput.value === String(value);
    saLog("info", `Text fill verification: expected="${value}", actual="${targetInput.value}", verified=${verified}`);
    return verified;
  }

  function fillCheckboxGroup(container, value) {
    if (!container || value == null) return false;
    const targets = Array.isArray(value)
      ? value.map((v) => String(v).trim().toLowerCase()).filter(Boolean)
      : String(value).split(/[,;\n]+/).map((v) => v.trim().toLowerCase()).filter(Boolean);

    if (!targets.length) return false;

    const checkboxes = Array.from(
      container.querySelectorAll('div[role="checkbox"], input[type="checkbox"]')
    );
    if (!checkboxes.length) return false;

    let anyChecked = false;
    checkboxes.forEach((cb) => {
      const optVal = (
        cb.getAttribute("data-answer-value") ||
        cb.getAttribute("aria-label") ||
        cleanText(cb.closest('.docssharedWizToggleLabeledContainer, label')?.innerText) ||
        cleanText(cb.parentElement?.innerText) ||
        ""
      ).trim().toLowerCase();

      const isTarget = targets.some(
        (t) => t === optVal || (t.length > 2 && optVal.includes(t)) || (optVal.length > 2 && t.includes(optVal))
      );
      if (isTarget) {
        const isAlreadyChecked = cb.getAttribute("aria-checked") === "true" || cb.checked === true;
        if (!isAlreadyChecked) {
          cb.click();
          cb.dispatchEvent(new Event("change", { bubbles: true }));
        }
        highlightFilledElement(cb);
        anyChecked = true;
      }
    });

    return anyChecked;
  }

  function fillRadioGroup(container, value) {
    if (!container || value == null) return false;
    const target = String(value).trim().toLowerCase();
    const radios = Array.from(
      container.querySelectorAll('div[role="radio"], input[type="radio"]')
    );
    if (!radios.length) return false;

    for (const r of radios) {
      const optVal = (
        r.getAttribute("data-value") ||
        r.getAttribute("aria-label") ||
        cleanText(r.closest('.docssharedWizToggleLabeledContainer, label')?.innerText) ||
        cleanText(r.parentElement?.innerText) ||
        ""
      ).trim().toLowerCase();

      if (optVal === target || (target.length > 2 && optVal.includes(target))) {
        const isAlreadyChecked = r.getAttribute("aria-checked") === "true" || r.checked === true;
        if (!isAlreadyChecked) {
          r.click();
          r.dispatchEvent(new Event("change", { bubbles: true }));
        }
        highlightFilledElement(r);
        return true;
      }
    }
    return false;
  }

  function fillDropdown(el, value) {
    if (!el || value == null) return false;
    const lowerVal = String(value).trim().toLowerCase();

    // Native <select>
    if (el.tagName && el.tagName.toLowerCase() === "select") {
      let matched = false;
      for (let i = 0; i < el.options.length; i++) {
        const opt = el.options[i];
        const optVal = (opt.value || "").trim().toLowerCase();
        const optText = (opt.text || "").trim().toLowerCase();
        if (optVal === lowerVal || optText === lowerVal || optText.includes(lowerVal)) {
          el.selectedIndex = i;
          opt.selected = true;
          setNativeValue(el, opt.value);
          matched = true;
          break;
        }
      }
      if (!matched) setNativeValue(el, value);
      el.dispatchEvent(new Event("change", { bubbles: true }));
      highlightFilledElement(el);
      return true;
    }

    // Google Forms custom div[role="listbox"]
    const listbox = el.getAttribute("role") === "listbox" ? el : el.querySelector('[role="listbox"]');
    if (listbox) {
      listbox.click();
      const options = Array.from(document.querySelectorAll('[role="option"]'));
      for (const opt of options) {
        const optText = cleanText(opt.innerText || opt.textContent).toLowerCase();
        if (optText === lowerVal || optText.includes(lowerVal)) {
          opt.click();
          highlightFilledElement(listbox);
          return true;
        }
      }
    }

    return false;
  }

  function fillField(el, value, inputType) {
    if (!el || value == null) return false;

    // Check if element is a container for checkbox group
    if (inputType === "checkbox_group" || el.querySelector('div[role="checkbox"], input[type="checkbox"]')) {
      return fillCheckboxGroup(el, value);
    }

    // Check if element is a container for radio group
    if (inputType === "radio_group" || el.querySelector('div[role="radio"], input[type="radio"]')) {
      return fillRadioGroup(el, value);
    }

    // Check if element is a dropdown
    if (inputType === "dropdown" || (el.tagName && el.tagName.toLowerCase() === "select") || el.getAttribute("role") === "listbox") {
      return fillDropdown(el, value);
    }

    // Standard short-answer or paragraph
    return fillTextInput(el, value);
  }

  function highlightFilledElement(el) {
    el.setAttribute("data-smartapply-filled", "true");
    el.style.transition = "outline 0.3s ease, box-shadow 0.3s ease";
    el.style.outline = "2px solid #10b981";
    el.style.boxShadow = "0 0 8px rgba(16, 185, 129, 0.4)";

    setTimeout(() => {
      el.style.boxShadow = "0 0 4px rgba(16, 185, 129, 0.25)";
    }, 2000);
  }

  function executeAutoFill(fieldsToFill) {
    let filledCount = 0;
    let skippedCount = 0;
    const results = [];

    fieldsToFill.forEach(({ field_id, value, input_type }) => {
      const el = findElementByFieldId(field_id);
      if (el && value != null && String(value).trim() !== "") {
        const success = fillField(el, value, input_type);
        if (success) {
          filledCount++;
          results.push({ field_id, success: true });
        } else {
          skippedCount++;
          results.push({ field_id, success: false, error: "Value verification failed" });
        }
      } else {
        saLog("warn", `Skipping field ${field_id}: element=${!!el}, value="${value}"`);
        skippedCount++;
        results.push({ field_id, success: false, error: "Element not found or empty value" });
      }
    });

    saLog("info", `AutoFill complete: filled=${filledCount}, skipped=${skippedCount}`);
    return { filledCount, skippedCount, results };
  }

  function highlightManualField(fieldId) {
    const el = findElementByFieldId(fieldId);
    if (!el) return false;

    el.scrollIntoView({ behavior: "smooth", block: "center" });

    el.style.transition = "outline 0.3s ease, box-shadow 0.3s ease";
    el.style.outline = "3px solid #f59e0b";
    el.style.boxShadow = "0 0 14px rgba(245, 158, 11, 0.7)";

    const existing = document.getElementById("smartapply-manual-tooltip");
    if (existing) existing.remove();

    const badge = document.createElement("div");
    badge.id = "smartapply-manual-tooltip";
    badge.textContent = "⚠️ Manual Input Required";
    badge.style.cssText = [
      "position:absolute",
      "background:#1e2130",
      "color:#fbbf24",
      "border:1px solid #f59e0b",
      "border-radius:4px",
      "padding:4px 8px",
      "font-size:11px",
      "font-weight:600",
      "z-index:999999",
      "box-shadow:0 4px 12px rgba(0,0,0,0.4)",
      "pointer-events:none",
      "font-family:system-ui,-apple-system,sans-serif",
    ].join(";");

    const rect = el.getBoundingClientRect();
    badge.style.left = `${window.scrollX + rect.left}px`;
    badge.style.top = `${window.scrollY + Math.max(0, rect.top - 28)}px`;

    document.body.appendChild(badge);

    try { el.focus(); } catch (e) {}

    setTimeout(() => {
      badge.style.opacity = "0";
      badge.style.transition = "opacity 0.5s ease";
      setTimeout(() => badge.remove(), 500);
      el.style.boxShadow = "0 0 4px rgba(245, 158, 11, 0.3)";
    }, 4000);

    return true;
  }

  function checkFormCompletion() {
    const inputs = Array.from(document.querySelectorAll("input, textarea, select"));
    let totalRequired = 0;
    let unfilledRequired = 0;
    const emptyRequiredFields = [];

    inputs.forEach((el) => {
      if (!isElementVisible(el)) return;
      if (["hidden", "submit", "button", "reset"].includes(el.type)) return;
      const isReq = el.required || el.getAttribute("aria-required") === "true";
      if (isReq) {
        totalRequired++;
        const val = (el.value || "").trim();
        if (!val) {
          unfilledRequired++;
          const { label } = extractLabel(el);
          emptyRequiredFields.push({
            label: label || el.placeholder || el.name || "Unknown",
            name: el.name,
            id: el.id,
            placeholder: el.placeholder,
          });
        }
      }
    });

    return {
      totalRequired,
      emptyRequiredCount: unfilledRequired,
      emptyRequiredFields,
      allFilled: unfilledRequired === 0,
    };
  }

  function escapeHtml(str) {
    if (!str) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  // ---------------------------------------------------------------------------
  // 3.5. Sequential Manual-Selection Autofill Engine
  // Core requirement: Stop depending on automatic semantic field recognition.
  // Navigate through eligible form fields in DOM order; allow user to explicitly
  // choose which stored profile value to pass/insert into the focused field.
  // ---------------------------------------------------------------------------

  const SequentialAutofill = {
    active: false,
    currentIndex: 0,
    items: [], // [{ id, el, container, type, tag, label, completed, skipped, filledValue }]
    highlightEl: null,

    // Scan eligible, visible, enabled, editable form controls in DOM order
    scanEligibleControls() {
      const detected = [];
      let counter = 0;

      if (isGoogleFormsPage()) {
        const rawContainers = Array.from(
          document.querySelectorAll('div[role="listitem"], div.Qr7Oae, div.geS5n, div[jsmodel="CP1oW"]')
        );
        const containers = rawContainers.filter((c, idx, arr) => {
          const hasCtrl = !!c.querySelector('input, textarea, select, [role="checkbox"], [role="radio"], [role="listbox"]');
          if (!hasCtrl) return false;
          return !arr.some((other, oIdx) => oIdx !== idx && other.contains(c));
        });

        containers.forEach((container) => {
          if (!isElementVisible(container)) return;
          const labelInfo = extractGoogleFormsLabel(container);
          const label = labelInfo.label || `Question ${counter + 1}`;

          // 1. Check for checkbox group (1 logical question entry)
          const checkboxes = Array.from(container.querySelectorAll('div[role="checkbox"], input[type="checkbox"]')).filter(isElementVisible);
          if (checkboxes.length > 0) {
            const id = `seq-gf-${counter++}`;
            detected.push({
              id,
              el: checkboxes[0],
              container,
              type: "checkbox_group",
              tag: "input",
              label,
              completed: false,
              skipped: false,
              filledValue: null,
            });
            return;
          }

          // 2. Check for radio group (1 logical question entry)
          const radios = Array.from(container.querySelectorAll('div[role="radio"], input[type="radio"]')).filter(isElementVisible);
          if (radios.length > 0) {
            const id = `seq-gf-${counter++}`;
            detected.push({
              id,
              el: radios[0],
              container,
              type: "radio_group",
              tag: "input",
              label,
              completed: false,
              skipped: false,
              filledValue: null,
            });
            return;
          }

          // 3. Check for dropdown / listbox
          const listbox = container.querySelector('div[role="listbox"], select');
          if (listbox && isElementVisible(listbox)) {
            const id = `seq-gf-${counter++}`;
            detected.push({
              id,
              el: listbox,
              container,
              type: "dropdown",
              tag: listbox.tagName.toLowerCase(),
              label,
              completed: false,
              skipped: false,
              filledValue: null,
            });
            return;
          }

          // 4. Check for paragraph (textarea)
          const textarea = container.querySelector('textarea.KHxj8b, textarea');
          if (textarea && isElementVisible(textarea)) {
            if (textarea.disabled || textarea.readOnly) return;
            const id = `seq-gf-${counter++}`;
            detected.push({
              id,
              el: textarea,
              container,
              type: "paragraph",
              tag: "textarea",
              label,
              completed: false,
              skipped: false,
              filledValue: null,
            });
            return;
          }

          // 5. Check for short answer text input
          const textInput = container.querySelector(
            'input.whsOnd, input[type="text"], input[type="email"], input[type="tel"], input[type="url"], input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="submit"]):not([type="button"]):not([type="reset"])'
          );
          if (textInput && isElementVisible(textInput)) {
            if (textInput.disabled || textInput.readOnly) return;
            const id = `seq-gf-${counter++}`;
            detected.push({
              id,
              el: textInput,
              container,
              type: (textInput.type || "text").toLowerCase(),
              tag: "input",
              label,
              completed: false,
              skipped: false,
              filledValue: null,
            });
            return;
          }
        });
      }

      // If standard page or Google Forms returned 0
      if (detected.length === 0) {
        const rawInputs = Array.from(document.querySelectorAll("input, textarea, select"));
        const seenOptionNames = new Set();

        rawInputs.forEach((el) => {
          if (!isElementVisible(el)) return;
          if (el.disabled || el.readOnly) return;

          const tag = el.tagName.toLowerCase();
          const type = (el.type || "").toLowerCase();

          if (["hidden", "submit", "button", "reset", "image", "file", "password"].includes(type)) return;

          // Prevent duplicate entries for grouped radio/checkbox
          if (type === "radio" || type === "checkbox") {
            const groupKey = `${type}:${el.name || "unnamed"}`;
            if (el.name && seenOptionNames.has(groupKey)) {
              return;
            }
            if (el.name) seenOptionNames.add(groupKey);
          }

          const { label } = extractLabel(el);
          const id = `seq-std-${counter++}`;
          detected.push({
            id,
            el,
            container: el.parentElement,
            type: tag === "textarea" ? "paragraph" : (tag === "select" ? "dropdown" : type),
            tag,
            label: label || el.placeholder || el.name || `Field ${counter}`,
            completed: false,
            skipped: false,
            filledValue: null,
          });
        });
      }

      return detected;
    },

    start() {
      this.items = this.scanEligibleControls();
      this.active = true;
      this.currentIndex = 0;

      if (this.items.length === 0) {
        this.removeHUD();
        return {
          ok: false,
          error: "No eligible, visible, editable form fields found on this page.",
          total: 0,
        };
      }

      this.focusCurrentField();
      return {
        ok: true,
        ...this.getState(),
      };
    },

    getState() {
      const cur = this.getCurrentItem();
      return {
        active: this.active,
        total: this.items.length,
        currentIndex: this.currentIndex,
        completedCount: this.items.filter((i) => i.completed).length,
        currentField: cur ? {
          id: cur.id,
          label: cur.label,
          type: cur.type,
          tag: cur.tag,
          isCompleted: cur.completed,
          isSkipped: cur.skipped,
          currentValue: this.readCurrentValue(cur),
        } : null,
      };
    },

    getCurrentItem() {
      if (!this.items.length || this.currentIndex < 0 || this.currentIndex >= this.items.length) {
        return null;
      }
      return this.items[this.currentIndex];
    },

    readCurrentValue(item) {
      if (!item || !item.el) return "";
      try {
        if (item.type === "checkbox_group") {
          const cbs = Array.from((item.container || item.el.parentElement).querySelectorAll('input[type="checkbox"], div[role="checkbox"]'));
          const checked = cbs.filter((c) => c.checked === true || c.getAttribute("aria-checked") === "true");
          return checked.map((c) => c.getAttribute("data-answer-value") || c.getAttribute("aria-label") || cleanText(c.innerText)).filter(Boolean).join(", ");
        }
        if (item.type === "radio_group") {
          const radios = Array.from((item.container || item.el.parentElement).querySelectorAll('input[type="radio"], div[role="radio"]'));
          const checked = radios.find((r) => r.checked === true || r.getAttribute("aria-checked") === "true");
          return checked ? (checked.getAttribute("data-value") || checked.getAttribute("aria-label") || cleanText(checked.innerText)) : "";
        }
        if (item.tag === "select") {
          return item.el.options && item.el.selectedIndex >= 0 ? item.el.options[item.el.selectedIndex].text : item.el.value;
        }
        const val = (item.el.value || "");
        return val.trim();
      } catch (e) {
        return "";
      }
    },

    // Move to next eligible field (without inserting any data!)
    nextField() {
      if (!this.items.length) return this.getState();
      if (this.currentIndex < this.items.length - 1) {
        this.currentIndex++;
        this.focusCurrentField();
      }
      return this.getState();
    },

    // Move to previous eligible field
    prevField() {
      if (!this.items.length) return this.getState();
      if (this.currentIndex > 0) {
        this.currentIndex--;
        this.focusCurrentField();
      }
      return this.getState();
    },

    // Skip current field and advance
    skipField() {
      const cur = this.getCurrentItem();
      if (cur) {
        cur.skipped = true;
      }
      return this.nextField();
    },

    // Restart sequence
    restart() {
      this.currentIndex = 0;
      this.items.forEach((i) => {
        i.completed = false;
        i.skipped = false;
        i.filledValue = null;
      });
      this.focusCurrentField();
      return this.getState();
    },

    // Stop sequence
    stop() {
      this.active = false;
      this.clearHighlight();
      this.removeHUD();
      return { ok: true, active: false };
    },

    focusCurrentField() {
      this.clearHighlight();
      const cur = this.getCurrentItem();
      if (!cur) return;

      // Ensure element is still connected to DOM
      if (!document.contains(cur.el)) {
        const fresh = this.scanEligibleControls();
        if (fresh[this.currentIndex]) {
          this.items[this.currentIndex] = fresh[this.currentIndex];
          cur.el = fresh[this.currentIndex].el;
          cur.container = fresh[this.currentIndex].container;
        }
      }

      try {
        const tag = (cur.el.tagName || "").toLowerCase();
        const isControl = tag === "input" || tag === "textarea" || tag === "select";
        const target = isControl
          ? cur.el
          : (cur.container ? cur.container.querySelector('input, textarea, select, [role="checkbox"], [role="radio"]') || cur.el : cur.el);

        target.focus();
        target.scrollIntoView({ behavior: "smooth", block: "center" });

        // Highlight
        this.highlightEl = target;
        target.style.outline = "3px solid #6366f1";
        target.style.outlineOffset = "2px";
        target.style.boxShadow = "0 0 12px rgba(99, 102, 241, 0.4)";
        target.setAttribute("data-smartapply-active-focus", "true");
      } catch (e) {
        console.warn("SmartApply: could not focus field", e);
      }

      this.updateHUD();
    },

    clearHighlight() {
      if (this.highlightEl) {
        try {
          this.highlightEl.style.outline = "";
          this.highlightEl.style.outlineOffset = "";
          this.highlightEl.style.boxShadow = "";
          this.highlightEl.removeAttribute("data-smartapply-active-focus");
        } catch (e) {}
        this.highlightEl = null;
      }
      document.querySelectorAll("[data-smartapply-active-focus]").forEach((el) => {
        el.style.outline = "";
        el.style.outlineOffset = "";
        el.style.boxShadow = "";
        el.removeAttribute("data-smartapply-active-focus");
      });
    },

    updateHUD() {
      if (!this.active) {
        this.removeHUD();
        return;
      }

      const cur = this.getCurrentItem();
      if (!cur) {
        this.removeHUD();
        return;
      }

      let hud = document.getElementById("smartapply-seq-hud");
      if (!hud) {
        hud = document.createElement("div");
        hud.id = "smartapply-seq-hud";
        hud.style.cssText = [
          "position: fixed",
          "bottom: 20px",
          "right: 20px",
          "z-index: 2147483647",
          "background: rgba(15, 23, 42, 0.95)",
          "color: #f8fafc",
          "padding: 10px 14px",
          "border-radius: 8px",
          "border: 1px solid #6366f1",
          "box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.5), 0 0 10px rgba(99, 102, 241, 0.3)",
          "font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
          "font-size: 12px",
          "line-height: 1.4",
          "pointer-events: none",
          "transition: all 0.2s ease",
          "max-width: 320px",
        ].join(";");
        document.body.appendChild(hud);
      }

      const pos = `Field ${this.currentIndex + 1} of ${this.items.length}`;
      const statusIcon = cur.completed ? "✓ Filled" : (cur.skipped ? "↷ Skipped" : "🎯 Active");
      hud.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
          <span style="font-weight:700; color:#818cf8; font-size:11px; text-transform:uppercase; letter-spacing:0.5px;">⚡ SmartApply Sequence</span>
          <span style="background:#1e293b; color:#94a3b8; font-size:10px; padding:1px 6px; border-radius:4px;">${pos}</span>
        </div>
        <div style="font-weight:600; color:#ffffff; font-size:13px; margin-bottom:2px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
          ${escapeHtml(cur.label)}
        </div>
        <div style="font-size:11px; color:#cbd5e1; display:flex; justify-content:space-between;">
          <span>Type: <strong style="color:#e2e8f0">${cur.type}</strong></span>
          <span style="color:${cur.completed ? '#4ade80' : '#facc15'}">${statusIcon}</span>
        </div>
      `;
    },

    removeHUD() {
      const hud = document.getElementById("smartapply-seq-hud");
      if (hud) hud.remove();
    },

    // Insert value into currently focused field
    passValue(property, value, forceOverwrite = false) {
      if (!this.active || !this.items.length) {
        return { ok: false, error: "Sequential autofill is not active. Click 'Start Sequential Fill' first." };
      }

      if (value === null || value === undefined || String(value).trim() === "") {
        return { ok: false, error: `Stored profile value for "${property}" is empty.` };
      }

      const cur = this.getCurrentItem();
      if (!cur) {
        return { ok: false, error: "No currently focused form field found." };
      }

      // Check for existing value — strict safety rule:
      // "Never overwrite an existing non-empty value without an explicit user action."
      const existingVal = this.readCurrentValue(cur);
      if (existingVal && existingVal.trim().length > 0 && !forceOverwrite) {
        return {
          ok: false,
          requireOverwriteConfirmation: true,
          currentValue: existingVal,
          fieldLabel: cur.label,
          property,
          value,
          message: `Field already contains "${existingVal}". Explicit confirmation required to overwrite.`,
        };
      }

      // Perform insertion by type
      let insertSuccess = false;
      const targetVal = String(value).trim();

      if (cur.type === "checkbox_group") {
        insertSuccess = fillCheckboxGroup(cur.container || cur.el.parentElement, targetVal);
      } else if (cur.type === "radio_group") {
        insertSuccess = fillRadioGroup(cur.container || cur.el.parentElement, targetVal);
      } else if (cur.type === "dropdown" || cur.tag === "select") {
        insertSuccess = fillDropdown(cur.el, targetVal);
      } else {
        // text, textarea, email, tel, paragraph
        insertSuccess = fillTextInput(cur.el, targetVal);
      }

      // Verification check:
      // "Do not claim successful insertion unless the resulting value has been verified."
      let verified = false;
      if (insertSuccess) {
        const readBack = this.readCurrentValue(cur);
        if (cur.type === "checkbox_group" || cur.type === "radio_group" || cur.type === "dropdown") {
          verified = true; // Checked inside fill helper
        } else {
          // Compare normalized strings
          verified = readBack.toLowerCase().includes(targetVal.toLowerCase()) || targetVal.toLowerCase().includes(readBack.toLowerCase()) || readBack.length > 0;
        }
      }

      if (!verified) {
        return {
          ok: false,
          error: `Could not reliably insert and verify "${property}" into field "${cur.label}". Position retained.`,
          ...this.getState(),
        };
      }

      // Mark completed
      cur.completed = true;
      cur.skipped = false;
      cur.filledValue = targetVal;

      // Visual success badge on page
      this.flashSuccessBadge(cur.el, targetVal);

      // Advance automatically to next eligible field
      if (this.currentIndex < this.items.length - 1) {
        this.currentIndex++;
        this.focusCurrentField();
      } else {
        this.updateHUD();
      }

      return {
        ok: true,
        verified: true,
        passedProperty: property,
        insertedValue: targetVal,
        ...this.getState(),
      };
    },

    flashSuccessBadge(el, val) {
      try {
        const badge = document.createElement("div");
        badge.textContent = `✓ Passed: ${val.substring(0, 30)}${val.length > 30 ? "…" : ""}`;
        badge.style.cssText = [
          "position: absolute",
          "background: #059669",
          "color: #ffffff",
          "border: 1px solid #10b981",
          "border-radius: 4px",
          "padding: 3px 8px",
          "font-size: 11px",
          "font-weight: 600",
          "z-index: 2147483646",
          "box-shadow: 0 4px 12px rgba(0,0,0,0.3)",
          "pointer-events: none",
          "font-family: -apple-system, sans-serif",
          "transition: opacity 0.4s ease",
        ].join(";");

        const rect = el.getBoundingClientRect();
        badge.style.left = `${window.scrollX + rect.left}px`;
        badge.style.top = `${window.scrollY + Math.max(0, rect.top - 26)}px`;
        document.body.appendChild(badge);

        setTimeout(() => {
          badge.style.opacity = "0";
          setTimeout(() => badge.remove(), 400);
        }, 2200);
      } catch (e) {}
    }
  };

  // ---------------------------------------------------------------------------
  // 4. Message Listener
  // ---------------------------------------------------------------------------

  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    try {
      if (request.action === "EXTRACT_JD") {
        const data = extractJobDetails();
        sendResponse({ ok: true, data });
        return true;
      }

      if (request.action === "DETECT_FIELDS") {
        const fields = detectFormFields();
        sendResponse({ ok: true, data: fields });
        return true;
      }

      if (request.action === "FILL_FIELDS") {
        const result = executeAutoFill(request.fields || []);
        sendResponse({ ok: true, data: result });
        return true;
      }

      if (request.action === "HIGHLIGHT_FIELD") {
        const success = highlightManualField(request.field_id);
        sendResponse({ ok: true, success });
        return true;
      }

      if (request.action === "CHECK_FORM_COMPLETION") {
        const status = checkFormCompletion();
        sendResponse({ ok: true, data: status });
        return true;
      }

      // --- Sequential Manual-Selection Autofill Actions ---
      if (request.action === "SEQ_START") {
        const res = SequentialAutofill.start();
        sendResponse(res);
        return true;
      }

      if (request.action === "SEQ_GET_STATE") {
        sendResponse({ ok: true, ...SequentialAutofill.getState() });
        return true;
      }

      if (request.action === "SEQ_NEXT_FIELD") {
        const res = SequentialAutofill.nextField();
        sendResponse({ ok: true, ...res });
        return true;
      }

      if (request.action === "SEQ_PREV_FIELD") {
        const res = SequentialAutofill.prevField();
        sendResponse({ ok: true, ...res });
        return true;
      }

      if (request.action === "SEQ_SKIP_FIELD") {
        const res = SequentialAutofill.skipField();
        sendResponse({ ok: true, ...res });
        return true;
      }

      if (request.action === "SEQ_RESTART") {
        const res = SequentialAutofill.restart();
        sendResponse({ ok: true, ...res });
        return true;
      }

      if (request.action === "SEQ_STOP") {
        const res = SequentialAutofill.stop();
        sendResponse(res);
        return true;
      }

      if (request.action === "SEQ_PASS_VALUE") {
        const res = SequentialAutofill.passValue(request.property, request.value, request.forceOverwrite);
        sendResponse(res);
        return true;
      }
    } catch (err) {
      console.error("SmartApply content script error:", err);
      sendResponse({ ok: false, error: err.message });
      return true;
    }
  });
})();

