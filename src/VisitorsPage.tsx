import { useCallback, useEffect, useState } from "react";
import { CalendarDays, Download, Plus, RefreshCw, Search, UserRoundPlus, X } from "lucide-react";
import { api, type VisitorDetail, type VisitorRecord, type VisitorSummary } from "./api";
import "./workflow.css";

type Dialog = "create" | "edit" | "visit" | "followup" | "convert" | null;
const emptySummary: VisitorSummary = { total: 0, converted: 0, overdueFollowups: 0, noContactConsent: 0 };
const localDateTime = (value?: string) => value ? new Date(value).toISOString().slice(0, 16) : "";
const isoDateTime = (value: FormDataEntryValue | null) => value ? new Date(String(value)).toISOString() : null;
const dateLabel = (value?: string) => value ? new Date(`${value.slice(0, 10)}T00:00:00`).toLocaleDateString() : "—";
const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
const optional = (value: string) => value || null;

export default function VisitorsPage({ csrf, demoMode }: { csrf: string; demoMode: boolean }) {
  const [summary, setSummary] = useState(emptySummary);
  const [rows, setRows] = useState<VisitorRecord[]>([]);
  const [selected, setSelected] = useState<VisitorDetail | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [due, setDue] = useState("ALL");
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
      const params = new URLSearchParams({ search, status, due, page: String(page), size: "20" });
      const [nextSummary, result] = await Promise.all([api.visitorSummary(), api.visitors(params)]);
      setSummary(nextSummary);
      setRows(result.content);
      setTotalPages(result.totalPages);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load visitor records.");
    } finally {
      setLoading(false);
    }
  }, [demoMode, due, page, search, status]);

  useEffect(() => { void load(); }, [load]);
  const openDetail = async (id: string) => {
    setError("");
    try { setSelected(await api.visitor(id)); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not load visitor details."); }
  };
  const refreshSelected = async () => {
    if (selected) await openDetail(selected.visitor.id);
    await load();
  };
  const saved = (message: string) => {
    setDialog(null);
    setNotice(message);
    setError("");
    void refreshSelected();
  };
  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSaving(true);
    setError("");
    try {
      if (dialog === "create" || dialog === "edit") {
        const contactConsent = form.get("contactConsent") === "on";
        const followupAssigneeId = contactConsent ? optional(text(form, "followupAssigneeId")) : null;
        const followupDueAt = contactConsent ? isoDateTime(form.get("followupDueAt")) : null;
        if (followupDueAt && !followupAssigneeId) throw new Error("Choose a follow-up owner when scheduling contact.");
        const body = {
          firstName: text(form, "firstName"),
          lastName: text(form, "lastName"),
          gender: optional(text(form, "gender")),
          phone: optional(text(form, "phone")),
          email: optional(text(form, "email")),
          district: optional(text(form, "district")),
          firstVisitAt: optional(text(form, "firstVisitAt")),
          serviceAttended: optional(text(form, "serviceAttended")),
          invitedByMemberId: optional(text(form, "invitedByMemberId")),
          followupAssigneeId,
          followupDueAt,
          followupStatus: dialog === "edit" && visitor
            ? !contactConsent ? "CONSENT_WITHDRAWN"
              : visitor.followupStatus === "CONSENT_WITHDRAWN" ? "NEW"
              : visitor.followupStatus
            : "NEW",
          interestedInJoining: form.get("interestedInJoining") === "on",
          contactConsent,
          preferredContactMethod: contactConsent ? optional(text(form, "preferredContactMethod")) : null,
          notes: optional(text(form, "notes")),
        };
        if (dialog === "create") {
          await api.createVisitor(body, csrf);
          saved("Visitor registered.");
        } else if (selected) {
          await api.updateVisitor(selected.visitor.id, body, csrf);
          saved("Visitor details updated.");
        }
      } else if (selected && dialog === "visit") {
        await api.addVisitorVisit(selected.visitor.id, {
          visitedAt: optional(text(form, "visitedAt")),
          serviceAttended: optional(text(form, "serviceAttended")),
          invitedByMemberId: optional(text(form, "invitedByMemberId")),
          notes: optional(text(form, "notes")),
        }, csrf);
        saved("Visit added to the visitor history.");
      } else if (selected && dialog === "followup") {
        const nextFollowupAt = isoDateTime(form.get("nextFollowupAt"));
        const assignedTo = optional(text(form, "assignedTo"));
        if (nextFollowupAt && !assignedTo) throw new Error("Choose a follow-up owner when scheduling the next contact.");
        await api.addVisitorFollowup(selected.visitor.id, {
          method: text(form, "method"),
          outcome: optional(text(form, "outcome")),
          nextFollowupAt,
          assignedTo,
        }, csrf);
        saved("Contact outcome recorded.");
      } else if (selected && dialog === "convert") {
        await api.convertVisitor(selected.visitor.id, {
          memberId: optional(text(form, "memberId")) ?? undefined,
        }, csrf);
        saved("Visitor linked to the member directory.");
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The change could not be saved.");
    } finally {
      setSaving(false);
    }
  };

  const exportRows = () => {
    const headers = ["Visitor number", "First name", "Last name", "Phone", "Email", "District", "Visits", "Follow-up", "Contact consent"];
    const csv = [headers, ...rows.map((row) => [
      row.visitorNumber, row.firstName, row.lastName, row.phone ?? "", row.email ?? "",
      row.district ?? "", row.visitCount, row.followupStatus, row.contactConsent ? "Yes" : "No",
    ])].map((line) => line.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(",")).join("\r\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    link.download = "gracelink-visitors.csv";
    link.click();
    URL.revokeObjectURL(link.href);
  };

  if (demoMode) return <WorkflowDemoNotice title="Visitors" />;
  const visitor = selected?.visitor;
  const title = dialog === "create" ? "Register visitor" : dialog === "edit" ? "Edit visitor" :
    dialog === "visit" ? "Record a visit" : dialog === "followup" ? "Record follow-up" : "Link to member";

  return <section className="workflow-page">
    <header className="workflow-heading">
      <div><p className="eyebrow">WELCOME & FOLLOW-UP</p><h1>Visitors</h1><p>Keep visit history together and only schedule contact the visitor has agreed to receive.</p></div>
      <div className="workflow-heading-actions">
        <button className="secondary-button" onClick={exportRows} disabled={!rows.length}><Download size={15} /> Export current page</button>
        <button className="add-button" onClick={() => { setNotice(""); setDialog("create"); }}><Plus size={16} /> Register visitor</button>
      </div>
    </header>
    {demoMode && <WorkflowDemoNotice title="Visitors" />}
    {error && <div className="error-banner" role="alert">{error}</div>}
    {notice && <div className="success-banner" role="status">{notice}<button className="icon-button" onClick={() => setNotice("")} aria-label="Dismiss"><X size={14} /></button></div>}
    <div className="workflow-metrics">
      <Metric label="All visitors" value={summary.total} detail="Recorded visits" />
      <Metric label="Linked to members" value={summary.converted} detail="Central directory profiles" />
      <Metric label="Overdue follow-ups" value={summary.overdueFollowups} detail="Consent given; action due" emphasis />
      <Metric label="No contact consent" value={summary.noContactConsent} detail="No follow-up contact permitted" />
    </div>
    <div className="workflow-card">
      <div className="workflow-toolbar">
        <label className="workflow-search"><Search size={16} /><input value={search} onChange={(event) => { setPage(0); setSearch(event.target.value); }} placeholder="Search name, visitor ID, phone or email" /></label>
        <select value={status} onChange={(event) => { setPage(0); setStatus(event.target.value); }} aria-label="Filter by follow-up status">
          <option value="">All follow-up statuses</option>
          {["NEW", "CONTACTED", "SCHEDULED", "COMPLETED", "NO_RESPONSE", "DECLINED", "CONVERTED", "CONSENT_WITHDRAWN"].map((item) => <option key={item} value={item}>{label(item)}</option>)}
        </select>
        <select value={due} onChange={(event) => { setPage(0); setDue(event.target.value); }} aria-label="Filter by due date">
          <option value="ALL">All due dates</option><option value="OVERDUE">Overdue</option><option value="UPCOMING">Upcoming</option>
        </select>
        <button className="icon-button" onClick={() => void load()} aria-label="Refresh visitor records"><RefreshCw size={15} /></button>
      </div>
      {loading ? <div className="table-state">Loading visitor records…</div> : rows.length === 0 ? <div className="table-state"><UserRoundPlus size={25} /><strong>No visitor records found</strong><span>Adjust your filters or register a new visitor.</span></div> :
        <div className="table-scroll"><table><thead><tr><th>Visitor</th><th>Last visit</th><th>Visits</th><th>Follow-up</th><th>Assigned to</th><th>Contact permission</th><th /></tr></thead>
          <tbody>{rows.map((row) => <tr key={row.id}>
            <td><button className="workflow-row-link" onClick={() => void openDetail(row.id)}><strong>{row.firstName} {row.lastName}</strong><small>{row.visitorNumber} · {row.phone || row.email || "No contact details"}</small></button></td>
            <td>{dateLabel(row.lastVisitAt)}</td><td>{row.visitCount}</td>
            <td><span className={`status ${row.followupStatus.toLowerCase()}`}>{label(row.followupStatus)}</span>{row.followupDueAt && <small className="workflow-subtext"><CalendarDays size={12} /> {dateLabel(row.followupDueAt)}</small>}</td>
            <td>{row.assigneeName || "—"}</td><td><span className={`consent-badge ${row.contactConsent ? "allowed" : "denied"}`}>{row.contactConsent ? "Consent given" : "No contact"}</span></td>
            <td><button className="text-button" onClick={() => void openDetail(row.id)}>Open</button></td>
          </tr>)}</tbody></table></div>}
      <Pager page={page} totalPages={totalPages} setPage={setPage} />
    </div>

    {visitor && <div className="workflow-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null); }}>
      <section className="workflow-detail" role="dialog" aria-modal="true" aria-labelledby="visitor-detail-title">
        <header className="workflow-detail-header"><div><p className="eyebrow">{visitor.visitorNumber}</p><h2 id="visitor-detail-title">{visitor.firstName} {visitor.lastName}</h2><p>{visitor.phone || "No phone"}{visitor.email ? ` · ${visitor.email}` : ""}</p></div><button className="icon-button" onClick={() => setSelected(null)} aria-label="Close visitor details"><X size={18} /></button></header>
        <div className="workflow-detail-actions">
          <button className="secondary-button" onClick={() => setDialog("edit")}>Edit details</button>
          <button className="secondary-button" onClick={() => setDialog("visit")}>Add visit</button>
          {visitor.contactConsent && <button className="secondary-button" onClick={() => setDialog("followup")}>Record follow-up</button>}
          {!visitor.convertedMemberId && <button className="add-button" onClick={() => setDialog("convert")}>Link to member</button>}
        </div>
        {!visitor.contactConsent && <div className="workflow-callout warning"><strong>Contact is not permitted.</strong> The visitor has not given follow-up contact consent. Do not contact them unless permission is recorded.</div>}
        {visitor.convertedMemberId && <div className="workflow-callout"><strong>Linked member:</strong> {visitor.convertedMemberName || visitor.convertedMemberId}</div>}
        <div className="workflow-detail-grid">
          <div className="workflow-info"><span>First visit</span><strong>{dateLabel(visitor.firstVisitAt)}</strong></div>
          <div className="workflow-info"><span>Last visit</span><strong>{dateLabel(visitor.lastVisitAt)}</strong></div>
          <div className="workflow-info"><span>Service</span><strong>{visitor.serviceAttended || "—"}</strong></div>
          <div className="workflow-info"><span>District</span><strong>{visitor.district || "—"}</strong></div>
          <div className="workflow-info"><span>Invited by</span><strong>{visitor.invitedByName || "—"}</strong></div>
          <div className="workflow-info"><span>Next owner</span><strong>{visitor.assigneeName || "—"}</strong></div>
        </div>
        {visitor.notes && <p className="workflow-notes">{visitor.notes}</p>}
        <div className="workflow-timeline-columns">
          <section><h3>Visit history</h3>{selected.visits.length ? selected.visits.map((visit) => <article className="workflow-timeline-item" key={visit.id}><strong>{dateLabel(visit.visitedAt)} · {visit.serviceAttended || "Visit"}</strong><span>{visit.invitedByName ? `Invited by ${visit.invitedByName}` : "Visit recorded"}</span>{visit.notes && <p>{visit.notes}</p>}</article>) : <p className="workflow-muted">No visits recorded.</p>}</section>
          <section><h3>Contact history</h3>{selected.contacts.length ? selected.contacts.map((contact) => <article className="workflow-timeline-item" key={contact.id}><strong>{contact.method ? label(contact.method) : "Contact"} · {contact.contactAt ? new Date(contact.contactAt).toLocaleString() : "—"}</strong><span>{contact.outcome || "No outcome noted"}</span>{contact.nextFollowupAt && <small>Next: {new Date(contact.nextFollowupAt).toLocaleString()} · {contact.assignedToName || "Unassigned"}</small>}</article>) : <p className="workflow-muted">No follow-ups recorded.</p>}</section>
        </div>
      </section>
    </div>}

    {dialog && <WorkflowDialog title={title} onClose={() => setDialog(null)} onSubmit={submit} saving={saving} error={error}>
      {(dialog === "create" || dialog === "edit") && <>
        <div className="workflow-form-grid">
          <label>First name<input name="firstName" required defaultValue={dialog === "edit" ? visitor?.firstName : ""} maxLength={100} /></label>
          <label>Last name<input name="lastName" required defaultValue={dialog === "edit" ? visitor?.lastName : ""} maxLength={100} /></label>
          <label>Gender<select name="gender" defaultValue={dialog === "edit" ? visitor?.gender || "" : ""}><option value="">Not specified</option><option value="FEMALE">Female</option><option value="MALE">Male</option><option value="OTHER">Other</option><option value="UNSPECIFIED">Unspecified</option></select></label>
          <label>Phone<input name="phone" type="tel" defaultValue={dialog === "edit" ? visitor?.phone : ""} /></label>
          <label>Email<input name="email" type="email" defaultValue={dialog === "edit" ? visitor?.email : ""} /></label>
          <label>District<input name="district" defaultValue={dialog === "edit" ? visitor?.district : ""} /></label>
          {dialog === "create"
            ? <label>First visit<input name="firstVisitAt" type="date" defaultValue={new Date().toISOString().slice(0, 10)} /></label>
            : <label>First visit<input type="date" value={visitor?.firstVisitAt || ""} readOnly /></label>}
          <label>Service / event<input name="serviceAttended" defaultValue={dialog === "edit" ? visitor?.serviceAttended : ""} /></label>
          <MemberLookup name="invitedByMemberId" label="Invited by member" initialId={dialog === "edit" ? visitor?.invitedByMemberId : undefined} initialName={dialog === "edit" ? visitor?.invitedByName : undefined} />
          <label className="workflow-checkbox"><input name="interestedInJoining" type="checkbox" defaultChecked={dialog === "edit" && visitor?.interestedInJoining === true} /> Interested in joining</label>
          <label className="workflow-checkbox consent-control"><input name="contactConsent" type="checkbox" defaultChecked={dialog === "edit" && visitor?.contactConsent === true} /> Visitor explicitly agreed to follow-up contact</label>
          <label>Preferred contact method<select name="preferredContactMethod" defaultValue={dialog === "edit" ? visitor?.preferredContactMethod || "" : ""}><option value="">Choose if consent is given</option>{["PHONE", "EMAIL", "SMS", "WHATSAPP", "IN_PERSON"].map((item) => <option key={item} value={item}>{label(item)}</option>)}</select></label>
          <MemberLookup name="followupAssigneeId" label="Follow-up owner (optional)" initialId={dialog === "edit" ? visitor?.followupAssigneeId : undefined} initialName={dialog === "edit" ? visitor?.assigneeName : undefined} />
          <label>Follow-up due date/time<input name="followupDueAt" type="datetime-local" defaultValue={dialog === "edit" ? localDateTime(visitor?.followupDueAt) : ""} /></label>
          <label className="workflow-wide">Notes<textarea name="notes" rows={3} defaultValue={dialog === "edit" ? visitor?.notes : ""} maxLength={5000} /></label>
        </div>
        <p className="workflow-form-hint">An assignee or follow-up date is saved only when contact consent is selected. With consent withdrawn, new contact attempts are blocked.</p>
      </>}
      {dialog === "visit" && <div className="workflow-form-grid">
        <label>Visit date<input name="visitedAt" type="date" defaultValue={new Date().toISOString().slice(0, 10)} /></label>
        <label>Service / event<input name="serviceAttended" defaultValue={visitor?.serviceAttended} /></label>
        <MemberLookup name="invitedByMemberId" label="Invited by member" />
        <label className="workflow-wide">Notes<textarea name="notes" rows={3} maxLength={5000} /></label>
      </div>}
      {dialog === "followup" && <div className="workflow-form-grid">
        <label>Contact method<select name="method" required defaultValue={visitor?.preferredContactMethod || "PHONE"}>{["PHONE", "EMAIL", "SMS", "WHATSAPP", "IN_PERSON"].map((item) => <option key={item} value={item}>{label(item)}</option>)}</select></label>
        <label>Next follow-up date/time<input name="nextFollowupAt" type="datetime-local" /></label>
        <MemberLookup name="assignedTo" label="Next follow-up owner" initialId={visitor?.followupAssigneeId} initialName={visitor?.assigneeName} />
        <label className="workflow-wide">Outcome / notes<textarea name="outcome" rows={4} maxLength={5000} /></label>
      </div>}
      {dialog === "convert" && <div className="workflow-form-grid">
        <div className="workflow-callout workflow-wide">Search the central member directory and link the existing profile. Leave it empty only if a new pending member profile should be created from the visitor record. Duplicate email matches are rejected.</div>
        <MemberLookup name="memberId" label="Existing member (optional)" />
      </div>}
    </WorkflowDialog>}
  </section>;
}

function MemberLookup({ name, label, initialId, initialName }: { name: string; label: string; initialId?: string; initialName?: string }) {
  const [query, setQuery] = useState(initialName ? `${initialName}` : "");
  const [selectedId, setSelectedId] = useState(initialId || "");
  const [matches, setMatches] = useState<Array<{ id: string; memberNumber: string; firstName: string; middleName?: string; lastName: string }>>([]);
  const [lookupError, setLookupError] = useState("");
  useEffect(() => {
    const term = query.trim();
    if (term.length < 2 || (selectedId && initialName === query)) { setMatches([]); return; }
    let active = true;
    const timer = window.setTimeout(() => {
      void api.visitorMemberMatches(term).then((result) => {
        if (active) { setMatches(result); setLookupError(""); }
      }).catch((reason: unknown) => {
        if (active) {
          setMatches([]);
          setLookupError(reason instanceof Error ? reason.message : "Could not search the member directory.");
        }
      });
    }, 250);
    return () => { active = false; window.clearTimeout(timer); };
  }, [initialName, query, selectedId]);
  return <label className="workflow-lookup">{label}
    <input value={query} onChange={(event) => { setQuery(event.target.value); setSelectedId(""); setMatches([]); setLookupError(""); }} placeholder="Type a name or member number" autoComplete="off" />
    <input type="hidden" name={name} value={selectedId} />
    {matches.length > 0 && <span className="workflow-lookup-results">{matches.map((person) => {
      const personName = [person.firstName, person.middleName, person.lastName].filter(Boolean).join(" ");
      return <button type="button" key={person.id} onClick={() => { setSelectedId(person.id); setQuery(personName); setMatches([]); }}>{personName}<small>{person.memberNumber}</small></button>;
    })}</span>}
    {lookupError && <small className="workflow-inline-error">{lookupError}</small>}
    {query.length >= 2 && !selectedId && matches.length === 0 && !lookupError && <small className="workflow-form-hint">Choose a matching member from the results.</small>}
  </label>;
}

function WorkflowDialog({ title, onClose, onSubmit, saving, error, children }: {
  title: string; onClose: () => void; onSubmit: (event: React.FormEvent<HTMLFormElement>) => void;
  saving: boolean; error: string; children: React.ReactNode;
}) {
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <form className="member-modal workflow-form-modal" onSubmit={onSubmit}>
      <header className="modal-header"><div><p className="eyebrow">VISITOR RECORD</p><h2>{title}</h2></div><button type="button" className="icon-button" onClick={onClose} aria-label="Close"><X size={18} /></button></header>
      {error && <div className="error-banner workflow-dialog-error" role="alert">{error}</div>}
      {children}
      <footer className="modal-actions"><button type="button" className="secondary-button" onClick={onClose}>Cancel</button><button className="add-button" disabled={saving}>{saving ? "Saving…" : "Save"}</button></footer>
    </form>
  </div>;
}

function Metric({ label, value, detail, emphasis = false }: { label: string; value: number; detail: string; emphasis?: boolean }) {
  return <article className={`workflow-metric ${emphasis ? "emphasis" : ""}`}><span>{label}</span><strong>{value}</strong><small>{detail}</small></article>;
}
function Pager({ page, totalPages, setPage }: { page: number; totalPages: number; setPage: (page: number) => void }) {
  return <footer className="workflow-pager"><span>{totalPages ? `Page ${page + 1} of ${totalPages}` : "No pages"}</span><div><button className="secondary-button" disabled={page <= 0} onClick={() => setPage(page - 1)}>Previous</button><button className="secondary-button" disabled={page + 1 >= totalPages} onClick={() => setPage(page + 1)}>Next</button></div></footer>;
}
function WorkflowDemoNotice({ title }: { title: string }) {
  return <section className="workflow-demo-notice"><UserRoundPlus size={24} /><div><strong>{title} uses confidential, database-backed records</strong><p>Demo preview does not load sample visitor data or submit changes. Sign in to an authorized account to use this module.</p></div></section>;
}
function label(value: string) { return value.toLowerCase().replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase()); }
