import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarDays, ChevronLeft, ChevronRight, Download, Plus, RefreshCw,
  Search, Users, X,
} from "lucide-react";
import {
  api, type ActivityDetail, type ActivityMinistry, type ActivityPerson,
  type ActivityRecord, type ActivityReports, type ActivitySummary,
} from "./api";
import "./workflow.css";

type Section = "events" | "calendar" | "reports";
type Dialog = "create" | "edit" | "participant" | null;
const eventStatuses = ["PLANNED", "CONFIRMED", "IN_PROGRESS", "COMPLETED", "CANCELLED"] as const;
const registrationStatuses = ["REGISTERED", "CONFIRMED", "WAITLISTED", "CANCELLED"] as const;
const blankSummary: ActivitySummary = {
  totalEvents: 0, upcoming: 0, inProgress: 0, completed: 0, plannedBudget: 0, registrations: 0, waitlisted: 0,
};
const blankReports: ActivityReports = {
  totalEvents: 0, registrations: 0, waitlisted: 0, byStatus: [], byType: [], byMonth: [],
};
const clean = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
const optional = (value: string) => value || null;
const localInput = (value?: string) => {
  if (!value) return "";
  const date = new Date(value);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
};
const iso = (value: FormDataEntryValue | null) => value ? new Date(String(value)).toISOString() : null;
const dateInput = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const dateTimeLabel = (value?: string) => value ? new Date(value).toLocaleString() : "—";
const titleCase = (value: string) => value.toLowerCase().replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
const initialDateTime = () => {
  const date = new Date(Date.now() + 60 * 60 * 1000);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
};

export default function ActivitiesPage({ csrf, demoMode }: { csrf: string; demoMode: boolean }) {
  const [section, setSection] = useState<Section>("events");
  const [summary, setSummary] = useState(blankSummary);
  const [rows, setRows] = useState<ActivityRecord[]>([]);
  const [ministries, setMinistries] = useState<ActivityMinistry[]>([]);
  const [detail, setDetail] = useState<ActivityDetail | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [type, setType] = useState("");
  const [ministryId, setMinistryId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [calendarMonth, setCalendarMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [calendarEvents, setCalendarEvents] = useState<ActivityRecord[]>([]);
  const [calendarLoading, setCalendarLoading] = useState(false);
  const [reportFrom, setReportFrom] = useState("");
  const [reportTo, setReportTo] = useState("");
  const [reports, setReports] = useState(blankReports);
  const [reportLoading, setReportLoading] = useState(false);
  const [draftStart, setDraftStart] = useState("");
  const [personType, setPersonType] = useState<ActivityPerson["type"]>("MEMBER");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    if (demoMode) return;
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ search, status, type, ministryId, page: String(page), size: "20" });
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      const [nextSummary, result, ministryOptions] = await Promise.all([
        api.activitiesSummary(), api.activities(params), api.activityMinistries(),
      ]);
      setSummary(nextSummary);
      setRows(result.content);
      setTotalPages(result.totalPages);
      setMinistries(ministryOptions);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load activities.");
    } finally { setLoading(false); }
  }, [demoMode, from, ministryId, page, search, status, to, type]);
  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (demoMode || section !== "calendar") return;
    let active = true;
    const start = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1);
    const end = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 0);
    const params = new URLSearchParams({
      from: dateInput(start), to: dateInput(end), page: "0", size: "100",
    });
    setCalendarLoading(true);
    void api.activities(params).then((result) => {
      if (active) setCalendarEvents(result.content);
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : "Could not load the activity calendar.");
    }).finally(() => { if (active) setCalendarLoading(false); });
    return () => { active = false; };
  }, [calendarMonth, demoMode, section]);

  const loadReports = useCallback(async () => {
    if (demoMode || section !== "reports") return;
    setReportLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (reportFrom) params.set("from", reportFrom);
      if (reportTo) params.set("to", reportTo);
      setReports(await api.activityReports(params));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load activity reports.");
    } finally { setReportLoading(false); }
  }, [demoMode, reportFrom, reportTo, section]);
  useEffect(() => { void loadReports(); }, [loadReports]);

  const reloadDetail = async () => {
    if (detail) {
      try { setDetail(await api.activity(detail.activity.id)); }
      catch (reason) { setError(reason instanceof Error ? reason.message : "Could not refresh activity details."); }
    }
    await load();
  };
  const openDetail = async (id: string) => {
    setError("");
    try { setDetail(await api.activity(id)); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not load activity details."); }
  };
  const saveEvent = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSaving(true);
    setError("");
    try {
      const body = {
        name: clean(form, "name"),
        eventType: optional(clean(form, "eventType")),
        description: optional(clean(form, "description")),
        startsAt: iso(form.get("startsAt")),
        endsAt: iso(form.get("endsAt")),
        location: optional(clean(form, "location")),
        organizerId: optional(clean(form, "organizerId")),
        ministryId: optional(clean(form, "ministryId")),
        capacity: clean(form, "capacity") ? Number(clean(form, "capacity")) : null,
        budgetAmount: clean(form, "budgetAmount") ? Number(clean(form, "budgetAmount")) : null,
        status: clean(form, "status"),
        registrationOpensAt: iso(form.get("registrationOpensAt")),
        registrationClosesAt: iso(form.get("registrationClosesAt")),
      };
      if (dialog === "edit" && detail) {
        await api.updateActivity(detail.activity.id, body, csrf);
        setNotice("Activity updated.");
      } else {
        await api.createActivity(body, csrf);
        setNotice("Activity created.");
      }
      setDialog(null);
      await reloadDetail();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The activity could not be saved.");
    } finally { setSaving(false); }
  };
  const addParticipant = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!detail) return;
    const form = new FormData(event.currentTarget);
    setSaving(true);
    setError("");
    try {
      await api.addActivityParticipant(detail.activity.id, {
        memberId: optional(clean(form, "memberId")),
        visitorId: optional(clean(form, "visitorId")),
        role: optional(clean(form, "role")),
      }, csrf);
      setNotice("Participant registered.");
      setDialog(null);
      await reloadDetail();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Participant could not be registered.");
    } finally { setSaving(false); }
  };
  const updateParticipant = async (
    participant: ActivityDetail["participants"][number],
    input: { role: string; registrationStatus: string },
  ) => {
    if (!detail) return;
    setError("");
    try {
      await api.updateActivityParticipant(
        detail.activity.id, participant.personType,
        participant.memberId ?? participant.visitorId ?? "",
        input, csrf,
      );
      setNotice("Participant registration updated.");
      await reloadDetail();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Participant could not be updated.");
    }
  };

  const exportEvents = (events: ActivityRecord[], filename: string) => {
    const values: Array<Array<string | number>> = [
      ["Event code", "Name", "Type", "Start", "End", "Location", "Ministry", "Organizer", "Status", "Registrations", "Waitlist", "Capacity", "Budget"],
      ...events.map((event) => [
        event.eventCode, event.name, event.eventType || "", event.startsAt, event.endsAt || "",
        event.location || "", event.ministryName || "", event.organizerName || "", event.status,
        event.participantCount, event.waitlistCount, event.capacity ?? "", event.budgetAmount ?? "",
      ]),
    ];
    downloadCsv(values, filename);
  };
  const exportParticipants = () => {
    if (!detail) return;
    downloadCsv([
      ["Participant", "Record number", "Type", "Role", "Registration status", "Registered at"],
      ...detail.participants.map((participant) => [
        participant.personName, participant.personNumber, participant.personType,
        participant.role || "", participant.registrationStatus, participant.registeredAt,
      ]),
    ], `${detail.activity.eventCode}-participants.csv`);
  };
  const exportReports = () => downloadCsv([
    ["Report", "Category", "Count"],
    ...reports.byStatus.map((row) => ["Status", row.label, row.count]),
    ...reports.byType.map((row) => ["Type", row.label, row.count]),
    ...reports.byMonth.map((row) => [`Month ${row.month}`, "Events", row.events]),
    ...reports.byMonth.map((row) => [`Month ${row.month}`, "Registrations", row.registrations]),
  ], "gracelink-activities-report.csv");

  const monthDays = useMemo(() => getMonthDays(calendarMonth), [calendarMonth]);
  const activity = detail?.activity;
  const modalTitle = dialog === "create" ? "Create activity" : dialog === "edit" ? "Edit activity" : "Register participant";

  if (demoMode) return <ActivityDemoNotice />;
  return <section className="workflow-page">
    <header className="workflow-heading">
      <div><p className="eyebrow">EVENTS & PARTICIPATION</p><h1>Activities</h1><p>Plan church events, manage registrations, and review activity reports.</p></div>
      <div className="workflow-heading-actions">
        <button className="secondary-button" onClick={() => void load()}><RefreshCw size={15} /> Refresh</button>
        <button className="secondary-button" onClick={() => exportEvents(rows, "gracelink-activities.csv")} disabled={!rows.length}><Download size={15} /> Export list</button>
        <button className="add-button" onClick={() => { setError(""); setDraftStart(initialDateTime()); setDialog("create"); }}><Plus size={16} /> Create activity</button>
      </div>
    </header>
    {error && <div className="error-banner" role="alert">{error}</div>}
    {notice && <div className="success-banner" role="status">{notice}<button className="icon-button" onClick={() => setNotice("")} aria-label="Dismiss"><X size={14} /></button></div>}
    <div className="workflow-metrics activity-metrics">
      <Metric label="All activities" value={summary.totalEvents} detail="Recorded events" />
      <Metric label="Upcoming" value={summary.upcoming} detail="Planned or confirmed" />
      <Metric label="In progress" value={summary.inProgress} detail="Currently underway" />
      <Metric label="Completed" value={summary.completed} detail="Successfully completed" />
      <Metric label="Registrations" value={summary.registrations} detail={`${summary.waitlisted} waitlisted`} />
      <Metric label="Total budget" value={`RWF ${summary.plannedBudget.toLocaleString()}`} detail="Across recorded activities" />
    </div>
    <div className="workflow-tabs" role="tablist" aria-label="Activities sections">
      <button role="tab" aria-selected={section === "events"} className={section === "events" ? "active" : ""} onClick={() => setSection("events")}><CalendarDays size={15} /> Activity list</button>
      <button role="tab" aria-selected={section === "calendar"} className={section === "calendar" ? "active" : ""} onClick={() => setSection("calendar")}><CalendarDays size={15} /> Calendar</button>
      <button role="tab" aria-selected={section === "reports"} className={section === "reports" ? "active" : ""} onClick={() => setSection("reports")}><Users size={15} /> Reports</button>
    </div>

    {section === "events" && <div className="workflow-card">
      <div className="workflow-toolbar">
        <label className="workflow-search"><Search size={16} /><input value={search} onChange={(event) => { setPage(0); setSearch(event.target.value); }} placeholder="Search title, code, location or ministry" /></label>
        <select value={status} onChange={(event) => { setPage(0); setStatus(event.target.value); }} aria-label="Filter by activity status"><option value="">All statuses</option>{eventStatuses.map((item) => <option key={item} value={item}>{titleCase(item)}</option>)}</select>
        <input className="workflow-toolbar-filter" value={type} onChange={(event) => { setPage(0); setType(event.target.value); }} aria-label="Filter by activity type" placeholder="All types" />
        <input className="workflow-filter-date" type="date" value={from} onChange={(event) => { setPage(0); setFrom(event.target.value); }} aria-label="Activity start date from" />
        <input className="workflow-filter-date" type="date" value={to} onChange={(event) => { setPage(0); setTo(event.target.value); }} aria-label="Activity start date to" />
        <select value={ministryId} onChange={(event) => { setPage(0); setMinistryId(event.target.value); }} aria-label="Filter by ministry"><option value="">All ministries</option>{ministries.map((ministry) => <option key={ministry.id} value={ministry.id}>{ministry.name}</option>)}</select>
      </div>
      {loading ? <div className="table-state">Loading activities…</div> : rows.length === 0 ? <div className="table-state"><CalendarDays size={26} /><strong>No activities found</strong><span>Adjust your filters or create a church event.</span></div> :
        <div className="table-scroll"><table><thead><tr><th>Activity</th><th>Date & time</th><th>Location</th><th>Ministry</th><th>Registrations</th><th>Status</th><th /></tr></thead><tbody>
          {rows.map((row) => <tr key={row.id}><td><button className="workflow-row-link" onClick={() => void openDetail(row.id)}><strong>{row.name}</strong><small>{row.eventCode} · {row.eventType || "Uncategorized"}</small></button></td><td>{dateTimeLabel(row.startsAt)}{row.endsAt && <small className="workflow-subtext">Until {dateTimeLabel(row.endsAt)}</small>}</td><td>{row.location || "—"}</td><td>{row.ministryName || "Church-wide"}</td><td>{row.participantCount}{row.capacity != null ? ` / ${row.capacity}` : ""}{row.waitlistCount > 0 && <small className="workflow-subtext">{row.waitlistCount} waitlisted</small>}</td><td><span className={`status ${row.status.toLowerCase()}`}>{titleCase(row.status)}</span></td><td><button className="text-button" onClick={() => void openDetail(row.id)}>Open</button></td></tr>)}
        </tbody></table></div>}
      <Pager page={page} totalPages={totalPages} setPage={setPage} />
    </div>}

    {section === "calendar" && <section className="workflow-card">
      <header className="workflow-calendar-header">
        <div><h2>{calendarMonth.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</h2><p>{calendarEvents.length} scheduled activities</p></div>
        <div className="workflow-heading-actions"><button className="secondary-button" onClick={() => setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1))} aria-label="Previous month"><ChevronLeft size={16} /> Previous</button><button className="secondary-button" onClick={() => setCalendarMonth(new Date(new Date().getFullYear(), new Date().getMonth(), 1))}>Today</button><button className="secondary-button" onClick={() => setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1))} aria-label="Next month">Next <ChevronRight size={16} /></button></div>
      </header>
      {calendarLoading ? <div className="table-state">Loading calendar…</div> : <div className="workflow-calendar">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => <div className="workflow-calendar-weekday" key={day}>{day}</div>)}
        {monthDays.map((day) => {
          const date = dateInput(day);
          const events = calendarEvents.filter((item) => dateInput(new Date(item.startsAt)) === date);
          return <div key={date} className={`workflow-calendar-day ${day.getMonth() !== calendarMonth.getMonth() ? "outside" : ""}`}>
            <button className="workflow-calendar-date" onClick={() => { setDraftStart(`${date}T09:00`); setDialog("create"); }}>{day.getDate()}<Plus size={12} /></button>
            <div className="workflow-calendar-events">{events.slice(0, 3).map((item) => <button key={item.id} className={`workflow-calendar-event ${item.status.toLowerCase()}`} onClick={() => void openDetail(item.id)} title={`${item.name} · ${dateTimeLabel(item.startsAt)}`}>{item.name}</button>)}{events.length > 3 && <small>+{events.length - 3} more</small>}</div>
          </div>;
        })}
      </div>}
      <footer className="workflow-calendar-legend"><span><i className="planned" /> Planned</span><span><i className="confirmed" /> Confirmed</span><span><i className="in-progress" /> In progress</span><span><i className="completed" /> Completed</span></footer>
    </section>}

    {section === "reports" && <section className="workflow-card workflow-report-card">
      <div className="workflow-report-toolbar">
        <div><h2>Activity reports</h2><p>Summary and participation trends for the selected activity date range.</p></div>
        <div className="workflow-heading-actions"><label>From<input type="date" value={reportFrom} onChange={(event) => setReportFrom(event.target.value)} /></label><label>To<input type="date" value={reportTo} onChange={(event) => setReportTo(event.target.value)} /></label><button className="secondary-button" onClick={exportReports} disabled={!reports.totalEvents}><Download size={15} /> Export report</button></div>
      </div>
      {reportLoading ? <div className="table-state">Loading activity reports…</div> : <div className="workflow-report-content">
        <div className="workflow-report-summary"><Metric label="Activities" value={reports.totalEvents} detail="In selected period" /><Metric label="Registrations" value={reports.registrations} detail="Registered or confirmed" /><Metric label="Waitlisted" value={reports.waitlisted} detail="Capacity-based waitlist" /></div>
        <div className="workflow-report-grid">
          <ReportBars title="Activities by status" rows={reports.byStatus} />
          <ReportBars title="Activities by type" rows={reports.byType} />
        </div>
        <section className="workflow-report-months"><h3>Monthly activity & registrations</h3>{reports.byMonth.length ? <div className="table-scroll"><table><thead><tr><th>Month</th><th>Activities</th><th>Registrations</th></tr></thead><tbody>{reports.byMonth.map((row) => <tr key={row.month}><td>{new Date(`${row.month}-01T00:00:00`).toLocaleDateString(undefined, { month: "long", year: "numeric" })}</td><td>{row.events}</td><td>{row.registrations}</td></tr>)}</tbody></table></div> : <p className="workflow-muted">No activities are available in this reporting period.</p>}</section>
      </div>}
    </section>}

    {activity && <div className="workflow-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setDetail(null); }}>
      <section className="workflow-detail" role="dialog" aria-modal="true" aria-labelledby="activity-detail-title">
        <header className="workflow-detail-header"><div><p className="eyebrow">{activity.eventCode} · {titleCase(activity.status)}</p><h2 id="activity-detail-title">{activity.name}</h2><p>{activity.eventType || "Uncategorized"}{activity.ministryName ? ` · ${activity.ministryName}` : " · Church-wide"}</p></div><button className="icon-button" onClick={() => setDetail(null)} aria-label="Close activity details"><X size={18} /></button></header>
        <div className="workflow-detail-actions"><button className="secondary-button" onClick={() => { setDraftStart(""); setDialog("edit"); }}>Edit activity</button><button className="secondary-button" onClick={exportParticipants} disabled={!detail?.participants.length}><Download size={14} /> Export participants</button><button className="add-button" disabled={!canRegister(activity)} onClick={() => { setPersonType("MEMBER"); setDialog("participant"); }}><Plus size={15} /> Register participant</button></div>
        {!canRegister(activity) && <div className="workflow-callout warning">Registration is closed for this event's status, start time, or configured registration window.</div>}
        <div className="workflow-detail-grid">
          <Info label="Starts" value={dateTimeLabel(activity.startsAt)} /><Info label="Ends" value={dateTimeLabel(activity.endsAt)} />
          <Info label="Location" value={activity.location || "Not set"} /><Info label="Organizer" value={activity.organizerName || "Not assigned"} />
          <Info label="Ministry" value={activity.ministryName || "Church-wide"} /><Info label="Budget (RWF)" value={activity.budgetAmount == null ? "Not set" : activity.budgetAmount.toLocaleString()} />
          <Info label="Capacity" value={activity.capacity == null ? "Unlimited" : `${activity.participantCount} / ${activity.capacity}`} /><Info label="Waitlist" value={String(activity.waitlistCount)} />
          <Info label="Registration opens" value={dateTimeLabel(activity.registrationOpensAt)} /><Info label="Registration closes" value={dateTimeLabel(activity.registrationClosesAt)} />
        </div>
        {activity.description && <p className="workflow-notes">{activity.description}</p>}
        <section className="workflow-record-section"><div className="workflow-participants-heading"><h3>Participants ({detail?.participants.length ?? 0})</h3><span>{activity.participantCount} registered · {activity.confirmedCount} confirmed · {activity.waitlistCount} waitlisted</span></div>
          {detail?.participants.length ? detail.participants.map((participant) => <ParticipantRow key={`${participant.personType}-${participant.personNumber}`} participant={participant} onSave={updateParticipant} />) : <p className="workflow-muted">No participants registered.</p>}
        </section>
      </section>
    </div>}

    {dialog && <ActivityDialog title={modalTitle} error={error} onClose={() => setDialog(null)}>
      {dialog === "participant" && detail ? <form className="workflow-form-grid" onSubmit={(event) => void addParticipant(event)}>
        <label>Record type<select value={personType} onChange={(event) => setPersonType(event.target.value as ActivityPerson["type"])}><option value="MEMBER">Church member</option><option value="VISITOR">Visitor</option></select></label>
        <ActivityPersonLookup key={personType} type={personType} name={personType === "MEMBER" ? "memberId" : "visitorId"} label={personType === "MEMBER" ? "Select member" : "Select visitor"} requiredSelection />
        <label>Participation role (optional)<input name="role" maxLength={80} placeholder="Participant, speaker, volunteer…" /></label>
        <div className="workflow-callout workflow-wide">Participants must already exist in the central Members or Visitors directory. If this event reaches capacity, new registrations enter the waitlist; cancelling a registration automatically promotes the next person.</div>
        <footer className="modal-actions workflow-wide"><button type="button" className="secondary-button" onClick={() => setDialog(null)}>Cancel</button><button className="add-button" disabled={saving}>{saving ? "Registering…" : "Register participant"}</button></footer>
      </form> : <form className="workflow-form-grid" onSubmit={(event) => void saveEvent(event)}>
        <label>Activity name<input name="name" required maxLength={180} defaultValue={dialog === "edit" ? activity?.name : ""} /></label>
        <label>Type<input name="eventType" list="activity-type-options" maxLength={60} defaultValue={dialog === "edit" ? activity?.eventType : ""} placeholder="Worship service, outreach, training…" /><datalist id="activity-type-options">{["Worship Service", "Conference", "Fellowship", "Outreach", "Training", "Fundraiser", "Meeting"].map((option) => <option key={option} value={option} />)}</datalist></label>
        <label>Starts<input name="startsAt" type="datetime-local" required defaultValue={dialog === "edit" ? localInput(activity?.startsAt) : draftStart || initialDateTime()} /></label>
        <label>Ends<input name="endsAt" type="datetime-local" defaultValue={dialog === "edit" ? localInput(activity?.endsAt) : ""} /></label>
        <label>Location<input name="location" maxLength={180} defaultValue={dialog === "edit" ? activity?.location : ""} /></label>
        <label>Ministry<select name="ministryId" defaultValue={dialog === "edit" ? activity?.ministryId || "" : ""}><option value="">Church-wide</option>{ministries.map((ministry) => <option key={ministry.id} value={ministry.id}>{ministry.name}</option>)}</select></label>
        <ActivityPersonLookup name="organizerId" label="Organizer (optional)" initialId={dialog === "edit" ? activity?.organizerId : undefined} initialName={dialog === "edit" ? activity?.organizerName : undefined} />
        <label>Capacity (optional)<input name="capacity" type="number" min="1" defaultValue={dialog === "edit" ? activity?.capacity : ""} /></label>
        <label>Budget (RWF, optional)<input name="budgetAmount" type="number" min="0" step="0.01" defaultValue={dialog === "edit" ? activity?.budgetAmount : ""} /></label>
        <label>Status<select name="status" defaultValue={dialog === "edit" ? activity?.status : "PLANNED"}>{eventStatuses.map((item) => <option key={item} value={item}>{titleCase(item)}</option>)}</select></label>
        <label>Registration opens<input name="registrationOpensAt" type="datetime-local" defaultValue={dialog === "edit" ? localInput(activity?.registrationOpensAt) : ""} /></label>
        <label>Registration closes<input name="registrationClosesAt" type="datetime-local" defaultValue={dialog === "edit" ? localInput(activity?.registrationClosesAt) : ""} /></label>
        <label className="workflow-wide">Description<textarea name="description" rows={4} maxLength={5000} defaultValue={dialog === "edit" ? activity?.description : ""} /></label>
        <footer className="modal-actions workflow-wide"><button type="button" className="secondary-button" onClick={() => setDialog(null)}>Cancel</button><button className="add-button" disabled={saving}>{saving ? "Saving…" : dialog === "edit" ? "Save changes" : "Create activity"}</button></footer>
      </form>}
    </ActivityDialog>}
  </section>;
}

function ActivityPersonLookup({ type = "MEMBER", name, label, initialId, initialName, requiredSelection = false }: {
  type?: ActivityPerson["type"]; name: string; label: string; initialId?: string; initialName?: string; requiredSelection?: boolean;
}) {
  const [query, setQuery] = useState(initialName || "");
  const [id, setId] = useState(initialId || "");
  const [matches, setMatches] = useState<ActivityPerson[]>([]);
  const [lookupError, setLookupError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    inputRef.current?.setCustomValidity(requiredSelection && query.trim() && !id
      ? "Select an existing record from the search results."
      : "");
  }, [id, query, requiredSelection]);
  useEffect(() => {
    const term = query.trim();
    if (term.length < 2 || (id && initialName === query)) { setMatches([]); return; }
    let active = true;
    const timer = window.setTimeout(() => {
      void api.activityPeople(type, term).then((result) => {
        if (active) { setMatches(result); setLookupError(""); }
      }).catch((reason: unknown) => {
        if (active) {
          setMatches([]);
          setLookupError(reason instanceof Error ? reason.message : "Could not search records.");
        }
      });
    }, 250);
    return () => { active = false; window.clearTimeout(timer); };
  }, [id, initialName, query, type]);
  return <label className="workflow-lookup">{label}
    <input ref={inputRef} required={requiredSelection} value={query} onChange={(event) => { setQuery(event.target.value); setId(""); setMatches([]); setLookupError(""); }} placeholder="Search by name or record number" autoComplete="off" />
    <input name={name} type="hidden" value={id} />
    {matches.length > 0 && <span className="workflow-lookup-results">{matches.map((person) => <button type="button" key={person.id} onClick={() => { setId(person.id); setQuery(person.name); setMatches([]); }}>{person.name}<small>{person.number} · {titleCase(person.type)}</small></button>)}</span>}
    {lookupError && <small className="workflow-inline-error">{lookupError}</small>}
    {query.length >= 2 && !id && !matches.length && !lookupError && <small className="workflow-form-hint">Choose a matching record from the results.</small>}
  </label>;
}

function ParticipantRow({ participant, onSave }: {
  participant: ActivityDetail["participants"][number];
  onSave: (participant: ActivityDetail["participants"][number], input: { role: string; registrationStatus: string }) => Promise<void>;
}) {
  const [status, setStatus] = useState(participant.registrationStatus);
  const [role, setRole] = useState(participant.role || "");
  const [saving, setSaving] = useState(false);
  return <form className="workflow-activity-participant" onSubmit={async (event) => {
    event.preventDefault();
    setSaving(true);
    await onSave(participant, { role, registrationStatus: status });
    setSaving(false);
  }}>
    <div className="workflow-activity-person"><strong>{participant.personName}</strong><small>{participant.personNumber} · {titleCase(participant.personType)}</small></div>
    <input aria-label={`Role for ${participant.personName}`} value={role} onChange={(event) => setRole(event.target.value)} maxLength={80} placeholder="Role" />
    <select aria-label={`Registration status for ${participant.personName}`} value={status} onChange={(event) => setStatus(event.target.value as typeof status)}>{registrationStatuses.map((item) => <option key={item} value={item}>{titleCase(item)}</option>)}</select>
    <button className="secondary-button" disabled={saving}>{saving ? "Saving…" : "Save"}</button>
  </form>;
}

function ActivityDialog({ title, error, onClose, children }: {
  title: string; error: string; onClose: () => void; children: React.ReactNode;
}) {
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="member-modal workflow-form-modal" role="dialog" aria-modal="true" aria-labelledby="activity-dialog-title">
      <header className="modal-header"><div><p className="eyebrow">ACTIVITY MANAGEMENT</p><h2 id="activity-dialog-title">{title}</h2></div><button type="button" className="icon-button" onClick={onClose} aria-label="Close"><X size={18} /></button></header>
      {error && <div className="error-banner workflow-dialog-error" role="alert">{error}</div>}
      {children}
    </section>
  </div>;
}

function ReportBars({ title, rows }: { title: string; rows: ActivityReports["byType"] }) {
  const maximum = Math.max(1, ...rows.map((row) => row.count));
  return <section className="workflow-report-bars"><h3>{title}</h3>{rows.length ? rows.map((row) => <div className="workflow-report-bar" key={row.label}><span>{titleCase(row.label)}</span><div><i style={{ width: `${Math.max(3, (row.count / maximum) * 100)}%` }} /></div><strong>{row.count}</strong></div>) : <p className="workflow-muted">No data for this period.</p>}</section>;
}
function Metric({ label, value, detail }: { label: string; value: number | string; detail: string }) {
  return <article className="workflow-metric"><span>{label}</span><strong>{typeof value === "number" ? value.toLocaleString() : value}</strong><small>{detail}</small></article>;
}
function Info({ label, value }: { label: string; value: string }) {
  return <div className="workflow-info"><span>{label}</span><strong>{value}</strong></div>;
}
function Pager({ page, totalPages, setPage }: { page: number; totalPages: number; setPage: (page: number) => void }) {
  return <footer className="workflow-pager"><span>{totalPages ? `Page ${page + 1} of ${totalPages}` : "No pages"}</span><div><button className="secondary-button" disabled={page <= 0} onClick={() => setPage(page - 1)}>Previous</button><button className="secondary-button" disabled={page + 1 >= totalPages} onClick={() => setPage(page + 1)}>Next</button></div></footer>;
}
function getMonthDays(month: Date) {
  const firstDay = new Date(month.getFullYear(), month.getMonth(), 1);
  const mondayOffset = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const slots = Math.ceil((mondayOffset + daysInMonth) / 7) * 7;
  return Array.from({ length: slots }, (_, index) =>
    new Date(month.getFullYear(), month.getMonth(), index - mondayOffset + 1));
}
function downloadCsv(rows: Array<Array<string | number>>, filename: string) {
  const csv = rows.map((row) => row.map((value) => {
    const text = String(value).replace(/^[=+\-@]/, (prefix) => `'${prefix}`);
    return `"${text.replaceAll('"', '""')}"`;
  }).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
function canRegister(activity: ActivityRecord) {
  const now = Date.now();
  return (activity.status === "PLANNED" || activity.status === "CONFIRMED")
    && new Date(activity.startsAt).getTime() > now
    && (!activity.registrationOpensAt || new Date(activity.registrationOpensAt).getTime() <= now)
    && (!activity.registrationClosesAt || new Date(activity.registrationClosesAt).getTime() >= now);
}
function ActivityDemoNotice() {
  return <section className="workflow-demo-notice"><CalendarDays size={24} /><div><strong>Activities are connected to the church database</strong><p>Demo preview does not create sample events or registrations. Sign in with an authorized account to create and manage real activities.</p></div></section>;
}
