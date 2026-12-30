import { FileCheck2, ScanSearch, ShieldCheck } from "lucide-react";

const POINTS = [
  { icon: FileCheck2, title: "One profile, from your resume", text: "Parsed once, corrected by you, stored on the server." },
  { icon: ScanSearch, title: "Honest match analysis", text: "Required vs. preferred skills, gaps, and experience." },
  { icon: ShieldCheck, title: "You stay in control", text: "Every field is reviewed. Nothing is ever submitted for you." },
];

export default function AuthLayout({ children }) {
  return (
    <div className="flex min-h-screen">
      <aside className="hidden w-[44%] flex-col justify-between border-r border-border bg-card p-12 lg:flex">
        <div className="flex items-center gap-2.5 font-display text-[15px] font-semibold">
          <span className="grid h-7 w-7 place-items-center rounded-md border border-blue-500/40 bg-blue-500/10 text-blue-400">S</span>
          SmartApply AI
        </div>
        <div className="max-w-md">
          <h1 className="text-[34px] font-semibold leading-tight">Apply faster without giving up accuracy.</h1>
          <div className="mt-10 space-y-6">
            {POINTS.map(({ icon: Icon, title, text }) => (
              <div key={title} className="flex gap-4">
                <Icon className="mt-0.5 h-5 w-5 flex-none text-blue-400" />
                <div>
                  <div className="font-medium">{title}</div>
                  <div className="text-sm text-muted-foreground">{text}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="font-mono text-xs text-muted-foreground">Chrome extension · Manifest V3</div>
      </aside>
      <main className="flex flex-1 items-center justify-center px-4 py-12" data-testid="auth-page">
        {children}
      </main>
    </div>
  );
}
