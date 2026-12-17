/**
 * /super-admin — platform owner console: institutions, first admins, suspension, usage.
 */
import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Pencil, Trash2 } from "lucide-react";
import { api, errorText, AdminPermissions, InstitutionRow, linesToList } from "@/lib/adminApi";
import { useTenant } from "@/lib/tenant";
import { Badge, Field, Notice, SectionTitle, selectClass, textareaClass } from "./ui";

const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);

const DEFAULT_PERMISSIONS: AdminPermissions = {
  tabs: { syllabus: true, rubrics: true, prompts: true, users: true, settings: true },
  programs: { canAdd: true, canEdit: true, canDelete: true },
  phases: { canAdd: true, canEdit: true, canDelete: true },
  videos: { canAdd: true, canEdit: true, canDelete: true },
  rubrics: { canAdd: true, canEdit: true, canDelete: true },
  prompts: { canAdd: true, canEdit: true, canDelete: true },
  users: { visible: true, canAdd: true, canEdit: true, canDelete: true },
  settings: { canEdit: true },
};

const TAB_TOOLTIPS: Record<keyof AdminPermissions["tabs"], string> = {
  syllabus: "Show or hide the Syllabus tab for institution admins.",
  rubrics: "Show or hide the Rubrics tab for institution admins.",
  prompts: "Show or hide the Prompts tab for institution admins.",
  users: "Show or hide the Users tab for institution admins.",
  settings: "Show or hide the Settings & usage tab for institution admins.",
};

const AREA_TOOLTIPS: Record<"programs" | "phases" | "videos" | "rubrics" | "prompts", string> = {
  programs: "Program is a course or batch, such as an MBA batch or School of Programming.",
  phases: "Phase is a learning stage or module inside a program.",
  videos: "Video means a concept or project video assignment inside a phase. It does not manage student-recorded uploads.",
  rubrics: "Rubric controls scoring criteria and performance levels used for evaluations.",
  prompts: "Prompt is the AI instruction template used to evaluate concept or project videos.",
};

const ACTION_TOOLTIPS: Record<"canAdd" | "canEdit" | "canDelete", string> = {
  canAdd: "Allow the institution admin to create new items.",
  canEdit: "Allow the institution admin to change existing items.",
  canDelete: "Allow the institution admin to deactivate or remove items.",
};

interface PlatformIntegration {
  key: string;
  name: string;
  description: string;
  baseUrl: string;
  enabled: boolean;
  authType: "bearer" | "api_key_header" | "none";
  authHeaderName: string;
  modelName: string | null;
  hasSecret: boolean;
  updatedBy: string | null;
  updatedAt: string | null;
}

interface IntegrationTestResult { reachable: boolean; authenticated: boolean | null; statusCode: number | null; message: string }
interface RoadmapToolSuggestion {
  id: string;
  toolName: string;
  whatItDoes: string;
  helpfulForGoals: string[];
  learnerBenefit: string;
  priority: "high" | "medium" | "low";
  status: "proposed" | "building" | "available" | "deferred";
  createdBy: string;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
}

const EMPTY_TOOL_SUGGESTION = {
  toolName: "",
  whatItDoes: "",
  helpfulForGoals: "",
  learnerBenefit: "",
  priority: "medium" as const,
  status: "proposed" as const,
};

function RoadmapToolCatalog() {
  const qc = useQueryClient();
  const suggestions = useQuery({
    queryKey: ["super", "roadmap-tool-suggestions"],
    queryFn: () => api<RoadmapToolSuggestion[]>("/api/super/roadmap-tool-suggestions"),
  });
  const [form, setForm] = useState(EMPTY_TOOL_SUGGESTION);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const resetForm = () => {
    setForm(EMPTY_TOOL_SUGGESTION);
    setEditingId(null);
  };

  const save = async () => {
    setBusy(true); setError(""); setNotice("");
    try {
      const payload = { ...form, helpfulForGoals: linesToList(form.helpfulForGoals) };
      await api(
        editingId ? `/api/super/roadmap-tool-suggestions/${editingId}` : "/api/super/roadmap-tool-suggestions",
        editingId ? "PATCH" : "POST",
        payload,
      );
      await qc.invalidateQueries({ queryKey: ["super", "roadmap-tool-suggestions"] });
      setNotice(editingId ? "Tool proposal updated." : "Tool proposal added.");
      resetForm();
    } catch (cause) {
      setError(errorText(cause));
    } finally { setBusy(false); }
  };

  const edit = (suggestion: RoadmapToolSuggestion) => {
    setEditingId(suggestion.id);
    setForm({
      toolName: suggestion.toolName,
      whatItDoes: suggestion.whatItDoes,
      helpfulForGoals: suggestion.helpfulForGoals.join("\n"),
      learnerBenefit: suggestion.learnerBenefit,
      priority: suggestion.priority,
      status: suggestion.status,
    });
    setError(""); setNotice("");
  };

  const remove = async (suggestion: RoadmapToolSuggestion) => {
    if (!window.confirm(`Delete the ${suggestion.toolName} proposal?`)) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await api(`/api/super/roadmap-tool-suggestions/${suggestion.id}`, "DELETE");
      await qc.invalidateQueries({ queryKey: ["super", "roadmap-tool-suggestions"] });
      if (editingId === suggestion.id) resetForm();
      setNotice("Tool proposal deleted.");
    } catch (cause) {
      setError(errorText(cause));
    } finally { setBusy(false); }
  };

  return (
    <Card className="p-6 space-y-4">
      <div>
        <SectionTitle>Roadmap tool ideas</SectionTitle>
        <p className="text-sm text-muted-foreground font-bold">A private super-admin catalog of integrations that could help learners make progress toward their goals. Current roadmap activities use video recording, upload, and evaluation.</p>
      </div>
      {error && <Notice kind="error">{error}</Notice>}
      {notice && <Notice kind="ok">{notice}</Notice>}
      {suggestions.isLoading && <p>Loading tool ideas…</p>}
      {suggestions.isError && <Notice kind="error">{errorText(suggestions.error)}</Notice>}
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Tool name">
          <Input value={form.toolName} maxLength={120} onChange={(event) => setForm({ ...form, toolName: event.target.value })} placeholder="e.g. Interview practice simulator" />
        </Field>
        <Field label="What it should do">
          <textarea className={textareaClass} rows={3} maxLength={2000} value={form.whatItDoes} onChange={(event) => setForm({ ...form, whatItDoes: event.target.value })} />
        </Field>
        <Field label="Helpful for goals" hint="One goal area per line">
          <textarea className={textareaClass} rows={3} maxLength={1000} value={form.helpfulForGoals} onChange={(event) => setForm({ ...form, helpfulForGoals: event.target.value })} placeholder="career\ncommunication" />
        </Field>
        <Field label="Expected learner benefit">
          <textarea className={textareaClass} rows={3} maxLength={1000} value={form.learnerBenefit} onChange={(event) => setForm({ ...form, learnerBenefit: event.target.value })} />
        </Field>
        <Field label="Priority">
          <select className={selectClass} value={form.priority} onChange={(event) => setForm({ ...form, priority: event.target.value as RoadmapToolSuggestion["priority"] })}>
            <option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option>
          </select>
        </Field>
        <Field label="Build status">
          <select className={selectClass} value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value as RoadmapToolSuggestion["status"] })}>
            <option value="proposed">Proposed</option><option value="building">Building</option><option value="available">Available</option><option value="deferred">Deferred</option>
          </select>
        </Field>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={busy || form.toolName.trim().length < 2 || form.whatItDoes.trim().length < 10 || linesToList(form.helpfulForGoals).length === 0 || form.learnerBenefit.trim().length < 10} onClick={() => void save()}>
          {busy ? "Saving…" : editingId ? "Save changes" : "Add tool idea"}
        </Button>
        {editingId && <Button type="button" variant="outline" disabled={busy} onClick={resetForm}>Cancel edit</Button>}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="border-b-4 border-foreground text-left">
            <th className="p-2">Tool</th><th className="p-2">What it does</th><th className="p-2">Helpful for goals</th>
            <th className="p-2">Learner benefit</th><th className="p-2">Priority / status</th><th className="p-2">Actions</th>
          </tr></thead>
          <tbody>
            {(suggestions.data ?? []).map((suggestion) => <tr key={suggestion.id} className="border-b border-muted align-top">
              <td className="p-2 font-bold">{suggestion.toolName}</td>
              <td className="p-2 min-w-64 whitespace-pre-wrap">{suggestion.whatItDoes}</td>
              <td className="p-2 min-w-40">{suggestion.helpfulForGoals.join(", ")}</td>
              <td className="p-2 min-w-56 whitespace-pre-wrap">{suggestion.learnerBenefit}</td>
              <td className="p-2"><Badge tone={suggestion.priority === "high" ? "warn" : "muted"}>{suggestion.priority}</Badge><div className="mt-1 capitalize">{suggestion.status}</div></td>
              <td className="p-2"><div className="flex gap-2">
                <Button type="button" size="sm" variant="outline" disabled={busy} title="Edit tool idea" onClick={() => edit(suggestion)}><Pencil className="h-4 w-4" aria-hidden="true" /><span className="sr-only">Edit</span></Button>
                <Button type="button" size="sm" variant="outline" disabled={busy} title="Delete tool idea" onClick={() => void remove(suggestion)}><Trash2 className="h-4 w-4" aria-hidden="true" /><span className="sr-only">Delete</span></Button>
              </div></td>
            </tr>)}
            {!suggestions.isLoading && !suggestions.isError && !suggestions.data?.length && <tr><td className="p-3 text-muted-foreground" colSpan={6}>No tool ideas have been added.</td></tr>}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function IntegrationCard({
  integration,
  busy,
  save,
}: {
  integration: PlatformIntegration;
  busy: boolean;
  save: (key: string, body: Record<string, unknown>) => Promise<void>;
}) {
  const [baseUrl, setBaseUrl] = useState(integration.baseUrl);
  const [enabled, setEnabled] = useState(integration.enabled);
  const [authType, setAuthType] = useState<PlatformIntegration["authType"]>(integration.authType);
  const [authHeaderName, setAuthHeaderName] = useState(integration.authHeaderName);
  const [modelName, setModelName] = useState(integration.modelName ?? "");
  const [secret, setSecret] = useState("");
  const [removeSecret, setRemoveSecret] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<IntegrationTestResult | null>(null);
  const [testError, setTestError] = useState("");

  const testConnection = async () => {
    setTesting(true); setTestError(""); setTestResult(null);
    try {
      setTestResult(await api<IntegrationTestResult>(`/api/super/integrations/${integration.key}/test`, "POST", {}));
    } catch (cause) { setTestError(errorText(cause)); }
    finally { setTesting(false); }
  };

  return (
    <Card className="p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-black">{integration.name}</h3>
          <p className="text-sm text-muted-foreground">{integration.description}</p>
        </div>
        <label className="inline-flex items-center gap-2 font-bold">
          <input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} />
          Enabled
        </label>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="API base URL" hint="Use HTTPS. Do not include credentials, query parameters, or API keys in the URL.">
          <Input type="url" value={baseUrl} onChange={(event) => setBaseUrl(event.target.value)} placeholder="https://api.example.com/v1" />
        </Field>
        <Field label="Authentication">
          <select className={selectClass} value={authType} onChange={(event) => setAuthType(event.target.value as PlatformIntegration["authType"])}>
            <option value="bearer">Bearer token</option>
            <option value="api_key_header">API key in header</option>
            <option value="none">No authentication</option>
          </select>
        </Field>
        {authType === "api_key_header" && (
          <Field label="Credential header name" hint="For example: x-api-key">
            <Input value={authHeaderName} onChange={(event) => setAuthHeaderName(event.target.value)} placeholder="x-api-key" />
          </Field>
        )}
        {integration.key === "deepseek" && (
          <Field label="Model name" hint="Provider model identifier. Defaults to deepseek-chat if blank.">
            <Input value={modelName} onChange={(event) => setModelName(event.target.value)} placeholder="deepseek-chat" />
          </Field>
        )}
        {authType !== "none" && (
          <Field label={integration.hasSecret ? "Replace API credential (optional)" : "API credential"} hint={integration.hasSecret ? "A credential is saved. Leave blank to keep it; it cannot be viewed again." : "Stored encrypted; never returned by the API."}>
            <Input type="password" autoComplete="new-password" value={secret} onChange={(event) => { setSecret(event.target.value); setRemoveSecret(false); }} placeholder={integration.hasSecret ? "Saved credential is masked" : "Enter credential"} />
            {integration.hasSecret && (
              <label className="mt-2 inline-flex items-center gap-2 text-sm font-bold">
                <input type="checkbox" checked={removeSecret} onChange={(event) => { setRemoveSecret(event.target.checked); setSecret(""); }} />
                Remove saved credential
              </label>
            )}
          </Field>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          {integration.updatedAt ? `Updated by ${integration.updatedBy ?? "Superadmin"} · ${new Date(integration.updatedAt).toLocaleString()}` : "Not configured"}
          {integration.hasSecret && !removeSecret ? " · credential saved" : ""}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={busy || testing || !integration.updatedAt} onClick={() => void testConnection()}>
            {testing ? "Testing…" : "Test saved connection"}
          </Button>
          <Button disabled={busy || !baseUrl.trim() || (enabled && authType !== "none" && !integration.hasSecret && !secret.trim()) || (removeSecret && enabled && authType !== "none")} onClick={() => {
            setTestResult(null); setTestError("");
            return save(integration.key, {
              baseUrl: baseUrl.trim(), enabled, authType, authHeaderName: authHeaderName.trim() || "Authorization",
              ...(integration.key === "deepseek" ? { modelName: modelName.trim() } : {}),
              ...(secret.trim() ? { secret: secret.trim() } : {}), ...(removeSecret ? { removeSecret: true } : {}),
            });
          }}>
            {busy ? "Saving…" : "Save integration"}
          </Button>
        </div>
      </div>
      {testResult && <p role="status" className={`text-sm font-bold ${testResult.reachable && testResult.authenticated !== false ? "text-green-700" : "text-amber-700"}`}>
        {testResult.message}{testResult.statusCode ? ` (HTTP ${testResult.statusCode})` : ""}
      </p>}
      {testError && <p role="alert" className="text-sm font-bold text-destructive">{testError}</p>}
      {!integration.updatedAt && <p className="text-xs text-muted-foreground">Save settings before running the connection test. The test does not send arbitrary URLs or display provider response bodies.</p>}
    </Card>
  );
}

function PermissionRow({ row, busy, save }: {
  row: InstitutionRow;
  busy: boolean;
  save: (next: AdminPermissions) => Promise<void>;
}) {
  const p: AdminPermissions = {
    ...DEFAULT_PERMISSIONS,
    ...row.adminPermissions,
    tabs: { ...DEFAULT_PERMISSIONS.tabs, ...row.adminPermissions?.tabs },
    programs: { ...DEFAULT_PERMISSIONS.programs, ...row.adminPermissions?.programs },
    phases: { ...DEFAULT_PERMISSIONS.phases, ...row.adminPermissions?.phases },
    videos: { ...DEFAULT_PERMISSIONS.videos, ...row.adminPermissions?.videos },
    rubrics: { ...DEFAULT_PERMISSIONS.rubrics, ...row.adminPermissions?.rubrics },
    prompts: { ...DEFAULT_PERMISSIONS.prompts, ...row.adminPermissions?.prompts },
    users: { ...DEFAULT_PERMISSIONS.users, ...row.adminPermissions?.users, ...row.adminUserPermissions },
    settings: { ...DEFAULT_PERMISSIONS.settings, ...row.adminPermissions?.settings },
  };

  const PermissionToggle = ({ label, checked, onChange, tooltip }: { label: string; checked: boolean; onChange: (value: boolean) => void; tooltip: string }) => (
    <label className="inline-flex items-center gap-2 font-bold" title={tooltip}>
      <input type="checkbox" checked={checked} disabled={busy} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );

  return (
    <tr className="border-b-4 border-foreground align-top">
      <td className="p-2">
        <div className="font-bold">{row.name}</div>
        <div className="text-xs text-muted-foreground">{row.slug}</div>
      </td>
      <td className="p-2">
        <div className="space-y-3">
          <div>
            <div className="font-black uppercase text-xs mb-1">Tabs</div>
            <div className="flex flex-wrap gap-3">
              {(Object.keys(p.tabs) as (keyof typeof p.tabs)[]).map((key) => (
                <PermissionToggle key={key} label={key} checked={p.tabs[key]} tooltip={TAB_TOOLTIPS[key]}
                  onChange={(value) => save({ ...p, tabs: { ...p.tabs, [key]: value } })} />
              ))}
            </div>
          </div>
          {(["programs", "phases", "videos", "rubrics", "prompts"] as const).map((area) => (
            <div key={area}>
              <div className="font-black uppercase text-xs mb-1" title={AREA_TOOLTIPS[area]}>{area}</div>
              <div className="flex flex-wrap gap-3">
                {(["canAdd", "canEdit", "canDelete"] as const).map((key) => (
                  <PermissionToggle key={key} label={key.replace("can", "")} checked={p[area][key]} tooltip={`${AREA_TOOLTIPS[area]} ${ACTION_TOOLTIPS[key]}`}
                    onChange={(value) => save({ ...p, [area]: { ...p[area], [key]: value } })} />
                ))}
              </div>
            </div>
          ))}
        </div>
      </td>
      <td className="p-2">
        <div className="space-y-3">
          <div>
            <div className="font-black uppercase text-xs mb-1">Users</div>
            <div className="flex flex-wrap gap-3">
              <PermissionToggle label="Visible" checked={p.users.visible} tooltip="Show or hide the Users tab for institution admins."
                onChange={(value) => save({ ...p, users: { ...p.users, visible: value } })} />
              {(["canAdd", "canEdit", "canDelete"] as const).map((key) => (
                <PermissionToggle key={key} label={key.replace("can", "")} checked={p.users[key]} tooltip={`${ACTION_TOOLTIPS[key]} This applies to institution user memberships.`}
                  onChange={(value) => save({ ...p, users: { ...p.users, [key]: value } })} />
              ))}
            </div>
          </div>
          <div>
            <div className="font-black uppercase text-xs mb-1">Settings</div>
            <PermissionToggle label="Edit" checked={p.settings.canEdit} tooltip="Allow institution admins to edit institution name, logo, domains, exclusions, and settings."
              onChange={(value) => save({ ...p, settings: { canEdit: value } })} />
          </div>
        </div>
      </td>
    </tr>
  );
}

export default function SuperAdminPage() {
  const { me, switchInstitution } = useTenant();
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ["super", "institutions"], enabled: !!me?.isSuperAdmin, queryFn: () => api<InstitutionRow[]>("/api/super/institutions") });
  const integrations = useQuery({ queryKey: ["super", "integrations"], enabled: !!me?.isSuperAdmin, queryFn: () => api<PlatformIntegration[]>("/api/super/integrations") });

  const [form, setForm] = useState({ name: "", slug: "", type: "college", domains: "", adminEmail: "", cloneFrom: "" });
  const [slugTouched, setSlugTouched] = useState(false);
  const [addAdmin, setAddAdmin] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<string>) => {
    setBusy(true); setError(""); setNotice("");
    try {
      setNotice(await fn());
      await qc.invalidateQueries({ queryKey: ["super"] });
      await qc.invalidateQueries({ queryKey: ["admin", "settings"] });
      await qc.invalidateQueries({ queryKey: ["admin", "users"] });
    } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  };

  if (!me?.isSuperAdmin) {
    return (
      <div className="min-h-screen flex flex-col bg-background">
        <Header />
        <main className="container mx-auto px-4 py-12 flex-1">
          <Card className="max-w-xl mx-auto p-8 text-center">
            <h1 className="text-2xl font-black mb-2">Super admins only</h1>
            <Link to="/" className="underline font-bold">Back to home</Link>
          </Card>
        </main>
        <Footer />
      </div>
    );
  }

  const rows = list.data ?? [];
  const totals = rows.reduce((a, r) => ({ students: a.students + r.students, evaluations: a.evaluations + r.evaluations, tokens: a.tokens + Number(r.tokens_30d) }), { students: 0, evaluations: 0, tokens: 0 });

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Header />
      <main className="container mx-auto px-4 py-8 flex-1 space-y-6">
        <div>
          <h1 className="text-4xl font-black uppercase">Super admin</h1>
          <p className="font-bold text-muted-foreground">All institutions on the platform</p>
        </div>
        <Notice kind="error">{error}</Notice>
        <Notice kind="ok">{notice}</Notice>

        <Card className="p-6 space-y-4">
          <div>
            <SectionTitle>Platform integrations</SectionTitle>
            <p className="text-sm text-muted-foreground font-bold">Shared API endpoints for all institutions. Credentials are encrypted on the server and can only be replaced or removed.</p>
          </div>
          {integrations.isLoading && <p>Loading integrations…</p>}
          {integrations.isError && <Notice kind="error">{errorText(integrations.error)}</Notice>}
          <div className="grid gap-4">
            {(integrations.data ?? []).map((integration) => (
              <IntegrationCard key={`${integration.key}:${integration.updatedAt ?? "new"}`} integration={integration} busy={busy} save={async (key, body) => {
                await run(async () => {
                  await api(`/api/super/integrations/${key}`, "PUT", body);
                  return `${integration.name} settings saved.`;
                });
              }} />
            ))}
          </div>
        </Card>

        <RoadmapToolCatalog />

        <div className="grid gap-3 sm:grid-cols-4">
          {[["Institutions", rows.length], ["Students", totals.students], ["Evaluations", totals.evaluations], ["AI tokens (30 days)", totals.tokens.toLocaleString()]].map(([l, v]) => (
            <Card key={String(l)} className="p-4"><div className="text-xs font-bold uppercase text-muted-foreground">{l}</div><div className="text-3xl font-black">{v}</div></Card>
          ))}
        </div>

        <Card className="p-6">
          <SectionTitle>Institutions</SectionTitle>
          {list.isLoading && <p>Loading…</p>}
          {list.isError && <Notice kind="error">{errorText(list.error)}</Notice>}
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left border-b-4 border-foreground">
                  <th className="p-2">Institution</th><th className="p-2">Domains</th><th className="p-2">Students</th><th className="p-2">Admins</th>
                  <th className="p-2">Evaluations</th><th className="p-2">Tokens 30d</th><th className="p-2">Gemini key</th><th className="p-2">Status</th>
                  <th className="p-2" />
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-b border-muted align-top">
                    <td className="p-2"><div className="font-bold">{r.name}</div><div className="text-xs text-muted-foreground">{r.slug} · {r.type}</div></td>
                    <td className="p-2 text-xs">{r.allowed_email_domains.join(", ") || "—"}</td>
                    <td className="p-2">{r.students}</td>
                    <td className="p-2">{r.admins}</td>
                    <td className="p-2">{r.evaluations}</td>
                    <td className="p-2">{Number(r.tokens_30d).toLocaleString()}</td>
                    <td className="p-2">{r.has_gemini_key ? <Badge tone="ok">set</Badge> : <Badge tone="muted">none</Badge>}</td>
                    <td className="p-2">{r.status === "active" ? <Badge tone="ok">active</Badge> : <Badge tone="warn">suspended</Badge>}</td>
                    <td className="p-2 space-y-2 min-w-[220px]">
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" variant="outline" onClick={() => switchInstitution(r.id)} title="Open the app as this institution">Open</Button>
                        <Button size="sm" variant="outline" disabled={busy}
                          onClick={() => {
                            const next = r.status === "active" ? "suspended" : "active";
                            if (next === "suspended" && !window.confirm(`Suspend ${r.name}? Its users will not be able to sign in.`)) return;
                            run(async () => { await api(`/api/super/institutions/${r.id}`, "PATCH", { status: next }); return `${r.name} is now ${next}.`; });
                          }}>
                          {r.status === "active" ? "Suspend" : "Reactivate"}
                        </Button>
                      </div>
                      <div className="flex gap-1">
                        <Input className="h-8 text-xs" placeholder="add admin email" value={addAdmin[r.id] ?? ""} onChange={(e) => setAddAdmin({ ...addAdmin, [r.id]: e.target.value })} />
                        <Button size="sm" disabled={busy || !(addAdmin[r.id] ?? "").includes("@")}
                          onClick={() => run(async () => {
                            await api(`/api/super/institutions/${r.id}/users`, "POST", { email: addAdmin[r.id].trim(), role: "institution_admin" });
                            setAddAdmin({ ...addAdmin, [r.id]: "" });
                            return `Added ${addAdmin[r.id].trim()} as admin of ${r.name}.`;
                          })}>Add</Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="p-6">
          <SectionTitle>Permissions</SectionTitle>
          <p className="text-sm text-muted-foreground font-bold mb-4">
            Configure every institution admin capability. Super admins always retain full access.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left border-b-4 border-foreground">
                  <th className="p-2">Institution</th>
                  <th className="p-2">Area</th>
                  <th className="p-2">Visible / Allowed</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <PermissionRow key={r.id} row={r} busy={busy} save={async (next) => {
                    await run(async () => {
                      await api(`/api/super/institutions/${r.id}`, "PATCH", { adminPermissions: next, adminUsers: next.users });
                      return `${r.name} permissions updated.`;
                    });
                  }} />
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="p-6 space-y-4">
          <SectionTitle>New institution</SectionTitle>
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Name">
              <Input value={form.name} placeholder="e.g. ABC Institute of Management"
                onChange={(e) => setForm({ ...form, name: e.target.value, slug: slugTouched ? form.slug : slugify(e.target.value) })} />
            </Field>
            <Field label="Short id (slug)" hint="Lowercase letters, numbers and dashes.">
              <Input value={form.slug} onChange={(e) => { setSlugTouched(true); setForm({ ...form, slug: slugify(e.target.value) }); }} />
            </Field>
            <Field label="Type">
              <select className={selectClass} value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                {["school", "college", "university", "bootcamp", "ngo", "other"].map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </Field>
            <Field label="First admin's email" hint="They can sign in with Google and set everything up.">
              <Input value={form.adminEmail} onChange={(e) => setForm({ ...form, adminEmail: e.target.value })} placeholder="dean@college.edu" />
            </Field>
            <Field label="Allowed email domains (one per line, optional)" hint="Students with these domains join automatically.">
              <textarea className={textareaClass} rows={2} value={form.domains} onChange={(e) => setForm({ ...form, domains: e.target.value })} placeholder="college.edu" />
            </Field>
            <Field label="Start from" hint="Copy another institution's programs, phases, videos, rubrics and prompts.">
              <select className={selectClass} value={form.cloneFrom} onChange={(e) => setForm({ ...form, cloneFrom: e.target.value })}>
                <option value="">Blank: the admin builds the syllabus</option>
                {rows.map((r) => <option key={r.id} value={r.id}>Copy of {r.name}</option>)}
              </select>
            </Field>
          </div>
          <Button disabled={busy || !form.name.trim() || !form.slug || !form.adminEmail.includes("@")}
            onClick={() => run(async () => {
              const res = await api<{ institution: { name: string }; cloned: { phases: number; videos: number } | null }>("/api/super/institutions", "POST", {
                name: form.name.trim(), slug: form.slug, type: form.type, adminEmail: form.adminEmail.trim(),
                allowedEmailDomains: linesToList(form.domains).map((d) => d.toLowerCase().replace(/^@/, "")),
                cloneFromInstitutionId: form.cloneFrom || null,
              });
              setForm({ name: "", slug: "", type: "college", domains: "", adminEmail: "", cloneFrom: "" }); setSlugTouched(false);
              return `Created ${res.institution.name}${res.cloned ? ` with ${res.cloned.phases} phases and ${res.cloned.videos} videos copied` : ""}. ${form.adminEmail.trim()} can now sign in as its admin.`;
            })}>
            {busy ? "Creating…" : "Create institution"}
          </Button>
        </Card>
      </main>
      <Footer />
    </div>
  );
}
