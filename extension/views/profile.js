import { api } from "../api.js";
import { h, icon, skeleton, toast, alertBox, busy, setChildren } from "../ui.js";

const EDITABLE_KEYS = [
  "full_name", "first_name", "last_name", "email", "phone", "location",
  "headline", "summary", "links", "skills", "education", "experience",
  "projects", "certifications",
];

function editablePayload(p, patch = {}) {
  const base = {};
  for (const k of EDITABLE_KEYS) base[k] = p[k];
  return { ...base, ...patch };
}

export default async function profile(root, ctx, alive) {
  root.append(skeleton(6));
  let p;
  let webUrl = "";
  try {
    [p, webUrl] = await Promise.all([ctx.profile(), ctx.webAppUrl()]);
  } catch (e) {
    if (!alive()) return;
  if (!p || typeof p !== "object") {
    root.replaceChildren(alertBox("err", "Could not load profile data.", "ext-profile-error",
      h("button", { class: "btn", onclick: () => ctx.go("profile"), "data-testid": "ext-profile-retry" }, "Retry")));
    return;
  }
    const actions = [h("button", { class: "btn", onclick: () => ctx.go("profile"), "data-testid": "ext-profile-retry" }, "Retry")];
    if (e.code === "not_paired" || e.code === "not_configured" || e.status === 401) {
      actions.unshift(h("button", { class: "btn primary", onclick: () => ctx.go("settings") }, "Open Settings"));
    }
    root.replaceChildren(alertBox("err", e.message, "ext-profile-error", h("div", { class: "row wrap" }, ...actions)));
    return;
  }
  if (!alive()) return;
  if (!p || typeof p !== "object") {
    root.replaceChildren(alertBox("err", "Could not load profile data.", "ext-profile-error",
      h("button", { class: "btn", onclick: () => ctx.go("profile"), "data-testid": "ext-profile-retry" }, "Retry")));
    return;
  }

  const draw = (current) => {
    p = current;
    const fileIn = h("input", { type: "file", accept: ".pdf,.docx,.txt", style: "display:none", "data-testid": "ext-profile-resume-input" });
    const uploadBtn = h("button", { class: "btn primary", "data-testid": "ext-profile-upload" }, icon("upload"), p.resume ? "Replace" : "Upload resume");
    const skillIn = h("input", { class: "input", placeholder: "Add skill", maxlength: "60", "data-testid": "ext-profile-skill-input" });

    fileIn.addEventListener("change", async () => {
      const f = fileIn.files && fileIn.files[0];
      fileIn.value = "";
      if (!f) return;
      if (f.size > 5 * 1024 * 1024) {
        toast("File is larger than 5 MB.", "err");
        return;
      }
      const form = new FormData();
      form.append("file", f);
      await busy(uploadBtn, async () => {
        try {
          const r = await api("/resume/upload", { method: "POST", form, timeout: 120000 });
          ctx.cache.profile = r.profile;
          toast(`Parsed ${r.parse.skills_found} skills (${r.parse.method})`, "ok");
          if (alive()) draw(r.profile);
        } catch (e) {
          toast(e.message, "err");
        }
      });
    });
    uploadBtn.addEventListener("click", () => fileIn.click());

    const reparse = async (btn) => {
      await busy(btn, async () => {
        try {
          const r = await api("/profile/reparse", { method: "POST", timeout: 120000 });
          ctx.cache.profile = r.profile;
          toast("Profile re-extracted from resume", "ok");
          if (alive()) draw(r.profile);
        } catch (e) {
          toast(e.message, "err");
        }
      });
    };

    const removeResume = async (btn) => {
      await busy(btn, async () => {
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
    };

    const updateSkills = async (nextSkills) => {
      try {
        const updated = await api("/profile", { method: "PUT", body: editablePayload(p, { skills: nextSkills }) });
        ctx.cache.profile = updated;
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
      if (e.key === "Enter") {
        e.preventDefault();
        addSkill();
      }
    });

    const links = p.links || {};
    const linkItems = [
      ["LinkedIn", links.linkedin],
      ["GitHub", links.github],
      ["Portfolio", links.portfolio || links.website],
    ].filter(([, u]) => !!u);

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
          h("div", { class: "row" },
            icon("file"),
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
          h("div", { class: "row" },
            skillIn,
            h("button", { class: "btn", "data-testid": "ext-profile-skill-add", onclick: addSkill }, "Add")))),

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
