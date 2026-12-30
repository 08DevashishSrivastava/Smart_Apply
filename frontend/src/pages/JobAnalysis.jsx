import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, ScanSearch, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useApi, errorMessage } from "@/lib/api";
import { Chip, EmptyState, ErrorState, Notice, PageHeader, Panel, ScoreRing } from "@/components/common";

const STATUS_TONE = { matched: "ok", partial: "warn", missing: "bad" };

function SkillTable({ title, items, testid }) {
  if (!items.length) return null;
  return (
    <div data-testid={testid}>
      <div className="eyebrow mb-2">{title}</div>
      <div className="divide-y divide-border rounded-md border border-border">
        {items.map((i) => (
          <div key={i.skill} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
            <span className="truncate">{i.skill}</span>
            <span className="flex items-center gap-2 text-xs text-muted-foreground">
              <span className="hidden truncate sm:inline">{i.evidence}</span>
              <Chip tone={STATUS_TONE[i.status]}>{i.status}{i.method !== "none" && i.method !== "exact" ? ` · ${i.method}` : ""}</Chip>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AnalysisResult({ a }) {
  const m = a.match;
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12" data-testid="analysis-result">
      <Panel className="lg:col-span-5" testid="match-score-card">
        <div className="flex items-center gap-5">
          <ScoreRing score={m.score} />
          <div className="min-w-0">
            <div className="truncate text-lg font-medium" data-testid="analysis-title">{a.title || "Untitled role"}</div>
            <div className="truncate text-sm text-muted-foreground" data-testid="analysis-company">{[a.company, a.location].filter(Boolean).join(" · ") || "Company not detected"}</div>
            <div className="mt-1 text-xs text-muted-foreground">{a.method === "ai" ? "Requirements extracted by AI" : "Requirements extracted by rules (AI unavailable)"}</div>
          </div>
        </div>
        {!m.has_profile && <div className="mt-4"><Notice tone="warn">Your profile is empty, so the score is 0. Upload a resume first.</Notice></div>}
        <dl className="mt-5 space-y-2 text-sm">
          {[["Required skills", m.breakdown.required], ["Preferred skills", m.breakdown.preferred], ["Experience", m.breakdown.experience]].map(([k, v]) => (
            <div key={k}>
              <div className="flex justify-between"><dt className="text-muted-foreground">{k}</dt><dd className="font-mono">{v === null ? "n/a" : `${v}%`}</dd></div>
              {v !== null && <div className="mt-1 h-1 rounded bg-secondary"><div className="h-full rounded bg-blue-500" style={{ width: `${v}%` }} /></div>}
            </div>
          ))}
        </dl>
        {m.experience.required_years && <p className="mt-4 text-xs text-muted-foreground">Requires {m.experience.required_years}+ years · your profile shows {m.experience.candidate_years} years.</p>}
        {m.category_scores.length > 0 && (
          <div className="mt-5">
            <div className="eyebrow mb-2">By category</div>
            <div className="space-y-1.5">
              {m.category_scores.map((c) => (
                <div key={c.category} className="flex items-center justify-between text-xs"><span className="text-muted-foreground">{c.category} ({c.count})</span><span className="font-mono">{c.score}%</span></div>
              ))}
            </div>
          </div>
        )}
      </Panel>
      <div className="space-y-5 lg:col-span-7">
        {a.summary && <Panel title="Summary"><p className="text-sm leading-relaxed text-foreground/90" data-testid="analysis-summary">{a.summary}</p></Panel>}
        <Panel title="Skills">
          <div className="space-y-5">
            <SkillTable title="Required" items={m.required} testid="required-skills" />
            <SkillTable title="Preferred" items={m.preferred} testid="preferred-skills" />
            {!m.required.length && !m.preferred.length && <p className="text-sm text-muted-foreground">No explicit skills were found in this description.</p>}
          </div>
        </Panel>
        {m.gaps.length > 0 && (
          <Panel title="Skill gap analysis" testid="skill-gaps">
            <ul className="space-y-2 text-sm">
              {m.gaps.map((g) => (
                <li key={g.skill} className="flex gap-3"><Chip tone={g.priority === "high" ? "bad" : g.priority === "medium" ? "warn" : "neutral"}>{g.priority}</Chip><span><span className="font-medium">{g.skill}</span> <span className="text-muted-foreground">{g.note}</span></span></li>
              ))}
            </ul>
          </Panel>
        )}
      </div>
    </div>
  );
}

export default function JobAnalysis() {
  const api = useApi();
  const qc = useQueryClient();
  const [form, setForm] = useState({ text: "", title: "", company: "" });
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const history = useQuery({ queryKey: ["analyses"], queryFn: () => api("get", "/job/analyses?limit=20") });

  const analyze = async () => {
    if (form.text.trim().length < 50) return setError("Job description must be at least 50 characters.");
    setBusy(true);
    setError("");
    try {
      const a = await api("post", "/job/analyze", { text: form.text.trim(), title: form.title, company: form.company }, { timeout: 120000 });
      setResult(a);
      qc.invalidateQueries({ queryKey: ["analyses"] });
      qc.invalidateQueries({ queryKey: ["overview"] });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const open = async (id) => {
    try { setResult(await api("get", `/job/analyses/${id}`)); window.scrollTo({ top: 0, behavior: "smooth" }); } catch (e) { toast.error(errorMessage(e)); }
  };
  const remove = async (id) => {
    try { await api("delete", `/job/analyses/${id}`); if (result?.id === id) setResult(null); qc.invalidateQueries({ queryKey: ["analyses"] }); qc.invalidateQueries({ queryKey: ["overview"] }); toast.success("Analysis deleted"); } catch (e) { toast.error(errorMessage(e)); }
  };

  return (
    <div data-testid="job-analysis-page" className="space-y-6">
      <PageHeader eyebrow="Job Analysis" title="Match a job against your profile" description="Paste a job description here, or use the extension to extract it from the job page." />
      <Panel testid="jd-input-card">
        <div className="space-y-3">
          <Textarea rows={9} value={form.text} maxLength={50000} onChange={(e) => setForm({ ...form, text: e.target.value })} placeholder="Paste the full job description..." data-testid="jd-textarea-input" />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_1fr_auto]">
            <Input value={form.title} maxLength={200} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Job title (optional)" data-testid="jd-title-input" />
            <Input value={form.company} maxLength={200} onChange={(e) => setForm({ ...form, company: e.target.value })} placeholder="Company (optional)" data-testid="jd-company-input" />
            <Button onClick={analyze} disabled={busy} data-testid="analyze-jd-button">{busy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <ScanSearch className="mr-1.5 h-4 w-4" />}Analyze match</Button>
          </div>
          <div className="text-right font-mono text-[11px] text-muted-foreground">{form.text.length.toLocaleString()} / 50,000</div>
          {error && <ErrorState message={error} testid="analyze-error" />}
        </div>
      </Panel>
      {result && <AnalysisResult a={result} />}
      <Panel title="Recent analyses" testid="analysis-history">
        {history.isError && <ErrorState message={errorMessage(history.error)} onRetry={history.refetch} />}
        {history.data && !history.data.items.length && <EmptyState title="No analyses yet" description="Your analyzed jobs appear here." testid="analysis-history-empty" />}
        <div className="divide-y divide-border">
          {history.data?.items.map((a) => (
            <div key={a.id} className="flex items-center justify-between gap-3 py-2.5" data-testid={`analysis-row-${a.id}`}>
              <button className="min-w-0 flex-1 text-left transition-colors hover:text-blue-300" onClick={() => open(a.id)}>
                <div className="truncate text-sm">{a.title || "Untitled role"} <span className="text-muted-foreground">{a.company && `· ${a.company}`}</span></div>
                <div className="text-xs text-muted-foreground">{new Date(a.created_at).toLocaleString()}</div>
              </button>
              <span className="font-mono text-sm">{a.match.score}%</span>
              <Button size="icon" variant="ghost" className="h-8 w-8 text-muted-foreground hover:text-red-400" onClick={() => remove(a.id)} aria-label="Delete analysis" data-testid={`analysis-delete-${a.id}`}><Trash2 className="h-3.5 w-3.5" /></Button>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}
