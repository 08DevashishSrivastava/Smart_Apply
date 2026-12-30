import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, FileText, Gauge, Layers, Puzzle, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useApi, errorMessage } from "@/lib/api";
import { EmptyState, ErrorState, LoadingBlock, PageHeader, Panel } from "@/components/common";

function Stat({ icon: Icon, label, value, meta, testid, pct }) {
  return (
    <div className="panel p-5 hover:border-[#3B4254]" data-testid={testid}>
      <div className="flex items-center gap-2 text-xs text-muted-foreground"><Icon className="h-3.5 w-3.5" />{label}</div>
      <div className="mt-3 font-mono text-[26px] font-medium tabular-nums tracking-tight">{value}</div>
      <div className="mt-1 truncate text-xs text-muted-foreground" title={meta}>{meta}</div>
      {pct !== undefined && <div className="mt-3 h-1 overflow-hidden rounded bg-secondary"><div className="h-full bg-blue-500 transition-all duration-700" style={{ width: `${pct}%` }} /></div>}
    </div>
  );
}

export default function Overview() {
  const api = useApi();
  const q = useQuery({ queryKey: ["overview"], queryFn: () => api("get", "/overview") });
  const d = q.data;
  return (
    <div data-testid="overview-page">
      <PageHeader eyebrow="Overview" title="Your application workspace" description="Live status of your profile, analyses and the browser assistant." />
      {q.isLoading && <LoadingBlock rows={5} />}
      {q.isError && <ErrorState message={errorMessage(q.error)} onRetry={q.refetch} />}
      {d && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat icon={Gauge} label="Profile completion" value={`${d.profile_completion}%`} meta={d.has_profile ? "Based on 11 profile checks" : "No profile data yet"} testid="stat-profile-completion" pct={d.profile_completion} />
            <Stat icon={FileText} label="Resume" value={d.resume ? "Parsed" : "None"} meta={d.resume ? d.resume.filename : "Upload one in My Profile"} testid="stat-resume-status" />
            <Stat icon={Layers} label="Skills" value={d.skills_count} meta={`${d.experience_years} years of experience from your dates`} testid="stat-skills-count" />
            <Stat icon={Sparkles} label="Latest match" value={d.latest_analysis ? `${d.latest_analysis.score}%` : "-"}
              meta={d.latest_analysis ? [d.latest_analysis.title, d.latest_analysis.company].filter(Boolean).join(" at ") : "No job analyzed yet"} testid="stat-latest-match-score" />
          </div>
          {!d.has_profile && (
            <EmptyState testid="overview-empty-profile" title="Start with your resume"
              description="Upload a PDF or DOCX resume. SmartApply extracts your profile, and you can correct anything before using it."
              action={<Button asChild data-testid="overview-upload-cta"><Link to="/profile">Upload resume <ArrowRight className="ml-1.5 h-4 w-4" /></Link></Button>} />
          )}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <Panel title="Application assistant" className="lg:col-span-7" testid="assistant-status-card">
              <dl className="divide-y divide-border text-sm">
                {[
                  ["AI answer generation", d.assistant.ai_configured ? "Available" : "Not configured"],
                  ["Active extension tokens", d.assistant.extension_tokens],
                  ["Extension last used", d.assistant.extension_last_used ? new Date(d.assistant.extension_last_used).toLocaleString() : "Never"],
                  ["Saved answers", d.answers_count],
                  ["Job analyses", d.analyses_count],
                ].map(([k, v]) => (
                  <div key={k} className="flex items-center justify-between py-2.5"><dt className="text-muted-foreground">{k}</dt><dd className="font-mono text-[13px]">{v}</dd></div>
                ))}
              </dl>
            </Panel>
            <Panel title="Next steps" className="lg:col-span-5">
              <div className="space-y-2">
                {[
                  { to: "/profile", label: "Review your extracted profile", icon: FileText, testid: "next-profile" },
                  { to: "/jobs", label: "Analyze a job description", icon: Gauge, testid: "next-jobs" },
                  { to: "/settings", label: d.assistant.extension_tokens ? "Manage extension tokens" : "Install and pair the extension", icon: Puzzle, testid: "next-extension" },
                ].map(({ to, label, icon: Icon, testid }) => (
                  <Link key={to} to={to} data-testid={testid} className="group flex items-center justify-between rounded-md border border-border px-3 py-2.5 text-sm transition-colors hover:border-[#3B4254] hover:bg-secondary">
                    <span className="flex items-center gap-2.5"><Icon className="h-4 w-4 text-muted-foreground" />{label}</span>
                    <ArrowRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                  </Link>
                ))}
              </div>
            </Panel>
          </div>
        </div>
      )}
    </div>
  );
}
