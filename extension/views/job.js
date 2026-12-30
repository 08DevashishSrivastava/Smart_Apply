import { api } from "../api.js";
import { h, icon, toast, alertBox, busy, ring, setChildren, appendChildren } from "../ui.js";
import { run } from "../tab.js";

function chips(items, cls, testid) {
  return items.length ? h("div", { class: "chips", "data-testid": testid }, items.map((s) => h("span", { class: `chip ${cls}` }, s))) : h("span", { class: "muted" }, "None");
}

export function renderAnalysis(a) {
  const m = a.match;
  const bd = m.breakdown;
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

export default async function job(root, ctx) {
  const { lastJob } = await chrome.storage.session.get("lastJob");
  const ta = h("textarea", { class: "input", rows: "6", placeholder: "Paste a job description, or extract it from the current page.", "data-testid": "ext-job-text", maxlength: "50000" });
  const titleIn = h("input", { class: "input", placeholder: "Job title (optional)", "data-testid": "ext-job-title-input" });
  const companyIn = h("input", { class: "input", placeholder: "Company (optional)", "data-testid": "ext-job-company-input" });
  const out = h("div", {});
  const counter = h("span", { class: "muted mono", style: "font-size:11px" }, "0 chars");
  let pageUrl = "";
  ta.addEventListener("input", () => (counter.textContent = `${ta.value.length} chars`));

  async function extract(btn) {
    await busy(btn, async () => {
      try {
        const { results } = await run("extractJob", null, { allFrames: true });
        const best = results.map((r) => r.result).sort((a, b) => (b?.text?.length || 0) - (a?.text?.length || 0))[0];
        if (!best || (best.text || "").length < 100) {
          out.replaceChildren(alertBox("warn", "No job description found on this page. Paste it manually instead.", "ext-job-extract-empty"));
          return;
        }
        ta.value = best.text;
        titleIn.value = best.title || "";
        companyIn.value = best.company || "";
        pageUrl = best.url;
        counter.textContent = `${ta.value.length} chars`;
        toast("Job description extracted", "ok");
      } catch (e) {
        out.replaceChildren(alertBox("err", e.message, "ext-job-extract-error"));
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
        const a = await api("/job/analyze", { method: "POST", body: { text: ta.value.trim(), title: titleIn.value.trim(), company: companyIn.value.trim(), url: pageUrl }, timeout: 120000 });
        if (!a || !a.match) throw new Error("Server returned an invalid job analysis response.");
        await chrome.storage.session.set({ lastJob: { id: a.id, title: a.title, company: a.company, analysis: a } });
        setChildren(out, renderAnalysis(a));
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
  if (lastJob && lastJob.analysis) setChildren(out, h("p", { class: "overline" }, "Last analysis this session"), renderAnalysis(lastJob.analysis));
}
