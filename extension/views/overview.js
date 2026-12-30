import { api } from "../api.js";
import { h, icon, skeleton, alertBox, setChildren } from "../ui.js";

function stat(label, value, meta, testid, pct) {
  return h("div", { class: "card stat", "data-testid": testid },
    h("div", { class: "label" }, label),
    h("div", { class: "value" }, value),
    meta ? h("div", { class: "meta", title: meta }, meta) : null,
    pct !== undefined ? h("div", { class: "bar" }, h("span", { style: `width:${pct}%` })) : null);
}

export default async function overview(root, ctx, alive) {
  root.append(skeleton(6));
  let data;
  try {
    data = await api("/overview");
  } catch (e) {
    if (!alive()) return;
    const actions = [h("button", { class: "btn", onclick: () => ctx.go("overview"), "data-testid": "ext-overview-retry" }, "Retry")];
    if (e.code === "not_paired" || e.code === "not_configured" || e.status === 401) {
      actions.unshift(h("button", { class: "btn primary", onclick: () => ctx.go("settings"), "data-testid": "ext-overview-settings" }, "Open Settings"));
    }
    root.replaceChildren(alertBox("err", e.message, "ext-overview-error", h("div", { class: "row wrap" }, ...actions)));
    return;
  }
  if (!alive()) return;
  if (!data || typeof data !== "object") {
    root.replaceChildren(alertBox("err", "Received an invalid response from the server.", "ext-overview-error",
      h("button", { class: "btn", onclick: () => ctx.go("overview"), "data-testid": "ext-overview-retry" }, "Retry")));
    return;
  }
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
        stat("Skills", String(data.skills_count ?? 0), `${data.experience_years ?? 0} yrs experience from dates`, "ext-stat-skills"),
        stat("Latest match", latestScore, latest ? [latest.title, latest.company].filter(Boolean).join(" at ") : "No analysis yet", "ext-stat-match"),
      )),
    h("div", { class: "section" },
      h("p", { class: "overline" }, "Application assistant"),
      h("div", { class: "card stack", "data-testid": "ext-assistant-status" },
        h("div", { class: "row between" }, h("span", {}, "AI answers"), h("span", { class: `badge ${a.ai_configured ? "high" : "low"}` }, a.ai_configured ? "available" : "not configured")),
        h("div", { class: "row between" }, h("span", {}, "Saved answers"), h("span", { class: "mono" }, String(data.answers_count ?? 0))),
        h("div", { class: "row between" }, h("span", {}, "Job analyses"), h("span", { class: "mono" }, String(data.analyses_count ?? 0))))),
    !data.has_profile ? alertBox("warn", "Your profile is empty. Upload a resume so SmartApply can map fields and write answers.", "ext-overview-empty",
      h("button", { class: "btn primary", onclick: () => ctx.go("profile"), "data-testid": "ext-overview-goto-profile" }, icon("upload"), "Upload resume")) : null,
    h("div", { class: "grid2", style: "margin-top:12px" },
      h("button", { class: "btn", onclick: () => ctx.go("job"), "data-testid": "ext-overview-analyze" }, icon("scan"), "Analyze this job"),
      h("button", { class: "btn primary", onclick: () => ctx.go("assist"), "data-testid": "ext-overview-fill" }, icon("spark"), "Fill this form")),
  );
}
