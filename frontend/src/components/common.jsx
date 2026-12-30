import { AlertTriangle, Inbox, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export function PageHeader({ eyebrow, title, description, actions }) {
  return (
    <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {eyebrow && <div className="eyebrow mb-2">{eyebrow}</div>}
        <h1 className="text-2xl font-semibold sm:text-[28px]">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Panel({ title, action, children, className, testid }) {
  return (
    <section className={cn("panel p-5", className)} data-testid={testid}>
      {(title || action) && (
        <div className="mb-4 flex items-center justify-between gap-3">
          {title && <h3 className="text-[15px] font-medium">{title}</h3>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

const TONES = {
  ok: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  warn: "border-amber-500/30 bg-amber-500/10 text-amber-300",
  bad: "border-red-500/30 bg-red-500/10 text-red-300",
  info: "border-blue-500/30 bg-blue-500/10 text-blue-300",
  neutral: "border-border bg-secondary text-foreground/90",
};

export function Chip({ tone = "neutral", children, onRemove, testid }) {
  return (
    <span data-testid={testid} className={cn("inline-flex max-w-full items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs", TONES[tone])}>
      <span className="truncate">{children}</span>
      {onRemove && (
        <button type="button" onClick={onRemove} className="text-muted-foreground transition-colors hover:text-red-400" aria-label={`Remove ${children}`}>
          ×
        </button>
      )}
    </span>
  );
}

export function Notice({ tone = "info", icon: Icon = AlertTriangle, children, testid }) {
  return (
    <div data-testid={testid} className={cn("flex gap-3 rounded-lg border px-4 py-3 text-sm", TONES[tone])}>
      <Icon className="mt-0.5 h-4 w-4 flex-none" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

export function ErrorState({ message, onRetry, testid = "error-state" }) {
  return (
    <Notice tone="bad" testid={testid}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span>{message}</span>
        {onRetry && (
          <Button size="sm" variant="outline" onClick={onRetry} data-testid={`${testid}-retry`}>
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Retry
          </Button>
        )}
      </div>
    </Notice>
  );
}

export function EmptyState({ title, description, action, testid }) {
  return (
    <div data-testid={testid} className="rounded-lg border border-dashed border-border px-6 py-10">
      <Inbox className="mb-3 h-5 w-5 text-muted-foreground" />
      <div className="font-medium">{title}</div>
      {description && <p className="mt-1 max-w-md text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function LoadingBlock({ rows = 4 }) {
  return (
    <div className="space-y-3" data-testid="loading-skeleton">
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-4 bg-secondary" style={{ width: `${92 - i * 11}%` }} />
      ))}
    </div>
  );
}

export function ScoreRing({ score, size = 96 }) {
  const r = 40;
  const c = 2 * Math.PI * r;
  const color = score >= 75 ? "#10B981" : score >= 50 ? "#F59E0B" : "#EF4444";
  return (
    <svg width={size} height={size} viewBox="0 0 96 96" data-testid="match-score-ring">
      <circle cx="48" cy="48" r={r} fill="none" stroke="#222631" strokeWidth="7" />
      <circle cx="48" cy="48" r={r} fill="none" stroke={color} strokeWidth="7" strokeLinecap="round"
        strokeDasharray={`${(c * score) / 100} ${c}`} transform="rotate(-90 48 48)" style={{ transition: "stroke-dasharray .6s ease" }} />
      <text x="48" y="54" textAnchor="middle" fill="#F3F5F7" fontSize="22" fontFamily="JetBrains Mono, monospace">{score}</text>
    </svg>
  );
}
