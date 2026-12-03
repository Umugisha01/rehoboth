import { useCallback, useEffect, useState } from "react";
import { Activity, BookOpen, Download, Plus, RefreshCw, Search, UserRound, X } from "lucide-react";
import {
  api, type DiscipleshipProgram, type JourneyDetail, type JourneyPerson,
  type JourneyRecord, type JourneySummary,
} from "./api";
import "./workflow.css";

type Dialog = "journey" | "editJourney" | "milestone" | "enroll" | "conversion" | "program" | "lesson" | null;
type Tab = "journeys" | "programs";
const stages = ["FIRST_VISIT", "FAITH_CONVERSATION", "CONVERSION", "DISCIPLESHIP", "BAPTISM_PREPARATION", "BAPTIZED", "CHURCH_INTEGRATION", "COMPLETED", "PAUSED"];
const statuses = ["ACTIVE", "PAUSED", "COMPLETED"];
const emptySummary: JourneySummary = { total: 0, active: 0, visitors: 0, overdueReviews: 0, activePrograms: 0, ongoingEnrollments: 0 };
const fmt = (value?: string) => value ? new Date(value).toLocaleString() : "—";
const dateOnly = (value?: string) => value ? new Date(`${value.slice(0, 10)}T00:00:00`).toLocaleDateString() : "—";
const localDateTime = (value?: string) => value ? new Date(value).toISOString().slice(0, 16) : "";
const isoDateTime = (value: FormDataEntryValue | null) => value ? new Date(String(value)).toISOString() : null;
const val = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
const optional = (value: string) => value || null;

export default function SpiritualJourneyPage({ csrf, demoMode }: { csrf: string; demoMode: boolean }) {
  const [summary, setSummary] = useState(emptySummary);
  const [rows, setRows] = useState<JourneyRecord[]>([]);
  const [programs, setPrograms] = useState<DiscipleshipProgram[]>([]);
  const [selected, setSelected] = useState<JourneyDetail | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [tab, setTab] = useState<Tab>("journeys");
  const [search, setSearch] = useState("");
  const [stage, setStage] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [personType, setPersonType] = useState<JourneyPerson["type"]>("MEMBER");
  const [selectedProgram, setSelectedProgram] = useState<DiscipleshipProgram | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    if (demoMode) return;
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ search, stage, status, page: String(page), size: "20" });
      const [nextSummary, result, nextPrograms] = await Promise.all([
        api.journeySummary(), api.journeys(params), api.discipleshipPrograms(),
      ]);
      setSummary(nextSummary);
      setRows(result.content);
      setTotalPages(result.totalPages);
      setPrograms(nextPrograms);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load spiritual journey records.");
    } finally { setLoading(false); }
  }, [demoMode, page, search, stage, status]);
  useEffect(() => { void load(); }, [load]);

  const openJourney = async (id: string) => {
    setError("");
    try { setSelected(await api.journey(id)); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not load journey details."); }
  };
  const refresh = async () => {
    if (selected) await openJourney(selected.journey.id);
    await load();
  };
  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSaving(true);
    setError("");
    try {
      if (dialog === "journey") {
        await api.createJourney({
          memberId: optional(val(form, "memberId")),
          visitorId: optional(val(form, "visitorId")),
          stage: val(form, "stage"),
          status: val(form, "status"),
          mentorId: optional(val(form, "mentorId")),
          nextStep: optional(val(form, "nextStep")),
          reviewAt: isoDateTime(form.get("reviewAt")),
          notes: optional(val(form, "notes")),
        }, csrf);
        setNotice("Spiritual journey started.");
      } else if (dialog === "editJourney" && selected) {
        await api.updateJourney(selected.journey.id, {
          stage: val(form, "stage"),
          status: val(form, "status"),
          mentorId: optional(val(form, "mentorId")),
          nextStep: optional(val(form, "nextStep")),
          reviewAt: isoDateTime(form.get("reviewAt")),
          stageNotes: optional(val(form, "stageNotes")),
        }, csrf);
        setNotice("Journey stage and next steps updated.");
      } else if (dialog === "milestone" && selected) {
        await api.addJourneyMilestone(selected.journey.id, {
          title: val(form, "title"),
          description: optional(val(form, "description")),
          mentorId: optional(val(form, "mentorId")),
        }, csrf);
        setNotice("Milestone recorded.");
      } else if (dialog === "enroll" && selected) {
        await api.enrollInDiscipleship(selected.journey.id, val(form, "programId"), csrf, optional(val(form, "enrolledAt")) || undefined);
        setNotice("Member enrolled in the discipleship program.");
      } else if (dialog === "conversion" && selected) {
        await api.saveConversionRecord(selected.journey.id, {
          convertedAt: val(form, "convertedAt"),
          serviceOrEvent: optional(val(form, "serviceOrEvent")),
          prayerCounselorId: optional(val(form, "prayerCounselorId")),
          followupLeaderId: optional(val(form, "followupLeaderId")),
          followupStatus: val(form, "followupStatus"),
          discipleshipStartedAt: optional(val(form, "discipleshipStartedAt")),
          discipleshipCompletedAt: optional(val(form, "discipleshipCompletedAt")),
          baptized: form.get("baptized") === "on",
          baptismDate: optional(val(form, "baptismDate")),
          notes: optional(val(form, "notes")),
        }, csrf);
        setNotice("Conversion and baptism record saved.");
      } else if (dialog === "program") {
        const body = {
          name: val(form, "name"),
          description: optional(val(form, "description")),
          instructorId: optional(val(form, "instructorId")),
          startsOn: optional(val(form, "startsOn")),
          endsOn: optional(val(form, "endsOn")),
          capacity: val(form, "capacity") ? Number(val(form, "capacity")) : null,
          status: val(form, "status"),
        };
        if (selectedProgram) {
          await api.updateDiscipleshipProgram(selectedProgram.id, body, csrf);
          setNotice("Discipleship program updated.");
        } else {
          await api.createDiscipleshipProgram(body, csrf);
          setNotice("Discipleship program created.");
        }
      } else if (dialog === "lesson" && selectedProgram) {
        await api.addDiscipleshipLesson(selectedProgram.id, {
          title: val(form, "title"),
          lessonDate: optional(val(form, "lessonDate")),
        }, csrf);
        setNotice("Lesson added to the program.");
      }
      setDialog(null);
      setSelectedProgram(null);
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The change could not be saved.");
    } finally { setSaving(false); }
  };
  const openNewJourney = () => { setPersonType("MEMBER"); setNotice(""); setDialog("journey"); };
  const openProgram = (program?: DiscipleshipProgram) => { setSelectedProgram(program || null); setDialog("program"); };
  const exportList = () => {
    const records = tab === "journeys"
      ? [["Person", "Record number", "Type", "Stage", "Status", "Mentor", "Next step", "Review date"],
        ...rows.map((row) => [row.personName, row.personNumber, row.visitorId ? "Visitor" : "Member",
          row.stage, row.status, row.mentorName || "", row.nextStep || "", row.reviewAt || ""])]
      : [["Program", "Status", "Instructor", "Lessons", "Enrolled", "Capacity", "Starts", "Ends"],
        ...programs.map((program) => [program.name, program.status, program.instructorName || "",
          program.lessonCount ?? 0, program.enrollmentCount, program.capacity ?? "", program.startsOn || "", program.endsOn || ""])];
    const csv = records.map((line) => line.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(",")).join("\r\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    link.download = tab === "journeys" ? "gracelink-spiritual-journeys.csv" : "gracelink-discipleship-programs.csv";
    link.click();
    URL.revokeObjectURL(link.href);
  };
  const dialogTitle = dialog === "journey" ? "Start a journey" : dialog === "editJourney" ? "Update journey" :
    dialog === "milestone" ? "Record milestone" : dialog === "enroll" ? "Enroll in a program" :
    dialog === "conversion" ? "Conversion & baptism record" : dialog === "lesson" ? "Add program lesson" :
    selectedProgram ? "Edit discipleship program" : "Create discipleship program";

  if (demoMode) return <WorkflowDemoNotice />;
  const journey = selected?.journey;
  return <section className="workflow-page">
    <header className="workflow-heading">
      <div><p className="eyebrow">DISCIPLESHIP & INTEGRATION</p><h1>Spiritual Journey</h1><p>Record agreed next steps, mentor support, milestones, and discipleship progress.</p></div>
      <div className="workflow-heading-actions">
        <button className="secondary-button" onClick={() => void load()}><RefreshCw size={15} /> Refresh</button>
        <button className="secondary-button" onClick={exportList} disabled={tab === "journeys" ? !rows.length : !programs.length}><Download size={15} /> Export list</button>
        {tab === "journeys" ? <button className="add-button" onClick={openNewJourney}><Plus size={16} /> Start journey</button> : <button className="add-button" onClick={() => openProgram()}><Plus size={16} /> Create program</button>}
      </div>
    </header>
    {error && <div className="error-banner" role="alert">{error}</div>}
    {notice && <div className="success-banner" role="status">{notice}<button className="icon-button" onClick={() => setNotice("")} aria-label="Dismiss"><X size={14} /></button></div>}
    <div className="workflow-metrics">
      <Metric label="Journey records" value={summary.total} detail={`${summary.active} currently active`} />
      <Metric label="Visitor journeys" value={summary.visitors} detail="Linked to visitor records" />
      <Metric label="Reviews overdue" value={summary.overdueReviews} detail="Active journey check-ins" emphasis />
      <Metric label="Ongoing enrollments" value={summary.ongoingEnrollments} detail={`${summary.activePrograms} active programs`} />
    </div>
    <div className="workflow-tabs" role="tablist" aria-label="Spiritual journey sections">
      <button role="tab" aria-selected={tab === "journeys"} className={tab === "journeys" ? "active" : ""} onClick={() => setTab("journeys")}><Activity size={15} /> Journey records</button>
      <button role="tab" aria-selected={tab === "programs"} className={tab === "programs" ? "active" : ""} onClick={() => setTab("programs")}><BookOpen size={15} /> Discipleship programs</button>
    </div>
    {tab === "journeys" ? <div className="workflow-card">
      <div className="workflow-toolbar">
        <label className="workflow-search"><Search size={16} /><input value={search} onChange={(event) => { setPage(0); setSearch(event.target.value); }} placeholder="Search person, member number or next step" /></label>
        <select value={stage} onChange={(event) => { setPage(0); setStage(event.target.value); }} aria-label="Filter by journey stage"><option value="">All stages</option>{stages.map((item) => <option key={item} value={item}>{label(item)}</option>)}</select>
        <select value={status} onChange={(event) => { setPage(0); setStatus(event.target.value); }} aria-label="Filter by journey status"><option value="">All statuses</option>{statuses.map((item) => <option key={item} value={item}>{label(item)}</option>)}</select>
      </div>
      {loading ? <div className="table-state">Loading journey records…</div> : rows.length === 0 ? <div className="table-state"><Activity size={25} /><strong>No journey records found</strong><span>Start a record for a member or visitor to track their agreed next steps.</span></div> :
        <div className="table-scroll"><table><thead><tr><th>Person</th><th>Stage</th><th>Mentor</th><th>Next step</th><th>Review date</th><th>Status</th><th /></tr></thead><tbody>
          {rows.map((row) => <tr key={row.id}><td><button className="workflow-row-link" onClick={() => void openJourney(row.id)}><strong>{row.personName}</strong><small>{row.personNumber} · {row.visitorId ? "Visitor" : "Member"}</small></button></td><td><span className="stage-pill">{label(row.stage)}</span></td><td>{row.mentorName || "—"}</td><td className="workflow-next-step">{row.nextStep || "No next step recorded"}</td><td>{row.reviewAt ? fmt(row.reviewAt) : "—"}</td><td><span className={`status ${row.status.toLowerCase()}`}>{label(row.status)}</span></td><td><button className="text-button" onClick={() => void openJourney(row.id)}>Open</button></td></tr>)}
        </tbody></table></div>}
      <Pager page={page} totalPages={totalPages} setPage={setPage} />
    </div> : <div className="workflow-card">
      <div className="workflow-card-heading"><div><h2>Discipleship pathways</h2><p>Build reusable programs and track enrolled members' lesson progress.</p></div></div>
      {loading ? <div className="table-state">Loading programs…</div> : programs.length === 0 ? <div className="table-state"><BookOpen size={25} /><strong>No programs yet</strong><span>Create a program, add lessons, then enroll members from their journey record.</span></div> :
        <div className="workflow-program-grid">{programs.map((program) => <article className="workflow-program" key={program.id}>
          <div className="workflow-program-top"><span className="program-icon"><BookOpen size={19} /></span><span className={`status ${program.status.toLowerCase()}`}>{label(program.status)}</span></div>
          <h3>{program.name}</h3><p>{program.description || "No description provided."}</p>
          <div className="workflow-program-stats"><span><strong>{program.lessonCount ?? 0}</strong> lessons</span><span><strong>{program.enrollmentCount}</strong> enrolled</span><span><strong>{program.capacity ?? "—"}</strong> capacity</span></div>
          <div className="workflow-program-meta"><span>Instructor</span><strong>{program.instructorName || "Unassigned"}</strong></div>
          <div className="workflow-program-meta"><span>Schedule</span><strong>{program.startsOn || program.endsOn ? `${dateOnly(program.startsOn)} – ${dateOnly(program.endsOn)}` : "Not scheduled"}</strong></div>
          <div className="workflow-program-actions"><button className="secondary-button" onClick={() => openProgram(program)}>Edit</button><button className="secondary-button" onClick={() => { setSelectedProgram(program); setDialog("lesson"); }}>Add lesson</button></div>
        </article>)}</div>}
    </div>}

    {journey && <div className="workflow-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null); }}>
      <section className="workflow-detail" role="dialog" aria-modal="true" aria-labelledby="journey-detail-title">
        <header className="workflow-detail-header"><div><p className="eyebrow">{journey.personNumber} · {journey.visitorId ? "VISITOR" : "MEMBER"}</p><h2 id="journey-detail-title">{journey.personName}</h2><p>{label(journey.stage)} · {label(journey.status)}</p></div><button className="icon-button" onClick={() => setSelected(null)} aria-label="Close journey"><X size={18} /></button></header>
        <div className="workflow-detail-actions">
          <button className="secondary-button" onClick={() => setDialog("editJourney")}>Update journey</button>
          <button className="secondary-button" onClick={() => setDialog("milestone")}>Add milestone</button>
          {journey.memberId && <button className="secondary-button" onClick={() => setDialog("enroll")}>Enroll in program</button>}
          {journey.memberId && <button className="add-button" onClick={() => setDialog("conversion")}>Conversion / baptism</button>}
        </div>
        <div className="workflow-detail-grid"><Info label="Mentor" value={journey.mentorName || "Not assigned"} /><Info label="Review date" value={fmt(journey.reviewAt)} /><Info label="Started" value={fmt(journey.startedAt)} /><Info label="Programs" value={String(journey.programCount)} /></div>
        <section className="workflow-record-section"><h3>Agreed next step</h3><div className="workflow-private-notes">{journey.nextStep || "No next step recorded."}</div></section>
        {selected.conversion && <section className="workflow-record-section"><h3>Conversion record</h3><div className="workflow-detail-grid"><Info label="Conversion date" value={dateOnly(selected.conversion.convertedAt)} /><Info label="Follow-up" value={label(selected.conversion.followupStatus)} /><Info label="Baptized" value={selected.conversion.baptized ? `Yes · ${dateOnly(selected.conversion.baptismDate)}` : "Not yet recorded"} /></div>{selected.conversion.notes && <p className="workflow-notes">{selected.conversion.notes}</p>}</section>}
        <div className="workflow-timeline-columns">
          <section className="workflow-record-section"><h3>Stage history</h3>{selected.history.length ? selected.history.map((item) => <article className="workflow-timeline-item" key={item.id}><strong>{label(item.newStage)}</strong><span>{item.previousStage ? `From ${label(item.previousStage)} · ` : ""}{fmt(item.changedAt)}</span>{item.changedByName && <small>Updated by {item.changedByName}</small>}{item.notes && <p>{item.notes}</p>}</article>) : <p className="workflow-muted">No stage history.</p>}</section>
          <section className="workflow-record-section"><h3>Milestones</h3>{selected.milestones.length ? selected.milestones.map((item) => <article className="workflow-timeline-item" key={item.id}><strong>{item.title}</strong><span>{fmt(item.completedAt)}{item.mentorName ? ` · ${item.mentorName}` : ""}</span>{item.description && <p>{item.description}</p>}</article>) : <p className="workflow-muted">No milestones recorded.</p>}</section>
        </div>
        <section className="workflow-record-section"><h3>Discipleship enrollments</h3>{selected.enrollments.length ? selected.enrollments.map((enrollment) => <article className="workflow-enrollment" key={enrollment.id}>
          <header><div><strong>{enrollment.programName}</strong><span>{label(enrollment.status)} · Enrolled {dateOnly(enrollment.enrolledAt)}</span></div><span className={`status ${enrollment.status.toLowerCase()}`}>{label(enrollment.status)}</span></header>
          {enrollment.lessons.map((lesson) => <LessonProgress key={lesson.id} lesson={lesson} enrollmentId={enrollment.id} csrf={csrf} onSaved={refresh} onError={setError} />)}
        </article>) : <p className="workflow-muted">No program enrollments yet.</p>}</section>
      </section>
    </div>}

    {dialog && <WorkflowDialog title={dialogTitle} onClose={() => { setDialog(null); setSelectedProgram(null); }} onSubmit={submit} saving={saving} error={error}>
      {dialog === "journey" && <div className="workflow-form-grid">
        <label>Person type<select value={personType} onChange={(event) => setPersonType(event.target.value as JourneyPerson["type"])}><option value="MEMBER">Church member</option><option value="VISITOR">Visitor</option></select></label>
        <JourneyPersonLookup key={personType} type={personType} name={personType === "MEMBER" ? "memberId" : "visitorId"} label={personType === "MEMBER" ? "Select member" : "Select visitor"} />
        <label>Journey stage<select name="stage" defaultValue="FIRST_VISIT">{stages.filter((item) => !["PAUSED", "COMPLETED"].includes(item)).map((item) => <option key={item} value={item}>{label(item)}</option>)}</select></label>
        <label>Status<select name="status" defaultValue="ACTIVE">{statuses.map((item) => <option key={item} value={item}>{label(item)}</option>)}</select></label>
        <JourneyPersonLookup type="MEMBER" name="mentorId" label="Mentor (optional)" />
        <label>Review date/time<input name="reviewAt" type="datetime-local" /></label>
        <label className="workflow-wide">Agreed next step<textarea name="nextStep" rows={3} maxLength={5000} /></label>
        <label className="workflow-wide">Starting notes<textarea name="notes" rows={3} maxLength={5000} /></label>
      </div>}
      {dialog === "editJourney" && journey && <div className="workflow-form-grid">
        <label>Journey stage<select name="stage" defaultValue={journey.stage}>{stages.map((item) => <option key={item} value={item}>{label(item)}</option>)}</select></label>
        <label>Status<select name="status" defaultValue={journey.status}>{statuses.map((item) => <option key={item} value={item}>{label(item)}</option>)}</select></label>
        <JourneyPersonLookup type="MEMBER" name="mentorId" label="Mentor (optional)" initialId={journey.mentorId} initialName={journey.mentorName} />
        <label>Review date/time<input name="reviewAt" type="datetime-local" defaultValue={localDateTime(journey.reviewAt)} /></label>
        <label className="workflow-wide">Agreed next step<textarea name="nextStep" rows={4} maxLength={5000} defaultValue={journey.nextStep} /></label>
        <label className="workflow-wide">Stage change notes<textarea name="stageNotes" rows={3} maxLength={5000} /></label>
        <p className="workflow-form-hint">To complete a journey, set both the stage and status to Completed.</p>
      </div>}
      {dialog === "milestone" && <div className="workflow-form-grid"><label>Milestone title<input name="title" required maxLength={180} placeholder="Baptism preparation, joined a group…" /></label><JourneyPersonLookup type="MEMBER" name="mentorId" label="Mentor (optional)" initialId={journey?.mentorId} initialName={journey?.mentorName} /><label className="workflow-wide">Description<textarea name="description" rows={4} maxLength={5000} /></label></div>}
      {dialog === "enroll" && <div className="workflow-form-grid"><label className="workflow-wide">Active program<select name="programId" required defaultValue=""><option value="" disabled>Select a program</option>{programs.filter((program) => program.status === "ACTIVE").map((program) => <option key={program.id} value={program.id}>{program.name}{program.capacity != null ? ` (${program.enrollmentCount}/${program.capacity})` : ""}</option>)}</select></label><label>Enrollment date<input name="enrolledAt" type="date" defaultValue={new Date().toISOString().slice(0, 10)} /></label></div>}
      {dialog === "conversion" && <div className="workflow-form-grid">
        <label>Conversion date<input name="convertedAt" type="date" required defaultValue={selected?.conversion?.convertedAt || new Date().toISOString().slice(0, 10)} /></label>
        <label>Service / event<input name="serviceOrEvent" maxLength={180} defaultValue={selected?.conversion?.serviceOrEvent} /></label>
        <JourneyPersonLookup type="MEMBER" name="prayerCounselorId" label="Prayer counselor (optional)" />
        <JourneyPersonLookup type="MEMBER" name="followupLeaderId" label="Follow-up leader (optional)" />
        <label>Follow-up status<select name="followupStatus" defaultValue={selected?.conversion?.followupStatus || "NEW"}>{["NEW", "CONTACTED", "SCHEDULED", "COMPLETED", "NO_RESPONSE"].map((item) => <option key={item} value={item}>{label(item)}</option>)}</select></label>
        <label className="workflow-checkbox"><input type="checkbox" name="baptized" defaultChecked={selected?.conversion?.baptized} /> Baptized</label>
        <label>Baptism date<input name="baptismDate" type="date" defaultValue={selected?.conversion?.baptismDate} /></label>
        <label>Discipleship started<input name="discipleshipStartedAt" type="date" defaultValue={selected?.conversion?.discipleshipStartedAt} /></label>
        <label>Discipleship completed<input name="discipleshipCompletedAt" type="date" defaultValue={selected?.conversion?.discipleshipCompletedAt} /></label>
        <label className="workflow-wide">Notes<textarea name="notes" rows={3} maxLength={5000} defaultValue={selected?.conversion?.notes} /></label>
      </div>}
      {dialog === "program" && <div className="workflow-form-grid">
        <label>Program name<input name="name" required maxLength={160} defaultValue={selectedProgram?.name} /></label>
        <JourneyPersonLookup type="MEMBER" name="instructorId" label="Instructor (optional)" initialId={selectedProgram?.instructorId} initialName={selectedProgram?.instructorName} />
        <label>Starts on<input name="startsOn" type="date" defaultValue={selectedProgram?.startsOn} /></label>
        <label>Ends on<input name="endsOn" type="date" defaultValue={selectedProgram?.endsOn} /></label>
        <label>Capacity (optional)<input name="capacity" type="number" min="1" defaultValue={selectedProgram?.capacity} /></label>
        <label>Status<select name="status" defaultValue={selectedProgram?.status || "ACTIVE"}>{["ACTIVE", "INACTIVE", "COMPLETED"].map((item) => <option key={item} value={item}>{label(item)}</option>)}</select></label>
        <label className="workflow-wide">Description<textarea name="description" rows={4} maxLength={5000} defaultValue={selectedProgram?.description} /></label>
      </div>}
      {dialog === "lesson" && selectedProgram && <div className="workflow-form-grid"><div className="workflow-callout workflow-wide">Add a lesson to <strong>{selectedProgram.name}</strong>. Members enrolled in this program will be able to track attendance and completion for it.</div><label>Lesson title<input name="title" required maxLength={180} /></label><label>Lesson date<input name="lessonDate" type="date" /></label></div>}
    </WorkflowDialog>}
  </section>;
}

function JourneyPersonLookup({ type, name, label, initialId, initialName }: { type: JourneyPerson["type"]; name: string; label: string; initialId?: string; initialName?: string }) {
  const [query, setQuery] = useState(initialName || "");
  const [id, setId] = useState(initialId || "");
  const [matches, setMatches] = useState<JourneyPerson[]>([]);
  const [lookupError, setLookupError] = useState("");
  useEffect(() => {
    if (query.trim().length < 2 || (id && initialName === query)) { setMatches([]); return; }
    let active = true;
    const timer = window.setTimeout(() => {
      void api.journeyPeople(type, query.trim()).then((result) => {
        if (active) { setMatches(result); setLookupError(""); }
      }).catch((reason: unknown) => {
        if (active) { setMatches([]); setLookupError(reason instanceof Error ? reason.message : "Could not search records."); }
      });
    }, 250);
    return () => { active = false; window.clearTimeout(timer); };
  }, [id, initialName, query, type]);
  return <label className="workflow-lookup">{label}
    <input value={query} onChange={(event) => { setQuery(event.target.value); setId(""); setMatches([]); setLookupError(""); }} placeholder={`Type ${type === "MEMBER" ? "a member" : "a visitor"} name or number`} autoComplete="off" />
    <input type="hidden" name={name} value={id} />
    {matches.length > 0 && <span className="workflow-lookup-results">{matches.map((person) => <button type="button" key={person.id} onClick={() => { setId(person.id); setQuery(person.name); setMatches([]); }}>{person.name}<small>{person.number}</small></button>)}</span>}
    {lookupError && <small className="workflow-inline-error">{lookupError}</small>}
    {query.length >= 2 && !id && !matches.length && !lookupError && <small className="workflow-form-hint">Choose a matching record from the results.</small>}
  </label>;
}

function LessonProgress({ lesson, enrollmentId, csrf, onSaved, onError }: {
  lesson: { id: string; title: string; lessonDate?: string; attended: boolean; completed: boolean; assessment?: string; instructorNotes?: string };
  enrollmentId: string; csrf: string; onSaved: () => void; onError: (message: string) => void;
}) {
  const [saving, setSaving] = useState(false);
  const save = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSaving(true);
    try {
      await api.updateLessonProgress(enrollmentId, lesson.id, {
        attended: form.get("attended") === "on",
        completed: form.get("completed") === "on",
        assessment: optional(String(form.get("assessment") ?? "").trim()),
        instructorNotes: optional(String(form.get("instructorNotes") ?? "").trim()),
      }, csrf);
      onSaved();
    } catch (reason) { onError(reason instanceof Error ? reason.message : "Could not save lesson progress."); }
    finally { setSaving(false); }
  };
  return <form className="workflow-lesson" onSubmit={(event) => void save(event)}>
    <div className="workflow-lesson-main"><strong>{lesson.title}</strong><small>{lesson.lessonDate ? dateOnly(lesson.lessonDate) : "Date not set"}</small></div>
    <label className="workflow-checkbox"><input name="attended" type="checkbox" defaultChecked={lesson.attended} /> Attended</label>
    <label className="workflow-checkbox"><input name="completed" type="checkbox" defaultChecked={lesson.completed} /> Completed</label>
    <input name="assessment" placeholder="Assessment" defaultValue={lesson.assessment} aria-label={`${lesson.title} assessment`} />
    <input name="instructorNotes" placeholder="Instructor notes" defaultValue={lesson.instructorNotes} aria-label={`${lesson.title} instructor notes`} />
    <button className="secondary-button" disabled={saving}>{saving ? "Saving…" : "Save"}</button>
  </form>;
}

function WorkflowDialog({ title, onClose, onSubmit, saving, error, children }: {
  title: string; onClose: () => void; onSubmit: (event: React.FormEvent<HTMLFormElement>) => void;
  saving: boolean; error: string; children: React.ReactNode;
}) {
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <form className="member-modal workflow-form-modal" onSubmit={onSubmit}>
      <header className="modal-header"><div><p className="eyebrow">SPIRITUAL JOURNEY</p><h2>{title}</h2></div><button type="button" className="icon-button" onClick={onClose} aria-label="Close"><X size={18} /></button></header>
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
  return <section className="workflow-demo-notice"><UserRound size={24} /><div><strong>Spiritual journey records are database-backed</strong><p>Demo preview does not load sample member, visitor, mentor, or discipleship records. Sign in with an authorized account to use this module.</p></div></section>;
}
function label(value: string) { return value.toLowerCase().replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase()); }
