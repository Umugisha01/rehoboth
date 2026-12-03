import { demoRequest, resetDemoData } from "./demoApi";

export type MemberStatus =
  | "ACTIVE"
  | "INACTIVE"
  | "PENDING"
  | "TRANSFERRED"
  | "DECEASED"
  | "SUSPENDED";

export interface Member {
  id: string;
  memberNumber: string;
  firstName: string;
  middleName?: string;
  lastName: string;
  gender?: "MALE" | "FEMALE" | "OTHER" | "UNSPECIFIED";
  phone?: string;
  email?: string;
  birthDate?: string;
  district?: string;
  ministryNames: string[];
  status: MemberStatus;
  joinedAt?: string;
}

export interface MemberProfileData {
  member: MemberDetails;
  ministries: MinistryMembership[];
  ministryCustomFields: MemberMinistryCustomField[];
  leadership: LeadershipHistory[];
  groups: GroupMembership[];
  activities: MinistryActivity[];
  attendance: MinistryAttendance[];
  statusHistory: MemberStatusChange[];
  households: HouseholdLink[];
  skills: MemberSkill[];
  youth: YouthDetails | null;
  youthPrograms: YouthProgramEnrollment[];
}

export interface MemberDetails extends Omit<Member, "ministryNames"> {
  alternativePhone?: string;
  maritalStatus?: string;
  occupation?: string;
  educationLevel?: string;
  nationality?: string;
  province?: string;
  sector?: string;
  cell?: string;
  village?: string;
  streetAddress?: string;
  previousChurch?: string;
  convertedAt?: string;
  baptized?: boolean;
  baptismDate?: string;
  baptismLocation?: string;
  pastorId?: string;
  pastorName?: string;
  notes?: string;
  registeredAt?: string;
}

export interface MemberMinistryCustomField {
  ministryName: string;
  label: string;
  value: string;
}

export interface YouthProgramEnrollment {
  programName: string;
  programType?: string;
  status: string;
  enrolledAt?: string;
  completedAt?: string;
}

export interface MinistryMembership {
  assignmentId: string;
  ministryId: string;
  ministryCode: string;
  ministryName: string;
  parentName?: string;
  role?: string;
  status: string;
  assignmentStatus: string;
  joinedAt?: string;
  leftAt?: string;
  leftReason?: string;
  notes?: string;
}

export interface LeadershipHistory {
  id: string;
  ministryName: string;
  position: string;
  responsibilities?: string;
  startsOn?: string;
  endsOn?: string;
  status: string;
  notes?: string;
}

export interface GroupMembership {
  groupId: string;
  groupName: string;
  ministryName: string;
  role?: string;
  status: string;
  joinedAt?: string;
  leftAt?: string;
}

export interface MinistryActivity {
  id: string;
  ministryName: string;
  name: string;
  activityType?: string;
  description?: string;
  startsAt: string;
  endsAt?: string;
  location?: string;
  status: string;
}

export interface MinistryAttendance {
  id: string;
  ministryName: string;
  title: string;
  sessionAt: string;
  location?: string;
  attendanceStatus: string;
  notes?: string;
}

export interface MemberStatusChange {
  previousStatus?: string;
  newStatus: string;
  changedAt: string;
  reason?: string;
}

export interface HouseholdLink {
  id: string;
  name: string;
  relationship?: string;
  head: boolean;
  address?: string;
  district?: string;
  phone?: string;
}

export interface MemberSkill {
  name: string;
  willingToVolunteer: boolean;
}

export interface YouthDetails {
  groupName?: string;
  youthGroup?: string;
  joinedAt?: string;
  school?: string;
  educationLevel?: string;
  occupation?: string;
  leadershipPosition?: string;
  status?: string;
}

export interface AdministrationOverview {
  totalUsers: number;
  enabledUsers: number;
  disabledUsers: number;
  roles: number;
  activeLeadershipAppointments: number;
  auditEventsLast24Hours: number;
}

export interface AdminUser {
  id: string;
  email: string;
  displayName: string;
  enabled: boolean;
  createdAt: string;
  lastLoginAt?: string;
  roles: string[];
}

export interface AdminRole {
  code: string;
  name: string;
  description?: string;
  permissions: string[];
}

export interface LeadershipAppointment {
  id: string;
  ministryId: string;
  ministryName: string;
  memberId: string;
  memberNumber: string;
  memberName: string;
  position: string;
  responsibilities?: string;
  startsOn: string;
  endsOn?: string;
  status: "ACTIVE" | "ENDED" | "SUSPENDED";
  notes?: string;
}

export interface AuditEntry {
  id: string;
  action: string;
  entityType: string;
  entityId?: string;
  occurredAt: string;
  actorName: string;
  ipAddress?: string;
  details: string;
}

export interface ActivitySummary {
  totalEvents: number;
  upcoming: number;
  inProgress: number;
  completed: number;
  plannedBudget: number;
  registrations: number;
  waitlisted: number;
}

export interface ActivityRecord {
  id: string;
  eventCode: string;
  name: string;
  eventType?: string;
  description?: string;
  startsAt: string;
  endsAt?: string;
  location?: string;
  organizerId?: string;
  organizerName?: string;
  ministryId?: string;
  ministryName?: string;
  capacity?: number;
  budgetAmount?: number;
  status: "PLANNED" | "CONFIRMED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
  registrationOpensAt?: string;
  registrationClosesAt?: string;
  participantCount: number;
  confirmedCount: number;
  waitlistCount: number;
}

export interface ActivityParticipant {
  memberId?: string;
  visitorId?: string;
  personNumber: string;
  personName: string;
  personType: "MEMBER" | "VISITOR";
  role?: string;
  registrationStatus: "REGISTERED" | "CONFIRMED" | "WAITLISTED" | "CANCELLED";
  registeredAt: string;
}

export interface ActivityDetail {
  activity: ActivityRecord;
  participants: ActivityParticipant[];
}

export interface ActivityPerson {
  id: string;
  number: string;
  name: string;
  type: "MEMBER" | "VISITOR";
}

export interface ActivityMinistry {
  id: string;
  code: string;
  name: string;
}

export interface ActivityReports {
  totalEvents: number;
  registrations: number;
  waitlisted: number;
  byStatus: Array<{ label: string; count: number }>;
  byType: Array<{ label: string; count: number }>;
  byMonth: Array<{ month: string; events: number; registrations: number }>;
}

export interface VisitorSummary {
  total: number;
  converted: number;
  overdueFollowups: number;
  noContactConsent: number;
}

export interface VisitorRecord {
  id: string;
  visitorNumber: string;
  firstName: string;
  lastName: string;
  gender?: string;
  phone?: string;
  email?: string;
  district?: string;
  firstVisitAt: string;
  lastVisitAt: string;
  visitCount: number;
  serviceAttended?: string;
  invitedByMemberId?: string;
  invitedByName?: string;
  followupAssigneeId?: string;
  assigneeName?: string;
  followupDueAt?: string;
  followupStatus: string;
  interestedInJoining?: boolean;
  contactConsent: boolean;
  preferredContactMethod?: string;
  notes?: string;
  convertedMemberId?: string;
  convertedMemberName?: string;
}

export interface VisitorVisit {
  id: string;
  visitedAt: string;
  serviceAttended?: string;
  invitedByMemberId?: string;
  invitedByName?: string;
  notes?: string;
}

export interface VisitorContact {
  id: string;
  contactAt?: string;
  method?: string;
  outcome?: string;
  nextFollowupAt?: string;
  assignedTo?: string;
  assignedToName?: string;
}

export interface VisitorDetail {
  visitor: VisitorRecord;
  visits: VisitorVisit[];
  contacts: VisitorContact[];
}

export interface MemberMatch {
  id: string;
  memberNumber: string;
  firstName: string;
  middleName?: string;
  lastName: string;
}

export interface CareSummary {
  openCases: number;
  requiringFollowup: number;
  overdueFollowups: number;
  highPriorityCases: number;
}

export interface CareMemberMatch {
  id: string;
  memberNumber: string;
  firstName: string;
  middleName?: string;
  lastName: string;
}

export interface CareCase {
  id: string;
  memberId: string;
  memberNumber: string;
  memberName: string;
  careType: string;
  scheduledAt?: string;
  assignedTo?: string;
  assignedToName?: string;
  priority: "NORMAL" | "HIGH" | "URGENT";
  status: "OPEN" | "FOLLOW_UP_REQUIRED" | "IN_PROGRESS" | "COMPLETED";
  restrictedNotes?: string;
  outcome?: string;
  createdAt: string;
  openFollowups: number;
  nextFollowupAt?: string;
}

export interface CareFollowup {
  id: string;
  caseId: string;
  assignedTo?: string;
  assignedToName?: string;
  dueAt?: string;
  completedAt?: string;
  notes?: string;
  createdBy?: string;
}

export interface CareDetail {
  careCase: CareCase;
  followups: CareFollowup[];
}

export interface JourneySummary {
  total: number;
  active: number;
  visitors: number;
  overdueReviews: number;
  activePrograms: number;
  ongoingEnrollments: number;
}

export interface JourneyPerson {
  id: string;
  number: string;
  name: string;
  type: "MEMBER" | "VISITOR";
}

export interface JourneyRecord {
  id: string;
  memberId?: string;
  visitorId?: string;
  personName: string;
  personNumber: string;
  mentorId?: string;
  mentorName?: string;
  stage: string;
  status: "ACTIVE" | "PAUSED" | "COMPLETED";
  nextStep?: string;
  reviewAt?: string;
  startedAt: string;
  updatedAt: string;
  programCount: number;
}

export interface JourneyStageHistory {
  id: string;
  previousStage?: string;
  newStage: string;
  changedAt: string;
  changedByName?: string;
  notes?: string;
}

export interface JourneyMilestone {
  id: string;
  title: string;
  description?: string;
  completedAt: string;
  mentorId?: string;
  mentorName?: string;
}

export interface JourneyLesson {
  id: string;
  programId: string;
  title: string;
  lessonDate?: string;
  sortOrder: number;
  attended: boolean;
  completed: boolean;
  assessment?: string;
  instructorNotes?: string;
}

export interface JourneyEnrollment {
  id: string;
  programId: string;
  programName: string;
  enrolledAt: string;
  completedAt?: string;
  status: string;
  lessons: JourneyLesson[];
}

export interface DiscipleshipProgram {
  id: string;
  name: string;
  description?: string;
  instructorId?: string;
  instructorName?: string;
  startsOn?: string;
  endsOn?: string;
  lessonCount?: number;
  capacity?: number;
  status: string;
  enrollmentCount: number;
}

export interface ConversionRecord {
  id: string;
  memberId: string;
  convertedAt: string;
  serviceOrEvent?: string;
  prayerCounselorId?: string;
  followupLeaderId?: string;
  followupStatus: string;
  discipleshipStartedAt?: string;
  discipleshipCompletedAt?: string;
  baptized: boolean;
  baptismDate?: string;
  notes?: string;
}

export interface JourneyDetail {
  journey: JourneyRecord;
  history: JourneyStageHistory[];
  milestones: JourneyMilestone[];
  enrollments: JourneyEnrollment[];
  conversion?: ConversionRecord;
}

export interface DashboardSummary {
  totalMembers: number;
  activeMembers: number;
  inactiveMembers: number;
  pendingMembers: number;
  visitors: number;
  children: number;
  youth: number;
  ministries: number;
  demographics: Array<{ label: string; value: number }>;
  recentMembers: Member[];
}

export interface Page<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  number: number;
  size: number;
}

export interface Ministry {
  id: string;
  code: string;
  name: string;
  shortName?: string;
  description?: string;
  category?: string;
  type: "MINISTRY" | "PARENT" | "SUBMINISTRY";
  parentMinistryId?: string;
  parentName?: string;
  icon?: string;
  coverImageUrl?: string;
  establishedAt?: string;
  status: "ACTIVE" | "INACTIVE" | "ARCHIVED";
  meetingDay?: string;
  meetingTime?: string;
  location?: string;
  contactPhone?: string;
  contactEmail?: string;
  objectives?: string;
  notes?: string;
  membershipSettings?: string;
  subministries: number | Array<{ id: string; code: string; name: string; description?: string; status: string }>;
  leaderCount: number;
  memberCount: number;
  activeMemberCount: number;
  customFields?: MinistryCustomField[];
}

export interface MinistryMember {
  assignmentId: string;
  memberId: string;
  memberNumber: string;
  name: string;
  gender?: string;
  phone?: string;
  email?: string;
  role: string;
  status: "ACTIVE" | "INACTIVE" | "PENDING" | "SUSPENDED" | "ENDED";
  joinedAt?: string;
  leftAt?: string;
  leftReason?: string;
  notes?: string;
  inherited?: boolean;
}

export interface MinistryLeader {
  id: string;
  memberId: string;
  memberNumber: string;
  name: string;
  phone?: string;
  email?: string;
  position: string;
  responsibilities?: string;
  startsOn?: string;
  endsOn?: string;
  status: "ACTIVE" | "ENDED" | "SUSPENDED";
  notes?: string;
}

export interface MinistryCustomField {
  id: string;
  key: string;
  label: string;
  type: "TEXT" | "NUMBER" | "DATE" | "BOOLEAN" | "DROPDOWN";
  options: string;
  required: boolean;
  sortOrder: number;
}

export interface ChildGuardian {
  id?: string;
  fullName: string;
  phone?: string;
  email?: string;
  address?: string;
  relationship: string;
  primaryContact: boolean;
  authorizedPickup: boolean;
}

export interface ChildGuardianLink {
  childId: string;
  childNumber: string;
  childName: string;
  guardianId: string;
  fullName: string;
  phone?: string;
  email?: string;
  address?: string;
  relationship: string;
  primaryContact: boolean;
  authorizedPickup: boolean;
}

export interface ChildRecord {
  id: string;
  childNumber: string;
  firstName: string;
  middleName?: string;
  lastName: string;
  birthDate?: string;
  gender?: string;
  classId?: string;
  className?: string;
  status: "ACTIVE" | "INACTIVE";
  registeredAt?: string;
  photoUrl?: string;
  allergies?: string;
  medicalNotes?: string;
  emergencyContact?: string;
  emergencyPhone?: string;
  consentPhoto: boolean;
  consentData: boolean;
  notes?: string;
  restrictedNotes?: string;
  guardians: ChildGuardian[];
  checkins?: Array<Record<string, unknown>>;
}

export interface ChildClass {
  id: string;
  name: string;
  description?: string;
  minAge: number;
  maxAge: number;
  meetingSchedule?: string;
  location?: string;
  capacity: number;
  status: "ACTIVE" | "INACTIVE";
  childCount: number;
  teacher?: string;
}

export interface YouthRecord {
  memberId: string;
  memberNumber: string;
  firstName: string;
  lastName: string;
  gender?: string;
  birthDate?: string;
  phone?: string;
  email?: string;
  district?: string;
  groupId?: string;
  groupName?: string;
  joinedAt?: string;
  school?: string;
  educationLevel?: string;
  occupation?: string;
  leaderId?: string;
  leadershipPosition?: string;
  status: "ACTIVE" | "INACTIVE" | "PENDING" | "SUSPENDED" | "ARCHIVED";
  notes?: string;
}

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "ApiError";
  }
}

let demoApiEnabled = false;
export function setDemoApiEnabled(enabled: boolean) {
  demoApiEnabled = enabled;
  if (enabled) resetDemoData();
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (demoApiEnabled) return await demoRequest(path, init) as T;
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  const response = await fetch(`/api${path}`, { ...init, headers, credentials: "include" });
  if (response.status === 204) return undefined as T;
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = typeof body === "object" && body !== null && "message" in body
      ? String(body.message)
      : `Request failed (${response.status})`;
    throw new ApiError(message, response.status);
  }
  return body as T;
}

export const api = {
  csrf: () => request<{ token: string }>("/auth/csrf"),
  login: (email: string, password: string, csrf: string) =>
    request<{ email: string; displayName: string; roles: string[] }>("/auth/login", {
      method: "POST",
      headers: { "X-XSRF-TOKEN": csrf },
      body: JSON.stringify({ email, password }),
    }),
  logout: (csrf: string) =>
    request<void>("/auth/logout", { method: "POST", headers: { "X-XSRF-TOKEN": csrf } }),
  me: () => request<{ email: string; displayName: string; roles: string[] }>("/auth/me"),
  dashboard: () => request<DashboardSummary>("/dashboard"),
  members: (params: URLSearchParams) => request<Page<Member>>(`/members?${params}`),
  memberProfile: (id: string) => request<MemberProfileData>(`/members/${id}/profile`),
  administrationOverview: () => request<AdministrationOverview>("/administration/overview"),
  adminUsers: (params = new URLSearchParams()) => request<AdminUser[]>(`/administration/users?${params}`),
  createAdminUser: (input: Record<string, unknown>, csrf: string) =>
    request<AdminUser>("/administration/users", {
      method: "POST", headers: { "X-XSRF-TOKEN": csrf }, body: JSON.stringify(input),
    }),
  updateAdminUser: (id: string, input: Record<string, unknown>, csrf: string) =>
    request<AdminUser>(`/administration/users/${id}`, {
      method: "PATCH", headers: { "X-XSRF-TOKEN": csrf }, body: JSON.stringify(input),
    }),
  adminRoles: () => request<AdminRole[]>("/administration/roles"),
  adminLeadership: (status = "ALL") =>
    request<LeadershipAppointment[]>(`/administration/leadership?status=${encodeURIComponent(status)}`),
  createAdminLeadership: (input: Record<string, unknown>, csrf: string) =>
    request<LeadershipAppointment>("/administration/leadership", {
      method: "POST", headers: { "X-XSRF-TOKEN": csrf }, body: JSON.stringify(input),
    }),
  updateAdminLeadership: (id: string, input: Record<string, unknown>, csrf: string) =>
    request<LeadershipAppointment>(`/administration/leadership/${id}`, {
      method: "PATCH", headers: { "X-XSRF-TOKEN": csrf }, body: JSON.stringify(input),
    }),
  administrationAudit: (params: URLSearchParams) =>
    request<Page<AuditEntry>>(`/administration/audit?${params}`),
  createMember: (member: Record<string, FormDataEntryValue | null>, csrf: string) =>
    request<Member>("/members", {
      method: "POST",
      headers: { "X-XSRF-TOKEN": csrf },
      body: JSON.stringify(member),
    }),
  activitiesSummary: () => request<ActivitySummary>("/activities/summary"),
  activities: (params: URLSearchParams) => request<Page<ActivityRecord>>(`/activities/events?${params}`),
  activity: (id: string) => request<ActivityDetail>(`/activities/events/${id}`),
  activityMinistries: () => request<ActivityMinistry[]>("/activities/ministries"),
  activityPeople: (type: ActivityPerson["type"], search: string) =>
    request<ActivityPerson[]>(`/activities/people?type=${type}&search=${encodeURIComponent(search)}`),
  createActivity: (input: Record<string, unknown>, csrf: string) =>
    request<ActivityRecord>("/activities/events", { method: "POST", headers: { "X-XSRF-TOKEN": csrf }, body: JSON.stringify(input) }),
  updateActivity: (id: string, input: Record<string, unknown>, csrf: string) =>
    request<ActivityRecord>(`/activities/events/${id}`, { method: "PUT", headers: { "X-XSRF-TOKEN": csrf }, body: JSON.stringify(input) }),
  addActivityParticipant: (id: string, input: Record<string, unknown>, csrf: string) =>
    request<ActivityParticipant>(`/activities/events/${id}/participants`, { method: "POST", headers: { "X-XSRF-TOKEN": csrf }, body: JSON.stringify(input) }),
  updateActivityParticipant: (id: string, type: ActivityPerson["type"], personId: string, input: Record<string, unknown>, csrf: string) =>
    request<ActivityParticipant>(`/activities/events/${id}/participants/${type}/${personId}`, { method: "PATCH", headers: { "X-XSRF-TOKEN": csrf }, body: JSON.stringify(input) }),
  activityReports: (params = new URLSearchParams()) => request<ActivityReports>(`/activities/reports?${params}`),
  visitorSummary: () => request<VisitorSummary>("/visitors/summary"),
  visitors: (params: URLSearchParams) => request<Page<VisitorRecord>>(`/visitors?${params}`),
  visitor: (id: string) => request<VisitorDetail>(`/visitors/${id}`),
  visitorMemberMatches: (search: string) =>
    request<MemberMatch[]>(`/visitors/member-matches?search=${encodeURIComponent(search)}`),
  createVisitor: (input: Record<string, unknown>, csrf: string) =>
    request<VisitorRecord>("/visitors", { method: "POST", headers: { "X-XSRF-TOKEN": csrf }, body: JSON.stringify(input) }),
  updateVisitor: (id: string, input: Record<string, unknown>, csrf: string) =>
    request<VisitorRecord>(`/visitors/${id}`, { method: "PATCH", headers: { "X-XSRF-TOKEN": csrf }, body: JSON.stringify(input) }),
  addVisitorVisit: (id: string, input: Record<string, unknown>, csrf: string) =>
    request<VisitorVisit>(`/visitors/${id}/visits`, { method: "POST", headers: { "X-XSRF-TOKEN": csrf }, body: JSON.stringify(input) }),
  addVisitorFollowup: (id: string, input: Record<string, unknown>, csrf: string) =>
    request<VisitorContact>(`/visitors/${id}/followups`, { method: "POST", headers: { "X-XSRF-TOKEN": csrf }, body: JSON.stringify(input) }),
  convertVisitor: (id: string, input: { memberId?: string }, csrf: string) =>
    request<VisitorRecord>(`/visitors/${id}/convert`, { method: "POST", headers: { "X-XSRF-TOKEN": csrf }, body: JSON.stringify(input) }),
  careSummary: () => request<CareSummary>("/pastoral-care/summary"),
  pastoralMemberMatches: (search: string) =>
    request<CareMemberMatch[]>(`/pastoral-care/members?search=${encodeURIComponent(search)}`),
  pastoralCases: (params: URLSearchParams) => request<Page<CareCase>>(`/pastoral-care?${params}`),
  pastoralCase: (id: string) => request<CareDetail>(`/pastoral-care/${id}`),
  createPastoralCase: (input: Record<string, unknown>, csrf: string) =>
    request<CareCase>("/pastoral-care", { method: "POST", headers: { "X-XSRF-TOKEN": csrf }, body: JSON.stringify(input) }),
  updatePastoralCase: (id: string, input: Record<string, unknown>, csrf: string) =>
    request<CareCase>(`/pastoral-care/${id}`, { method: "PATCH", headers: { "X-XSRF-TOKEN": csrf }, body: JSON.stringify(input) }),
  addCareFollowup: (id: string, input: Record<string, unknown>, csrf: string) =>
    request<CareFollowup>(`/pastoral-care/${id}/followups`, { method: "POST", headers: { "X-XSRF-TOKEN": csrf }, body: JSON.stringify(input) }),
  updateCareFollowup: (id: string, followupId: string, input: Record<string, unknown>, csrf: string) =>
    request<CareFollowup>(`/pastoral-care/${id}/followups/${followupId}`, { method: "PATCH", headers: { "X-XSRF-TOKEN": csrf }, body: JSON.stringify(input) }),
  journeySummary: () => request<JourneySummary>("/spiritual-journey/summary"),
  journeyPeople: (type: JourneyPerson["type"], search: string) =>
    request<JourneyPerson[]>(`/spiritual-journey/people?type=${type}&search=${encodeURIComponent(search)}`),
  journeys: (params: URLSearchParams) => request<Page<JourneyRecord>>(`/spiritual-journey/records?${params}`),
  journey: (id: string) => request<JourneyDetail>(`/spiritual-journey/records/${id}`),
  createJourney: (input: Record<string, unknown>, csrf: string) =>
    request<JourneyRecord>("/spiritual-journey/records", { method: "POST", headers: { "X-XSRF-TOKEN": csrf }, body: JSON.stringify(input) }),
  updateJourney: (id: string, input: Record<string, unknown>, csrf: string) =>
    request<JourneyRecord>(`/spiritual-journey/records/${id}`, { method: "PATCH", headers: { "X-XSRF-TOKEN": csrf }, body: JSON.stringify(input) }),
  addJourneyMilestone: (id: string, input: Record<string, unknown>, csrf: string) =>
    request<JourneyMilestone>(`/spiritual-journey/records/${id}/milestones`, { method: "POST", headers: { "X-XSRF-TOKEN": csrf }, body: JSON.stringify(input) }),
  discipleshipPrograms: () => request<DiscipleshipProgram[]>("/spiritual-journey/programs"),
  createDiscipleshipProgram: (input: Record<string, unknown>, csrf: string) =>
    request<DiscipleshipProgram>("/spiritual-journey/programs", { method: "POST", headers: { "X-XSRF-TOKEN": csrf }, body: JSON.stringify(input) }),
  updateDiscipleshipProgram: (id: string, input: Record<string, unknown>, csrf: string) =>
    request<DiscipleshipProgram>(`/spiritual-journey/programs/${id}`, { method: "PATCH", headers: { "X-XSRF-TOKEN": csrf }, body: JSON.stringify(input) }),
  addDiscipleshipLesson: (id: string, input: Record<string, unknown>, csrf: string) =>
    request<JourneyLesson>(`/spiritual-journey/programs/${id}/lessons`, { method: "POST", headers: { "X-XSRF-TOKEN": csrf }, body: JSON.stringify(input) }),
  enrollInDiscipleship: (id: string, programId: string, csrf: string, enrolledAt?: string) =>
    request<JourneyEnrollment>(`/spiritual-journey/records/${id}/enrollments`, { method: "POST", headers: { "X-XSRF-TOKEN": csrf }, body: JSON.stringify({ programId, enrolledAt }) }),
  updateLessonProgress: (enrollmentId: string, lessonId: string, input: Record<string, unknown>, csrf: string) =>
    request<JourneyLesson>(`/spiritual-journey/enrollments/${enrollmentId}/lessons/${lessonId}`, { method: "PUT", headers: { "X-XSRF-TOKEN": csrf }, body: JSON.stringify(input) }),
  saveConversionRecord: (journeyId: string, input: Record<string, unknown>, csrf: string) =>
    request<ConversionRecord>(`/spiritual-journey/records/${journeyId}/conversion`, { method: "POST", headers: { "X-XSRF-TOKEN": csrf }, body: JSON.stringify(input) }),
  ministries: (params: URLSearchParams) => request<Ministry[]>(`/ministries?${params}`),
  ministry: (id: string) => request<Ministry>(`/ministries/${id}`),
  createMinistry: (input: Record<string, unknown>, csrf: string) =>
    request<Ministry>("/ministries", {
      method: "POST", headers: { "X-XSRF-TOKEN": csrf }, body: JSON.stringify(input),
    }),
  updateMinistry: (id: string, input: Record<string, unknown>, csrf: string) =>
    request<Ministry>(`/ministries/${id}`, {
      method: "PUT", headers: { "X-XSRF-TOKEN": csrf }, body: JSON.stringify(input),
    }),
  archiveMinistry: (id: string, csrf: string) =>
    request<{ status: string }>(`/ministries/${id}/archive`, {
      method: "POST", headers: { "X-XSRF-TOKEN": csrf },
    }),
  ministryMembers: (id: string) => request<MinistryMember[]>(`/ministries/${id}/members`),
  assignMinistryMembers: (id: string, input: Record<string, unknown>, csrf: string) =>
    request<{ assigned: number }>(`/ministries/${id}/members`, {
      method: "POST", headers: { "X-XSRF-TOKEN": csrf }, body: JSON.stringify(input),
    }),
  updateMinistryMember: (id: string, assignmentId: string, input: Record<string, unknown>, csrf: string) =>
    request<{ status: string }>(`/ministries/${id}/members/${assignmentId}`, {
      method: "PATCH", headers: { "X-XSRF-TOKEN": csrf }, body: JSON.stringify(input),
    }),
  ministryLeadership: (id: string) => request<MinistryLeader[]>(`/ministries/${id}/leadership`),
  assignMinistryLeader: (id: string, input: Record<string, unknown>, csrf: string) =>
    request<MinistryLeader>(`/ministries/${id}/leadership`, {
      method: "POST", headers: { "X-XSRF-TOKEN": csrf }, body: JSON.stringify(input),
    }),
  endMinistryLeadership: (id: string, leadershipId: string, input: Record<string, unknown>, csrf: string) =>
    request<{ status: string }>(`/ministries/${id}/leadership/${leadershipId}`, {
      method: "PATCH", headers: { "X-XSRF-TOKEN": csrf }, body: JSON.stringify(input),
    }),
  ministryGroups: (id: string) => request<Array<Record<string, unknown>>>(`/ministries/${id}/groups`),
  createMinistryGroup: (id: string, input: Record<string, unknown>, csrf: string) =>
    request<Record<string, unknown>>(`/ministries/${id}/groups`, {
      method: "POST", headers: { "X-XSRF-TOKEN": csrf }, body: JSON.stringify(input),
    }),
  ministryActivities: (id: string) => request<Array<Record<string, unknown>>>(`/ministries/${id}/activities`),
  createMinistryActivity: (id: string, input: Record<string, unknown>, csrf: string) =>
    request<Record<string, unknown>>(`/ministries/${id}/activities`, {
      method: "POST", headers: { "X-XSRF-TOKEN": csrf }, body: JSON.stringify(input),
    }),
  ministryAttendance: (id: string) => request<Array<Record<string, unknown>>>(`/ministries/${id}/attendance`),
  recordMinistryAttendance: (id: string, input: Record<string, unknown>, csrf: string) =>
    request<Record<string, unknown>>(`/ministries/${id}/attendance`, {
      method: "POST", headers: { "X-XSRF-TOKEN": csrf }, body: JSON.stringify(input),
    }),
  ministryReports: (id: string) => request<Record<string, number>>(`/ministries/${id}/reports`),
  createMinistryCustomField: (id: string, input: Record<string, unknown>, csrf: string) =>
    request<MinistryCustomField>(`/ministries/${id}/custom-fields`, {
      method: "POST", headers: { "X-XSRF-TOKEN": csrf }, body: JSON.stringify(input),
    }),
  childrenSummary: () => request<Record<string, number>>("/children/summary"),
  children: (params: URLSearchParams) => request<ChildRecord[]>(`/children?${params}`),
  child: (id: string) => request<ChildRecord>(`/children/${id}`),
  createChild: (input: Record<string, unknown>, csrf: string) =>
    request<ChildRecord>("/children", { method: "POST", headers: { "X-XSRF-TOKEN": csrf }, body: JSON.stringify(input) }),
  updateChild: (id: string, input: Record<string, unknown>, csrf: string) =>
    request<ChildRecord>(`/children/${id}`, { method: "PUT", headers: { "X-XSRF-TOKEN": csrf }, body: JSON.stringify(input) }),
  archiveChild: (id: string, csrf: string) =>
    request<{ status: string }>(`/children/${id}/archive`, { method: "POST", headers: { "X-XSRF-TOKEN": csrf } }),
  childClasses: () => request<ChildClass[]>("/children/classes"),
  createChildClass: (input: Record<string, unknown>, csrf: string) =>
    request<Record<string, unknown>>("/children/classes", { method: "POST", headers: { "X-XSRF-TOKEN": csrf }, body: JSON.stringify(input) }),
  childGuardianLinks: (search = "") =>
    request<ChildGuardianLink[]>(`/children/guardians${search ? `?search=${encodeURIComponent(search)}` : ""}`),
  addChildGuardian: (id: string, input: Record<string, unknown>, csrf: string) =>
    request<Record<string, unknown>>(`/children/${id}/guardians`, { method: "POST", headers: { "X-XSRF-TOKEN": csrf }, body: JSON.stringify(input) }),
  updateChildGuardian: (id: string, guardianId: string, input: Record<string, unknown>, csrf: string) =>
    request<{ status: string }>(`/children/${id}/guardians/${guardianId}`, { method: "PATCH", headers: { "X-XSRF-TOKEN": csrf }, body: JSON.stringify(input) }),
  removeChildGuardian: (id: string, guardianId: string, csrf: string) =>
    request<{ status: string }>(`/children/${id}/guardians/${guardianId}`, { method: "DELETE", headers: { "X-XSRF-TOKEN": csrf } }),
  childCheckIn: (id: string, input: Record<string, unknown>, csrf: string) =>
    request<Record<string, unknown>>(`/children/${id}/checkin`, { method: "POST", headers: { "X-XSRF-TOKEN": csrf }, body: JSON.stringify(input) }),
  childCheckOut: (checkinId: string, input: Record<string, unknown>, csrf: string) =>
    request<{ status: string }>(`/children/checkins/${checkinId}/checkout`, { method: "POST", headers: { "X-XSRF-TOKEN": csrf }, body: JSON.stringify(input) }),
  youthSummary: () => request<Record<string, number>>("/youth/summary"),
  youth: (params: URLSearchParams) => request<YouthRecord[]>(`/youth?${params}`),
  createYouth: (input: Record<string, unknown>, csrf: string) =>
    request<YouthRecord>("/youth", { method: "POST", headers: { "X-XSRF-TOKEN": csrf }, body: JSON.stringify(input) }),
  updateYouth: (memberId: string, input: Record<string, unknown>, csrf: string) =>
    request<YouthRecord>(`/youth/${memberId}`, { method: "PUT", headers: { "X-XSRF-TOKEN": csrf }, body: JSON.stringify(input) }),
  youthGroups: () => request<Array<Record<string, unknown>>>("/youth/groups"),
};
