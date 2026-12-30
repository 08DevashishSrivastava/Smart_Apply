import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Copy, Download, KeyRound, Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { API, useApi, errorMessage } from "@/lib/api";
import { Chip, EmptyState, ErrorState, Notice, PageHeader, Panel } from "@/components/common";

function tokenState(t) {
  if (t.revoked_at) return ["revoked", "neutral"];
  if (new Date(t.expires_at) <= new Date()) return ["expired", "warn"];
  return ["active", "ok"];
}

export default function Settings() {
  const api = useApi();
  const qc = useQueryClient();
  const [name, setName] = useState("My Chrome");
  const [days, setDays] = useState("30");
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState(null);
  const tokens = useQuery({ queryKey: ["tokens"], queryFn: () => api("get", "/extension/tokens") });

  const create = async () => {
    setBusy(true);
    try {
      const t = await api("post", "/extension/tokens", { name: name.trim() || "Chrome extension", expires_in_days: Number(days) });
      setCreated(t);
      qc.invalidateQueries({ queryKey: ["tokens"] });
      qc.invalidateQueries({ queryKey: ["overview"] });
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const revoke = async (id) => {
    try { await api("delete", `/extension/tokens/${id}`); toast.success("Token revoked"); qc.invalidateQueries({ queryKey: ["tokens"] }); qc.invalidateQueries({ queryKey: ["overview"] }); } catch (e) { toast.error(errorMessage(e)); }
  };
  const copy = async (text, msg) => {
    try { await navigator.clipboard.writeText(text); toast.success(msg); } catch { toast.error("Clipboard access was blocked by the browser"); }
  };
  const serverUrl = process.env.REACT_APP_BACKEND_URL;

  return (
    <div data-testid="settings-page" className="space-y-6">
      <PageHeader eyebrow="Settings" title="Extension and access" description="Install the Chrome extension and pair it with a revocable, expiring access token." />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Panel title="1. Install the extension" className="lg:col-span-5" testid="install-card">
          <ol className="list-decimal space-y-2 pl-4 text-sm text-muted-foreground">
            <li>Download the extension package and unzip it.</li>
            <li>Open <code className="rounded bg-secondary px-1 text-foreground">chrome://extensions</code> and enable Developer mode.</li>
            <li>Click <span className="text-foreground">Load unpacked</span> and select the <code className="rounded bg-secondary px-1 text-foreground">smartapply-extension</code> folder.</li>
            <li>Pin SmartApply, open it, and paste a token from step 2.</li>
          </ol>
          <Button asChild className="mt-5 w-full" data-testid="download-extension-button"><a href={`${API}/extension/download`}><Download className="mr-1.5 h-4 w-4" />Download extension (.zip)</a></Button>
          <div className="mt-4 flex items-center justify-between gap-2 rounded-md border border-border px-3 py-2">
            <div className="min-w-0"><div className="text-xs text-muted-foreground">Server URL (pre-filled in the download)</div><div className="truncate font-mono text-xs" data-testid="server-url">{serverUrl}</div></div>
            <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => copy(serverUrl, "Server URL copied")} data-testid="copy-server-url" aria-label="Copy server URL"><Copy className="h-3.5 w-3.5" /></Button>
          </div>
        </Panel>
        <Panel title="2. Create an access token" className="lg:col-span-7" testid="token-create-card">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_150px_auto]">
            <Input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="Token name" data-testid="token-name-input" />
            <Select value={days} onValueChange={setDays}>
              <SelectTrigger data-testid="token-expiry-select"><SelectValue /></SelectTrigger>
              <SelectContent>{["7", "30", "90"].map((d) => <SelectItem key={d} value={d}>Expires in {d} days</SelectItem>)}</SelectContent>
            </Select>
            <Button onClick={create} disabled={busy} data-testid="generate-token-button">{busy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Plus className="mr-1.5 h-4 w-4" />}Generate</Button>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">Tokens are stored hashed on the server and shown only once. They can read and edit your profile but cannot create other tokens. Revoke a token if a device is lost.</p>
        </Panel>
      </div>
      <Panel title="Access tokens" testid="tokens-table">
        {tokens.isError && <ErrorState message={errorMessage(tokens.error)} onRetry={tokens.refetch} />}
        {tokens.data && !tokens.data.items.length && <EmptyState title="No tokens yet" description="Generate a token to pair the extension." testid="tokens-empty" />}
        {tokens.data?.items.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead><tr className="border-b border-border text-left text-xs text-muted-foreground"><th className="py-2 font-normal">Name</th><th className="font-normal">Token</th><th className="font-normal">Status</th><th className="font-normal">Expires</th><th className="font-normal">Last used</th><th /></tr></thead>
              <tbody className="divide-y divide-border">
                {tokens.data.items.map((t) => {
                  const [label, tone] = tokenState(t);
                  return (
                    <tr key={t.id} data-testid={`token-row-${t.id}`}>
                      <td className="py-2.5">{t.name}</td>
                      <td className="font-mono text-xs text-muted-foreground">{t.prefix}…</td>
                      <td><Chip tone={tone}>{label}</Chip></td>
                      <td className="text-xs text-muted-foreground">{new Date(t.expires_at).toLocaleDateString()}</td>
                      <td className="text-xs text-muted-foreground">{t.last_used_at ? new Date(t.last_used_at).toLocaleString() : "Never"}</td>
                      <td className="text-right">{label === "active" && <Button size="sm" variant="ghost" className="text-red-400 hover:bg-red-500/10 hover:text-red-300" onClick={() => revoke(t.id)} data-testid={`token-revoke-${t.id}`}>Revoke</Button>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      <Dialog open={!!created} onOpenChange={(o) => !o && setCreated(null)}>
        <DialogContent data-testid="token-created-dialog">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><KeyRound className="h-4 w-4" />Token created</DialogTitle>
            <DialogDescription>Copy it now and paste it in the extension Settings. You will not see it again.</DialogDescription>
          </DialogHeader>
          <div className="break-all rounded-md border border-border bg-background p-3 font-mono text-xs" data-testid="created-token-value">{created?.token}</div>
          <Notice tone="warn">Treat this like a password. Anyone with it can read your profile until it expires or you revoke it.</Notice>
          <DialogFooter>
            <Button onClick={() => copy(created.token, "Token copied to clipboard")} data-testid="copy-token-button"><Copy className="mr-1.5 h-4 w-4" />Copy token</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
