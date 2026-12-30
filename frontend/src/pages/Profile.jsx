import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FileUp, Loader2, Plus, RefreshCw, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useApi, errorMessage } from "@/lib/api";
import { Chip, ErrorState, LoadingBlock, Notice, PageHeader, Panel } from "@/components/common";

const EDITABLE = [
  "full_name", "first_name", "middle_name", "last_name", "email", "phone", "alternate_phone",
  "location", "city", "state", "country", "address", "pin_code", "preferred_location",
  "willing_to_relocate", "availability", "languages_known", "headline", "summary",
  "links", "skills", "education", "experience", "projects", "certifications", "achievements",
];
const SECTIONS = {
  experience: {
    title: "Experience",
    fields: [["title", "Title"], ["company", "Company"], ["location", "Location"], ["type", "Type (employment / internship)"], ["start", "Start"], ["end", "End"], ["description", "Description", true]],
    blank: { title: "", company: "", location: "", type: "employment", start: "", end: "", description: "" },
  },
  education: {
    title: "Education",
    fields: [["institution", "Institution / College"], ["degree", "Degree"], ["course", "Course / Programme"], ["field", "Field / Specialization"], ["start", "Start"], ["end", "End / Passing year"], ["grade", "CGPA / GPA / %"]],
    blank: { institution: "", degree: "", course: "", field: "", start: "", end: "", grade: "" },
  },
  projects: { title: "Projects", fields: [["name", "Name"], ["url", "URL"], ["technologies", "Technologies (comma separated)"], ["description", "Description", true]], blank: { name: "", url: "", technologies: [], description: "" } },
  certifications: { title: "Certifications", fields: [["name", "Name"], ["issuer", "Issuer"], ["year", "Year"]], blank: { name: "", issuer: "", year: "" } },
};

function pick(p) {
  return Object.fromEntries(EDITABLE.map((k) => [k, structuredClone(p[k])]));
}

function ResumeCard({ profile, onChanged }) {
  const api = useApi();
  const ref = useRef(null);
  const [busy, setBusy] = useState("");
  const [drag, setDrag] = useState(false);
  const upload = async (file) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) return toast.error("File is larger than 5 MB.");
    const form = new FormData();
    form.append("file", file);
    setBusy("upload");
    try {
      const r = await api("post", "/resume/upload", form, { timeout: 120000 });
      toast.success(`Resume parsed: ${r.parse.skills_found} skills found (${r.parse.method === "ai" ? "AI + rules" : "rules only"})`);
      onChanged(r.profile);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy("");
    }
  };
  const reparse = async () => {
    setBusy("reparse");
    try {
      const r = await api("post", "/profile/reparse", null, { timeout: 120000 });
      toast.success("Profile re-extracted from your resume");
      onChanged(r.profile);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy("");
    }
  };
  const remove = async () => {
    setBusy("remove");
    try {
      await api("delete", "/resume");
      toast.success("Resume removed. Your profile data was kept.");
      onChanged(null);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy("");
    }
  };
  const r = profile.resume;
  return (
    <Panel title="Resume" testid="resume-card">
      <div
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); upload(e.dataTransfer.files[0]); }}
        className={`rounded-lg border border-dashed px-5 py-6 transition-colors ${drag ? "border-blue-500 bg-blue-500/5" : "border-border"}`}
        data-testid="resume-dropzone"
      >
        <input ref={ref} type="file" accept=".pdf,.docx,.txt" className="hidden" data-testid="resume-file-input" onChange={(e) => { upload(e.target.files[0]); e.target.value = ""; }} />
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="truncate font-medium" data-testid="resume-filename">{r ? r.filename : "No resume uploaded"}</div>
            <div className="mt-0.5 text-xs text-muted-foreground">
              {r ? `${Math.round(r.size / 1024)} KB · ${r.text_chars.toLocaleString()} characters · uploaded ${new Date(r.uploaded_at).toLocaleDateString()}` : "Drop a PDF, DOCX or TXT file here (max 5 MB). Scanned image PDFs are not supported."}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => ref.current.click()} disabled={!!busy} data-testid="resume-upload-button">
              {busy === "upload" ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <FileUp className="mr-1.5 h-4 w-4" />}{r ? "Replace" : "Upload"}
            </Button>
            {r && (
              <Button variant="outline" onClick={reparse} disabled={!!busy} data-testid="resume-reparse-button">
                {busy === "reparse" ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-1.5 h-4 w-4" />}Re-extract
              </Button>
            )}
            {r && (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="outline" className="text-red-400 hover:bg-red-500/10 hover:text-red-300" disabled={!!busy} data-testid="resume-remove-button"><Trash2 className="h-4 w-4" /></Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Remove resume?</AlertDialogTitle>
                    <AlertDialogDescription>The stored resume text is deleted from the server. Your edited profile stays.</AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel data-testid="resume-remove-cancel">Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={remove} data-testid="resume-remove-confirm">Remove</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
          </div>
        </div>
      </div>
      {r && <p className="mt-3 text-xs text-muted-foreground">Re-extract overwrites profile fields with values from the resume. Your manual edits will be replaced.</p>}
    </Panel>
  );
}

function SkillsEditor({ skills, onChange }) {
  const [val, setVal] = useState("");
  const add = () => {
    const v = val.trim();
    if (v && !skills.some((s) => s.toLowerCase() === v.toLowerCase())) onChange([...skills, v]);
    setVal("");
  };
  return (
    <Panel title={`Skills (${skills.length})`} testid="skills-card">
      <div className="mb-3 flex flex-wrap gap-1.5" data-testid="skills-list">
        {skills.length ? skills.map((s, i) => <Chip key={s} testid={`skill-chip-${i}`} onRemove={() => onChange(skills.filter((_, j) => j !== i))}>{s}</Chip>)
          : <span className="text-sm text-muted-foreground">No skills yet.</span>}
      </div>
      <div className="flex gap-2">
        <Input value={val} maxLength={60} onChange={(e) => setVal(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), add())} placeholder="Add a skill" data-testid="skill-add-input" />
        <Button variant="outline" onClick={add} data-testid="skill-add-button"><Plus className="h-4 w-4" /></Button>
      </div>
    </Panel>
  );
}

function ListEditor({ section, items, onChange }) {
  const cfg = SECTIONS[section];
  const update = (i, k, v) => onChange(items.map((it, j) => (j === i ? { ...it, [k]: k === "technologies" ? v.split(",").map((s) => s.trimStart()) : v } : it)));
  return (
    <Panel title={`${cfg.title} (${items.length})`} testid={`${section}-card`}
      action={<Button size="sm" variant="outline" onClick={() => onChange([...items, structuredClone(cfg.blank)])} data-testid={`${section}-add-button`}><Plus className="mr-1 h-3.5 w-3.5" />Add</Button>}>
      {!items.length && <p className="text-sm text-muted-foreground">Nothing here yet.</p>}
      <div className="space-y-4">
        {items.map((it, i) => (
          <div key={i} className="rounded-md border border-border p-4" data-testid={`${section}-item-${i}`}>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {cfg.fields.map(([k, label, long]) => (
                <div key={k} className={long ? "sm:col-span-2" : ""}>
                  <Label className="mb-1 block text-xs text-muted-foreground">{label}</Label>
                  {long ? <Textarea rows={3} value={it[k] || ""} onChange={(e) => update(i, k, e.target.value)} data-testid={`${section}-${i}-${k}`} />
                    : <Input value={k === "technologies" ? (it[k] || []).join(",") : it[k] || ""} onChange={(e) => update(i, k, e.target.value)} data-testid={`${section}-${i}-${k}`} />}
                </div>
              ))}
            </div>
            <div className="mt-3 flex justify-end">
              <Button size="sm" variant="ghost" className="text-red-400 hover:bg-red-500/10 hover:text-red-300" onClick={() => onChange(items.filter((_, j) => j !== i))} data-testid={`${section}-${i}-remove`}>
                <Trash2 className="mr-1 h-3.5 w-3.5" />Remove
              </Button>
            </div>
          </div>
        ))}
      </div>
    </Panel>
  );
}

function Field({ label, value, onChange, testid, ...rest }) {
  return (
    <div>
      <Label className="mb-1 block text-xs text-muted-foreground">{label}</Label>
      <Input value={value || ""} onChange={(e) => onChange(e.target.value)} data-testid={testid} {...rest} />
    </div>
  );
}

export default function Profile() {
  const api = useApi();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["profile"], queryFn: () => api("get", "/profile") });
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (q.data) setDraft(pick(q.data)); }, [q.data]);

  const dirty = q.data && draft && JSON.stringify(pick(q.data)) !== JSON.stringify(draft);
  const set = (k, v) => setDraft((d) => ({ ...d, [k]: v }));
  const setLink = (k, v) => setDraft((d) => ({ ...d, links: { ...d.links, [k]: v } }));
  const onChanged = (p) => {
    if (p) qc.setQueryData(["profile"], p); else qc.invalidateQueries({ queryKey: ["profile"] });
    qc.invalidateQueries({ queryKey: ["overview"] });
  };
  const save = async () => {
    setSaving(true);
    try {
      const body = {
        ...draft,
        languages_known: (draft.languages_known || []).map((l) => l.trim()).filter(Boolean),
        achievements: (draft.achievements || []).map((a) => a.trim()).filter(Boolean),
        projects: draft.projects.map((p) => ({ ...p, technologies: (p.technologies || []).map((t) => t.trim()).filter(Boolean) })),
      };
      const p = await api("put", "/profile", body);
      onChanged(p);
      toast.success("Profile saved");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div data-testid="profile-page" className="pb-24">
      <PageHeader eyebrow="My Profile" title="Candidate profile" description="This is the single source of truth used for matching, autofill and answers. Correct anything the parser got wrong."
        actions={q.data && <span className="rounded-md border border-border px-2.5 py-1 font-mono text-xs" data-testid="profile-completion">{q.data.completion}% complete · {q.data.total_experience_years} yrs</span>} />
      {q.isLoading && <LoadingBlock rows={6} />}
      {q.isError && <ErrorState message={errorMessage(q.error)} onRetry={q.refetch} />}
      {q.data && draft && (
        <div className="space-y-5">
          <ResumeCard profile={q.data} onChanged={onChanged} />
          <Panel title="Personal details" testid="personal-card">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Full name" value={draft.full_name} onChange={(v) => set("full_name", v)} testid="profile-full-name" />
              <Field label="Headline" value={draft.headline} onChange={(v) => set("headline", v)} testid="profile-headline" />
              <Field label="First name" value={draft.first_name} onChange={(v) => set("first_name", v)} testid="profile-first-name" />
              <Field label="Last name" value={draft.last_name} onChange={(v) => set("last_name", v)} testid="profile-last-name" />
              <Field label="Email" type="email" value={draft.email} onChange={(v) => set("email", v)} testid="profile-email" />
              <Field label="Phone" value={draft.phone} onChange={(v) => set("phone", v)} testid="profile-phone" />
              <Field label="Alternate phone" value={draft.alternate_phone} onChange={(v) => set("alternate_phone", v)} testid="profile-alternate-phone" />
              <Field label="Location" value={draft.location} onChange={(v) => set("location", v)} testid="profile-location" />
              <Field label="City" value={draft.city} onChange={(v) => set("city", v)} testid="profile-city" />
              <Field label="State" value={draft.state} onChange={(v) => set("state", v)} testid="profile-state" />
              <Field label="Country" value={draft.country} onChange={(v) => set("country", v)} testid="profile-country" />
              <Field label="PIN / Postal code" value={draft.pin_code} onChange={(v) => set("pin_code", v)} testid="profile-pin-code" />
              <Field label="Preferred location" value={draft.preferred_location} onChange={(v) => set("preferred_location", v)} testid="profile-preferred-location" />
              <Field label="LinkedIn" value={draft.links.linkedin} onChange={(v) => setLink("linkedin", v)} placeholder="https://linkedin.com/in/..." testid="profile-linkedin" />
              <Field label="GitHub" value={draft.links.github} onChange={(v) => setLink("github", v)} placeholder="https://github.com/..." testid="profile-github" />
              <Field label="Portfolio" value={draft.links.portfolio} onChange={(v) => setLink("portfolio", v)} placeholder="https://" testid="profile-portfolio" />
              <Field label="Languages known (comma separated)" value={(draft.languages_known || []).join(", ")} onChange={(v) => set("languages_known", v.split(",").map((s) => s.trimStart()))} placeholder="English, Hindi" testid="profile-languages" />
              <div className="sm:col-span-2">
                <Field label="Address" value={draft.address} onChange={(v) => set("address", v)} testid="profile-address" />
              </div>
              <div className="sm:col-span-2">
                <Label className="mb-1 block text-xs text-muted-foreground">Achievements (one per line)</Label>
                <Textarea rows={2} value={(draft.achievements || []).join("\n")} onChange={(e) => set("achievements", e.target.value.split("\n"))} data-testid="profile-achievements" />
              </div>
              <div className="sm:col-span-2">
                <Label className="mb-1 block text-xs text-muted-foreground">Summary</Label>
                <Textarea rows={4} value={draft.summary} onChange={(e) => set("summary", e.target.value)} data-testid="profile-summary" />
              </div>
            </div>
          </Panel>
          <SkillsEditor skills={draft.skills} onChange={(v) => set("skills", v)} />
          {Object.keys(SECTIONS).map((s) => <ListEditor key={s} section={s} items={draft[s]} onChange={(v) => set(s, v)} />)}
        </div>
      )}
      {dirty && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 backdrop-blur lg:left-[248px]">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-8">
            <Notice tone="warn" testid="unsaved-notice">You have unsaved changes.</Notice>
            <div className="flex gap-2">
              <Button variant="ghost" onClick={() => setDraft(pick(q.data))} data-testid="profile-discard-button">Discard</Button>
              <Button onClick={save} disabled={saving} data-testid="profile-save-button">{saving ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Save className="mr-1.5 h-4 w-4" />}Save profile</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
