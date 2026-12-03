import { useEffect, useState, type ReactNode } from "react";
import {
  ArrowLeft, BriefcaseBusiness, CalendarDays, Church, Clock3, Heart,
  MapPin, Phone, Users,
} from "lucide-react";
import {
  api, type Member, type MemberProfileData,
} from "./api";

type ProfileTab = "Overview" | "Ministries" | "Activities" | "Attendance" | "History";

const profileTabs: ProfileTab[] = ["Overview", "Ministries", "Activities", "Attendance", "History"];
const errorText = (error: unknown) => error instanceof Error ? error.message : "The member profile could not be loaded.";
const dateText = (value?: string) => value ? new Date(`${value.slice(0, 10)}T00:00:00`).toLocaleDateString() : "—";
const dateTimeText = (value?: string) => value ? new Date(value).toLocaleString() : "—";
const display = (value?: string | number | boolean | null) => value === undefined || value === null || value === "" ? "—" : String(value);
const fullName = (member: Pick<Member, "firstName" | "middleName" | "lastName">) =>
  [member.firstName, member.middleName, member.lastName].filter(Boolean).join(" ");

function demoProfile(member: Member): MemberProfileData {
  return {
    member: { ...member, registeredAt: member.joinedAt },
    ministries: (member.ministryNames ?? []).map((ministryName, index) => ({
      assignmentId: `demo-assignment-${member.id}-${index}`,
      ministryId: `demo-ministry-${index}`,
      ministryCode: `MIN-${String(index + 1).padStart(3, "0")}`,
      ministryName,
      role: "Member",
      status: "ACTIVE",
      assignmentStatus: "ACTIVE",
      joinedAt: member.joinedAt,
    })),
    ministryCustomFields: [],
    leadership: [],
    groups: [],
    activities: [],
    attendance: [],
    statusHistory: [],
    households: [],
    skills: [],
    youth: null,
    youthPrograms: [],
  };
}

export default function MemberProfile({
  memberId, demoMode, demoMember, onBack,
}: {
  memberId: string;
  demoMode: boolean;
  demoMember?: Member;
  onBack: () => void;
}) {
  const [profile, setProfile] = useState<MemberProfileData | null>(null);
  const [loading, setLoading] = useState(!demoMode);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<ProfileTab>("Overview");

  useEffect(() => {
    let active = true;
    setTab("Overview");
    if (demoMode) {
      setProfile(demoMember ? demoProfile(demoMember) : null);
      setLoading(false);
      setError(demoMember ? "" : "This sample member is no longer available.");
      return () => { active = false; };
    }
    setLoading(true);
    setError("");
    api.memberProfile(memberId)
      .then((result) => { if (active) setProfile(result); })
      .catch((cause: unknown) => { if (active) setError(errorText(cause)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [demoMode, demoMember, memberId]);

  if (loading) return <div className="content"><button className="back-button" onClick={onBack}><ArrowLeft size={15} /> Back to members</button><div className="table-state">Loading member profile…</div></div>;
  if (error || !profile) return <div className="content"><button className="back-button" onClick={onBack}><ArrowLeft size={15} /> Back to members</button><div className="error-banner" role="alert">{error || "Member profile is unavailable."}</div></div>;

  const member = profile.member;
  const name = fullName(member);
  const activeMinistries = profile.ministries.filter((item) => item.assignmentStatus === "ACTIVE").length;
  const activeLeadership = profile.leadership.filter((item) => item.status === "ACTIVE").length;

  return <div className="content member-profile-page">
    <button className="back-button" onClick={onBack}><ArrowLeft size={15} /> Back to members</button>
    <section className="member-profile-hero card">
      <div className="avatar member-profile-avatar">{name.split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("")}</div>
      <div className="member-profile-identity">
        <span className="eyebrow">Member profile · {member.memberNumber}</span>
        <h1>{name}</h1>
        <div className="member-profile-subtitle">
          <span className={`status ${member.status.toLowerCase()}`}>{member.status.replaceAll("_", " ")}</span>
          <span>{display(member.district)}</span>
          {member.joinedAt && <span>Member since {dateText(member.joinedAt)}</span>}
        </div>
      </div>
      <div className="member-profile-contact">
        {member.phone && <a href={`tel:${member.phone}`}><Phone size={15} />{member.phone}</a>}
        {member.email && <a href={`mailto:${member.email}`}>{member.email}</a>}
      </div>
    </section>

    <section className="mini-metrics member-profile-metrics">
      <div><span>Ministries</span><strong>{activeMinistries}</strong></div>
      <div><span>Leadership roles</span><strong>{activeLeadership}</strong></div>
      <div><span>Groups</span><strong>{profile.groups.filter((group) => group.status === "ACTIVE").length}</strong></div>
      <div><span>Recorded ministry attendance</span><strong>{profile.attendance.length}</strong></div>
    </section>

    {demoMode && <div className="api-banner" role="status">Demo profile uses fictional sample data. Ministry assignments are shown; detailed activity and history records are not included in the preview dataset.</div>}

    <div className="detail-tabs member-profile-tabs" role="tablist" aria-label="Member profile sections">
      {profileTabs.map((item) => <button key={item} role="tab" aria-selected={tab === item} className={tab === item ? "active" : ""} onClick={() => setTab(item)}>{item}</button>)}
    </div>

    {tab === "Overview" && <div className="member-profile-grid">
      <ProfileSection title="Personal information" icon={<Users size={16} />}>
        <Detail label="Full name" value={name} />
        <Detail label="Member number" value={member.memberNumber} />
        <Detail label="Gender" value={member.gender?.replaceAll("_", " ")} />
        <Detail label="Date of birth" value={dateText(member.birthDate)} />
        <Detail label="Marital status" value={member.maritalStatus} />
        <Detail label="Nationality" value={member.nationality} />
      </ProfileSection>
      <ProfileSection title="Contact and address" icon={<MapPin size={16} />}>
        <Detail label="Phone" value={member.phone} />
        <Detail label="Alternative phone" value={member.alternativePhone} />
        <Detail label="Email" value={member.email} />
        <Detail label="Address" value={member.streetAddress} />
        <Detail label="Province / District" value={[member.province, member.district].filter(Boolean).join(" / ")} />
        <Detail label="Sector / Cell / Village" value={[member.sector, member.cell, member.village].filter(Boolean).join(" / ")} />
      </ProfileSection>
      <ProfileSection title="Church journey" icon={<Church size={16} />}>
        <Detail label="Membership status" value={member.status.replaceAll("_", " ")} />
        <Detail label="Joined" value={dateText(member.joinedAt)} />
        <Detail label="Registered" value={dateText(member.registeredAt)} />
        <Detail label="Previous church" value={member.previousChurch} />
        <Detail label="Assigned pastor" value={member.pastorName} />
        <Detail label="Converted" value={dateText(member.convertedAt)} />
        <Detail label="Baptized" value={member.baptized === undefined ? undefined : member.baptized ? "Yes" : "No"} />
        {member.baptized && <><Detail label="Baptism date" value={dateText(member.baptismDate)} /><Detail label="Baptism location" value={member.baptismLocation} /></>}
      </ProfileSection>
      <ProfileSection title="Work and education" icon={<BriefcaseBusiness size={16} />}>
        <Detail label="Occupation" value={member.occupation} />
        <Detail label="Education level" value={member.educationLevel} />
        {profile.youth && <>
          <Detail label="Youth group" value={profile.youth.youthGroup || profile.youth.groupName} />
          <Detail label="School" value={profile.youth.school} />
          <Detail label="Youth role" value={profile.youth.leadershipPosition} />
        </>}
        {profile.youthPrograms.map((program) => <Detail key={program.programName} label={program.programName} value={`${program.programType || "Program"} · ${program.status}`} />)}
      </ProfileSection>
      <ProfileSection title="Household and family" icon={<Heart size={16} />}>
        {profile.households.length ? profile.households.map((household) => <div className="profile-related-item" key={household.id}>
          <strong>{household.name}{household.head ? " · Household head" : ""}</strong>
          <span>{[household.relationship, household.phone, household.district].filter(Boolean).join(" · ") || "Relationship details not recorded"}</span>
          {household.address && <small>{household.address}</small>}
        </div>) : <EmptyDetail text="No household relationship has been recorded." />}
      </ProfileSection>
      <ProfileSection title="Skills and notes" icon={<BriefcaseBusiness size={16} />}>
        {profile.skills.length ? <div className="profile-chip-list">{profile.skills.map((skill) => <span className="profile-chip" key={skill.name}>{skill.name}{skill.willingToVolunteer ? " · Volunteer" : ""}</span>)}</div> : <EmptyDetail text="No skills have been recorded." />}
        {member.notes && <p className="profile-notes">{member.notes}</p>}
      </ProfileSection>
    </div>}

    {tab === "Ministries" && <div className="member-profile-grid">
      <ProfileSection title="Ministry memberships" icon={<Church size={16} />}>
        {profile.ministries.length ? profile.ministries.map((assignment) => <div className="profile-related-item" key={assignment.assignmentId}>
          <div className="profile-related-heading"><strong>{assignment.ministryName}</strong><span className={`status ${assignment.assignmentStatus.toLowerCase()}`}>{assignment.assignmentStatus.replaceAll("_", " ")}</span></div>
          <span>{[assignment.parentName && `Under ${assignment.parentName}`, assignment.role || "Member", assignment.ministryCode].filter(Boolean).join(" · ")}</span>
          <small>{assignment.joinedAt ? `Assigned ${dateText(assignment.joinedAt)}` : "Assignment date not recorded"}{assignment.leftAt ? ` · Ended ${dateText(assignment.leftAt)}` : ""}</small>
          {assignment.leftReason && <small>Reason: {assignment.leftReason}</small>}
          {assignment.notes && <small>{assignment.notes}</small>}
        </div>) : <EmptyDetail text="This member has no ministry assignments." />}
      </ProfileSection>
      <ProfileSection title="Groups" icon={<Users size={16} />}>
        {profile.groups.length ? profile.groups.map((group) => <div className="profile-related-item" key={group.groupId}>
          <div className="profile-related-heading"><strong>{group.groupName}</strong><span className={`status ${group.status.toLowerCase()}`}>{group.status}</span></div>
          <span>{group.ministryName} · {group.role || "Member"}</span>
          <small>{group.joinedAt ? `Joined ${dateText(group.joinedAt)}` : "Join date not recorded"}{group.leftAt ? ` · Left ${dateText(group.leftAt)}` : ""}</small>
        </div>) : <EmptyDetail text="No ministry group memberships have been recorded." />}
      </ProfileSection>
      <ProfileSection title="Leadership history" icon={<Users size={16} />}>
        {profile.leadership.length ? profile.leadership.map((role) => <div className="profile-related-item" key={role.id}>
          <div className="profile-related-heading"><strong>{role.position}</strong><span className={`status ${role.status.toLowerCase()}`}>{role.status}</span></div>
          <span>{role.ministryName}</span>
          <small>{dateText(role.startsOn)}{role.endsOn ? ` – ${dateText(role.endsOn)}` : role.status === "ACTIVE" ? " – Present" : ""}</small>
          {role.responsibilities && <small>{role.responsibilities}</small>}
        </div>) : <EmptyDetail text="No ministry leadership roles have been recorded." />}
      </ProfileSection>
      {profile.ministryCustomFields.length > 0 && <ProfileSection title="Ministry-specific information" icon={<Church size={16} />}>
        {profile.ministryCustomFields.map((field) => <Detail key={`${field.ministryName}-${field.label}`} label={`${field.ministryName} · ${field.label}`} value={field.value} />)}
      </ProfileSection>}
    </div>}

    {tab === "Activities" && <ProfileSection title="Ministry activities" icon={<CalendarDays size={16} />}>
      {profile.activities.length ? <div className="table-scroll"><table><thead><tr><th>Activity</th><th>Ministry</th><th>Schedule</th><th>Location</th><th>Status</th></tr></thead><tbody>
        {profile.activities.map((activity) => <tr key={activity.id}><td><strong>{activity.name}</strong><div className="member-id">{activity.activityType || activity.description || "Ministry activity"}</div></td><td>{activity.ministryName}</td><td>{dateTimeText(activity.startsAt)}{activity.endsAt ? ` – ${dateTimeText(activity.endsAt)}` : ""}</td><td>{activity.location || "—"}</td><td><span className={`status ${activity.status.toLowerCase()}`}>{activity.status.replaceAll("_", " ")}</span></td></tr>)}
      </tbody></table></div> : <EmptyDetail text="No activities are recorded for this member's ministries." />}
    </ProfileSection>}

    {tab === "Attendance" && <ProfileSection title="Ministry attendance records" icon={<Clock3 size={16} />}>
      {profile.attendance.length ? <div className="table-scroll"><table><thead><tr><th>Session</th><th>Ministry</th><th>Date</th><th>Location</th><th>Attendance</th><th>Notes</th></tr></thead><tbody>
        {profile.attendance.map((record) => <tr key={record.id}><td>{record.title}</td><td>{record.ministryName}</td><td>{dateTimeText(record.sessionAt)}</td><td>{record.location || "—"}</td><td><span className={`status ${record.attendanceStatus.toLowerCase()}`}>{record.attendanceStatus}</span></td><td>{record.notes || "—"}</td></tr>)}
      </tbody></table></div> : <EmptyDetail text="No ministry attendance has been recorded for this member." />}
    </ProfileSection>}

    {tab === "History" && <ProfileSection title="Membership status history" icon={<Clock3 size={16} />}>
      {profile.statusHistory.length ? <div className="table-scroll"><table><thead><tr><th>Changed</th><th>Previous status</th><th>New status</th><th>Reason</th></tr></thead><tbody>
        {profile.statusHistory.map((change, index) => <tr key={`${change.changedAt}-${index}`}><td>{dateTimeText(change.changedAt)}</td><td>{change.previousStatus?.replaceAll("_", " ") || "Initial registration"}</td><td>{change.newStatus.replaceAll("_", " ")}</td><td>{change.reason || "—"}</td></tr>)}
      </tbody></table></div> : <EmptyDetail text="No status changes have been recorded." />}
    </ProfileSection>}
  </div>;
}

function ProfileSection({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  return <section className="card profile-section"><div className="card-header"><div className="profile-section-title">{icon}<h2>{title}</h2></div></div><div className="profile-section-body">{children}</div></section>;
}

function Detail({ label, value }: { label: string; value?: string | number | boolean | null }) {
  return <div className="profile-detail"><span>{label}</span><strong>{display(value)}</strong></div>;
}

function EmptyDetail({ text }: { text: string }) {
  return <p className="profile-empty">{text}</p>;
}
