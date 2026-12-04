import { useCallback, useEffect, useState } from "react";
import {
  api, type AdminRole, type AdminUser, type AdministrationOverview,
  type AuditEntry, type LeadershipAppointment, type Member, type Ministry, type Page,
} from "./api";
import { ClipboardList, KeyRound, Plus, Search, Shield, UserRound, Users } from "lucide-react";

type AdminTab = "Accounts" | "Roles & access" | "Leadership" | "Audit trail";
const tabs: AdminTab[] = ["Accounts", "Roles & access", "Leadership", "Audit trail"];
const errorText = (error: unknown) => error instanceof Error ? error.message : "The administration request failed.";
const dateText = (value?: string) => value ? new Date(value).toLocaleDateString() : "—";
const roleLabel = (code: string) => code.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
const leadershipPositions = ["Main Leader", "Assistant Leader", "Secretary", "Treasurer", "Coordinator", "Department Leader"];

export default function AdministrationPage({
  csrf, onCsrfChange, userRoles, demoMode,
}: {
  csrf: string;
  onCsrfChange: (value: string) => void;
  userRoles: string[];
  demoMode: boolean;
}) {
  const canManage = userRoles.some((role) => ["ROLE_SUPER_ADMIN", "ROLE_CHURCH_ADMIN"].includes(role));
  const canAudit = canManage || userRoles.includes("ROLE_AUDITOR");
  const [tab, setTab] = useState<AdminTab>(canManage ? "Accounts" : "Audit trail");
  const [overview, setOverview] = useState<AdministrationOverview | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [roles, setRoles] = useState<AdminRole[]>([]);
  const [leadership, setLeadership] = useState<LeadershipAppointment[]>([]);
  const [ministries, setMinistries] = useState<Ministry[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [auditPage, setAuditPage] = useState<Page<AuditEntry>>({ content: [], totalElements: 0, totalPages: 0, number: 0, size: 50 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [userSearch, setUserSearch] = useState("");
  const [userStatus, setUserStatus] = useState("");
  const [leadershipStatus, setLeadershipStatus] = useState("ALL");
  const [auditSearch, setAuditSearch] = useState("");
  const [auditAction, setAuditAction] = useState("");
  const [auditFrom, setAuditFrom] = useState("");
  const [auditTo, setAuditTo] = useState("");
  const [appliedAuditFilters, setAppliedAuditFilters] = useState({ search: "", action: "", from: "", to: "" });
  const [auditPageIndex, setAuditPageIndex] = useState(0);
  const [userModal, setUserModal] = useState<"create" | AdminUser | null>(null);
  const [leadershipModal, setLeadershipModal] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadManagement = useCallback(async () => {
    if (!canManage) return;
    setLoading(true);
    setError("");
    try {
      const [summary, userRows, roleRows, leadershipRows, ministryRows, memberPage] = await Promise.all([
        api.administrationOverview(),
        api.adminUsers(new URLSearchParams({
          search: userSearch.trim(),
          status: userStatus,
        })),
        api.adminRoles(),
        api.adminLeadership(leadershipStatus),
        api.ministries(new URLSearchParams()),
        api.members(new URLSearchParams({ page: "0", size: "100" })),
      ]);
      setOverview(summary);
      setUsers(userRows);
      setRoles(roleRows);
      setLeadership(leadershipRows);
      setMinistries(ministryRows);
      setMembers(memberPage.content);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setLoading(false);
    }
  }, [canManage, leadershipStatus, userSearch, userStatus]);

  const loadAudit = useCallback(async () => {
    if (!canAudit || tab !== "Audit trail") return;
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ page: String(auditPageIndex), size: "50" });
      if (appliedAuditFilters.search.trim()) params.set("search", appliedAuditFilters.search.trim());
      if (appliedAuditFilters.action.trim()) params.set("action", appliedAuditFilters.action.trim());
      if (appliedAuditFilters.from) params.set("from", appliedAuditFilters.from);
      if (appliedAuditFilters.to) params.set("to", appliedAuditFilters.to);
      setAuditPage(await api.administrationAudit(params));
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setLoading(false);
    }
  }, [appliedAuditFilters, auditPageIndex, canAudit, tab]);

  useEffect(() => { void loadManagement(); }, [loadManagement]);
  useEffect(() => { void loadAudit(); }, [loadAudit]);

  const showNotice = (message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 3500);
  };

  const saveUser = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    const data = new FormData(event.currentTarget);
    const rolesSelected = data.getAll("roles").map(String);
    const input = {
      displayName: String(data.get("displayName") ?? "").trim(),
      enabled: userModal === "create" || data.get("enabled") === "true",
      roles: rolesSelected,
      password: String(data.get("password") ?? "").trim() || null,
    };
    try {
      const token = csrf || (await api.csrf()).token;
      onCsrfChange(token);
      if (userModal === "create") {
        await api.createAdminUser({
          email: String(data.get("email") ?? "").trim(),
          ...input,
          password: String(data.get("password") ?? ""),
        }, token);
      } else if (userModal) {
        await api.updateAdminUser(userModal.id, input, token);
      }
      setUserModal(null);
      showNotice(userModal === "create" ? "User account created." : "User account updated. Access changes sign out that user’s existing sessions.");
      await loadManagement();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setSaving(false);
    }
  };

  const saveLeadership = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    const data = new FormData(event.currentTarget);
    const input = Object.fromEntries(
      [...data.entries()].map(([key, value]) => [key, value === "" ? null : value]),
    );
    try {
      const token = csrf || (await api.csrf()).token;
      onCsrfChange(token);
      await api.createAdminLeadership(input, token);
      setLeadershipModal(false);
      showNotice("Leadership appointment recorded.");
      await loadManagement();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setSaving(false);
    }
  };

  const endAppointment = async (appointment: LeadershipAppointment) => {
    if (!window.confirm(`End ${appointment.position} appointment for ${appointment.memberName}?`)) return;
    setSaving(true);
    setError("");
    try {
      const token = csrf || (await api.csrf()).token;
      onCsrfChange(token);
      await api.updateAdminLeadership(appointment.id, { status: "ENDED" }, token);
      showNotice("Appointment ended and retained in history.");
      await loadManagement();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setSaving(false);
    }
  };

  const exportAudit = () => {
    const columns = ["Timestamp", "Actor", "Action", "Entity type", "Entity ID", "IP address", "Details"];
    const rows = auditPage.content.map((entry) => [
      entry.occurredAt, entry.actorName, entry.action, entry.entityType,
      entry.entityId ?? "", entry.ipAddress ?? "", entry.details,
    ]);
    const csv = [columns, ...rows]
      .map((row) => row.map((field) => `"${String(field).replaceAll('"', '""')}"`).join(","))
      .join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "itorerolink-audit-log.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  return <div className="content administration-page">
    <div className="page-header">
      <div><span className="eyebrow">{demoMode ? "DEMO PREVIEW · FICTIONAL ADMIN DATA" : "Governance and access"}</span><h1>Administration</h1><p>Manage accounts, role assignments, ministry leadership appointments and audit activity.</p></div>
      {canManage && tab === "Accounts" && <button className="add-button" onClick={() => setUserModal("create")}><Plus size={16} /> Create user</button>}
      {canManage && tab === "Leadership" && <button className="add-button" onClick={() => setLeadershipModal(true)}><Plus size={16} /> Appoint leader</button>}
    </div>
    <div className="administration-scope"><Shield size={15} />{demoMode ? "Controls are simulated with fictional accounts. No password is stored and no access changes are applied." : "Role-based controls are enforced by the API. This installation is configured for one church; church-wide scope is applied to all accounts."}</div>
    {canManage && overview && <section className="mini-metrics admin-metrics">
      <div><span>Total accounts</span><strong>{overview.totalUsers}</strong></div>
      <div><span>Enabled / disabled</span><strong>{overview.enabledUsers} / {overview.disabledUsers}</strong></div>
      <div><span>Access roles</span><strong>{overview.roles}</strong></div>
      <div><span>Active appointments</span><strong>{overview.activeLeadershipAppointments}</strong></div>
      <div><span>Audit events · 24h</span><strong>{overview.auditEventsLast24Hours}</strong></div>
    </section>}
    {error && <div className="error-banner" role="alert">{error}</div>}
    {notice && <div className="success-banner" role="status">{notice}</div>}
    <div className="detail-tabs" role="tablist" aria-label="Administration sections">
      {tabs.filter((item) => canManage || item === "Audit trail").map((item) => <button key={item} role="tab" aria-selected={tab === item} className={tab === item ? "active" : ""} onClick={() => setTab(item)}>{item}</button>)}
    </div>

    {loading && !users.length && tab !== "Audit trail" && canManage && <div className="table-state">Loading administration records…</div>}
    {canManage && tab === "Accounts" && <>
      <article className="card table-card">
        <div className="directory-toolbar admin-toolbar">
          <label className="directory-search"><Search size={16} /><input value={userSearch} onChange={(event) => setUserSearch(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") void loadManagement(); }} placeholder="Search account name or email" /></label>
          <select value={userStatus} onChange={(event) => setUserStatus(event.target.value)} aria-label="Filter by account status"><option value="">All account statuses</option><option value="ACTIVE">Enabled</option><option value="DISABLED">Disabled</option></select>
          <button className="secondary-button" onClick={() => void loadManagement()}>Apply filters</button>
        </div>
        <div className="table-scroll"><table><thead><tr><th>User</th><th>Roles</th><th>Status</th><th>Last sign in</th><th>Created</th><th>Action</th></tr></thead><tbody>
          {users.map((account) => <tr key={account.id}>
            <td><div className="admin-account-cell"><span className="admin-account-icon"><UserRound size={16} /></span><div><strong>{account.displayName}</strong><small>{account.email}</small></div></div></td>
            <td><div className="admin-role-chips">{account.roles.map((role) => <span key={role}>{roleLabel(role)}</span>)}</div></td>
            <td><span className={`status ${account.enabled ? "active" : "inactive"}`}>{account.enabled ? "Enabled" : "Disabled"}</span></td>
            <td>{dateText(account.lastLoginAt)}</td><td>{dateText(account.createdAt)}</td>
            <td><button className="secondary-button compact-button" onClick={() => setUserModal(account)}>Manage</button></td>
          </tr>)}
        </tbody></table>{!users.length && <div className="table-state">No user accounts match these filters.</div>}</div>
      </article>
      {!demoMode && <p className="admin-footnote"><KeyRound size={14} /> Passwords are stored as BCrypt hashes. New-account passwords are one-time setup credentials; share them through a private channel.</p>}
    </>}

    {canManage && tab === "Roles & access" && <section className="admin-role-grid">
      {roles.map((role) => <article className="card admin-role-card" key={role.code}>
        <div className="admin-role-card-head"><span className="metric-icon blue"><Shield size={16} /></span><div><h2>{role.name}</h2><small>{role.code}</small></div></div>
        <p>{role.description || "No description provided."}</p>
        <strong className="admin-permission-title">Configured permissions · {role.permissions.length}</strong>
        <div className="admin-permission-list">{role.permissions.length ? role.permissions.map((permission) => <span key={permission}>{permission}</span>) : <span>No permissions configured</span>}</div>
      </article>)}
      <div className="api-banner admin-role-note"><strong>Role governance:</strong> Assignments are editable in Accounts. Stored permission grants are shown for review; endpoint authorization is enforced by server policy. Permission-policy changes require a reviewed server-side update.</div>
    </section>}

    {canManage && tab === "Leadership" && <article className="card table-card">
      <div className="directory-toolbar admin-toolbar">
        <div><h2>Church leadership appointments</h2><p>Current and historical appointments across ministries</p></div>
        <select value={leadershipStatus} onChange={(event) => setLeadershipStatus(event.target.value)} aria-label="Filter leadership status"><option value="ALL">All appointments</option><option value="ACTIVE">Active</option><option value="ENDED">Ended</option><option value="SUSPENDED">Suspended</option></select>
      </div>
      <div className="table-scroll"><table><thead><tr><th>Leader</th><th>Position</th><th>Ministry</th><th>Start</th><th>End</th><th>Status</th><th>Action</th></tr></thead><tbody>
        {leadership.map((appointment) => <tr key={appointment.id}>
          <td><div className="admin-account-cell"><span className="admin-account-icon"><Users size={16} /></span><div><strong>{appointment.memberName}</strong><small>{appointment.memberNumber}</small></div></div></td>
          <td>{appointment.position}</td><td>{appointment.ministryName}</td><td>{dateText(appointment.startsOn)}</td><td>{dateText(appointment.endsOn)}</td>
          <td><span className={`status ${appointment.status.toLowerCase()}`}>{appointment.status}</span></td>
          <td>{appointment.status === "ACTIVE" ? <button className="secondary-button compact-button" disabled={saving} onClick={() => void endAppointment(appointment)}>End appointment</button> : "—"}</td>
        </tr>)}
      </tbody></table>{!leadership.length && <div className="table-state">No appointments found.</div>}</div>
    </article>}

    {tab === "Audit trail" && canAudit && <article className="card table-card">
      <div className="directory-toolbar admin-audit-filters">
        <label className="directory-search"><Search size={16} /><input value={auditSearch} onChange={(event) => setAuditSearch(event.target.value)} placeholder="Search actor, action, entity or details" /></label>
        <input aria-label="Filter audit action" value={auditAction} onChange={(event) => setAuditAction(event.target.value)} placeholder="Exact action" />
        <label>From<input type="date" value={auditFrom} onChange={(event) => setAuditFrom(event.target.value)} /></label>
        <label>To<input type="date" value={auditTo} onChange={(event) => setAuditTo(event.target.value)} /></label>
        <button className="secondary-button" onClick={() => {
          setAuditPageIndex(0);
          setAppliedAuditFilters({ search: auditSearch, action: auditAction, from: auditFrom, to: auditTo });
        }}>Apply</button>
        <button className="secondary-button" onClick={exportAudit} disabled={!auditPage.content.length}>Export CSV</button>
      </div>
      <div className="audit-summary"><ClipboardList size={15} /> {auditPage.totalElements.toLocaleString()} matching audit events</div>
      <div className="table-scroll"><table><thead><tr><th>Timestamp</th><th>Actor</th><th>Action</th><th>Record</th><th>IP address</th><th>Details</th></tr></thead><tbody>
        {auditPage.content.map((entry) => <tr key={entry.id}>
          <td>{new Date(entry.occurredAt).toLocaleString()}</td><td>{entry.actorName}</td><td><span className="admin-audit-action">{entry.action.replaceAll("_", " ")}</span></td>
          <td>{entry.entityType}{entry.entityId ? <small className="admin-entity-id">{entry.entityId}</small> : ""}</td><td>{entry.ipAddress || "—"}</td>
          <td className="admin-audit-details">{entry.details || "—"}</td>
        </tr>)}
      </tbody></table>{loading && !auditPage.content.length ? <div className="table-state">Loading audit history…</div> : !auditPage.content.length ? <div className="table-state">No audit entries match these filters.</div> : null}</div>
      <div className="pagination"><span>Page {auditPage.number + 1} of {Math.max(auditPage.totalPages, 1)}</span><div>
        <button className="secondary-button" disabled={auditPageIndex === 0 || loading} onClick={() => setAuditPageIndex((value) => value - 1)}>Previous</button>
        <button className="secondary-button" disabled={auditPageIndex + 1 >= auditPage.totalPages || loading} onClick={() => setAuditPageIndex((value) => value + 1)}>Next</button>
      </div></div>
    </article>}

    {userModal && canManage && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setUserModal(null); }}>
      <form className="member-modal admin-modal" key={typeof userModal === "string" ? "new-user" : userModal.id} onSubmit={(event) => void saveUser(event)}>
        <div className="modal-header"><div><span className="eyebrow">Account access</span><h2>{userModal === "create" ? "Create user account" : "Manage user account"}</h2></div><button type="button" className="icon-button" onClick={() => setUserModal(null)} aria-label="Close">×</button></div>
        <div className="form-grid">
          {userModal === "create" ? <label className="form-span">Login email<input name="email" type="email" required maxLength={254} /></label> : <label className="form-span">Login email<input value={userModal.email} disabled readOnly /></label>}
          <label className="form-span">Display name<input name="displayName" required maxLength={160} defaultValue={typeof userModal === "string" ? "" : userModal.displayName} /></label>
          {userModal !== "create" && <label>Account status<select name="enabled" defaultValue={userModal.enabled ? "true" : "false"}><option value="true">Enabled</option><option value="false">Disabled</option></select></label>}
          {demoMode ? <p className="form-span">Preview accounts do not use passwords or create sign-in credentials.</p> : userModal === "create" ? <label className="form-span">Temporary password<input name="password" type="password" required minLength={12} maxLength={72} autoComplete="new-password" /><small>At least 12 characters. Provide it to the user securely.</small></label> : <label className="form-span">Set new password (optional)<input name="password" type="password" minLength={12} maxLength={72} autoComplete="new-password" /><small>Leave blank to keep the current password.</small></label>}
          <fieldset className="form-span admin-role-fieldset"><legend>Assigned roles</legend><div className="admin-role-options">
            {roles.filter((role) => userRoles.includes("ROLE_SUPER_ADMIN") || role.code !== "SUPER_ADMIN").map((role) => <label key={role.code}><input type="checkbox" name="roles" value={role.code} defaultChecked={typeof userModal !== "string" && userModal.roles.includes(role.code)} />{role.name}</label>)}
          </div></fieldset>
        </div>
        {error && <div className="error-banner" role="alert">{error}</div>}
        <div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setUserModal(null)}>Cancel</button><button className="add-button" disabled={saving}>{saving ? "Saving…" : "Save account"}</button></div>
      </form>
    </div>}

    {leadershipModal && canManage && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setLeadershipModal(false); }}>
      <form className="member-modal admin-modal" onSubmit={(event) => void saveLeadership(event)}>
        <div className="modal-header"><div><span className="eyebrow">Leadership history</span><h2>Appoint ministry leader</h2></div><button type="button" className="icon-button" onClick={() => setLeadershipModal(false)} aria-label="Close">×</button></div>
        <div className="form-grid">
          <label className="form-span">Ministry<select name="ministryId" required defaultValue=""><option value="" disabled>Select ministry</option>{ministries.filter((ministry) => ministry.status === "ACTIVE").map((ministry) => <option key={ministry.id} value={ministry.id}>{ministry.name}</option>)}</select></label>
          <label className="form-span">Existing church member<select name="memberId" required defaultValue=""><option value="" disabled>Select member</option>{members.map((member) => <option key={member.id} value={member.id}>{member.firstName} {member.lastName} · {member.memberNumber}</option>)}</select><small>Choose an existing central member record; no duplicate profile is created.</small></label>
          <label>Position<select name="position">{leadershipPositions.map((position) => <option key={position}>{position}</option>)}</select></label>
          <label>Appointment start<input name="startsOn" type="date" /></label>
          <label className="form-span">Responsibilities<textarea name="responsibilities" maxLength={5000} /></label>
          <label className="form-span">Notes<textarea name="notes" maxLength={5000} /></label>
        </div>
        {error && <div className="error-banner" role="alert">{error}</div>}
        <div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setLeadershipModal(false)}>Cancel</button><button className="add-button" disabled={saving}>{saving ? "Saving…" : "Record appointment"}</button></div>
      </form>
    </div>}
  </div>;
}
