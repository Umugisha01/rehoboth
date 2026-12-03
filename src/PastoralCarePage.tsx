import { useCallback, useEffect, useState } from "react";
import { Download, HeartHandshake, Plus, RefreshCw, Search, ShieldAlert, X } from "lucide-react";
import { api, type CareCase, type CareDetail, type CareMemberMatch, type CareSummary } from "./api";
import "./workflow.css";

type Dialog = "create" | "edit" | "followup" | null;
const emptySummary: CareSummary = { openCases: 0, requiringFollowup: 0, overdueFollowups: 0, highPriorityCases: 0 };
const fmt = (value?: string) => value ? new Date(value).toLocaleString() : "—";
const localDateTime = (value?: string) => value ? new Date(value).toISOString().slice(0, 16) : "";
const isoDateTime = (value: FormDataEntryValue | null) => value ? new Date(String(value)).toISOString() : null;
const clean = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
const optional = (value: string) => value || null;

export default function PastoralCarePage({ csrf, demoMode }: { csrf: string; demoMode: boolean }) {
  const [summary, setSummary] = useState(emptySummary);
  const [rows, setRows] = useState<CareCase[]>([]);
  const [selected, setSelected] = useState<CareDetail | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [priority, setPriority] = useState("");
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    if (demoMode) return;
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ search, status, priority, page: String(page), size: "20" });
      const [nextSummary, result] = await Promise.all([api.careSummary(), api.pastoralCases(params)]);
      setSummary(nextSummary);
      setRows(result.content);
      setTotalPages(result.totalPages);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load confidential care records.");
    } finally { setLoading(false); }
  }, [demoMode, page, priority, search, status]);
  useEffect(() => { void load(); }, [load]);

  const openDetail = async (id: string) => {
    setError("");
    try { setSelected(await api.pastoralCase(id)); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not load the care case."); }
  };
  const refresh = async () => {
    if (selected) await openDetail(selected.careCase.id);
    await load();
  };
  const completeFollowup = async (followupId: string) => {
    if (!selected) return;
    setError("");
    try {
      await api.updateCareFollowup(selected.careCase.id, followupId, { complete: true }, csrf);
      setNotice("Follow-up marked complete.");
      await refresh();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not complete the follow-up."); }
  };
  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSaving(true);
    setError("");
    try {
      if (dialog === "create" || dialog === "edit") {
        const body = {
          memberId: clean(form, "memberId") || undefined,
          careType: clean(form, "careType"),
          scheduledAt: isoDateTime(form.get("scheduledAt")),
          assignedTo: clean(form, "assignedTo") || undefined,
          priority: clean(form, "priority"),
          status: clean(form, "status"),
          restrictedNotes: optional(clean(form, "restrictedNotes")),
          outcome: optional(clean(form, "outcome")),
        };
        if (dialog === "create") {
          await api.createPastoralCase(body, csrf);
          setNotice("Pastoral care case opened.");
        } else if (selected) {
          await api.updatePastoralCase(selected.careCase.id, body, csrf);
          setNotice("Care case updated.");
        }
      } else if (dialog === "followup" && selected) {
        await api.addCareFollowup(selected.careCase.id, {
          assignedTo: clean(form, "assignedTo"),
          dueAt: isoDateTime(form.get("dueAt")),
          notes: optional(clean(form, "notes")),
        }, csrf);
        setNotice("Follow-up scheduled.");
      }
      setDialog(null);
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The change could not be saved.");
    } finally { setSaving(false); }
  };

  const exportRows = () => {
    const csvRows = [
      ["Case ID", "Member", "Care type", "Priority", "Status", "Assigned caregiver", "Next follow-up"],
      ...rows.map((row) => [row.id, row.memberName, row.careType, row.priority, row.status, row.assignedToName || "", row.nextFollowupAt || ""]),
    ];
    const csv = csvRows.map((line) => line.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(",")).join("\r\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    link.download = "gracelink-pastoral-care.csv";
    link.click();
    URL.revokeObjectURL(link.href);
  };

  if (demoMode) return <WorkflowDemoNotice />;
  const careCase = selected?.careCase;
  const dialogTitle = dialog === "create" ? "Open care case" : dialog === "edit" ? "Update care case" : "Schedule follow-up";
  return <section className="workflow-page">
    <header className="workflow-heading">
      <div><p className="eyebrow">CONFIDENTIAL MINISTRY</p><h1>Pastoral Care</h1><p>Coordinate care plans and follow-ups for authorized pastoral staff only.</p></div>
      <div className="workflow-heading-actions">
        <button className="secondary-button" onClick={exportRows} disabled={!rows.length}><Download size={15} /> Export current page</button>
        <button className="add-button" onClick={() => { setNotice(""); setDialog("create"); }}><Plus size={16} /> Open care case</button>
      </div>
    </header>
    <div className="workflow-callout confidential"><ShieldAlert size={18} /><div><strong>Confidential pastoral records</strong><span>Case notes may contain sensitive personal information. Do not export, share, or record details beyond what is necessary for care.</span></div></div>
    {error && <div className="error-banner" role="alert">{error}</div>}
    {notice && <div className="success-banner" role="status">{notice}<button className="icon-button" onClick={() => setNotice("")} aria-label="Dismiss"><X size={14} /></button></div>}
    <div className="workflow-metrics">
      <Metric label="Open cases" value={summary.openCases} detail="Not yet completed" />
      <Metric label="Follow-up required" value={summary.requiringFollowup} detail="Has an open action" />
      <Metric label="Overdue follow-ups" value={summary.overdueFollowups} detail="Past due, incomplete" emphasis />
      <Metric label="High priority" value={summary.highPriorityCases} detail="High or urgent" emphasis />
    </div>
    <div className="workflow-card">
      <div className="workflow-toolbar">
        <label className="workflow-search"><Search size={16} /><input value={search} onChange={(event) => { setPage(0); setSearch(event.target.value); }} placeholder="Search member, number or care type" /></label>
        <select value={status} onChange={(event) => { setPage(0); setStatus(event.target.value); }} aria-label="Filter by case status"><option value="">All statuses</option>{["OPEN", "FOLLOW_UP_REQUIRED", "IN_PROGRESS", "COMPLETED"].map((item) => <option key={item} value={item}>{label(item)}</option>)}</select>
        <select value={priority} onChange={(event) => { setPage(0); setPriority(event.target.value); }} aria-label="Filter by priority"><option value="">All priorities</option>{["URGENT", "HIGH", "NORMAL"].map((item) => <option key={item} value={item}>{label(item)}</option>)}</select>
        <button className="icon-button" onClick={() => void load()} aria-label="Refresh cases"><RefreshCw size={15} /></button>
      </div>
      {loading ? <div className="table-state">Loading confidential cases…</div> : rows.length === 0 ? <div className="table-state"><HeartHandshake size={25} /><strong>No cases found</strong><span>Adjust your filters or open a care case.</span></div> :
        <div className="table-scroll"><table><thead><tr><th>Member</th><th>Care type</th><th>Priority</th><th>Status</th><th>Caregiver</th><th>Next action</th><th /></tr></thead><tbody>
          {rows.map((row) => <tr key={row.id}><td><button className="workflow-row-link" onClick={() => void openDetail(row.id)}><strong>{row.memberName}</strong><small>{row.memberNumber}</small></button></td><td>{label(row.careType)}</td><td><span className={`priority-badge ${row.priority.toLowerCase()}`}>{label(row.priority)}</span></td><td><span className={`status ${row.status.toLowerCase()}`}>{label(row.status)}</span></td><td>{row.assignedToName || "—"}</td><td>{row.nextFollowupAt ? <>{fmt(row.nextFollowupAt)}<small className="workflow-subtext">{row.openFollowups} open task(s)</small></> : row.scheduledAt ? fmt(row.scheduledAt) : "—"}</td><td><button className="text-button" onClick={() => void openDetail(row.id)}>Open</button></td></tr>)}
        </tbody></table></div>}
      <Pager page={page} totalPages={totalPages} setPage={setPage} />
    </div>

    {careCase && <div className="workflow-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null); }}>
      <section className="workflow-detail" role="dialog" aria-modal="true" aria-labelledby="care-detail-title">
        <header className="workflow-detail-header"><div><p className="eyebrow">CONFIDENTIAL · {label(careCase.priority)} PRIORITY</p><h2 id="care-detail-title">{careCase.memberName}</h2><p>{careCase.memberNumber} · {label(careCase.careType)}</p></div><button className="icon-button" onClick={() => setSelected(null)} aria-label="Close care case"><X size={18} /></button></header>
        <div className="workflow-detail-actions"><button className="secondary-button" onClick={() => setDialog("edit")}>Edit case</button><button className="add-button" disabled={careCase.status === "COMPLETED"} onClick={() => setDialog("followup")}>Schedule follow-up</button></div>
        <div className="workflow-callout confidential"><ShieldAlert size={17} /><div><strong>Restricted notes</strong><span>Visible only to pastoral care roles authorized by the church.</span></div></div>
        <div className="workflow-detail-grid">
          <Info label="Status" value={label(careCase.status)} /><Info label="Assigned caregiver" value={careCase.assignedToName || "—"} />
          <Info label="Appointment" value={fmt(careCase.scheduledAt)} /><Info label="Created" value={fmt(careCase.createdAt)} />
        </div>
        <section className="workflow-record-section"><h3>Care notes</h3><div className="workflow-private-notes">{careCase.restrictedNotes || "No restricted notes recorded."}</div></section>
        <section className="workflow-record-section"><h3>Outcome</h3><div className="workflow-private-notes">{careCase.outcome || "No outcome recorded."}</div></section>
        <section className="workflow-record-section"><h3>Follow-up actions</h3>{selected.followups.length ? selected.followups.map((item) => <article className="workflow-followup" key={item.id}>
          <div><strong>{item.dueAt ? fmt(item.dueAt) : "Date not set"}</strong><span>{item.assignedToName || "No caregiver assigned"}</span>{item.notes && <p>{item.notes}</p>}</div>
          {item.completedAt ? <span className="consent-badge allowed">Completed</span> : <button className="secondary-button" onClick={() => void completeFollowup(item.id)}>Mark complete</button>}
        </article>) : <p className="workflow-muted">No follow-ups scheduled.</p>}</section>
      </section>
    </div>}

    {dialog && <WorkflowDialog title={dialogTitle} onClose={() => setDialog(null)} onSubmit={submit} saving={saving} error={error}>
      {(dialog === "create" || dialog === "edit") && <div className="workflow-form-grid">
        {dialog === "create" && <CarePersonLookup name="memberId" label="Church member" />}
        {dialog === "edit" && <div className="workflow-callout workflow-wide">Member: <strong>{careCase?.memberName}</strong> · {careCase?.memberNumber}</div>}
        <label>Care category<input name="careType" required maxLength={40} placeholder="Counseling, visitation, practical support…" defaultValue={dialog === "edit" ? careCase?.careType : ""} /></label>
        <label>Priority<select name="priority" defaultValue={dialog === "edit" ? careCase?.priority : "NORMAL"}>{["NORMAL", "HIGH", "URGENT"].map((item) => <option key={item} value={item}>{label(item)}</option>)}</select></label>
        <label>Appointment<input name="scheduledAt" type="datetime-local" defaultValue={dialog === "edit" ? localDateTime(careCase?.scheduledAt) : ""} /></label>
        <CarePersonLookup name="assignedTo" label="Assigned caregiver" initialId={dialog === "edit" ? careCase?.assignedTo : undefined} initialName={dialog === "edit" ? careCase?.assignedToName : undefined} />
        <label>Status<select name="status" defaultValue={dialog === "edit" ? careCase?.status : "OPEN"}>{["OPEN", "FOLLOW_UP_REQUIRED", "IN_PROGRESS", "COMPLETED"].map((item) => <option key={item} value={item}>{label(item)}</option>)}</select></label>
        <label className="workflow-wide">Restricted care notes<textarea name="restrictedNotes" rows={5} maxLength={10000} defaultValue={dialog === "edit" ? careCase?.restrictedNotes : ""} /></label>
        <label className="workflow-wide">Outcome / closure notes<textarea name="outcome" rows={3} maxLength={5000} defaultValue={dialog === "edit" ? careCase?.outcome : ""} /></label>
      </div>}
      {dialog === "followup" && <div className="workflow-form-grid">
        <CarePersonLookup name="assignedTo" label="Assigned caregiver" initialId={careCase?.assignedTo} initialName={careCase?.assignedToName} />
        <label>Due date/time<input name="dueAt" type="datetime-local" /></label>
        <label className="workflow-wide">Action notes<textarea name="notes" rows={4} maxLength={10000} /></label>
      </div>}
      <p className="workflow-form-hint">Only authorized pastoral staff can access this record. Avoid unnecessary sensitive details.</p>
    </WorkflowDialog>}
  </section>;
}

function CarePersonLookup({ name, label, initialId, initialName }: { name: string; label: string; initialId?: string; initialName?: string }) {
  const [query, setQuery] = useState(initialName || "");
  const [id, setId] = useState(initialId || "");
  const [matches, setMatches] = useState<CareMemberMatch[]>([]);
  const [lookupError, setLookupError] = useState("");
  useEffect(() => {
    if (query.trim().length < 2 || (id && initialName === query)) { setMatches([]); return; }
    let active = true;
    const timer = window.setTimeout(() => {
      void api.pastoralMemberMatches(query.trim()).then((result) => {
        if (active) { setMatches(result); setLookupError(""); }
      }).catch((reason: unknown) => {
        if (active) { setMatches([]); setLookupError(reason instanceof Error ? reason.message : "Could not search members."); }
      });
    }, 250);
    return () => { active = false; window.clearTimeout(timer); };
  }, [id, initialName, query]);
  return <label className="workflow-lookup">{label}
    <input value={query} onChange={(event) => { setQuery(event.target.value); setId(""); setMatches([]); setLookupError(""); }} placeholder="Type a name or member number" autoComplete="off" />
    <input type="hidden" name={name} value={id} />
    {matches.length > 0 && <span className="workflow-lookup-results">{matches.map((person) => {
      const fullName = [person.firstName, person.middleName, person.lastName].filter(Boolean).join(" ");
      return <button type="button" key={person.id} onClick={() => { setId(person.id); setQuery(fullName); setMatches([]); }}>{fullName}<small>{person.memberNumber}</small></button>;
    })}</span>}
    {lookupError && <small className="workflow-inline-error">{lookupError}</small>}
    {query.length >= 2 && !id && !matches.length && !lookupError && <small className="workflow-form-hint">Select a member from the search results.</small>}
  </label>;
}

function WorkflowDialog({ title, onClose, onSubmit, saving, error, children }: {
  title: string; onClose: () => void; onSubmit: (event: React.FormEvent<HTMLFormElement>) => void;
  saving: boolean; error: string; children: React.ReactNode;
}) {
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <form className="member-modal workflow-form-modal" onSubmit={onSubmit}>
      <header className="modal-header"><div><p className="eyebrow">PASTORAL CARE · CONFIDENTIAL</p><h2>{title}</h2></div><button type="button" className="icon-button" onClick={onClose} aria-label="Close"><X size={18} /></button></header>
      {error && <div className="error-banner workflow-dialog-error" role="alert">{error}</div>}
      {children}
      <footer className="modal-actions"><button type="button" className="secondary-button" onClick={onClose}>Cancel</button><button className="add-button" disabled={saving}>{saving ? "Saving…" : "Save"}</button></footer>
    </form>
  </div>;
}
function Metric({ label, value, detail, emphasis = false }: { label: string; value: number; detail: string; emphasis?: boolean }) {
  return <article className={`workflow-metric ${emphasis ? "emphasis" : ""}`}><span>{label}</span><strong>{value}</strong><small>{detail}</small></article>;
}
function Info({ label, value }: { label: string; value: string }) {
  return <div className="workflow-info"><span>{label}</span><strong>{value}</strong></div>;
}
function Pager({ page, totalPages, setPage }: { page: number; totalPages: number; setPage: (page: number) => void }) {
  return <footer className="workflow-pager"><span>{totalPages ? `Page ${page + 1} of ${totalPages}` : "No pages"}</span><div><button className="secondary-button" disabled={page <= 0} onClick={() => setPage(page - 1)}>Previous</button><button className="secondary-button" disabled={page + 1 >= totalPages} onClick={() => setPage(page + 1)}>Next</button></div></footer>;
}
function WorkflowDemoNotice() {
  return <section className="workflow-demo-notice"><HeartHandshake size={24} /><div><strong>Pastoral care is confidential and database-backed</strong><p>Demo preview does not load sample case notes or submit changes. Sign in with an authorized pastoral role to access this module.</p></div></section>;
}
function label(value: string) { return value.toLowerCase().replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase()); }
