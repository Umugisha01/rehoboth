import type {
  ActivityDetail, ActivityMinistry, ActivityParticipant, ActivityPerson, ActivityRecord,
  ActivityReports, ActivitySummary, AdminRole, AdminUser, AdministrationOverview,
  AuditEntry, CareCase, CareDetail, CareFollowup, CareMemberMatch, CareSummary,
  ConversionRecord, DiscipleshipProgram, JourneyDetail, JourneyEnrollment, JourneyLesson,
  JourneyMilestone, JourneyPerson, JourneyRecord, LeadershipAppointment,
  Member, MemberMatch, Ministry, Page, VisitorContact, VisitorDetail, VisitorRecord,
  VisitorSummary, VisitorVisit,
} from "./api";

interface DemoState {
  nextId: number;
  members: Member[];
  ministries: Ministry[];
  visitors: VisitorRecord[];
  visits: Record<string, VisitorVisit[]>;
  contacts: Record<string, VisitorContact[]>;
  careCases: CareCase[];
  careFollowups: CareFollowup[];
  journeys: JourneyDetail[];
  programs: DiscipleshipProgram[];
  activities: ActivityDetail[];
  users: AdminUser[];
  leadership: LeadershipAppointment[];
  audit: AuditEntry[];
}

const dateTime = (offsetDays: number, offsetHours = 0) => {
  const result = new Date();
  result.setDate(result.getDate() + offsetDays);
  result.setHours(result.getHours() + offsetHours);
  return result.toISOString();
};
const date = (offsetDays: number) => dateTime(offsetDays);
const day = (offsetDays: number) => date(offsetDays).slice(0, 10);
const fullName = (member?: Member) => member
  ? [member.firstName, member.middleName, member.lastName].filter(Boolean).join(" ")
  : "Demo member";

function createState(): DemoState {
  const members: Member[] = [
    { id: "demo-1", memberNumber: "DEMO-0001", firstName: "Aline", lastName: "Uwimana", gender: "FEMALE", phone: "+250 780 000 101", email: "aline@example.local", district: "Gasabo", ministryNames: ["Abaririmbyi"], status: "ACTIVE", joinedAt: day(-400) },
    { id: "demo-2", memberNumber: "DEMO-0002", firstName: "Samuel", lastName: "Niyonsenga", gender: "MALE", phone: "+250 780 000 102", email: "samuel@example.local", district: "Kicukiro", ministryNames: ["Abagabo", "Umuryango"], status: "ACTIVE", joinedAt: day(-280) },
    { id: "demo-3", memberNumber: "DEMO-0003", firstName: "Diane", lastName: "Mukamana", gender: "FEMALE", phone: "+250 780 000 103", email: "diane@example.local", district: "Nyarugenge", ministryNames: ["Abagore", "Umuryango"], status: "PENDING", joinedAt: day(-180) },
    { id: "demo-4", memberNumber: "DEMO-0004", firstName: "Eric", lastName: "Habimana", gender: "MALE", phone: "+250 780 000 104", email: "eric@example.local", district: "Gasabo", ministryNames: ["Abadiakoni"], status: "ACTIVE", joinedAt: day(-100) },
    { id: "demo-5", memberNumber: "DEMO-0005", firstName: "Claudine", lastName: "Nyirahabimana", gender: "FEMALE", phone: "+250 780 000 105", district: "Kicukiro", ministryNames: [], status: "INACTIVE", joinedAt: day(-60) },
  ];
  const ministrySeeds = [
    ["demo-ministry-1", "MIN-001", "Abadiakoni", "MINISTRY"],
    ["demo-ministry-2", "MIN-002", "Abaririmbyi", "MINISTRY"],
    ["demo-ministry-3", "MIN-003", "Umuryango", "PARENT"],
    ["demo-ministry-4", "MIN-004", "Abana", "MINISTRY"],
    ["demo-ministry-5", "MIN-005", "Abagabo", "SUBMINISTRY"],
    ["demo-ministry-6", "MIN-006", "Abagore", "SUBMINISTRY"],
    ["demo-ministry-7", "MIN-007", "Abakuze", "MINISTRY"],
    ["demo-ministry-8", "MIN-008", "Urubyiruko", "MINISTRY"],
  ] as const;
  const ministries: Ministry[] = ministrySeeds.map(([id, code, name, type]) => ({
    id, code, name, type, status: "ACTIVE", subministries: type === "PARENT" ? 2 : 0,
    leaderCount: 2, memberCount: 15, activeMemberCount: 14,
  }));
  const visitors: VisitorRecord[] = [
    {
      id: "demo-visitor-1", visitorNumber: "VIS-DEMO-001", firstName: "Grace", lastName: "Nkurunziza",
      phone: "+250 780 000 221", email: "grace@example.local", district: "Gasabo",
      firstVisitAt: day(-8), lastVisitAt: day(-2), visitCount: 2, serviceAttended: "Sunday service",
      followupAssigneeId: members[0].id, assigneeName: fullName(members[0]), followupDueAt: date(2),
      followupStatus: "SCHEDULED", interestedInJoining: true, contactConsent: true,
      preferredContactMethod: "PHONE", notes: "Fictional demo record.",
    },
    {
      id: "demo-visitor-2", visitorNumber: "VIS-DEMO-002", firstName: "Jean", lastName: "Mugisha",
      district: "Kicukiro", firstVisitAt: day(-15), lastVisitAt: day(-15), visitCount: 1,
      serviceAttended: "Community service", followupStatus: "NO_CONSENT", contactConsent: false,
      interestedInJoining: false, notes: "Fictional demo record; contact not authorized.",
    },
  ];
  const careCases: CareCase[] = [
    {
      id: "demo-care-1", memberId: members[1].id, memberNumber: members[1].memberNumber,
      memberName: fullName(members[1]), careType: "Pastoral check-in", priority: "NORMAL",
      status: "FOLLOW_UP_REQUIRED", restrictedNotes: "Fictional demo note: arrange a private check-in and agree on next steps.",
      createdAt: date(-4), openFollowups: 1, nextFollowupAt: date(3),
      assignedTo: members[0].id, assignedToName: fullName(members[0]),
    },
    {
      id: "demo-care-2", memberId: members[2].id, memberNumber: members[2].memberNumber,
      memberName: fullName(members[2]), careType: "Visit request", priority: "HIGH",
      status: "IN_PROGRESS", restrictedNotes: "Fictional demo note: coordinate an agreed visit.",
      createdAt: date(-10), openFollowups: 0, assignedTo: members[3].id,
      assignedToName: fullName(members[3]),
    },
  ];
  const programs: DiscipleshipProgram[] = [{
    id: "demo-program-1", name: "Foundations of Faith", description: "A sample six-session discipleship pathway.",
    instructorId: members[0].id, instructorName: fullName(members[0]), startsOn: day(-14),
    endsOn: day(42), lessonCount: 2, capacity: 20, status: "ACTIVE", enrollmentCount: 1,
  }];
  const lessons: JourneyLesson[] = [
    { id: "demo-lesson-1", programId: programs[0].id, title: "Welcome and belonging", lessonDate: day(-7), sortOrder: 1, attended: true, completed: true },
    { id: "demo-lesson-2", programId: programs[0].id, title: "Prayer and scripture", lessonDate: day(2), sortOrder: 2, attended: false, completed: false },
  ];
  const journey: JourneyRecord = {
    id: "demo-journey-1", memberId: members[0].id, personName: fullName(members[0]),
    personNumber: members[0].memberNumber, mentorId: members[1].id, mentorName: fullName(members[1]),
    stage: "DISCIPLESHIP", status: "ACTIVE", nextStep: "Attend the next Foundations session.",
    reviewAt: date(8), startedAt: date(-20), updatedAt: date(-3), programCount: 1,
  };
  const journeys: JourneyDetail[] = [{
    journey,
    history: [
      { id: "demo-history-1", newStage: "FIRST_VISIT", changedAt: date(-20), changedByName: "Demo coordinator", notes: "Initial welcome." },
      { id: "demo-history-2", previousStage: "FIRST_VISIT", newStage: "DISCIPLESHIP", changedAt: date(-12), changedByName: "Demo coordinator", notes: "Agreed next step recorded." },
    ],
    milestones: [{ id: "demo-milestone-1", title: "Connected with a mentor", description: "Sample milestone.", completedAt: date(-11), mentorId: members[1].id, mentorName: fullName(members[1]) }],
    enrollments: [{
      id: "demo-enrollment-1", programId: programs[0].id, programName: programs[0].name,
      enrolledAt: day(-12), status: "ACTIVE", lessons,
    }],
  }];
  const activities: ActivityDetail[] = [
    {
      activity: {
        id: "demo-event-1", eventCode: "ACT-DEMO-001", name: "Community Fellowship",
        eventType: "Fellowship", description: "A sample church-wide fellowship gathering.",
        startsAt: date(7), endsAt: dateTime(7, 2), location: "Main Hall",
        organizerId: members[0].id, organizerName: fullName(members[0]),
        ministryId: ministries[2].id, ministryName: ministries[2].name, capacity: 80,
        budgetAmount: 125000, status: "CONFIRMED", registrationOpensAt: date(-5),
        registrationClosesAt: date(6), participantCount: 2, confirmedCount: 1, waitlistCount: 0,
      },
      participants: [
        { memberId: members[0].id, personNumber: members[0].memberNumber, personName: fullName(members[0]), personType: "MEMBER", role: "Volunteer", registrationStatus: "CONFIRMED", registeredAt: date(-3) },
        { visitorId: visitors[0].id, personNumber: visitors[0].visitorNumber, personName: "Grace Nkurunziza", personType: "VISITOR", role: "Guest", registrationStatus: "REGISTERED", registeredAt: date(-2) },
      ],
    },
    {
      activity: {
        id: "demo-event-2", eventCode: "ACT-DEMO-002", name: "Choir Workshop",
        eventType: "Training", description: "A sample music and worship workshop.",
        startsAt: date(16), endsAt: dateTime(16, 2), location: "Choir Room",
        organizerId: members[1].id, organizerName: fullName(members[1]),
        ministryId: ministries[1].id, ministryName: ministries[1].name,
        status: "PLANNED", participantCount: 0, confirmedCount: 0, waitlistCount: 0,
      },
      participants: [],
    },
    {
      activity: {
        id: "demo-event-3", eventCode: "ACT-DEMO-003", name: "New Members Welcome",
        eventType: "Orientation", description: "A completed sample orientation.",
        startsAt: date(-18), endsAt: dateTime(-18, 2), location: "Fellowship Hall",
        status: "COMPLETED", participantCount: 1, confirmedCount: 1, waitlistCount: 0,
      },
      participants: [{ memberId: members[2].id, personNumber: members[2].memberNumber, personName: fullName(members[2]), personType: "MEMBER", registrationStatus: "CONFIRMED", registeredAt: date(-21) }],
    },
  ];
  const now = date(0);
  const users: AdminUser[] = [
    { id: "demo-user-1", email: "preview@itorerolink.local", displayName: "Demo Preview Administrator", enabled: true, createdAt: date(-90), lastLoginAt: now, roles: ["ROLE_SUPER_ADMIN", "ROLE_CHURCH_ADMIN"] },
    { id: "demo-user-2", email: "leader@example.local", displayName: "Aline Uwimana", enabled: true, createdAt: date(-45), roles: ["ROLE_MINISTRY_LEADER"] },
    { id: "demo-user-3", email: "auditor@example.local", displayName: "Eric Habimana", enabled: false, createdAt: date(-30), roles: ["ROLE_AUDITOR"] },
  ];
  const leadership: LeadershipAppointment[] = [
    { id: "demo-leader-1", ministryId: ministries[1].id, ministryName: ministries[1].name, memberId: members[0].id, memberNumber: members[0].memberNumber, memberName: fullName(members[0]), position: "Main Leader", responsibilities: "Coordinate the choir team.", startsOn: day(-60), status: "ACTIVE" },
    { id: "demo-leader-2", ministryId: ministries[2].id, ministryName: ministries[2].name, memberId: members[1].id, memberNumber: members[1].memberNumber, memberName: fullName(members[1]), position: "Coordinator", startsOn: day(-120), endsOn: day(-10), status: "ENDED" },
  ];
  const audit: AuditEntry[] = [{
    id: "demo-audit-1", action: "USER_ROLE_UPDATED", entityType: "USER", entityId: users[1].id,
    occurredAt: date(0), actorName: "Demo Preview Administrator", ipAddress: "127.0.0.1",
    details: "Sample audit event. No real account or access was changed.",
  }];
  return {
    nextId: 1, members, ministries, visitors,
    visits: {
      [visitors[0].id]: [
        { id: "demo-visit-1", visitedAt: date(-8), serviceAttended: "Sunday service" },
        { id: "demo-visit-2", visitedAt: date(-2), serviceAttended: "Sunday service", notes: "Fictional sample visit." },
      ],
      [visitors[1].id]: [{ id: "demo-visit-3", visitedAt: date(-15), serviceAttended: "Community service" }],
    },
    contacts: { [visitors[0].id]: [{ id: "demo-contact-1", contactAt: date(-1), method: "PHONE", outcome: "Reached; follow-up scheduled.", nextFollowupAt: date(2), assignedTo: members[0].id, assignedToName: fullName(members[0]) }] },
    careCases,
    careFollowups: [{ id: "demo-followup-1", caseId: careCases[0].id, assignedTo: members[0].id, assignedToName: fullName(members[0]), dueAt: date(3), notes: "Fictional demo follow-up." }],
    journeys, programs, activities, users, leadership, audit,
  };
}

let state = createState();
const memberListeners = new Set<(members: Member[]) => void>();
export function resetDemoData() { state = createState(); }
export function setDemoMembers(members: Member[]) { state.members = [...members]; }
export function subscribeDemoMembers(listener: (members: Member[]) => void) {
  memberListeners.add(listener);
  return () => { memberListeners.delete(listener); };
}
function notifyMembersChanged() {
  const members = [...state.members];
  memberListeners.forEach((listener) => listener(members));
}

function bodyOf(init: RequestInit): Record<string, unknown> {
  if (typeof init.body !== "string") return {};
  const parsed: unknown = JSON.parse(init.body);
  return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)
    ? parsed as Record<string, unknown>
    : {};
}
function string(value: unknown, fallback = "") { return typeof value === "string" ? value : fallback; }
function pageOf<T>(items: T[], params: URLSearchParams): Page<T> {
  const size = Math.max(1, Number(params.get("size")) || 20);
  const page = Math.max(0, Number(params.get("page")) || 0);
  const start = page * size;
  return { content: items.slice(start, start + size), totalElements: items.length, totalPages: Math.ceil(items.length / size), number: page, size };
}
function memberById(id: string) { return state.members.find((member) => member.id === id); }
function visitorById(id: string) { return state.visitors.find((visitor) => visitor.id === id); }
function careById(id: string) { return state.careCases.find((careCase) => careCase.id === id); }
function journeyById(id: string) { return state.journeys.find((item) => item.journey.id === id); }
function activityById(id: string) { return state.activities.find((item) => item.activity.id === id); }
function newId(prefix: string) { return `${prefix}-demo-${state.nextId++}`; }
function memberMatches(search: string): Member[] {
  const term = search.toLowerCase();
  return state.members.filter((member) => `${fullName(member)} ${member.memberNumber} ${member.phone || ""}`.toLowerCase().includes(term));
}
function visitorSummary(): VisitorSummary {
  return {
    total: state.visitors.length,
    converted: state.visitors.filter((item) => Boolean(item.convertedMemberId)).length,
    overdueFollowups: state.visitors.filter((item) => item.followupDueAt && new Date(item.followupDueAt) < new Date() && !["COMPLETED", "CONSENT_WITHDRAWN"].includes(item.followupStatus)).length,
    noContactConsent: state.visitors.filter((item) => !item.contactConsent).length,
  };
}
function careSummary(): CareSummary {
  const open = state.careCases.filter((item) => item.status !== "COMPLETED");
  return {
    openCases: open.length,
    requiringFollowup: open.filter((item) => item.status === "FOLLOW_UP_REQUIRED").length,
    overdueFollowups: open.filter((item) => item.nextFollowupAt && new Date(item.nextFollowupAt) < new Date()).length,
    highPriorityCases: open.filter((item) => item.priority !== "NORMAL").length,
  };
}
function journeySummary() {
  const active = state.journeys.filter(({ journey }) => journey.status === "ACTIVE");
  return {
    total: state.journeys.length,
    active: active.length,
    visitors: state.journeys.filter(({ journey }) => Boolean(journey.visitorId)).length,
    overdueReviews: active.filter(({ journey }) => journey.reviewAt && new Date(journey.reviewAt) < new Date()).length,
    activePrograms: state.programs.filter((program) => program.status === "ACTIVE").length,
    ongoingEnrollments: state.journeys.reduce((count, item) => count + item.enrollments.filter((entry) => entry.status === "ACTIVE").length, 0),
  };
}
function activitySummary(): ActivitySummary {
  return {
    totalEvents: state.activities.length,
    upcoming: state.activities.filter(({ activity }) => ["PLANNED", "CONFIRMED"].includes(activity.status) && new Date(activity.startsAt) >= new Date()).length,
    inProgress: state.activities.filter(({ activity }) => activity.status === "IN_PROGRESS").length,
    completed: state.activities.filter(({ activity }) => activity.status === "COMPLETED").length,
    plannedBudget: state.activities.reduce((sum, item) => sum + (item.activity.budgetAmount || 0), 0),
    registrations: state.activities.reduce((sum, item) => sum + item.participants.filter((participant) => participant.registrationStatus !== "CANCELLED").length, 0),
    waitlisted: state.activities.reduce((sum, item) => sum + item.participants.filter((participant) => participant.registrationStatus === "WAITLISTED").length, 0),
  };
}
function recount(activity: ActivityRecord, participants: ActivityParticipant[]) {
  activity.participantCount = participants.filter((person) => person.registrationStatus !== "CANCELLED").length;
  activity.confirmedCount = participants.filter((person) => person.registrationStatus === "CONFIRMED").length;
  activity.waitlistCount = participants.filter((person) => person.registrationStatus === "WAITLISTED").length;
}
function activityReports(params: URLSearchParams): ActivityReports {
  const from = params.get("from") || "";
  const to = params.get("to") || "";
  const selected = state.activities.filter(({ activity }) =>
    (!from || activity.startsAt.slice(0, 10) >= from)
    && (!to || activity.startsAt.slice(0, 10) <= to));
  const events = selected.map(({ activity }) => activity);
  const byStatus = [...new Set(events.map((item) => item.status))].map((label) => ({ label, count: events.filter((item) => item.status === label).length }));
  const byType = [...new Set(events.map(({ eventType }) => eventType || "Uncategorized"))].map((label) => ({ label, count: events.filter((item) => (item.eventType || "Uncategorized") === label).length }));
  const byMonth = [...new Set(events.map((item) => item.startsAt.slice(0, 7)))].sort().map((month) => ({
    month,
    events: events.filter((item) => item.startsAt.slice(0, 7) === month).length,
    registrations: selected.filter(({ activity }) => activity.startsAt.slice(0, 7) === month).reduce((sum, item) => sum + item.participants.filter((p) => p.registrationStatus !== "CANCELLED").length, 0),
  }));
  return {
    totalEvents: events.length,
    registrations: selected.reduce((sum, item) => sum + item.participants.filter((p) => p.registrationStatus !== "CANCELLED").length, 0),
    waitlisted: selected.reduce((sum, item) => sum + item.participants.filter((p) => p.registrationStatus === "WAITLISTED").length, 0),
    byStatus, byType, byMonth,
  };
}
function personNameById(id: string) {
  return fullName(memberById(id));
}
function addAudit(action: string, entityType: string, entityId: string, details: string) {
  state.audit.unshift({
    id: newId("demo-audit"), action, entityType, entityId, occurredAt: date(0),
    actorName: "Demo Preview Administrator", ipAddress: "127.0.0.1", details,
  });
}

export async function demoRequest(path: string, init: RequestInit = {}): Promise<unknown> {
  const [pathname, query = ""] = path.split("?", 2);
  const params = new URLSearchParams(query);
  const method = (init.method || "GET").toUpperCase();
  const body = bodyOf(init);
  const parts = pathname.split("/").filter(Boolean);
  const memberMatchesFor = (search: string): MemberMatch[] => memberMatches(search).map((member) => ({
    id: member.id, memberNumber: member.memberNumber, firstName: member.firstName,
    middleName: member.middleName, lastName: member.lastName,
  }));

  if (pathname === "/auth/csrf") return { token: "demo-csrf-token" };
  if (pathname === "/dashboard") return {
    totalMembers: state.members.length, activeMembers: state.members.filter((item) => item.status === "ACTIVE").length,
    inactiveMembers: state.members.filter((item) => item.status === "INACTIVE").length,
    pendingMembers: state.members.filter((item) => item.status === "PENDING").length,
    visitors: state.visitors.length, children: 12, youth: 18, ministries: state.ministries.length,
    demographics: [{ label: "FEMALE", value: 3 }, { label: "MALE", value: 2 }],
    recentMembers: state.members.slice(0, 5),
  };
  if (pathname === "/members" && method === "GET") {
    const term = (params.get("search") || "").toLowerCase();
    return pageOf(state.members.filter((member) => `${fullName(member)} ${member.memberNumber} ${member.phone || ""} ${member.email || ""}`.toLowerCase().includes(term)), params);
  }
  if (pathname === "/members" && method === "POST") {
    const member: Member = {
      id: newId("demo-member"), memberNumber: `DEMO-${String(state.members.length + 1).padStart(4, "0")}`,
      firstName: string(body.firstName, "New"), middleName: string(body.middleName) || undefined,
      lastName: string(body.lastName, "Member"), gender: string(body.gender, "UNSPECIFIED") as Member["gender"],
      phone: string(body.phone) || undefined, email: string(body.email) || undefined,
      district: string(body.district) || undefined, ministryNames: [], status: "PENDING", joinedAt: day(0),
    };
    state.members.unshift(member);
    notifyMembersChanged();
    addAudit("MEMBER_CREATED", "MEMBER", member.id, "Fictional member added in preview.");
    return member;
  }
  if (pathname === "/ministries" && method === "GET") return state.ministries;
  if (parts[0] === "ministries" && parts.length === 2 && method === "GET") return state.ministries.find((item) => item.id === parts[1]) || null;

  if (pathname === "/visitors/summary") return visitorSummary();
  if (pathname === "/visitors/member-matches") return memberMatchesFor(params.get("search") || "");
  if (pathname === "/visitors" && method === "GET") {
    const term = (params.get("search") || "").toLowerCase();
    let rows = state.visitors.filter((item) => `${item.firstName} ${item.lastName} ${item.visitorNumber} ${item.phone || ""}`.toLowerCase().includes(term));
    const status = params.get("status");
    if (status) rows = rows.filter((item) => item.followupStatus === status);
    const due = params.get("due");
    if (due === "OVERDUE") rows = rows.filter((item) => item.followupDueAt && new Date(item.followupDueAt) < new Date());
    if (due === "UPCOMING") rows = rows.filter((item) => item.followupDueAt && new Date(item.followupDueAt) >= new Date());
    if (due === "NO_CONSENT") rows = rows.filter((item) => !item.contactConsent);
    return pageOf(rows, params);
  }
  if (pathname === "/visitors" && method === "POST") {
    const record: VisitorRecord = {
      id: newId("demo-visitor"), visitorNumber: `VIS-DEMO-${String(state.visitors.length + 1).padStart(3, "0")}`,
      firstName: string(body.firstName), lastName: string(body.lastName), gender: string(body.gender) || undefined,
      phone: string(body.phone) || undefined, email: string(body.email) || undefined,
      district: string(body.district) || undefined, firstVisitAt: string(body.firstVisitAt, day(0)),
      lastVisitAt: string(body.firstVisitAt, day(0)), visitCount: 1,
      serviceAttended: string(body.serviceAttended) || undefined,
      invitedByMemberId: string(body.invitedByMemberId) || undefined,
      followupAssigneeId: string(body.followupAssigneeId) || undefined,
      assigneeName: body.followupAssigneeId ? personNameById(string(body.followupAssigneeId)) : undefined,
      followupDueAt: string(body.followupDueAt) || undefined,
      followupStatus: string(body.followupStatus, "NEW"),
      interestedInJoining: Boolean(body.interestedInJoining), contactConsent: Boolean(body.contactConsent),
      preferredContactMethod: string(body.preferredContactMethod) || undefined,
      notes: string(body.notes) || undefined,
    };
    state.visitors.unshift(record);
    state.visits[record.id] = [{ id: newId("demo-visit"), visitedAt: record.firstVisitAt, serviceAttended: record.serviceAttended }];
    state.contacts[record.id] = [];
    addAudit("VISITOR_CREATED", "VISITOR", record.id, "Fictional visitor added in preview.");
    return record;
  }
  if (parts[0] === "visitors" && parts.length === 2 && method === "GET") {
    const visitor = visitorById(parts[1]);
    if (!visitor) throw new Error("Visitor record was not found in the demo data.");
    return { visitor, visits: state.visits[visitor.id] || [], contacts: state.contacts[visitor.id] || [] } satisfies VisitorDetail;
  }
  if (parts[0] === "visitors" && parts.length === 2 && method === "PATCH") {
    const visitor = visitorById(parts[1]);
    if (!visitor) throw new Error("Visitor record was not found in the demo data.");
    Object.assign(visitor, body);
    if (!visitor.contactConsent) {
      visitor.followupAssigneeId = undefined; visitor.assigneeName = undefined; visitor.followupDueAt = undefined;
      visitor.followupStatus = "CONSENT_WITHDRAWN";
    }
    return visitor;
  }
  if (parts[0] === "visitors" && parts[2] === "visits" && method === "POST") {
    const visitor = visitorById(parts[1]);
    if (!visitor) throw new Error("Visitor record was not found in the demo data.");
    const visit: VisitorVisit = { id: newId("demo-visit"), visitedAt: string(body.visitedAt, date(0)), serviceAttended: string(body.serviceAttended) || undefined, invitedByMemberId: string(body.invitedByMemberId) || undefined, invitedByName: body.invitedByMemberId ? personNameById(string(body.invitedByMemberId)) : undefined, notes: string(body.notes) || undefined };
    (state.visits[visitor.id] ||= []).unshift(visit);
    visitor.lastVisitAt = visit.visitedAt; visitor.visitCount += 1;
    return visit;
  }
  if (parts[0] === "visitors" && parts[2] === "followups" && method === "POST") {
    const visitor = visitorById(parts[1]);
    if (!visitor) throw new Error("Visitor record was not found in the demo data.");
    if (!visitor.contactConsent) throw new Error("Follow-up is blocked because this visitor has not given contact consent.");
    const contact: VisitorContact = { id: newId("demo-contact"), contactAt: date(0), method: string(body.method), outcome: string(body.outcome), nextFollowupAt: string(body.nextFollowupAt) || undefined, assignedTo: string(body.assignedTo) || undefined, assignedToName: body.assignedTo ? personNameById(string(body.assignedTo)) : undefined };
    (state.contacts[visitor.id] ||= []).unshift(contact);
    visitor.followupAssigneeId = contact.assignedTo; visitor.assigneeName = contact.assignedToName;
    visitor.followupDueAt = contact.nextFollowupAt; visitor.followupStatus = contact.nextFollowupAt ? "SCHEDULED" : "CONTACTED";
    return contact;
  }
  if (parts[0] === "visitors" && parts[2] === "convert" && method === "POST") {
    const visitor = visitorById(parts[1]);
    if (!visitor) throw new Error("Visitor record was not found in the demo data.");
    let member = body.memberId ? memberById(string(body.memberId)) : undefined;
    if (!member) {
      member = {
        id: newId("demo-member"), memberNumber: `DEMO-${String(state.members.length + 1).padStart(4, "0")}`,
        firstName: visitor.firstName, lastName: visitor.lastName, phone: visitor.phone, email: visitor.email,
        gender: visitor.gender as Member["gender"], district: visitor.district, ministryNames: [], status: "PENDING", joinedAt: day(0),
      };
      state.members.unshift(member);
      notifyMembersChanged();
    }
    visitor.convertedMemberId = member.id; visitor.convertedMemberName = fullName(member); visitor.followupStatus = "CONVERTED";
    return visitor;
  }

  if (pathname === "/pastoral-care/summary") return careSummary();
  if (pathname === "/pastoral-care/members") return memberMatches(params.get("search") || "").map((member): CareMemberMatch => ({
    id: member.id, memberNumber: member.memberNumber, firstName: member.firstName, middleName: member.middleName, lastName: member.lastName,
  }));
  if (pathname === "/pastoral-care" && method === "GET") {
    const term = (params.get("search") || "").toLowerCase();
    let rows = state.careCases.filter((item) => `${item.memberName} ${item.memberNumber} ${item.careType}`.toLowerCase().includes(term));
    if (params.get("status")) rows = rows.filter((item) => item.status === params.get("status"));
    if (params.get("priority")) rows = rows.filter((item) => item.priority === params.get("priority"));
    return pageOf(rows, params);
  }
  if (pathname === "/pastoral-care" && method === "POST") {
    const member = memberById(string(body.memberId));
    if (!member) throw new Error("Choose a member from the demo directory.");
    const item: CareCase = {
      id: newId("demo-care"), memberId: member.id, memberNumber: member.memberNumber, memberName: fullName(member),
      careType: string(body.careType), priority: string(body.priority, "NORMAL") as CareCase["priority"],
      status: string(body.status, "OPEN") as CareCase["status"], scheduledAt: string(body.scheduledAt) || undefined,
      assignedTo: string(body.assignedTo) || undefined, assignedToName: body.assignedTo ? personNameById(string(body.assignedTo)) : undefined,
      restrictedNotes: string(body.restrictedNotes) || undefined, outcome: string(body.outcome) || undefined,
      createdAt: date(0), openFollowups: 0,
    };
    state.careCases.unshift(item);
    addAudit("CARE_CASE_CREATED", "CARE_CASE", item.id, "Fictional care case added in preview.");
    return item;
  }
  if (parts[0] === "pastoral-care" && parts.length === 2 && method === "GET") {
    const item = careById(parts[1]);
    if (!item) throw new Error("Care case was not found in the demo data.");
    return { careCase: item, followups: state.careFollowups.filter((followup) => followup.caseId === item.id) } satisfies CareDetail;
  }
  if (parts[0] === "pastoral-care" && parts.length === 2 && method === "PATCH") {
    const item = careById(parts[1]);
    if (!item) throw new Error("Care case was not found in the demo data.");
    Object.assign(item, body);
    if (body.assignedTo) item.assignedToName = personNameById(string(body.assignedTo));
    return item;
  }
  if (parts[0] === "pastoral-care" && parts[2] === "followups" && parts.length === 3 && method === "POST") {
    const item = careById(parts[1]);
    if (!item) throw new Error("Care case was not found in the demo data.");
    const followup: CareFollowup = { id: newId("demo-followup"), caseId: item.id, assignedTo: string(body.assignedTo) || undefined, assignedToName: body.assignedTo ? personNameById(string(body.assignedTo)) : undefined, dueAt: string(body.dueAt) || undefined, notes: string(body.notes) || undefined };
    state.careFollowups.unshift(followup); item.openFollowups += 1; item.nextFollowupAt = followup.dueAt;
    return followup;
  }
  if (parts[0] === "pastoral-care" && parts[2] === "followups" && parts.length === 4 && method === "PATCH") {
    const followup = state.careFollowups.find((item) => item.id === parts[3]);
    if (!followup) throw new Error("Follow-up was not found in the demo data.");
    followup.completedAt = date(0);
    const item = careById(parts[1]);
    if (item) { item.openFollowups = Math.max(0, item.openFollowups - 1); if (item.openFollowups === 0 && item.status === "FOLLOW_UP_REQUIRED") item.status = "IN_PROGRESS"; }
    return followup;
  }

  if (pathname === "/spiritual-journey/summary") return journeySummary();
  if (pathname === "/spiritual-journey/programs" && method === "GET") return state.programs;
  if (pathname === "/spiritual-journey/programs" && method === "POST") {
    const program: DiscipleshipProgram = {
      id: newId("demo-program"), name: string(body.name), description: string(body.description) || undefined,
      instructorId: string(body.instructorId) || undefined, instructorName: body.instructorId ? personNameById(string(body.instructorId)) : undefined,
      startsOn: string(body.startsOn) || undefined, endsOn: string(body.endsOn) || undefined,
      capacity: Number(body.capacity) || undefined, lessonCount: 0, status: string(body.status, "ACTIVE"), enrollmentCount: 0,
    };
    state.programs.unshift(program); return program;
  }
  if (pathname === "/spiritual-journey/people") {
    const type = params.get("type") || "MEMBER";
    const search = (params.get("search") || "").toLowerCase();
    if (type === "VISITOR") return state.visitors.filter((item) => `${item.firstName} ${item.lastName} ${item.visitorNumber}`.toLowerCase().includes(search)).map((item): JourneyPerson => ({ id: item.id, number: item.visitorNumber, name: `${item.firstName} ${item.lastName}`, type: "VISITOR" }));
    return memberMatches(search).map((item): JourneyPerson => ({ id: item.id, number: item.memberNumber, name: fullName(item), type: "MEMBER" }));
  }
  if (pathname === "/spiritual-journey/records" && method === "GET") {
    const term = (params.get("search") || "").toLowerCase();
    let rows = state.journeys.map((item) => item.journey).filter((item) => `${item.personName} ${item.personNumber} ${item.stage}`.toLowerCase().includes(term));
    if (params.get("stage")) rows = rows.filter((item) => item.stage === params.get("stage"));
    if (params.get("status")) rows = rows.filter((item) => item.status === params.get("status"));
    return pageOf(rows, params);
  }
  if (pathname === "/spiritual-journey/records" && method === "POST") {
    const member = body.memberId ? memberById(string(body.memberId)) : undefined;
    const visitor = body.visitorId ? visitorById(string(body.visitorId)) : undefined;
    if (!member && !visitor) throw new Error("Choose a member or visitor from the demo directory.");
    const record: JourneyRecord = {
      id: newId("demo-journey"), memberId: member?.id, visitorId: visitor?.id,
      personName: member ? fullName(member) : `${visitor?.firstName} ${visitor?.lastName}`,
      personNumber: member?.memberNumber || visitor?.visitorNumber || "",
      mentorId: string(body.mentorId) || undefined, mentorName: body.mentorId ? personNameById(string(body.mentorId)) : undefined,
      stage: string(body.stage, "FIRST_VISIT"), status: string(body.status, "ACTIVE") as JourneyRecord["status"],
      nextStep: string(body.nextStep) || undefined, reviewAt: string(body.reviewAt) || undefined,
      startedAt: date(0), updatedAt: date(0), programCount: 0,
    };
    state.journeys.unshift({ journey: record, history: [{ id: newId("demo-history"), newStage: record.stage, changedAt: date(0), changedByName: "Demo Preview", notes: string(body.notes) || undefined }], milestones: [], enrollments: [] });
    return record;
  }
  if (parts[0] === "spiritual-journey" && parts[1] === "records" && parts.length === 3 && method === "GET") {
    const detail = journeyById(parts[2]);
    if (!detail) throw new Error("Journey was not found in the demo data.");
    return detail;
  }
  if (parts[0] === "spiritual-journey" && parts[1] === "records" && parts.length === 3 && method === "PATCH") {
    const detail = journeyById(parts[2]);
    if (!detail) throw new Error("Journey was not found in the demo data.");
    const previousStage = detail.journey.stage;
    Object.assign(detail.journey, body, { updatedAt: date(0) });
    if (body.mentorId) detail.journey.mentorName = personNameById(string(body.mentorId));
    if (body.stage && body.stage !== previousStage) detail.history.unshift({ id: newId("demo-history"), previousStage, newStage: string(body.stage), changedAt: date(0), changedByName: "Demo Preview", notes: string(body.stageNotes) || undefined });
    return detail.journey;
  }
  if (parts[0] === "spiritual-journey" && parts[1] === "records" && parts[3] === "milestones" && method === "POST") {
    const detail = journeyById(parts[2]);
    if (!detail) throw new Error("Journey was not found in the demo data.");
    const milestone: JourneyMilestone = { id: newId("demo-milestone"), title: string(body.title), description: string(body.description) || undefined, completedAt: date(0), mentorId: string(body.mentorId) || undefined, mentorName: body.mentorId ? personNameById(string(body.mentorId)) : undefined };
    detail.milestones.unshift(milestone); return milestone;
  }
  if (parts[0] === "spiritual-journey" && parts[1] === "records" && parts[3] === "enrollments" && method === "POST") {
    const detail = journeyById(parts[2]);
    const program = state.programs.find((item) => item.id === string(body.programId));
    if (!detail || !program) throw new Error("Select an available demo journey and program.");
    const enrollment: JourneyEnrollment = { id: newId("demo-enrollment"), programId: program.id, programName: program.name, enrolledAt: string(body.enrolledAt, day(0)), status: "ACTIVE", lessons: [] };
    detail.enrollments.unshift(enrollment); detail.journey.programCount += 1; program.enrollmentCount += 1; return enrollment;
  }
  if (parts[0] === "spiritual-journey" && parts[1] === "programs" && parts.length === 3 && method === "PATCH") {
    const program = state.programs.find((item) => item.id === parts[2]);
    if (!program) throw new Error("Program was not found in the demo data.");
    Object.assign(program, body); if (body.instructorId) program.instructorName = personNameById(string(body.instructorId)); return program;
  }
  if (parts[0] === "spiritual-journey" && parts[1] === "programs" && parts[3] === "lessons" && method === "POST") {
    const program = state.programs.find((item) => item.id === parts[2]);
    if (!program) throw new Error("Program was not found in the demo data.");
    const lesson: JourneyLesson = { id: newId("demo-lesson"), programId: program.id, title: string(body.title), lessonDate: string(body.lessonDate) || undefined, sortOrder: (program.lessonCount || 0) + 1, attended: false, completed: false };
    program.lessonCount = (program.lessonCount || 0) + 1;
    state.journeys.forEach((detail) => detail.enrollments.filter((item) => item.programId === program.id).forEach((item) => item.lessons.push({ ...lesson })));
    return lesson;
  }
  if (parts[0] === "spiritual-journey" && parts[1] === "enrollments" && parts[3] === "lessons" && method === "PUT") {
    const enrollmentId = parts[2]; const lessonId = parts[4];
    const lesson = state.journeys.flatMap((detail) => detail.enrollments).find((item) => item.id === enrollmentId)?.lessons.find((item) => item.id === lessonId);
    if (!lesson) throw new Error("Lesson was not found in the demo data.");
    Object.assign(lesson, body); return lesson;
  }
  if (parts[0] === "spiritual-journey" && parts[1] === "records" && parts[3] === "conversion" && method === "POST") {
    const detail = journeyById(parts[2]);
    if (!detail?.journey.memberId) throw new Error("Conversion details are available for member journeys in the preview.");
    const conversion: ConversionRecord = {
      id: newId("demo-conversion"), memberId: detail.journey.memberId, convertedAt: string(body.convertedAt, day(0)),
      serviceOrEvent: string(body.serviceOrEvent) || undefined,
      prayerCounselorId: string(body.prayerCounselorId) || undefined,
      followupLeaderId: string(body.followupLeaderId) || undefined,
      followupStatus: string(body.followupStatus, "NEW"), baptized: Boolean(body.baptized),
      baptismDate: string(body.baptismDate) || undefined, discipleshipStartedAt: string(body.discipleshipStartedAt) || undefined,
      discipleshipCompletedAt: string(body.discipleshipCompletedAt) || undefined, notes: string(body.notes) || undefined,
    };
    detail.conversion = conversion; return conversion;
  }

  if (pathname === "/activities/summary") return activitySummary();
  if (pathname === "/activities/ministries") return state.ministries.map((item): ActivityMinistry => ({ id: item.id, code: item.code, name: item.name }));
  if (pathname === "/activities/people") {
    const type = params.get("type") || "MEMBER"; const term = (params.get("search") || "").toLowerCase();
    if (type === "VISITOR") return state.visitors.filter((item) => `${item.firstName} ${item.lastName} ${item.visitorNumber}`.toLowerCase().includes(term)).map((item): ActivityPerson => ({ id: item.id, number: item.visitorNumber, name: `${item.firstName} ${item.lastName}`, type: "VISITOR" }));
    return memberMatches(term).map((item): ActivityPerson => ({ id: item.id, number: item.memberNumber, name: fullName(item), type: "MEMBER" }));
  }
  if (pathname === "/activities/reports") return activityReports(params);
  if (pathname === "/activities/events" && method === "GET") {
    const term = (params.get("search") || "").toLowerCase();
    let rows = state.activities.map(({ activity }) => activity).filter((item) => `${item.name} ${item.eventCode} ${item.location || ""} ${item.ministryName || ""}`.toLowerCase().includes(term));
    if (params.get("status")) rows = rows.filter((item) => item.status === params.get("status"));
    if (params.get("type")) rows = rows.filter((item) => item.eventType === params.get("type"));
    if (params.get("ministryId")) rows = rows.filter((item) => item.ministryId === params.get("ministryId"));
    if (params.get("from")) rows = rows.filter((item) => item.startsAt.slice(0, 10) >= (params.get("from") || ""));
    if (params.get("to")) rows = rows.filter((item) => item.startsAt.slice(0, 10) <= (params.get("to") || ""));
    return pageOf(rows, params);
  }
  if (pathname === "/activities/events" && method === "POST") {
    const ministry = state.ministries.find((item) => item.id === string(body.ministryId));
    const activity: ActivityRecord = {
      id: newId("demo-event"), eventCode: `ACT-DEMO-${String(state.activities.length + 1).padStart(3, "0")}`,
      name: string(body.name), eventType: string(body.eventType) || undefined, description: string(body.description) || undefined,
      startsAt: string(body.startsAt), endsAt: string(body.endsAt) || undefined, location: string(body.location) || undefined,
      organizerId: string(body.organizerId) || undefined, organizerName: body.organizerId ? personNameById(string(body.organizerId)) : undefined,
      ministryId: ministry?.id, ministryName: ministry?.name, capacity: Number(body.capacity) || undefined,
      budgetAmount: Number(body.budgetAmount) || undefined, status: string(body.status, "PLANNED") as ActivityRecord["status"],
      registrationOpensAt: string(body.registrationOpensAt) || undefined, registrationClosesAt: string(body.registrationClosesAt) || undefined,
      participantCount: 0, confirmedCount: 0, waitlistCount: 0,
    };
    state.activities.unshift({ activity, participants: [] }); return activity;
  }
  if (parts[0] === "activities" && parts[1] === "events" && parts.length === 3 && method === "GET") {
    const detail = activityById(parts[2]);
    if (!detail) throw new Error("Activity was not found in the demo data.");
    return detail;
  }
  if (parts[0] === "activities" && parts[1] === "events" && parts.length === 3 && method === "PUT") {
    const detail = activityById(parts[2]);
    if (!detail) throw new Error("Activity was not found in the demo data.");
    const ministry = state.ministries.find((item) => item.id === string(body.ministryId));
    Object.assign(detail.activity, body, { ministryId: ministry?.id, ministryName: ministry?.name, organizerName: body.organizerId ? personNameById(string(body.organizerId)) : undefined });
    return detail.activity;
  }
  if (parts[0] === "activities" && parts[1] === "events" && parts[3] === "participants" && parts.length === 4 && method === "POST") {
    const detail = activityById(parts[2]);
    if (!detail) throw new Error("Activity was not found in the demo data.");
    const personId = string(body.memberId || body.visitorId);
    const member = memberById(personId); const visitor = visitorById(personId);
    if (!member && !visitor) throw new Error("Choose an existing demo member or visitor.");
    const person: ActivityParticipant = {
      memberId: member?.id, visitorId: visitor?.id,
      personNumber: member?.memberNumber || visitor?.visitorNumber || "",
      personName: member ? fullName(member) : `${visitor?.firstName} ${visitor?.lastName}`,
      personType: member ? "MEMBER" : "VISITOR", role: string(body.role) || undefined,
      registrationStatus: detail.activity.capacity && detail.activity.participantCount >= detail.activity.capacity ? "WAITLISTED" : "REGISTERED",
      registeredAt: date(0),
    };
    detail.participants.push(person); recount(detail.activity, detail.participants); return person;
  }
  if (parts[0] === "activities" && parts[1] === "events" && parts[3] === "participants" && parts.length === 6 && method === "PATCH") {
    const detail = activityById(parts[2]); const type = parts[4]; const personId = parts[5];
    if (!detail) throw new Error("Activity was not found in the demo data.");
    const person = detail.participants.find((item) => item.personType === type && (item.memberId || item.visitorId) === personId);
    if (!person) throw new Error("Participant was not found in the demo data.");
    Object.assign(person, body);
    recount(detail.activity, detail.participants);
    const capacity = detail.activity.capacity;
    const waiting = detail.participants.filter((item) => item.registrationStatus === "WAITLISTED");
    if (capacity && detail.activity.participantCount < capacity && waiting.length) waiting[0].registrationStatus = "REGISTERED";
    recount(detail.activity, detail.participants); return person;
  }

  if (pathname === "/administration/overview") {
    return {
      totalUsers: state.users.length, enabledUsers: state.users.filter((item) => item.enabled).length,
      disabledUsers: state.users.filter((item) => !item.enabled).length, roles: 8,
      activeLeadershipAppointments: state.leadership.filter((item) => item.status === "ACTIVE").length,
      auditEventsLast24Hours: state.audit.filter((item) => new Date(item.occurredAt).getTime() > Date.now() - 86400000).length,
    } satisfies AdministrationOverview;
  }
  if (pathname === "/administration/users" && method === "GET") {
    const term = (params.get("search") || "").toLowerCase();
    let rows = state.users.filter((item) => `${item.email} ${item.displayName}`.toLowerCase().includes(term));
    if (params.get("status") === "ENABLED") rows = rows.filter((item) => item.enabled);
    if (params.get("status") === "DISABLED") rows = rows.filter((item) => !item.enabled);
    return rows;
  }
  if (pathname === "/administration/users" && method === "POST") {
    const user: AdminUser = { id: newId("demo-user"), email: string(body.email), displayName: string(body.displayName), enabled: true, createdAt: date(0), roles: Array.isArray(body.roles) ? body.roles.map(String) : [] };
    state.users.unshift(user); addAudit("USER_CREATED", "USER", user.id, "Fictional preview account created; no login credentials were stored."); return user;
  }
  if (pathname === "/administration/roles") {
    const roleRows: AdminRole[] = [
      { code: "ROLE_SUPER_ADMIN", name: "Super administrator", permissions: ["*"] },
      { code: "ROLE_CHURCH_ADMIN", name: "Church administrator", permissions: ["administration:read", "administration:write"] },
      { code: "ROLE_PASTOR", name: "Pastor", permissions: ["pastoral-care:read", "spiritual-journey:read"] },
      { code: "ROLE_MINISTRY_LEADER", name: "Ministry leader", permissions: ["ministries:read", "activities:write"] },
      { code: "ROLE_VISITOR_COORDINATOR", name: "Visitor coordinator", permissions: ["visitors:read", "visitors:write"] },
      { code: "ROLE_PASTORAL_CARE_LEAD", name: "Pastoral care lead", permissions: ["pastoral-care:read", "pastoral-care:write"] },
      { code: "ROLE_DISCIPLESHIP_COORDINATOR", name: "Discipleship coordinator", permissions: ["spiritual-journey:read", "spiritual-journey:write"] },
      { code: "ROLE_AUDITOR", name: "Auditor", permissions: ["administration:audit:read"] },
    ];
    return roleRows;
  }
  if (parts[0] === "administration" && parts[1] === "users" && parts.length === 3 && method === "PATCH") {
    const user = state.users.find((item) => item.id === parts[2]);
    if (!user) throw new Error("User was not found in the demo data.");
    Object.assign(user, body); addAudit("USER_UPDATED", "USER", user.id, "Fictional account updated in preview."); return user;
  }
  if (pathname === "/administration/leadership" && method === "GET") {
    const status = params.get("status");
    return status && status !== "ALL" ? state.leadership.filter((item) => item.status === status) : state.leadership;
  }
  if (pathname === "/administration/leadership" && method === "POST") {
    const ministry = state.ministries.find((item) => item.id === string(body.ministryId));
    const member = memberById(string(body.memberId));
    if (!ministry || !member) throw new Error("Select a demo ministry and existing member.");
    const appointment: LeadershipAppointment = {
      id: newId("demo-leadership"), ministryId: ministry.id, ministryName: ministry.name,
      memberId: member.id, memberNumber: member.memberNumber, memberName: fullName(member),
      position: string(body.position, "Coordinator"), responsibilities: string(body.responsibilities) || undefined,
      startsOn: string(body.startsOn, day(0)), status: "ACTIVE", notes: string(body.notes) || undefined,
    };
    state.leadership.unshift(appointment); addAudit("LEADERSHIP_APPOINTED", "LEADERSHIP", appointment.id, `Fictional appointment recorded for ${appointment.memberName}.`); return appointment;
  }
  if (parts[0] === "administration" && parts[1] === "leadership" && parts.length === 3 && method === "PATCH") {
    const appointment = state.leadership.find((item) => item.id === parts[2]);
    if (!appointment) throw new Error("Leadership appointment was not found in the demo data.");
    Object.assign(appointment, body, { status: "ENDED" }); appointment.endsOn = string(body.endsOn, day(0));
    addAudit("LEADERSHIP_ENDED", "LEADERSHIP", appointment.id, "Fictional leadership appointment ended in preview."); return appointment;
  }
  if (pathname === "/administration/audit") {
    const term = (params.get("search") || "").toLowerCase();
    const action = params.get("action") || "";
    const from = params.get("from") || "";
    const to = params.get("to") || "";
    const rows = state.audit.filter((item) =>
      `${item.actorName} ${item.action} ${item.entityType} ${item.details}`.toLowerCase().includes(term)
      && (!action || item.action === action)
      && (!from || item.occurredAt.slice(0, 10) >= from)
      && (!to || item.occurredAt.slice(0, 10) <= to));
    return pageOf(rows, params);
  }

  throw new Error(`Demo preview has no sample workflow for ${method} ${pathname}.`);
}
