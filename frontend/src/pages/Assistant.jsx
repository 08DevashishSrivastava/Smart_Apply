import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Copy, Loader2, MousePointerClick, ShieldCheck, Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useApi, errorMessage } from "@/lib/api";
import { Chip, EmptyState, ErrorState, Notice, PageHeader, Panel } from "@/components/common";

const EXAMPLES = ["Tell us about yourself.", "Why do you want to work here?", "Describe a project you are proud of.", "What are your strengths?", "Why should we hire you?"];

function AnswerResult({ r }) {
  const [text, setText] = useState(r.answer);
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); toast.success("Answer copied to clipboard"); } catch { toast.error("Clipboard access was blocked by the browser"); }
  };
  return (
    <div className="space-y-3" data-testid="answer-result">
      {r.warnings.map((w) => <Notice key={w} tone="warn" testid="answer-warning">{w}</Notice>)}
      {r.unsupported_claims.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5" data-testid="unsupported-claims">
          <span className="text-xs text-muted-foreground">Needs verification:</span>
          {r.unsupported_claims.map((c) => <Chip key={c.claim} tone="bad">{c.claim}</Chip>)}
        </div>
      )}
      {r.answer && (
        <>
          <Textarea rows={9} value={text} onChange={(e) => setText(e.target.value)} data-testid="answer-textarea" className="leading-relaxed" />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <Chip tone={r.grounded ? "ok" : "warn"} testid="answer-grounded-badge">{r.grounded ? "Grounded in your profile" : "Needs review"}</Chip>
              <span>Type: {r.category.replace("_", " ")}</span>
              {r.regenerated && <span>· regenerated in strict mode</span>}
              <span className="font-mono">· {text.split(/\s+/).filter(Boolean).length} words</span>
            </div>
            <Button variant="outline" onClick={copy} data-testid="answer-copy-button"><Copy className="mr-1.5 h-4 w-4" />Copy answer</Button>
          </div>
          {r.evidence.length > 0 && (
            <div className="flex flex-wrap gap-1.5" data-testid="answer-evidence">
              <span className="text-xs text-muted-foreground">Evidence used:</span>
              {r.evidence.map((e, i) => <Chip key={i} tone="info">{e.type}: {e.text}</Chip>)}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default function Assistant() {
  const api = useApi();
  const qc = useQueryClient();
  const [question, setQuestion] = useState("");
  const [jobId, setJobId] = useState("none");
  const [words, setWords] = useState("150");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const analyses = useQuery({ queryKey: ["analyses"], queryFn: () => api("get", "/job/analyses?limit=20") });
  const answers = useQuery({ queryKey: ["answers"], queryFn: () => api("get", "/ai/answers?limit=20") });

  const generate = async () => {
    if (question.trim().length < 5) return setError("Type a question of at least 5 characters.");
    setBusy(true); setError(""); setResult(null);
    try {
      const r = await api("post", "/ai/application-answer", { question: question.trim(), job_analysis_id: jobId === "none" ? null : jobId, max_words: Number(words) }, { timeout: 120000 });
      setResult(r);
      qc.invalidateQueries({ queryKey: ["answers"] });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const remove = async (id) => {
    try { await api("delete", `/ai/answers/${id}`); qc.invalidateQueries({ queryKey: ["answers"] }); } catch (e) { toast.error(errorMessage(e)); }
  };

  return (
    <div data-testid="assistant-page" className="space-y-6">
      <PageHeader eyebrow="Application Assistant" title="Grounded answers and form autofill" description="Answers use only facts from your profile. Unsupported claims are detected and flagged before you use them." />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Panel title="Generate answer" className="lg:col-span-8" testid="answer-generator">
          <div className="space-y-3">
            <Textarea rows={3} maxLength={1000} value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Paste the application question" data-testid="question-input" />
            <div className="flex flex-wrap gap-1.5">
              {EXAMPLES.map((q) => (
                <button key={q} onClick={() => setQuestion(q)} className="rounded-md border border-border px-2 py-1 text-xs text-muted-foreground transition-colors hover:border-[#3B4254] hover:text-foreground" data-testid={`example-${q.slice(0, 12).replace(/\W/g, "")}`}>{q}</button>
              ))}
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_140px_auto]">
              <Select value={jobId} onValueChange={setJobId}>
                <SelectTrigger data-testid="answer-job-select"><SelectValue placeholder="Job context" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No job context</SelectItem>
                  {analyses.data?.items.map((a) => <SelectItem key={a.id} value={a.id}>{a.title || "Untitled"}{a.company ? ` · ${a.company}` : ""}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={words} onValueChange={setWords}>
                <SelectTrigger data-testid="answer-length-select"><SelectValue /></SelectTrigger>
                <SelectContent>{["80", "150", "250"].map((w) => <SelectItem key={w} value={w}>~{w} words</SelectItem>)}</SelectContent>
              </Select>
              <Button onClick={generate} disabled={busy} data-testid="generate-answer-button">{busy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Sparkles className="mr-1.5 h-4 w-4" />}Generate</Button>
            </div>
            {error && <ErrorState message={error} testid="answer-error" />}
            {result && <AnswerResult key={result.id || result.answer} r={result} />}
          </div>
        </Panel>
        <Panel title="Form autofill" className="lg:col-span-4" testid="autofill-info">
          <ol className="space-y-3 text-sm text-muted-foreground">
            <li className="flex gap-2.5"><MousePointerClick className="mt-0.5 h-4 w-4 flex-none text-blue-400" />Open an application form and click the SmartApply extension icon.</li>
            <li className="flex gap-2.5"><Sparkles className="mt-0.5 h-4 w-4 flex-none text-blue-400" />Scan the page. Each field shows a proposed value with high, medium or low confidence.</li>
            <li className="flex gap-2.5"><ShieldCheck className="mt-0.5 h-4 w-4 flex-none text-blue-400" />Select the fields to fill. Sensitive questions, consent boxes and Submit buttons are never touched.</li>
          </ol>
          <Button asChild variant="outline" className="mt-5 w-full" data-testid="practice-form-link"><a href="/practice/application.html" target="_blank" rel="noopener">Open practice application form</a></Button>
        </Panel>
      </div>
      <Panel title="Saved answers" testid="answers-history">
        {answers.isError && <ErrorState message={errorMessage(answers.error)} onRetry={answers.refetch} />}
        {answers.data && !answers.data.items.length && <EmptyState title="No answers yet" description="Generated answers are saved here so you can reuse them." testid="answers-empty" />}
        <div className="divide-y divide-border">
          {answers.data?.items.map((a) => (
            <details key={a.id} className="group py-3" data-testid={`answer-row-${a.id}`}>
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3">
                <span className="truncate text-sm">{a.question}</span>
                <span className="flex flex-none items-center gap-2">
                  <Chip tone={a.grounded ? "ok" : "warn"}>{a.grounded ? "grounded" : "review"}</Chip>
                  <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-red-400" onClick={(e) => { e.preventDefault(); remove(a.id); }} aria-label="Delete answer" data-testid={`answer-delete-${a.id}`}><Trash2 className="h-3.5 w-3.5" /></Button>
                </span>
              </summary>
              <p className="mt-2 whitespace-pre-wrap text-sm text-foreground/85">{a.answer}</p>
            </details>
          ))}
        </div>
      </Panel>
    </div>
  );
}
