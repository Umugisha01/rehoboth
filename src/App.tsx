import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity, Baby, Bell, BookOpen, CalendarDays, CalendarHeart, ChevronDown,
  Church, CircleDollarSign, HeartHandshake, LayoutDashboard,
  LogOut, Menu, Plus, Search, Settings, Shield, UserRoundPlus, Users, X,
} from "lucide-react";
import {
  Cell, Pie, PieChart, ResponsiveContainer, Tooltip,
} from "recharts";
import { api, ApiError, setDemoApiEnabled, type DashboardSummary, type Member, type MemberStatus, type Page,
  type Ministry, type MinistryMember, type MinistryLeader, type ChildRecord, type ChildClass, type ChildGuardianLink } from "./api";
import { setDemoMembers, subscribeDemoMembers } from "./demoApi";
import MemberProfile from "./MemberProfile";
import AdministrationPage from "./AdministrationPage";
import VisitorsPage from "./VisitorsPage";
import PastoralCarePage from "./PastoralCarePage";
import SpiritualJourneyPage from "./SpiritualJourneyPage";
import ActivitiesPage from "./ActivitiesPage";
import PwaInstallButton, { type InstallPromptEvent } from "./PwaInstallButton";
import adeprLogo from "./assets/adepr-logo.png";

type View = "dashboard" | "members" | "visitors" | "ministries" | "care" | "journey" | "activities" | "administration" | "finance" | "settings";
interface User { email: string; displayName: string; roles: string[] }

const navigation: Array<{ id: View; label: string; icon: typeof Users }> = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "members", label: "Members", icon: Users },
  { id: "ministries", label: "Ministries", icon: Church },
  { id: "visitors", label: "Visitors", icon: UserRoundPlus },
  { id: "care", label: "Pastoral Care", icon: HeartHandshake },
  { id: "journey", label: "Spiritual Journey", icon: Activity },
  { id: "activities", label: "Activities", icon: CalendarDays },
  { id: "administration", label: "Administration", icon: Shield },
  { id: "finance", label: "Finance", icon: CircleDollarSign },
  { id: "settings", label: "Settings", icon: Settings },
];

const blankSummary: DashboardSummary = {
  totalMembers: 0, activeMembers: 0, inactiveMembers: 0, pendingMembers: 0,
  visitors: 0, children: 0, youth: 0, ministries: 0, demographics: [], recentMembers: [],
};
const initialDemoMembers: Member[] = [
  { id: "demo-1", memberNumber: "DEMO-0001", firstName: "Aline", lastName: "Uwimana", gender: "FEMALE", phone: "+250 780 000 101", district: "Gasabo", ministryNames: ["Abaririmbyi"], status: "ACTIVE", joinedAt: "2025-03-12" },
  { id: "demo-2", memberNumber: "DEMO-0002", firstName: "Samuel", lastName: "Niyonsenga", gender: "MALE", phone: "+250 780 000 102", district: "Kicukiro", ministryNames: ["Abagabo", "Umuryango"], status: "ACTIVE", joinedAt: "2025-06-08" },
  { id: "demo-3", memberNumber: "DEMO-0003", firstName: "Diane", lastName: "Mukamana", gender: "FEMALE", district: "Nyarugenge", ministryNames: ["Abagore", "Umuryango"], status: "PENDING", joinedAt: "2026-02-19" },
  { id: "demo-4", memberNumber: "DEMO-0004", firstName: "Eric", lastName: "Habimana", gender: "MALE", phone: "+250 780 000 104", district: "Gasabo", ministryNames: ["Abadiakoni"], status: "ACTIVE", joinedAt: "2026-04-04" },
  { id: "demo-5", memberNumber: "DEMO-0005", firstName: "Claudine", lastName: "Nyirahabimana", gender: "FEMALE", district: "Kicukiro", ministryNames: [], status: "INACTIVE", joinedAt: "2024-11-23" },
];
const initialDemoMinistries: Ministry[] = [
  { id: "demo-ministry-1", code: "MIN-001", name: "Abadiakoni", shortName: "Abadiakoni", description: "Deacons Ministry", category: "Service", type: "MINISTRY", icon: "Shield", establishedAt: "2026-01-01", status: "ACTIVE", meetingDay: "Saturday", meetingTime: "14:00", location: "Main Hall", contactPhone: "+250 780 000 201", contactEmail: "abadiakoni@itorerolink.local", objectives: "Serve members, coordinate church support and assist pastoral administration.", subministries: 0, leaderCount: 1, memberCount: 12, activeMemberCount: 12, membershipSettings: '{"allowMultipleMembers":true,"allowMemberMultipleMinistries":true,"requireApproval":false,"leadersManageRoster":true,"allowRoleAssignment":true,"allowSubministries":true,"allowMultipleLeaders":true}', customFields: [{ id: "demo-field-1", key: "duty_team", label: "Duty team", type: "DROPDOWN", options: '["Welcome","Facilities","Visitation"]', required: false, sortOrder: 1 }] },
  { id: "demo-ministry-2", code: "MIN-002", name: "Abaririmbyi", shortName: "Abaririmbyi", description: "Choir and Worship Ministry", category: "Worship", type: "MINISTRY", icon: "Music", establishedAt: "2026-01-01", status: "ACTIVE", meetingDay: "Friday", meetingTime: "18:30", location: "Choir Room", contactPhone: "+250 780 000 202", contactEmail: "abaririmbyi@itorerolink.local", objectives: "Lead congregational worship and develop musical ministry.", subministries: 0, leaderCount: 2, memberCount: 35, activeMemberCount: 35, membershipSettings: '{"allowMultipleMembers":true,"allowMemberMultipleMinistries":true,"requireApproval":false,"leadersManageRoster":true,"allowRoleAssignment":true,"allowSubministries":true,"allowMultipleLeaders":true}', customFields: [{ id: "demo-field-2", key: "voice_part", label: "Voice part", type: "DROPDOWN", options: '["Soprano","Alto","Tenor","Bass"]', required: false, sortOrder: 1 }] },
  { id: "demo-ministry-3", code: "MIN-003", name: "Umuryango", shortName: "Umuryango", description: "Family Ministry – Abagabo and Abagore", category: "Family", type: "PARENT", icon: "Users", establishedAt: "2026-01-01", status: "ACTIVE", meetingDay: "Sunday", meetingTime: "12:30", location: "Fellowship Hall", contactPhone: "+250 780 000 203", contactEmail: "umuryango@itorerolink.local", objectives: "Strengthen families through fellowship, teaching and coordinated family programs.", subministries: 2, leaderCount: 2, memberCount: 72, activeMemberCount: 72, membershipSettings: '{"allowMultipleMembers":true,"allowMemberMultipleMinistries":true,"requireApproval":true,"leadersManageRoster":true,"allowRoleAssignment":true,"allowSubministries":true,"allowMultipleLeaders":true}', customFields: [{ id: "demo-field-3", key: "family_program", label: "Family program", type: "TEXT", options: "[]", required: false, sortOrder: 1 }] },
  { id: "demo-ministry-4", code: "MIN-004", name: "Abana", shortName: "Abana", description: "Children's Ministry", category: "Children", type: "MINISTRY", icon: "Baby", establishedAt: "2026-01-01", status: "ACTIVE", meetingDay: "Sunday", meetingTime: "09:00", location: "Children's Classroom", contactPhone: "+250 780 000 204", contactEmail: "abana@itorerolink.local", objectives: "Provide safe, age-appropriate teaching and care for children.", subministries: 0, leaderCount: 2, memberCount: 46, activeMemberCount: 46, membershipSettings: '{"allowMultipleMembers":true,"allowMemberMultipleMinistries":true,"requireApproval":true,"leadersManageRoster":true,"allowRoleAssignment":true,"allowSubministries":true,"allowMultipleLeaders":true}', customFields: [{ id: "demo-field-4", key: "age_group", label: "Age group", type: "DROPDOWN", options: '["3-5","6-8","9-12"]', required: true, sortOrder: 1 }] },
  { id: "demo-ministry-5", code: "MIN-005", name: "Abagabo", shortName: "Abagabo", description: "Men's Ministry", category: "Family", type: "SUBMINISTRY", parentMinistryId: "demo-ministry-3", parentName: "Umuryango", icon: "UserRound", establishedAt: "2026-01-01", status: "ACTIVE", meetingDay: "Saturday", meetingTime: "16:00", location: "Men's Fellowship Hall", objectives: "Build Christian men through fellowship, teaching and service.", subministries: 0, leaderCount: 2, memberCount: 38, activeMemberCount: 38, membershipSettings: '{"allowMultipleMembers":true,"allowMemberMultipleMinistries":true,"requireApproval":false,"leadersManageRoster":true,"allowRoleAssignment":true,"allowSubministries":true,"allowMultipleLeaders":true}' },
  { id: "demo-ministry-6", code: "MIN-006", name: "Abagore", shortName: "Abagore", description: "Women's Ministry", category: "Family", type: "SUBMINISTRY", parentMinistryId: "demo-ministry-3", parentName: "Umuryango", icon: "UserRound", establishedAt: "2026-01-01", status: "ACTIVE", meetingDay: "Saturday", meetingTime: "15:00", location: "Women's Fellowship Hall", objectives: "Support women through fellowship, discipleship and family ministry.", subministries: 0, leaderCount: 2, memberCount: 34, activeMemberCount: 34, membershipSettings: '{"allowMultipleMembers":true,"allowMemberMultipleMinistries":true,"requireApproval":false,"leadersManageRoster":true,"allowRoleAssignment":true,"allowSubministries":true,"allowMultipleLeaders":true}' },
  { id: "demo-ministry-7", code: "MIN-007", name: "Abakuze", shortName: "Abakuze", description: "Abasheshe Akanguhe", category: "Senior Fellowship", type: "MINISTRY", icon: "HeartHandshake", establishedAt: "2026-01-01", status: "ACTIVE", meetingDay: "Wednesday", meetingTime: "14:00", location: "Fellowship Hall", objectives: "Provide fellowship, pastoral support and intergenerational wisdom.", subministries: 0, leaderCount: 1, memberCount: 28, activeMemberCount: 28, membershipSettings: '{"allowMultipleMembers":true,"allowMemberMultipleMinistries":true,"requireApproval":false,"leadersManageRoster":true,"allowRoleAssignment":true,"allowSubministries":true,"allowMultipleLeaders":true}' },
  { id: "demo-ministry-8", code: "MIN-008", name: "Urubyiruko", shortName: "Urubyiruko", description: "Youth Ministry", category: "Youth", type: "MINISTRY", icon: "Users", establishedAt: "2026-01-01", status: "ACTIVE", meetingDay: "Saturday", meetingTime: "14:00", location: "Youth Hall", objectives: "Build Christian youth through discipleship, fellowship, leadership and service.", subministries: 0, leaderCount: 2, memberCount: 87, activeMemberCount: 82, membershipSettings: '{"allowMultipleMembers":true,"allowMemberMultipleMinistries":true,"requireApproval":false,"leadersManageRoster":true,"allowRoleAssignment":true,"allowSubministries":true,"allowMultipleLeaders":true}', customFields: [{ id:"demo-field-8",key:"youth_group",label:"Youth group",type:"DROPDOWN",options:'["Youth Fellowship","Young Adults"]',required:false,sortOrder:1 }] },
];
const demoUser: User = { email: "preview@itorerolink.local", displayName: "Demo Preview", roles: ["DEMO PREVIEW", "ROLE_SUPER_ADMIN"] };
const errorText = (error: unknown) => error instanceof Error ? error.message : "The request failed.";
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("");
const titleCase = (value?: string) => value ? value.toLowerCase().split("_").map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(" ") : "—";

function makeDemoSummary(members: Member[]): DashboardSummary {
  const active = members.filter((member) => member.status === "ACTIVE").length;
  const inactive = members.filter((member) => member.status === "INACTIVE").length;
  const pending = members.filter((member) => member.status === "PENDING").length;
  return {
    totalMembers: 500 + members.length - initialDemoMembers.length,
    activeMembers: 438 + active - initialDemoMembers.filter((member) => member.status === "ACTIVE").length,
    inactiveMembers: 32 + inactive - initialDemoMembers.filter((member) => member.status === "INACTIVE").length,
    pendingMembers: 18 + pending - initialDemoMembers.filter((member) => member.status === "PENDING").length,
    visitors: 64,
    children: 112,
    youth: 87,
    ministries: 12,
    demographics: [
      { label: "FEMALE", value: 274 },
      { label: "MALE", value: 218 },
      { label: "OTHER", value: 3 },
      { label: "UNSPECIFIED", value: 5 },
    ],
    recentMembers: members.slice(0, 5),
  };
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [csrf, setCsrf] = useState("");
  const [checking, setChecking] = useState(true);
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [pwaInstalled, setPwaInstalled] = useState(false);
  const [demoMode, setDemoMode] = useState(false);
  const [previewMembers, setPreviewMembers] = useState(initialDemoMembers);
  const [view, setView] = useState<View>("dashboard");
  const [memberGender, setMemberGender] = useState("");
  const [mobileNav, setMobileNav] = useState(false);
  const [search, setSearch] = useState("");
  const [notifications, setNotifications] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [apiUnavailable, setApiUnavailable] = useState(false);
  const [sidebarMinistries, setSidebarMinistries] = useState<Ministry[]>([]);
  const [ministriesExpanded, setMinistriesExpanded] = useState(false);
  const [selectedMinistryId, setSelectedMinistryId] = useState<string | null>(null);

  useEffect(() => {
    if (demoMode) setDemoMembers(previewMembers);
  }, [demoMode, previewMembers]);
  useEffect(() => {
    if (!demoMode) return;
    return subscribeDemoMembers(setPreviewMembers);
  }, [demoMode]);

  useEffect(() => {
    const displayMode = window.matchMedia("(display-mode: standalone)");
    const updateInstalled = () => {
      const appleStandalone = Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
      setPwaInstalled(displayMode.matches || appleStandalone);
    };
    const onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    const onAppInstalled = () => {
      setPwaInstalled(true);
      setInstallPrompt(null);
    };

    updateInstalled();
    displayMode.addEventListener("change", updateInstalled);
    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onAppInstalled);
    return () => {
      displayMode.removeEventListener("change", updateInstalled);
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  const loadSidebarMinistries = useCallback(async () => {
    if (!user) return;
    if (demoMode) {
      setSidebarMinistries((current) => current.length ? current : initialDemoMinistries);
      return;
    }
    try {
      setSidebarMinistries(await api.ministries(new URLSearchParams()));
    } catch {
      /* Keep current list if the API is temporarily unreachable. */
    }
  }, [user, demoMode]);
  useEffect(() => { void loadSidebarMinistries(); }, [loadSidebarMinistries]);

  const checkSession = useCallback(async () => {
    try {
      const token = await api.csrf();
      setCsrf(token.token);
      setUser(await api.me());
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) setUser(null);
      else setApiUnavailable(true);
    } finally { setChecking(false); }
  }, []);
  useEffect(() => { void checkSession(); }, [checkSession]);

  const login = async (email: string, password: string) => {
    setLoginError("");
    try {
      const token = csrf || (await api.csrf()).token;
      setCsrf(token);
      setUser(await api.login(email, password, token));
      setApiUnavailable(false);
    } catch (error) { setLoginError(errorText(error)); }
  };
  const logout = async () => {
    if (demoMode) {
      setDemoApiEnabled(false);
      setDemoMode(false);
      setUser(null);
      return;
    }
    try { await api.logout(csrf); setUser(null); }
    catch (error) { setLoginError(errorText(error)); }
  };
  const startDemo = () => {
    setDemoApiEnabled(true);
    setPreviewMembers(initialDemoMembers);
    setDemoMode(true);
    setUser(demoUser);
    setApiUnavailable(false);
    setLoginError("");
  };

  const installButton = <PwaInstallButton
    installPrompt={installPrompt}
    installed={pwaInstalled}
    onPromptConsumed={() => setInstallPrompt(null)}
    onInstalled={() => setPwaInstalled(true)}
  />;

  if (checking) return <div className="loading-screen">Loading ItoreroLink…</div>;
  if (!user) return <LoginScreen onLogin={login} onDemo={startDemo} error={loginError} apiUnavailable={apiUnavailable} installButton={installButton} />;

  return <div className="app-shell">
    {mobileNav && <button className="mobile-backdrop" onClick={() => setMobileNav(false)} aria-label="Close navigation" />}
    <aside className={`sidebar ${mobileNav ? "sidebar-open" : ""}`}>
      <a className="brand" href="#" onClick={(event) => { event.preventDefault(); setView("dashboard"); }}><span className="brand-mark"><img src={adeprLogo} alt="ADEPR logo" /></span><span className="brand-text"><span className="brand-subtitle">Itorero</span><span className="brand-title">Rehoboth</span></span></a>
      <nav className="nav" aria-label="Main navigation">
        {navigation.map(({ id, label, icon: Icon }) => {
          if (!demoMode && id === "administration" && !user.roles.some((role) =>
            ["ROLE_SUPER_ADMIN", "ROLE_CHURCH_ADMIN", "ROLE_AUDITOR"].includes(role))) return null;
          if (!demoMode && id === "visitors" && !user.roles.some((role) =>
            ["ROLE_SUPER_ADMIN", "ROLE_CHURCH_ADMIN", "ROLE_PASTOR", "ROLE_VISITOR_COORDINATOR"].includes(role))) return null;
          if (!demoMode && id === "care" && !user.roles.some((role) =>
            ["ROLE_SUPER_ADMIN", "ROLE_CHURCH_ADMIN", "ROLE_PASTOR", "ROLE_PASTORAL_CARE_LEAD"].includes(role))) return null;
          if (!demoMode && id === "journey" && !user.roles.some((role) =>
            ["ROLE_SUPER_ADMIN", "ROLE_CHURCH_ADMIN", "ROLE_PASTOR", "ROLE_DISCIPLESHIP_COORDINATOR"].includes(role))) return null;
          if (id === "activities" && !demoMode && !user.roles.some((role) =>
            ["ROLE_SUPER_ADMIN", "ROLE_CHURCH_ADMIN", "ROLE_PASTOR", "ROLE_ACTIVITY_COORDINATOR"].includes(role))) return null;
          if (id !== "ministries") {
            return <button className={`nav-item ${view === id ? "active" : ""}`} key={id} onClick={() => { setView(id); setMobileNav(false); }}><Icon size={17} /><span>{label}</span>{id === "members" && <span className="nav-count">Directory</span>}</button>;
          }
          const isMinistriesActive = view === "ministries";
          return (
            <div className="nav-group" key={id}>
              <button
                className={`nav-item ${isMinistriesActive ? "active" : ""}`}
                aria-expanded={ministriesExpanded}
                onClick={() => {
                  if (view !== "ministries" || selectedMinistryId) {
                    setView("ministries");
                    setSelectedMinistryId(null);
                    setMinistriesExpanded(true);
                  } else {
                    setMinistriesExpanded((open) => !open);
                  }
                }}
              >
                <Icon size={17} />
                <span>{label}</span>
                <ChevronDown size={15} className={`nav-chevron ${ministriesExpanded ? "open" : ""}`} />
              </button>
              {ministriesExpanded && (
                <div className="nav-submenu" role="group" aria-label="Ministries">
                  {sidebarMinistries.map((ministry) => (
                    <button
                      key={ministry.id}
                      className={`nav-subitem ${isMinistriesActive && selectedMinistryId === ministry.id ? "active" : ""}`}
                      onClick={() => {
                        setView("ministries");
                        setSelectedMinistryId(ministry.id);
                        setMobileNav(false);
                      }}
                    >
                      {ministry.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </nav>
      <div className="sidebar-footer"><div className="profile"><div className="avatar">{initials(user.displayName || user.email)}</div><div className="profile-copy"><strong>{user.displayName || user.email}</strong><span>{user.roles[0]?.replace("ROLE_", "").replaceAll("_", " ") ?? "Staff"}</span></div><button className="icon-button profile-logout" onClick={() => void logout()} aria-label="Sign out" title="Sign out"><LogOut size={16} /></button></div></div>
    </aside>
    <main className="main">
      <header className="topbar">
        <button className="menu-button" onClick={() => setMobileNav(true)} aria-label="Open navigation"><Menu size={20} /></button>
        <label className="topbar-search"><Search size={17} /><input value={search} onChange={(event) => setSearch(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && search.trim() && view !== "ministries") setView("members"); }} placeholder="Search members, ministries, groups, activities…" aria-label="Global search" /><kbd>⌘ K</kbd></label>
        <div className="topbar-actions">{installButton}<div className="notification-wrap"><button className="icon-button notification" onClick={() => setNotifications(!notifications)} aria-label="Notifications"><Bell size={18} /></button>{notifications && <div className="notification-popover"><strong>Notifications</strong><p>No new notifications.</p><small>Reminders will appear here when the notification API is enabled.</small></div>}</div><button className="add-button" onClick={() => setView("members")}><Plus size={17} /> Add Member</button><button className="user-menu" onClick={() => void logout()} title="Sign out"><span>{initials(user.displayName || user.email)}</span><ChevronDown size={14} /></button></div>
      </header>
      {demoMode && <div className="demo-banner" role="status"><strong>DEMO PREVIEW</strong> Fictional sample data only. Changes remain in browser memory until you leave the preview; no backend or database requests are made.</div>}
      {apiUnavailable && <div className="api-banner" role="alert">ItoreroLink API is unavailable. Start the Spring Boot service and configure PostgreSQL.</div>}
      {demoMode ? <DemoPreviewWorkspace
      view={view}
      csrf={csrf}
      onCsrfChange={setCsrf}
      userRoles={user.roles}
      previewMembers={previewMembers}
      onPreviewMembersChange={setPreviewMembers}
      search={search}
      onSearch={setSearch}
      selectedGender={memberGender}
      onGenderChange={setMemberGender}
      selectedMinistryId={selectedMinistryId}
      onSelectMinistryId={setSelectedMinistryId}
      sidebarMinistries={sidebarMinistries}
      onMinistriesChanged={loadSidebarMinistries}
      onDemoMinistriesChange={setSidebarMinistries}
      onNavigate={setView}
      onGenderSelect={(gender) => { setMemberGender(gender); setView("members"); }}
      /> : view === "dashboard" ? <Dashboard demoMode={false} demoMembers={previewMembers} onNavigate={setView} onGenderSelect={(gender) => { setMemberGender(gender); setView("members"); }} /> :
      view === "members" ? <MembersPage demoMode={false} previewMembers={previewMembers} onPreviewMembersChange={setPreviewMembers} csrf={csrf} onCsrfChange={setCsrf} search={search} onSearch={setSearch} selectedGender={memberGender} onGenderChange={setMemberGender} /> :
      view === "ministries" ? <MinistriesPage demoMode={false} csrf={csrf} onCsrfChange={setCsrf} selectedMinistryId={selectedMinistryId} onSelectMinistryId={setSelectedMinistryId} sidebarMinistries={sidebarMinistries} onMinistriesChanged={loadSidebarMinistries} onDemoMinistriesChange={setSidebarMinistries} globalSearch={search} /> :
      view === "visitors" ? <VisitorsPage csrf={csrf} demoMode={false} /> :
      view === "care" ? <PastoralCarePage csrf={csrf} demoMode={false} /> :
      view === "journey" ? <SpiritualJourneyPage csrf={csrf} demoMode={false} /> :
      view === "activities" ? <ActivitiesPage csrf={csrf} demoMode={false} /> :
      view === "administration" ? <AdministrationPage csrf={csrf} onCsrfChange={setCsrf} userRoles={user.roles} demoMode={false} /> :
      <ModulePage view={view} demoMode={false} />}
    </main>
  </div>;
}

function DemoPreviewWorkspace({
  view, csrf, onCsrfChange, userRoles, previewMembers, onPreviewMembersChange,
  search, onSearch, selectedGender, onGenderChange, selectedMinistryId,
  onSelectMinistryId, sidebarMinistries, onMinistriesChanged, onDemoMinistriesChange,
  onNavigate, onGenderSelect,
}: {
  view: View;
  csrf: string;
  onCsrfChange: (value: string) => void;
  userRoles: string[];
  previewMembers: Member[];
  onPreviewMembersChange: (members: Member[]) => void;
  search: string;
  onSearch: (value: string) => void;
  selectedGender: string;
  onGenderChange: (value: string) => void;
  selectedMinistryId: string | null;
  onSelectMinistryId: (id: string | null) => void;
  sidebarMinistries: Ministry[];
  onMinistriesChanged: () => Promise<void>;
  onDemoMinistriesChange: (ministries: Ministry[]) => void;
  onNavigate: (view: View) => void;
  onGenderSelect: (gender: string) => void;
}) {
  return <>
    <div hidden={view !== "dashboard"}><Dashboard demoMode demoMembers={previewMembers} onNavigate={onNavigate} onGenderSelect={onGenderSelect} /></div>
    <div hidden={view !== "members"}><MembersPage demoMode previewMembers={previewMembers} onPreviewMembersChange={onPreviewMembersChange} csrf={csrf} onCsrfChange={onCsrfChange} search={search} onSearch={onSearch} selectedGender={selectedGender} onGenderChange={onGenderChange} /></div>
    <div hidden={view !== "ministries"}><MinistriesPage demoMode csrf={csrf} onCsrfChange={onCsrfChange} selectedMinistryId={selectedMinistryId} onSelectMinistryId={onSelectMinistryId} sidebarMinistries={sidebarMinistries} onMinistriesChanged={onMinistriesChanged} onDemoMinistriesChange={onDemoMinistriesChange} globalSearch={search} /></div>
    <div hidden={view !== "visitors"}><VisitorsPage csrf={csrf} demoMode /></div>
    <div hidden={view !== "care"}><PastoralCarePage csrf={csrf} demoMode /></div>
    <div hidden={view !== "journey"}><SpiritualJourneyPage csrf={csrf} demoMode /></div>
    <div hidden={view !== "activities"}><ActivitiesPage csrf={csrf} demoMode /></div>
    <div hidden={view !== "administration"}><AdministrationPage csrf={csrf} onCsrfChange={onCsrfChange} userRoles={userRoles} demoMode /></div>
    <div hidden={view !== "finance"}><ModulePage view="finance" demoMode /></div>
    <div hidden={view !== "settings"}><ModulePage view="settings" demoMode /></div>
  </>;
}

function LoginScreen({ onLogin, onDemo, error, apiUnavailable, installButton }: { onLogin: (email: string, password: string) => Promise<void>; onDemo: () => void; error: string; apiUnavailable: boolean; installButton: React.ReactNode }) {
  return <main className="login-shell"><div className="login-install">{installButton}</div><form className="login-card" onSubmit={(event) => { event.preventDefault(); const data = new FormData(event.currentTarget); void onLogin(String(data.get("email")), String(data.get("password"))); }}>
    <div className="login-brand"><span className="brand-mark"><img src={adeprLogo} alt="ADEPR logo" /></span><span className="brand-text"><span className="brand-subtitle">Itorero</span><span className="brand-title">Rehoboth</span></span></div><p className="eyebrow">CHURCH MANAGEMENT</p><h1>Welcome back</h1><p className="login-description">Sign in with your church account to continue.</p>
    {apiUnavailable && <div className="error-banner">Cannot reach the API. Start the backend and configure PostgreSQL.</div>}{error && <div className="error-banner" role="alert">{error}</div>}
    <label>Email address<input name="email" type="email" autoComplete="username" required /></label><label>Password<input name="password" type="password" autoComplete="current-password" required /></label><button className="add-button login-submit">Sign in</button><small>Accounts are provisioned by a system administrator.</small>
    <button type="button" className="preview-button" onClick={onDemo}>Open demo preview — no login required</button>
  </form></main>;
}

function Dashboard({ demoMode, demoMembers, onNavigate, onGenderSelect }: { demoMode: boolean; demoMembers: Member[]; onNavigate: (view: View) => void; onGenderSelect: (gender: string) => void }) {
  const [data, setData] = useState(blankSummary);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (demoMode) {
      setData(makeDemoSummary(demoMembers));
      setError("");
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    api.dashboard().then((summary) => { if (active) { setData(summary); setError(""); } })
      .catch((cause: unknown) => { if (active) setError(errorText(cause)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [demoMode, demoMembers, version]);
  const cards = [
    ["Total Members", data.totalMembers, Users, "blue", "members"],
    ["Active Members", data.activeMembers, UserRoundPlus, "green", "members"],
    ["Visitors", data.visitors, CalendarHeart, "orange", "visitors"],
    ["Ministries", data.ministries, Church, "purple", "ministries"],
    ["Inactive Members", data.inactiveMembers, Users, "rose", "members"],
    ["Pending Members", data.pendingMembers, UserRoundPlus, "gold", "members"],
    ["Abana Ministry", data.children, Baby, "blue", "ministries"],
    ["Urubyiruko", data.youth, BookOpen, "green", "ministries"],
  ] as const;
  return <div className="content">
    <div className="page-header"><div><h1>Church Dashboard</h1><p>Your church overview, based on the latest records.</p></div><div className="header-controls"><button className="secondary-button" onClick={() => setVersion((value) => value + 1)}><Activity size={15} /> Refresh</button></div></div>
    {error && <div className="error-banner" role="alert">Dashboard data could not be loaded: {error}</div>}
    <section className="metric-grid">{cards.map(([label, count, Icon, tone, target]) => <button className="metric-card" key={label} onClick={() => onNavigate(target)}><div className="metric-head"><span>{label}</span><span className={`metric-icon ${tone}`}><Icon size={17} /></span></div><div className="metric-value">{loading ? "—" : count.toLocaleString()}</div><div className="metric-foot">Current registered records <span>→</span></div></button>)}</section>
    <section className="dashboard-grid">
      <article className="card"><div className="card-header"><div><h2>Member Demographics</h2><p>Distribution by gender · click to filter</p></div><button className="card-action" onClick={() => onNavigate("members")}>Members →</button></div>
        {data.demographics.length ? <><div className="demographic-chart"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={data.demographics} dataKey="value" nameKey="label" innerRadius={53} outerRadius={78} paddingAngle={2} onClick={(entry) => onGenderSelect(String(entry.label))} style={{ cursor: "pointer" }}>{data.demographics.map((item, index) => <Cell key={item.label} fill={["#557aa7", "#ddaf73", "#8b83b4", "#aeb8c5"][index % 4]} />)}</Pie><Tooltip formatter={(value, _name, item) => [value, titleCase(String(item.payload.label))]} /></PieChart></ResponsiveContainer></div><div className="demographic-legend">{data.demographics.map((item, index) => <button key={item.label} onClick={() => onGenderSelect(item.label)}><span className="legend-dot" style={{ background: ["#557aa7", "#ddaf73", "#8b83b4", "#aeb8c5"][index % 4] }} />{titleCase(item.label)}<strong>{item.value}</strong></button>)}</div></> : <EmptyState title={loading ? "Loading demographics…" : "No member demographics yet"} detail="Demographic data will appear when members are registered." />}
      </article>
    </section>
    <section className="lower-grid"><article className="card table-card"><div className="card-header"><div><h2>Recently Registered</h2><p>Latest member records</p></div><button className="card-action" onClick={() => onNavigate("members")}>View directory →</button></div><MemberTable members={data.recentMembers} loading={loading} /></article><article className="card"><div className="card-header"><div><h2>Pastoral Care</h2><p>Upcoming visits and open cases</p></div><button className="card-action" onClick={() => onNavigate("care")}>Open care →</button></div><EmptyState title="No upcoming care tasks" detail="Authorized pastoral staff can schedule visits and follow-ups." /></article></section>
  </div>;
}

function MembersPage({ demoMode, previewMembers, onPreviewMembersChange, csrf, onCsrfChange, search, onSearch, selectedGender, onGenderChange }: { demoMode: boolean; previewMembers: Member[]; onPreviewMembersChange: (members: Member[]) => void; csrf: string; onCsrfChange: (value: string) => void; search: string; onSearch: (value: string) => void; selectedGender: string; onGenderChange: (value: string) => void }) {
  const [page, setPage] = useState<Page<Member>>({ content: [], totalElements: 0, totalPages: 0, number: 0, size: 20 });
  const [status, setStatus] = useState("");
  const [current, setCurrent] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const query = useMemo(() => { const params = new URLSearchParams({ page: String(current), size: "20" }); if (search.trim()) params.set("search", search.trim()); if (status) params.set("status", status); if (selectedGender) params.set("gender", selectedGender); return params; }, [current, search, status, selectedGender]);
  const load = useCallback(async () => {
    setLoading(true);
    try {
      if (demoMode) {
        const term = search.trim().toLocaleLowerCase();
        const filtered = previewMembers.filter((member) =>
          (!status || member.status === status) &&
          (!selectedGender || member.gender === selectedGender) &&
          (!term || [member.firstName, member.middleName, member.lastName, member.memberNumber, member.phone, member.email]
            .some((value) => value?.toLocaleLowerCase().includes(term))),
        );
        const start = current * 20;
        setPage({ content: filtered.slice(start, start + 20), totalElements: filtered.length, totalPages: Math.ceil(filtered.length / 20), number: current, size: 20 });
        setError("");
        return;
      }
      setPage(await api.members(query));
      setError("");
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setLoading(false);
    }
  }, [current, demoMode, previewMembers, query, search, selectedGender, status]);
  useEffect(() => { void load(); }, [load]);
  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setSaving(true); setError("");
    try {
      const formData = new FormData(event.currentTarget);
      const submitted = Object.fromEntries(formData.entries());
      const ministryNames = formData.getAll("ministries").map(String).filter(Boolean);
      const memberInput = Object.fromEntries(
        Object.entries(submitted).map(([key, value]) => [key, value === "" ? null : value]),
      );
      Object.assign(memberInput, { ministryNames });
      if (demoMode) {
        const firstName = String(submitted.firstName);
        const lastName = String(submitted.lastName);
        const created: Member = {
          id: crypto.randomUUID(),
          memberNumber: `DEMO-${String(previewMembers.length + 1).padStart(4, "0")}`,
          firstName,
          middleName: submitted.middleName ? String(submitted.middleName) : undefined,
          lastName,
          gender: String(submitted.gender) as Member["gender"],
          phone: submitted.phone ? String(submitted.phone) : undefined,
          email: submitted.email ? String(submitted.email) : undefined,
          district: submitted.district ? String(submitted.district) : undefined,
          ministryNames,
          status: String(submitted.status) as MemberStatus,
          joinedAt: submitted.joinedAt ? String(submitted.joinedAt) : undefined,
        };
        onPreviewMembersChange([created, ...previewMembers]);
        setAdding(false);
        setNotice("Demo member added in memory only.");
        window.setTimeout(() => setNotice(""), 3000);
        return;
      }
      const token = csrf || (await api.csrf()).token;
      onCsrfChange(token);
      await api.createMember(memberInput, token);
      setAdding(false); setNotice("Member registered."); window.setTimeout(() => setNotice(""), 3000); await load();
    } catch (cause) { setError(errorText(cause)); } finally { setSaving(false); }
  };
  const exportCsv = () => {
    const rows = [["Member ID", "First name", "Middle name", "Last name", "Gender", "Phone", "Email", "Status"], ...page.content.map((m) => [m.memberNumber, m.firstName, m.middleName ?? "", m.lastName, m.gender ?? "", m.phone ?? "", m.email ?? "", m.status])];
    const csv = rows.map((row) => row.map((field) => `"${String(field).replaceAll('"', '""')}"`).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" })); const link = document.createElement("a"); link.href = url; link.download = "itorerolink-members.csv"; link.click(); URL.revokeObjectURL(url);
  };
  if (selectedMemberId) {
    const selectedMember = [...previewMembers, ...page.content].find((member) => member.id === selectedMemberId);
    return <MemberProfile
      memberId={selectedMemberId}
      demoMode={demoMode}
      demoMember={demoMode ? selectedMember : undefined}
      onBack={() => setSelectedMemberId(null)}
    />;
  }
  return <div className="content">
    <div className="page-header"><div><span className="eyebrow">Membership</span><h1>Members</h1><p>Search and manage the central church member directory.</p></div><button className="add-button" onClick={() => setAdding(true)}><Plus size={17} /> Add Member</button></div>
    <section className="mini-metrics"><div><span>Directory results</span><strong>{loading ? "…" : page.totalElements.toLocaleString()}</strong></div><div><span>Page</span><strong>{loading ? "…" : `${page.number + 1} / ${Math.max(page.totalPages, 1)}`}</strong></div><div><span>Page size</span><strong>{page.size}</strong></div></section>
    {error && <div className="error-banner" role="alert">{error}</div>}{notice && <div className="success-banner" role="status">{notice}</div>}
    <article className="card table-card directory-card"><div className="directory-toolbar"><label className="directory-search"><Search size={16} /><input value={search} onChange={(event) => { onSearch(event.target.value); setCurrent(0); }} placeholder="Search name, ID, phone or email" /></label><select value={status} onChange={(event) => { setStatus(event.target.value); setCurrent(0); }} aria-label="Filter by membership status"><option value="">All statuses</option><option value="ACTIVE">Active</option><option value="PENDING">Pending</option><option value="INACTIVE">Inactive</option><option value="TRANSFERRED">Transferred</option><option value="DECEASED">Deceased</option><option value="SUSPENDED">Suspended</option></select><select value={selectedGender} onChange={(event) => { onGenderChange(event.target.value); setCurrent(0); }} aria-label="Filter by gender"><option value="">All genders</option><option value="FEMALE">Female</option><option value="MALE">Male</option><option value="OTHER">Other</option><option value="UNSPECIFIED">Unspecified</option></select><button className="secondary-button" onClick={exportCsv} disabled={!page.content.length}>Export CSV</button></div>
      <MemberTable members={page.content} loading={loading} onMemberClick={(member) => setSelectedMemberId(member.id)} /><div className="pagination"><span>{page.totalElements ? `${page.number * page.size + 1}–${Math.min((page.number + 1) * page.size, page.totalElements)} of ${page.totalElements}` : "No members found"}</span><div><button className="secondary-button" disabled={current === 0} onClick={() => setCurrent((value) => value - 1)}>Previous</button><button className="secondary-button" disabled={current + 1 >= page.totalPages} onClick={() => setCurrent((value) => value + 1)}>Next</button></div></div>
    </article>
    {adding && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setAdding(false); }}><form className="member-modal" onSubmit={(event) => void submit(event)}><div className="modal-header"><div><span className="eyebrow">New record</span><h2>Register a member</h2></div><button type="button" className="icon-button" onClick={() => setAdding(false)} aria-label="Close"><X size={19} /></button></div><div className="form-grid">
      <label>First name<input name="firstName" required maxLength={80} /></label><label>Middle name<input name="middleName" maxLength={80} /></label><label>Last name<input name="lastName" required maxLength={80} /></label><label>Gender<select name="gender"><option value="UNSPECIFIED">Prefer not to say</option><option value="FEMALE">Female</option><option value="MALE">Male</option><option value="OTHER">Other</option></select></label><label>Date of birth<input name="birthDate" type="date" /></label><label>Phone<input name="phone" type="tel" maxLength={30} /></label><label>Email<input name="email" type="email" maxLength={254} /></label><label>District<input name="district" maxLength={100} /></label><label>Date joined<input name="joinedAt" type="date" /></label><label>Status<select name="status"><option value="ACTIVE">Active</option><option value="PENDING">Pending</option><option value="INACTIVE">Inactive</option></select></label><label className="form-span">Ministries<select name="ministries" multiple size={4} aria-label="Ministries">{initialDemoMinistries.map((ministry) => <option key={ministry.id} value={ministry.name}>{ministry.name}</option>)}</select><small>Hold Ctrl to select multiple ministries.</small></label>
    </div>{error && <div className="error-banner" role="alert">{error}</div>}<div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setAdding(false)}>Cancel</button><button className="add-button" disabled={saving}>{saving ? "Saving…" : "Save member"}</button></div></form></div>}
  </div>;
}

function addMemberLabel(ministry: Ministry) {
  const key = ministry.name.trim().toLowerCase();
  if (key === "abana" || ministry.category?.toLowerCase() === "children") return "Add Child";
  if (key === "urubyiruko" || ministry.category?.toLowerCase() === "youth") return "Add Youth";
  if (key === "abadiakoni") return "Add Deacon";
  if (key === "abaririmbyi") return "Add Choir Member";
  if (key === "umuryango") return "Add Family Member";
  if (key === "abagabo") return "Add Abagabo Member";
  if (key === "abagore") return "Add Abagore Member";
  if (key === "abakuze") return "Add Senior Member";
  return `Add ${ministry.shortName || ministry.name} Member`;
}

const isChildrenMinistry = (ministry: Ministry | null) =>
  Boolean(ministry && (ministry.name.trim().toLowerCase() === "abana" || ministry.category?.toLowerCase() === "children"));

const isYouthMinistry = (ministry: Ministry | null) =>
  Boolean(ministry && (ministry.name.trim().toLowerCase() === "urubyiruko" || ministry.category?.toLowerCase() === "youth"));

function MinistriesPage({
  demoMode, csrf, onCsrfChange, selectedMinistryId, onSelectMinistryId, sidebarMinistries, onMinistriesChanged, onDemoMinistriesChange, globalSearch,
}: {
  demoMode: boolean;
  csrf: string;
  onCsrfChange: (value: string) => void;
  selectedMinistryId: string | null;
  onSelectMinistryId: (id: string | null) => void;
  sidebarMinistries: Ministry[];
  onMinistriesChanged: () => Promise<void>;
  onDemoMinistriesChange: (ministries: Ministry[]) => void;
  globalSearch: string;
}) {
  const [ministries, setMinistries] = useState<Ministry[]>([]);
  const [selected, setSelected] = useState<Ministry | null>(null);
  const [tab, setTab] = useState("Overview");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [type, setType] = useState("");
  const [detailSearch, setDetailSearch] = useState("");
  const [memberStatusFilter, setMemberStatusFilter] = useState("");
  const [memberRoleFilter, setMemberRoleFilter] = useState("");
  const [childClassFilter, setChildClassFilter] = useState("");
  const [guardianSearch, setGuardianSearch] = useState("");
  const [guardianPickupFilter, setGuardianPickupFilter] = useState("");
  const [leaderStatusFilter, setLeaderStatusFilter] = useState("");
  const [activityStatusFilter, setActivityStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [memberOpen, setMemberOpen] = useState(false);
  const [leaderOpen, setLeaderOpen] = useState(false);
  const [groupOpen, setGroupOpen] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const [attendanceOpen, setAttendanceOpen] = useState(false);
  const [fieldOpen, setFieldOpen] = useState(false);
  const [childOpen, setChildOpen] = useState(false);
  const [guardianOpen, setGuardianOpen] = useState(false);
  const [guardianChildId, setGuardianChildId] = useState("");
  const [members, setMembers] = useState<MinistryMember[]>([]);
  const [leaders, setLeaders] = useState<MinistryLeader[]>([]);
  const [groups, setGroups] = useState<Array<Record<string, unknown>>>([]);
  const [activities, setActivities] = useState<Array<Record<string, unknown>>>([]);
  const [attendance, setAttendance] = useState<Array<Record<string, unknown>>>([]);
  const [reports, setReports] = useState<Record<string, number>>({});
  const [childRows, setChildRows] = useState<ChildRecord[]>([]);
  const [childClasses, setChildClasses] = useState<ChildClass[]>([]);
  const [guardianLinks, setGuardianLinks] = useState<ChildGuardianLink[]>([]);
  const [memberDirectory, setMemberDirectory] = useState<Page<Member>>({ content: [], totalElements: 0, totalPages: 0, number: 0, size: 100 });
  const [memberSearch, setMemberSearch] = useState("");
  const [memberSelection, setMemberSelection] = useState<string[]>([]);

  const loadDirectory = useCallback(async () => {
    setLoading(true); setError("");
    const effectiveSearch = (search || globalSearch).trim();
    if (demoMode) {
      const term = effectiveSearch.toLocaleLowerCase();
      setMinistries(initialDemoMinistries.filter((item) =>
        (!term || `${item.name} ${item.description || ""} ${item.category || ""}`.toLocaleLowerCase().includes(term)) &&
        (!status || item.status === status) &&
        (!type || item.type === type)
      ));
      setLoading(false);
      return;
    }
    try {
      const params = new URLSearchParams();
      if (effectiveSearch) params.set("search", effectiveSearch);
      if (status) params.set("status", status);
      if (type) params.set("type", type);
      setMinistries(await api.ministries(params));
    } catch (cause) { setError(errorText(cause)); }
    finally { setLoading(false); }
  }, [demoMode, search, globalSearch, status, type]);

  useEffect(() => { void loadDirectory(); }, [loadDirectory]);

  const loadDetail = useCallback(async (ministry: Ministry) => {
    setError(""); setSelected(ministry);
    if (demoMode) {
      const sampleMembers: MinistryMember[] = initialDemoMembers.slice(0, Math.min(initialDemoMembers.length, Math.max(3, ministry.memberCount > 40 ? 5 : 3))).map((member, index) => ({
        assignmentId: `demo-assignment-${ministry.id}-${member.id}`,
        memberId: member.id,
        memberNumber: member.memberNumber,
        name: `${member.firstName} ${member.lastName}`,
        gender: member.gender,
        phone: member.phone,
        email: member.email,
        role: index === 0 ? "Coordinator" : index === 1 ? "Treasurer" : "Member",
        status: "ACTIVE",
        joinedAt: member.joinedAt,
        inherited: ministry.type === "PARENT" && index === 2,
      }));
      setMembers(sampleMembers);
      setLeaders([
        { id: `demo-leader-${ministry.id}-1`, memberId: "demo-1", memberNumber: "DEMO-0001", name: "Aline Uwimana", position: "Main Leader", responsibilities: "Overall ministry coordination", startsOn: "2026-01-15", status: "ACTIVE" as const },
        { id: `demo-leader-${ministry.id}-2`, memberId: "demo-2", memberNumber: "DEMO-0002", name: "Samuel Niyonsenga", position: ministry.type === "PARENT" ? "Assistant Leader" : "Secretary", responsibilities: "Record keeping and follow-up", startsOn: "2026-02-01", status: "ACTIVE" as const },
      ].slice(0, Math.max(1, ministry.leaderCount)));
      setGroups(ministry.type === "PARENT"
        ? [{ id: "demo-group-1", name: "Abagabo Fellowship", description: "Men's fellowship group", memberCount: 38, location: "Men's Fellowship Hall", status: "ACTIVE" }, { id: "demo-group-2", name: "Abagore Fellowship", description: "Women's fellowship group", memberCount: 34, location: "Women's Fellowship Hall", status: "ACTIVE" }]
        : ministry.id === "demo-ministry-2"
          ? [{ id: "demo-group-3", name: "Choir Section", description: "Sunday worship and rehearsal group", memberCount: 35, location: "Choir Room", status: "ACTIVE" }]
          : ministry.id === "demo-ministry-4"
            ? [{ id: "demo-group-4", name: "Sunday School", description: "Age-appropriate children's classes", memberCount: 46, location: "Children's Classroom", status: "ACTIVE" }]
            : [{ id: "demo-group-5", name: "General Fellowship", description: "Shared ministry program", memberCount: ministry.memberCount, location: ministry.location || "Main Hall", status: "ACTIVE" }]);
      setActivities([
        { id: "demo-activity-1", name: ministry.type === "PARENT" ? "Family Fellowship Gathering" : `${ministry.name} Monthly Meeting`, activityType: "Meeting", startsAt: "2026-12-05T14:00:00", location: ministry.location || "Main Hall", status: "CONFIRMED", attendanceCount: ministry.memberCount > 40 ? 42 : 18 },
        { id: "demo-activity-2", name: "Leadership Planning Session", activityType: "Planning", startsAt: "2026-12-12T09:30:00", location: "Conference Room", status: "PLANNED", attendanceCount: 0 },
      ]);
      setAttendance([
        { id: "demo-attendance-1", title: "Monthly gathering", sessionAt: "2026-11-22T14:00:00", location: ministry.location || "Main Hall", status: "CLOSED", present: 38, absent: 4, excused: 2, late: 1 },
        { id: "demo-attendance-2", title: "Weekly meeting", sessionAt: "2026-11-29T14:00:00", location: ministry.location || "Main Hall", status: "CLOSED", present: 34, absent: 6, excused: 3, late: 2 },
      ]);
      setReports({
        totalMembers: ministry.memberCount,
        activeMembers: ministry.activeMemberCount,
        inactiveMembers: Math.max(0, ministry.memberCount - ministry.activeMemberCount),
        leaders: ministry.leaderCount,
        activities: 2,
        attendanceSessions: 2,
        subministries: typeof ministry.subministries === "number" ? ministry.subministries : ministry.subministries.length,
      });
      setSelected({ ...ministry, subministries: ministry.type === "PARENT" ? [
        { id: "demo-ministry-5", code: "MIN-005", name: "Abagabo", description: "Men's Ministry", status: "ACTIVE" },
        { id: "demo-ministry-6", code: "MIN-006", name: "Abagore", description: "Women's Ministry", status: "ACTIVE" },
      ] : 0 });
      if (isChildrenMinistry(ministry)) {
        const sampleChildren: ChildRecord[] = [
          { id: "child-1", childNumber: "CH-2026-0001", firstName: "Uwase", middleName: "Marie", lastName: "Ineza", birthDate: "2018-03-14", gender: "FEMALE", classId: "class-1", className: "Nursery", status: "ACTIVE", registeredAt: "2026-01-10", consentPhoto: true, consentData: true, guardians: [{ id: "g-1", fullName: "Alice Uwase", phone: "+250 788 100 101", relationship: "Mother", primaryContact: true, authorizedPickup: true }] },
          { id: "child-2", childNumber: "CH-2026-0002", firstName: "Ishimwe", lastName: "Kelvin", birthDate: "2015-08-22", gender: "MALE", classId: "class-2", className: "Early Primary", status: "ACTIVE", registeredAt: "2026-01-12", consentPhoto: true, consentData: true, guardians: [{ id: "g-2", fullName: "Eric Ishimwe", phone: "+250 788 100 102", relationship: "Father", primaryContact: true, authorizedPickup: true }] },
        ];
        setChildRows(sampleChildren);
        setChildClasses([
          { id: "class-1", name: "Nursery", minAge: 3, maxAge: 5, meetingSchedule: "Sunday 09:00", location: "Nursery Room", capacity: 30, status: "ACTIVE", childCount: 1 },
          { id: "class-2", name: "Early Primary", minAge: 6, maxAge: 8, meetingSchedule: "Sunday 09:00", location: "Room 1", capacity: 35, status: "ACTIVE", childCount: 1 },
          { id: "class-3", name: "Upper Primary", minAge: 9, maxAge: 12, meetingSchedule: "Sunday 09:00", location: "Room 2", capacity: 40, status: "ACTIVE", childCount: 0 },
        ]);
        setGuardianLinks([
          { childId: "child-1", childNumber: "CH-2026-0001", childName: "Uwase Ineza", guardianId: "g-1", fullName: "Alice Uwase", phone: "+250 788 100 101", relationship: "Mother", primaryContact: true, authorizedPickup: true },
          { childId: "child-2", childNumber: "CH-2026-0002", childName: "Ishimwe Kelvin", guardianId: "g-2", fullName: "Eric Ishimwe", phone: "+250 788 100 102", relationship: "Father", primaryContact: true, authorizedPickup: true },
        ]);
      } else {
        setChildRows([]); setChildClasses([]); setGuardianLinks([]);
      }
      return;
    }
    try {
      const detail = await api.ministry(ministry.id);
      setSelected(detail);
      const [roster, leadership, groupRows, activityRows, attendanceRows, reportRows] = await Promise.all([
        api.ministryMembers(ministry.id),
        api.ministryLeadership(ministry.id),
        api.ministryGroups(ministry.id),
        api.ministryActivities(ministry.id),
        api.ministryAttendance(ministry.id),
        api.ministryReports(ministry.id),
      ]);
      setMembers(roster); setLeaders(leadership); setGroups(groupRows); setActivities(activityRows);
      setAttendance(attendanceRows); setReports(reportRows);
      if (isChildrenMinistry(detail)) {
        const [childrenData, classesData, linksData] = await Promise.all([
          api.children(new URLSearchParams()),
          api.childClasses(),
          api.childGuardianLinks(),
        ]);
        setChildRows(childrenData);
        setChildClasses(classesData);
        setGuardianLinks(linksData);
      } else {
        setChildRows([]); setChildClasses([]); setGuardianLinks([]);
      }
    } catch (cause) { setError(errorText(cause)); }
  }, [demoMode]);

  const resetTabFilters = () => {
    setDetailSearch(""); setMemberStatusFilter(""); setMemberRoleFilter(""); setChildClassFilter("");
    setGuardianSearch(""); setGuardianPickupFilter(""); setLeaderStatusFilter(""); setActivityStatusFilter("");
  };
  const openDetail = (ministry: Ministry) => { setTab("Overview"); resetTabFilters(); onSelectMinistryId(ministry.id); void loadDetail(ministry); };
  const refreshDetail = () => { if (selected) void loadDetail(selected); };

  useEffect(() => {
    if (!selectedMinistryId) {
      setSelected(null);
      return;
    }
    if (selected?.id === selectedMinistryId) return;
    const match = ministries.find((item) => item.id === selectedMinistryId)
      || sidebarMinistries.find((item) => item.id === selectedMinistryId);
    if (match) {
      setTab("Overview");
      resetTabFilters();
      void loadDetail(match);
    }
  }, [selectedMinistryId, ministries, sidebarMinistries, selected?.id, loadDetail]);

  const csrfForWrite = async () => {
    if (csrf) return csrf;
    const token = (await api.csrf()).token;
    onCsrfChange(token);
    return token;
  };

  const showNotice = (message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 3500);
  };

  const createOrUpdate = async (event: React.FormEvent<HTMLFormElement>, editing: boolean) => {
    event.preventDefault(); setError("");
    const form = Object.fromEntries(new FormData(event.currentTarget).entries());
    const input = {
      code: String(form.code), name: String(form.name), shortName: form.shortName ? String(form.shortName) : null,
      description: form.description ? String(form.description) : null, category: form.category ? String(form.category) : null,
      type: String(form.type), parentMinistryId: form.parentMinistryId ? String(form.parentMinistryId) : null,
      icon: form.icon ? String(form.icon) : null, coverImageUrl: form.coverImageUrl ? String(form.coverImageUrl) : null,
      establishedAt: form.establishedAt ? String(form.establishedAt) : null, status: String(form.status),
      meetingDay: form.meetingDay ? String(form.meetingDay) : null, meetingTime: form.meetingTime ? String(form.meetingTime) : null,
      location: form.location ? String(form.location) : null, contactPhone: form.contactPhone ? String(form.contactPhone) : null,
      contactEmail: form.contactEmail ? String(form.contactEmail) : null, objectives: form.objectives ? String(form.objectives) : null,
      notes: form.notes ? String(form.notes) : null,
      allowMultipleMembers: form.allowMultipleMembers === "on", allowMemberMultipleMinistries: form.allowMemberMultipleMinistries === "on",
      requireApproval: form.requireApproval === "on", leadersManageRoster: form.leadersManageRoster === "on",
      allowRoleAssignment: form.allowRoleAssignment === "on", allowSubministries: form.allowSubministries === "on",
      allowMultipleLeaders: form.allowMultipleLeaders === "on",
    };
    try {
      if (demoMode) {
        const saved: Ministry = {
          id: editing && selected ? selected.id : `demo-created-${crypto.randomUUID()}`,
          code: input.code, name: input.name, shortName: input.shortName || undefined,
          description: input.description || undefined, category: input.category || undefined,
          type: input.type as Ministry["type"], parentMinistryId: input.parentMinistryId || undefined,
          icon: input.icon || undefined, coverImageUrl: input.coverImageUrl || undefined,
          establishedAt: input.establishedAt || undefined, status: input.status as Ministry["status"],
          meetingDay: input.meetingDay || undefined, meetingTime: input.meetingTime || undefined,
          location: input.location || undefined, contactPhone: input.contactPhone || undefined,
          contactEmail: input.contactEmail || undefined, objectives: input.objectives || undefined,
          notes: input.notes || undefined,
          membershipSettings: JSON.stringify({
            allowMultipleMembers: input.allowMultipleMembers,
            allowMemberMultipleMinistries: input.allowMemberMultipleMinistries,
            requireApproval: input.requireApproval,
            leadersManageRoster: input.leadersManageRoster,
            allowRoleAssignment: input.allowRoleAssignment,
            allowSubministries: input.allowSubministries,
            allowMultipleLeaders: input.allowMultipleLeaders,
          }),
          subministries: editing && selected ? selected.subministries : 0,
          leaderCount: editing && selected ? selected.leaderCount : 0,
          memberCount: editing && selected ? selected.memberCount : 0,
          activeMemberCount: editing && selected ? selected.activeMemberCount : 0,
          customFields: editing && selected ? selected.customFields : [],
        };
        const nextMinistries = editing
          ? ministries.map((item) => item.id === saved.id ? saved : item)
          : [saved, ...ministries];
        setMinistries(nextMinistries);
        const nextSidebarMinistries = editing
          ? sidebarMinistries.map((item) => item.id === saved.id ? saved : item)
          : [saved, ...sidebarMinistries];
        onDemoMinistriesChange(nextSidebarMinistries);
        setCreateOpen(false);
        showNotice(editing ? "Ministry updated in demo preview." : "Ministry created in demo preview.");
        if (editing) setSelected(saved); else await loadDetail(saved);
        return;
      }
      const token = await csrfForWrite();
      const saved = editing && selected?.id
        ? await api.updateMinistry(selected.id, input, token)
        : await api.createMinistry(input, token);
      setCreateOpen(false);
      showNotice(editing ? "Ministry updated." : "Ministry created.");
      await loadDirectory();
      await onMinistriesChanged();
      onSelectMinistryId(saved.id);
      await loadDetail(saved);
    } catch (cause) { setError(errorText(cause)); }
  };

  const editSelected = () => { setCreateOpen(true); };
  const archiveSelected = async () => {
    if (!selected || !window.confirm(`Archive ${selected.name}? Historical records will be retained.`)) return;
    if (demoMode) {
      const archived = { ...selected, status: "ARCHIVED" as const };
      setMinistries((current) => current.map((item) => item.id === archived.id ? archived : item));
      onDemoMinistriesChange(sidebarMinistries.map((item) => item.id === archived.id ? archived : item));
      setSelected(archived);
      showNotice("Ministry archived in demo preview.");
      return;
    }
    try { const token = await csrfForWrite(); await api.archiveMinistry(selected.id, token); showNotice("Ministry archived."); await loadDirectory(); await onMinistriesChanged(); onSelectMinistryId(null); setSelected(null); }
    catch (cause) { setError(errorText(cause)); }
  };

  const openMemberPicker = async () => {
    setMemberOpen(true); setMemberSelection([]);
    if (demoMode) {
      setMemberDirectory({ content: initialDemoMembers, totalElements: initialDemoMembers.length, totalPages: 1, number: 0, size: 100 });
      return;
    }
    try {
      setMemberDirectory(await api.members(new URLSearchParams({ page: "0", size: "100", search: memberSearch })));
    } catch (cause) { setError(errorText(cause)); }
  };
  const searchMembers = async (value: string) => {
    setMemberSearch(value);
    if (demoMode) {
      const term = value.trim().toLocaleLowerCase();
      const filtered = initialDemoMembers.filter((member) => `${member.firstName} ${member.lastName} ${member.memberNumber}`.toLocaleLowerCase().includes(term));
      setMemberDirectory({ content: filtered, totalElements: filtered.length, totalPages: 1, number: 0, size: 100 });
      return;
    }
    try { setMemberDirectory(await api.members(new URLSearchParams({ page: "0", size: "100", search: value }))); }
    catch (cause) { setError(errorText(cause)); }
  };
  const assignSelectedMembers = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selected || !memberSelection.length) { setError("Select at least one central church member."); return; }
    const form = Object.fromEntries(new FormData(event.currentTarget).entries());
    if (demoMode) {
      const additions = initialDemoMembers
        .filter((member) => memberSelection.includes(member.id))
        .filter((member) => !members.some((existing) => existing.memberId === member.id))
        .map((member) => ({
          assignmentId: `demo-assignment-${selected.id}-${member.id}`,
          memberId: member.id,
          memberNumber: member.memberNumber,
          name: `${member.firstName} ${member.lastName}`,
          gender: member.gender,
          phone: member.phone,
          email: member.email,
          role: String(form.role || "Member"),
          status: "ACTIVE" as const,
          joinedAt: form.joinedAt ? String(form.joinedAt) : "2026-12-01",
          notes: form.notes ? String(form.notes) : undefined,
          inherited: false,
        }));
      setMembers((current) => [...current, ...additions]);
      setMemberOpen(false);
      showNotice(`${additions.length} member assignment${additions.length === 1 ? "" : "s"} saved in demo preview.`);
      setSelected((current) => current ? { ...current, memberCount: current.memberCount + additions.length, activeMemberCount: current.activeMemberCount + additions.length } : current);
      return;
    }
    try {
      const token = await csrfForWrite();
      await api.assignMinistryMembers(selected.id, {
        memberIds: memberSelection,
        role: String(form.role || "Member"),
        joinedAt: form.joinedAt ? String(form.joinedAt) : null,
        notes: form.notes ? String(form.notes) : null,
      }, token);
      if (isYouthMinistry(selected)) {
        await Promise.allSettled(memberSelection.map((memberId) =>
          api.createYouth({
            memberId,
            joinedAt: form.joinedAt ? String(form.joinedAt) : null,
            leadershipPosition: String(form.role || "") !== "Member" ? String(form.role) : null,
            status: "ACTIVE",
          }, token)
        ));
      }
      setMemberOpen(false); showNotice("Member assignments saved."); await onMinistriesChanged(); refreshDetail();
    } catch (cause) { setError(errorText(cause)); }
  };

  const openAddForSelected = () => {
    if (!selected) return;
    if (isChildrenMinistry(selected)) {
      setChildOpen(true);
    } else {
      void openMemberPicker();
    }
  };

  const createChildInAbana = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError("");
    const f = Object.fromEntries(new FormData(event.currentTarget).entries());
    if (demoMode) {
      const cls = childClasses.find((c) => c.id === String(f.classId || ""));
      const id = `child-${crypto.randomUUID()}`;
      const childNumber = `CH-2026-${String(childRows.length + 1).padStart(4, "0")}`;
      const guardianName = f.guardianName ? String(f.guardianName).trim() : "";
      const guardian: ChildGuardianLink | null = guardianName ? {
        childId: id, childNumber, childName: `${String(f.firstName)} ${String(f.lastName)}`,
        guardianId: `g-${crypto.randomUUID()}`, fullName: guardianName,
        phone: f.guardianPhone ? String(f.guardianPhone) : "", email: f.guardianEmail ? String(f.guardianEmail) : "",
        relationship: String(f.guardianRelationship || "Parent"), primaryContact: true, authorizedPickup: f.authorizedPickup === "on",
      } : null;
      setChildRows((cur) => [{
        id, childNumber, firstName: String(f.firstName), middleName: f.middleName ? String(f.middleName) : undefined,
        lastName: String(f.lastName), birthDate: f.birthDate ? String(f.birthDate) : undefined,
        gender: String(f.gender || "UNSPECIFIED"), classId: f.classId ? String(f.classId) : undefined,
        className: cls?.name, status: String(f.status || "ACTIVE") as "ACTIVE" | "INACTIVE",
        registeredAt: f.registeredAt ? String(f.registeredAt) : "2026-12-02", consentPhoto: false, consentData: false,
        restrictedNotes: f.restrictedNotes ? String(f.restrictedNotes) : undefined,
        guardians: guardian ? [guardian] : [],
      }, ...cur]);
      if (guardian) setGuardianLinks((cur) => [guardian, ...cur]);
      setChildOpen(false); showNotice("Child registered in demo preview."); return;
    }
    try {
      const token = await csrfForWrite();
      await api.createChild({
        firstName: String(f.firstName), middleName: f.middleName ? String(f.middleName) : null,
        lastName: String(f.lastName), birthDate: f.birthDate ? String(f.birthDate) : null,
        gender: String(f.gender || "UNSPECIFIED"), classId: f.classId ? String(f.classId) : null,
        status: String(f.status || "ACTIVE"), registeredAt: f.registeredAt ? String(f.registeredAt) : null,
        restrictedNotes: f.restrictedNotes ? String(f.restrictedNotes) : null,
        guardianName: f.guardianName ? String(f.guardianName) : null,
        guardianPhone: f.guardianPhone ? String(f.guardianPhone) : null,
        guardianEmail: f.guardianEmail ? String(f.guardianEmail) : null,
        guardianRelationship: f.guardianRelationship ? String(f.guardianRelationship) : "Parent",
        authorizedPickup: f.authorizedPickup === "on",
      }, token);
      setChildOpen(false); showNotice("Child registered."); refreshDetail();
    } catch (cause) { setError(errorText(cause)); }
  };

  const addGuardianInAbana = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError("");
    const f = Object.fromEntries(new FormData(event.currentTarget).entries());
    const targetChildId = String(f.childId || guardianChildId);
    if (!targetChildId) { setError("Select a child to link this guardian/parent."); return; }
    if (demoMode) {
      const ch = childRows.find((c) => c.id === targetChildId);
      const link: ChildGuardianLink = {
        childId: targetChildId, childNumber: ch?.childNumber || "", childName: ch ? `${ch.firstName} ${ch.lastName}` : "Child",
        guardianId: `g-${crypto.randomUUID()}`, fullName: String(f.fullName),
        phone: f.phone ? String(f.phone) : "", email: f.email ? String(f.email) : "",
        address: f.address ? String(f.address) : "", relationship: String(f.relationship || "Parent"),
        primaryContact: f.primaryContact === "on", authorizedPickup: f.authorizedPickup === "on",
      };
      setGuardianLinks((cur) => [link, ...cur]);
      setGuardianOpen(false); setGuardianChildId(""); showNotice("Guardian/Parent linked in demo preview."); return;
    }
    try {
      const token = await csrfForWrite();
      await api.addChildGuardian(targetChildId, {
        fullName: String(f.fullName), phone: f.phone ? String(f.phone) : null,
        email: f.email ? String(f.email) : null, address: f.address ? String(f.address) : null,
        relationship: String(f.relationship || "Parent"),
        primaryContact: f.primaryContact === "on", authorizedPickup: f.authorizedPickup === "on",
      }, token);
      setGuardianOpen(false); setGuardianChildId(""); showNotice("Guardian/Parent linked."); refreshDetail();
    } catch (cause) { setError(errorText(cause)); }
  };

  const toggleGuardianPickup = async (link: ChildGuardianLink) => {
    if (demoMode) {
      setGuardianLinks((cur) => cur.map((g) => (g.childId === link.childId && g.guardianId === link.guardianId)
        ? { ...g, authorizedPickup: !g.authorizedPickup } : g));
      return;
    }
    try {
      const token = await csrfForWrite();
      await api.updateChildGuardian(link.childId, link.guardianId, { authorizedPickup: !link.authorizedPickup }, token);
      showNotice("Pickup permission updated."); refreshDetail();
    } catch (cause) { setError(errorText(cause)); }
  };

  const removeGuardian = async (link: ChildGuardianLink) => {
    if (!window.confirm(`Remove ${link.fullName} from ${link.childName}?`)) return;
    if (demoMode) {
      setGuardianLinks((cur) => cur.filter((g) => !(g.childId === link.childId && g.guardianId === link.guardianId)));
      return;
    }
    try {
      const token = await csrfForWrite();
      await api.removeChildGuardian(link.childId, link.guardianId, token);
      showNotice("Guardian/Parent unlinked."); refreshDetail();
    } catch (cause) { setError(errorText(cause)); }
  };

  const assignLeader = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (!selected) return;
    const form = Object.fromEntries(new FormData(event.currentTarget).entries());
    if (demoMode) {
      const member = memberDirectory.content.find((item) => item.id === String(form.memberId)) || initialDemoMembers[0];
      setLeaders((current) => [...current, {
        id: `demo-leader-${crypto.randomUUID()}`, memberId: member.id, memberNumber: member.memberNumber,
        name: `${member.firstName} ${member.lastName}`, position: String(form.position),
        responsibilities: form.responsibilities ? String(form.responsibilities) : undefined,
        startsOn: form.startsOn ? String(form.startsOn) : "2026-12-01",
        status: "ACTIVE",
      }]);
      setSelected((current) => current ? { ...current, leaderCount: current.leaderCount + 1 } : current);
      setLeaderOpen(false); showNotice("Leadership assignment saved in demo preview.");
      return;
    }
    try {
      const token = await csrfForWrite();
      await api.assignMinistryLeader(selected.id, {
        memberId: String(form.memberId), position: String(form.position),
        responsibilities: form.responsibilities ? String(form.responsibilities) : null,
        startsOn: form.startsOn ? String(form.startsOn) : null,
        notes: form.notes ? String(form.notes) : null,
      }, token);
      setLeaderOpen(false); showNotice("Leadership assignment saved."); refreshDetail();
    } catch (cause) { setError(errorText(cause)); }
  };

  const createGroup = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (!selected) return;
    const form = Object.fromEntries(new FormData(event.currentTarget).entries());
    if (demoMode) {
      setGroups((current) => [...current, {
        id: `demo-group-${crypto.randomUUID()}`, name: String(form.name),
        description: form.description ? String(form.description) : "No description",
        memberCount: 0, location: form.location ? String(form.location) : "Location not set", status: "ACTIVE",
      }]);
      setGroupOpen(false); showNotice("Ministry group created in demo preview."); return;
    }
    try {
      const token = await csrfForWrite();
      await api.createMinistryGroup(selected.id, {
        name: String(form.name), description: form.description ? String(form.description) : null,
        leaderId: form.leaderId ? String(form.leaderId) : null,
        meetingSchedule: form.meetingSchedule ? String(form.meetingSchedule) : null,
        location: form.location ? String(form.location) : null,
        capacity: form.capacity ? Number(form.capacity) : null, status: "ACTIVE",
      }, token);
      setGroupOpen(false); showNotice("Ministry group created."); refreshDetail();
    } catch (cause) { setError(errorText(cause)); }
  };

  const createActivity = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (!selected) return;
    const form = Object.fromEntries(new FormData(event.currentTarget).entries());
    if (demoMode) {
      setActivities((current) => [...current, {
        id: `demo-activity-${crypto.randomUUID()}`, name: String(form.name),
        activityType: form.activityType ? String(form.activityType) : "Meeting",
        startsAt: String(form.startsAt), location: form.location ? String(form.location) : "Location not set",
        status: String(form.status),
      }]);
      setActivityOpen(false); showNotice("Activity created in demo preview."); return;
    }
    try {
      const token = await csrfForWrite();
      await api.createMinistryActivity(selected.id, {
        name: String(form.name), description: form.description ? String(form.description) : null,
        activityType: form.activityType ? String(form.activityType) : null,
        startsAt: String(form.startsAt), endsAt: form.endsAt ? String(form.endsAt) : null,
        location: form.location ? String(form.location) : null,
        responsibleLeaderId: form.responsibleLeaderId ? String(form.responsibleLeaderId) : null,
        capacity: form.capacity ? Number(form.capacity) : null, status: String(form.status),
      }, token);
      setActivityOpen(false); showNotice("Activity created."); refreshDetail();
    } catch (cause) { setError(errorText(cause)); }
  };

  const recordAttendance = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (!selected) return;
    const form = Object.fromEntries(new FormData(event.currentTarget).entries());
    const records = members.filter((member) => !member.inherited).map((member) => ({
      memberId: member.memberId,
      status: String(form[`status-${member.memberId}`] || "PRESENT"),
      notes: String(form[`notes-${member.memberId}`] || ""),
    }));
    if (demoMode) {
      const present = records.filter((record) => record.status === "PRESENT").length;
      const absent = records.filter((record) => record.status === "ABSENT").length;
      const excused = records.filter((record) => record.status === "EXCUSED").length;
      const late = records.filter((record) => record.status === "LATE").length;
      setAttendance((current) => [{
        id: `demo-attendance-${crypto.randomUUID()}`, title: String(form.title),
        sessionAt: String(form.sessionAt), location: form.location ? String(form.location) : "Location not set",
        status: "CLOSED", present, absent, excused, late,
      }, ...current]);
      setAttendanceOpen(false); showNotice("Attendance recorded in demo preview."); return;
    }
    try {
      const token = await csrfForWrite();
      await api.recordMinistryAttendance(selected.id, {
        activityId: form.activityId ? String(form.activityId) : null,
        title: String(form.title), sessionAt: String(form.sessionAt),
        location: form.location ? String(form.location) : null, records,
      }, token);
      setAttendanceOpen(false); showNotice("Attendance recorded."); refreshDetail();
    } catch (cause) { setError(errorText(cause)); }
  };

  const createField = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (!selected) return;
    const form = Object.fromEntries(new FormData(event.currentTarget).entries());
    if (demoMode) {
      setSelected((current) => current ? {
        ...current,
        customFields: [...(current.customFields || []), {
          id: `demo-field-${crypto.randomUUID()}`, key: String(form.key),
          label: String(form.label), type: String(form.type) as "TEXT" | "NUMBER" | "DATE" | "BOOLEAN" | "DROPDOWN",
          options: JSON.stringify(form.options ? String(form.options).split(",").map((value) => value.trim()).filter(Boolean) : []),
          required: form.required === "on", sortOrder: Number(form.sortOrder || 0),
        }],
      } : current);
      setFieldOpen(false); showNotice("Custom field created in demo preview."); return;
    }
    try {
      const token = await csrfForWrite();
      await api.createMinistryCustomField(selected.id, {
        key: String(form.key), label: String(form.label), type: String(form.type),
        options: form.options ? String(form.options).split(",").map((value) => value.trim()).filter(Boolean) : [],
        required: form.required === "on", sortOrder: Number(form.sortOrder || 0),
      }, token);
      setFieldOpen(false); showNotice("Custom field created."); refreshDetail();
    } catch (cause) { setError(errorText(cause)); }
  };

  const exportTable = (filename: string, rows: Array<Array<string | number>>) => {
    const csv = rows.map((row) => row.map((field) => `"${String(field).replaceAll('"', '""')}"`).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a"); link.href = url; link.download = filename; link.click(); URL.revokeObjectURL(url);
  };
  const exportMembers = () => exportTable(`${selected?.name || "ministry"}-members.csv`, [
    ["Member ID", "Name", "Role", "Status", "Joined", "Inherited"], ...members.map((member) => [member.memberNumber, member.name, member.role, member.status, member.joinedAt || "", member.inherited ? "Yes" : "No"]),
  ]);

  const openLeaderPicker = async () => {
    setLeaderOpen(true);
    if (demoMode) {
      setMemberDirectory({ content: initialDemoMembers, totalElements: initialDemoMembers.length, totalPages: 1, number: 0, size: 100 });
      return;
    }
    try { setMemberDirectory(await api.members(new URLSearchParams({ page: "0", size: "100" }))); }
    catch (cause) { setError(errorText(cause)); }
  };

  const ministryForm = (editing: boolean) => {
    let settings: Record<string, boolean> = {
      allowMultipleMembers: true, allowMemberMultipleMinistries: true, requireApproval: false,
      leadersManageRoster: false, allowRoleAssignment: false, allowSubministries: true, allowMultipleLeaders: true,
    };
    if (editing && selected?.membershipSettings) {
      try { settings = { ...settings, ...JSON.parse(selected.membershipSettings) }; } catch { /* Keep safe defaults. */ }
    }
    return <form className="member-modal ministry-modal" onSubmit={(event) => void createOrUpdate(event, editing)}>
    <div className="modal-header"><div><span className="eyebrow">{editing ? "Edit ministry" : "New ministry"}</span><h2>{editing ? `Configure ${selected?.name}` : "Create Ministry"}</h2></div><button type="button" className="icon-button" onClick={() => setCreateOpen(false)} aria-label="Close"><X size={19} /></button></div>
    <div className="form-grid">
      <label>Ministry name<input name="name" required defaultValue={editing ? selected?.name : ""} /></label>
      <label>Ministry code<input name="code" required defaultValue={editing ? selected?.code : ""} /></label>
      <label>Short name<input name="shortName" defaultValue={editing ? selected?.shortName || "" : ""} /></label>
      <label>Category<select name="category" defaultValue={editing ? selected?.category || "Service" : "Service"}><option value="Service">Service</option><option value="Worship">Worship</option><option value="Family">Family</option><option value="Children">Children</option><option value="Youth">Youth</option><option value="Senior Fellowship">Senior Fellowship</option><option value="Community">Community</option></select></label>
      <label>Ministry type<select name="type" defaultValue={editing ? selected?.type : "MINISTRY"}><option value="MINISTRY">Main ministry</option><option value="PARENT">Parent ministry</option><option value="SUBMINISTRY">Subministry</option></select></label>
      <label>Parent ministry<select name="parentMinistryId" defaultValue={editing ? selected?.parentMinistryId || "" : ""}><option value="">No parent</option>{ministries.filter((item) => item.type !== "SUBMINISTRY").map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <label>Status<select name="status" defaultValue={editing ? selected?.status : "ACTIVE"}><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option><option value="ARCHIVED">Archived</option></select></label>
      <label>Icon<input name="icon" defaultValue={editing ? selected?.icon || "" : "Church"} /></label>
      <label>Cover image URL<input name="coverImageUrl" type="url" defaultValue={editing ? selected?.coverImageUrl || "" : ""} /></label>
      <label>Establishment date<input name="establishedAt" type="date" defaultValue={editing ? selected?.establishedAt || "" : ""} /></label>
      <label>Meeting day<select name="meetingDay" defaultValue={editing ? selected?.meetingDay || "" : ""}><option value="">Not set</option>{["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"].map((day) => <option key={day}>{day}</option>)}</select></label>
      <label>Meeting time<input name="meetingTime" type="time" defaultValue={editing ? selected?.meetingTime || "" : ""} /></label>
      <label>Location<input name="location" defaultValue={editing ? selected?.location || "" : ""} /></label>
      <label>Contact phone<input name="contactPhone" defaultValue={editing ? selected?.contactPhone || "" : ""} /></label>
      <label>Contact email<input name="contactEmail" type="email" defaultValue={editing ? selected?.contactEmail || "" : ""} /></label>
      <label className="form-span">Description<textarea name="description" defaultValue={editing ? selected?.description || "" : ""} /></label>
      <label className="form-span">Objectives<textarea name="objectives" defaultValue={editing ? selected?.objectives || "" : ""} /></label>
      <label className="form-span">Notes<textarea name="notes" defaultValue={editing ? selected?.notes || "" : ""} /></label>
    </div>
    <div className="settings-checks">
      {[["allowMultipleMembers","Allow multiple members"],["allowMemberMultipleMinistries","Allow membership in multiple ministries"],["requireApproval","Require administrator approval"],["leadersManageRoster","Allow leaders to manage roster"],["allowRoleAssignment","Allow leaders to assign roles"],["allowSubministries","Allow departments or subgroups"],["allowMultipleLeaders","Allow multiple leaders"]].map(([name,label]) => <label key={name}><input type="checkbox" name={name} defaultChecked={Boolean(settings[name])} />{label}</label>)}
    </div>
    <div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setCreateOpen(false)}>Cancel</button><button className="add-button">{editing ? "Save changes" : "Create Ministry"}</button></div>
  </form>;
  };

  const isChildren = isChildrenMinistry(selected);
  const effectiveDetailTerm = (detailSearch || globalSearch).trim().toLocaleLowerCase();
  const effectiveGuardianTerm = (guardianSearch || globalSearch).trim().toLocaleLowerCase();
  const memberRoles = useMemo(() => Array.from(new Set(members.map((m) => m.role).filter(Boolean))).sort(), [members]);
  const filteredMembers = useMemo(() => members.filter((member) =>
    (!effectiveDetailTerm || `${member.name} ${member.memberNumber} ${member.role} ${member.phone || ""} ${member.email || ""}`.toLocaleLowerCase().includes(effectiveDetailTerm)) &&
    (!memberStatusFilter || member.status === memberStatusFilter) &&
    (!memberRoleFilter || member.role === memberRoleFilter)
  ), [members, effectiveDetailTerm, memberStatusFilter, memberRoleFilter]);
  const filteredChildren = useMemo(() => childRows.filter((child) =>
    (!effectiveDetailTerm || `${child.firstName} ${child.middleName || ""} ${child.lastName} ${child.childNumber} ${child.className || ""} ${child.guardians.map((g) => g.fullName).join(" ")}`.toLocaleLowerCase().includes(effectiveDetailTerm)) &&
    (!memberStatusFilter || child.status === memberStatusFilter) &&
    (!childClassFilter || child.classId === childClassFilter)
  ), [childRows, effectiveDetailTerm, memberStatusFilter, childClassFilter]);
  const filteredGuardianLinks = useMemo(() => guardianLinks.filter((link) =>
    (!effectiveGuardianTerm || `${link.fullName} ${link.phone || ""} ${link.email || ""} ${link.childName} ${link.childNumber} ${link.relationship}`.toLocaleLowerCase().includes(effectiveGuardianTerm)) &&
    (!guardianPickupFilter || (guardianPickupFilter === "AUTHORIZED" ? link.authorizedPickup : guardianPickupFilter === "PRIMARY" ? link.primaryContact : true))
  ), [guardianLinks, effectiveGuardianTerm, guardianPickupFilter]);
  const filteredLeaders = useMemo(() => leaders.filter((leader) =>
    (!effectiveDetailTerm || `${leader.name} ${leader.memberNumber} ${leader.position}`.toLocaleLowerCase().includes(effectiveDetailTerm)) &&
    (!leaderStatusFilter || leader.status === leaderStatusFilter)
  ), [leaders, effectiveDetailTerm, leaderStatusFilter]);
  const filteredGroups = useMemo(() => groups.filter((group) =>
    !effectiveDetailTerm || `${String(group.name || "")} ${String(group.description || "")} ${String(group.location || "")}`.toLocaleLowerCase().includes(effectiveDetailTerm)
  ), [groups, effectiveDetailTerm]);
  const filteredActivities = useMemo(() => activities.filter((activity) =>
    (!effectiveDetailTerm || `${String(activity.name || "")} ${String(activity.activityType || "")} ${String(activity.location || "")}`.toLocaleLowerCase().includes(effectiveDetailTerm)) &&
    (!activityStatusFilter || String(activity.status || "") === activityStatusFilter)
  ), [activities, effectiveDetailTerm, activityStatusFilter]);
  const filteredAttendance = useMemo(() => attendance.filter((session) =>
    !effectiveDetailTerm || `${String(session.title || "")} ${String(session.location || "")}`.toLocaleLowerCase().includes(effectiveDetailTerm)
  ), [attendance, effectiveDetailTerm]);
  const tabs = [
    "Overview",
    "Members",
    ...(isChildren ? ["Guardians / Parents"] : []),
    "Leadership",
    "Groups",
    "Activities",
    "Attendance",
    "Reports",
    "Settings",
  ];

  return <div className="content ministry-page">
    {demoMode && <div className="demo-feature-banner"><strong>MINISTRIES DEMO</strong> Fictional ministries and records are used here. Changes remain in this browser session only.</div>}
    {!selected ? <>
      <div className="page-header"><div><span className="eyebrow">Itorero Rehoboth organization</span><h1>Ministries</h1><p>Manage ministry teams, leaders, membership and organizational structure.</p></div><button className="add-button" onClick={() => setCreateOpen(true)}><Plus size={17} /> Create Ministry</button></div>
      {error && <div className="error-banner" role="alert">{error}</div>}{notice && <div className="success-banner" role="status">{notice}</div>}
      <section className="mini-metrics ministry-metrics">
        <div><span>Total ministries</span><strong>{loading ? "…" : ministries.length}</strong></div>
        <div><span>Active ministries</span><strong>{loading ? "…" : ministries.filter((item) => item.status === "ACTIVE").length}</strong></div>
        <div><span>Assigned members</span><strong>{loading ? "…" : ministries.reduce((sum, item) => sum + item.memberCount, 0)}</strong></div>
        <div><span>Ministry leaders</span><strong>{loading ? "…" : ministries.reduce((sum, item) => sum + item.leaderCount, 0)}</strong></div>
      </section>
      <article className="card directory-card ministry-directory">
        <div className="directory-toolbar"><label className="directory-search"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search ministry name or description" /></label><select value={status} onChange={(event) => setStatus(event.target.value)}><option value="">All statuses</option><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option><option value="ARCHIVED">Archived</option></select><select value={type} onChange={(event) => setType(event.target.value)}><option value="">All types</option><option value="PARENT">Parent ministries</option><option value="SUBMINISTRY">Subministries</option><option value="MINISTRY">Main ministries</option></select></div>
        {loading ? <div className="table-state">Loading ministries…</div> : !ministries.length ? <div className="table-state"><Church size={24} /><strong>No ministries found</strong><span>Create the first ministry or adjust the filters.</span></div> :
          <div className="ministry-card-grid">{ministries.map((item) => <button className="ministry-card" key={item.id} onClick={() => openDetail(item)}><div className="ministry-card-top"><span className={`status ${item.status.toLowerCase()}`}>{titleCase(item.status)}</span>{item.coverImageUrl && <img src={item.coverImageUrl} alt="" />}</div><div className="ministry-card-body"><span className="module-large-icon"><Church size={20} /></span><div><h2>{item.name}</h2><p>{item.description || "No description provided"}</p></div></div><div className="ministry-card-meta"><span>{item.memberCount} {item.memberCount === 1 ? "member" : "members"}</span><span>{item.leaderCount} {item.leaderCount === 1 ? "leader" : "leaders"}</span><span>{item.type === "PARENT" ? `${typeof item.subministries === "number" ? item.subministries : item.subministries.length} subministries` : item.parentName || item.category || item.code}</span></div></button>)}</div>}
      </article>
    </> : <>
      <div className="page-header ministry-detail-header"><div><button className="back-button" onClick={() => { onSelectMinistryId(null); setSelected(null); }}>← All Ministries</button><span className="eyebrow">{selected.category || "Ministry"} · {selected.code}</span><h1>{selected.name}</h1><p>{selected.description || "No description provided"}</p></div><div className="header-controls"><span className={`status ${selected.status.toLowerCase()}`}>{titleCase(selected.status)}</span><button className="add-button" onClick={openAddForSelected}><Plus size={16} /> {addMemberLabel(selected)}</button><button className="secondary-button" onClick={editSelected}>Edit</button><button className="secondary-button danger-button" onClick={() => void archiveSelected()} disabled={selected.status === "ARCHIVED"}>Archive</button></div></div>
      {error && <div className="error-banner" role="alert">{error}</div>}{notice && <div className="success-banner" role="status">{notice}</div>}
      <section className="mini-metrics ministry-detail-metrics"><div><span>{isChildren ? "Children" : "Members"}</span><strong>{isChildren ? childRows.length : selected.memberCount}</strong></div><div><span>{isChildren ? "Guardians / Parents" : "Leaders"}</span><strong>{isChildren ? guardianLinks.length : selected.leaderCount}</strong></div><div><span>{isChildren ? "Classes" : "Groups"}</span><strong>{isChildren ? childClasses.length : groups.length}</strong></div><div><span>Activities</span><strong>{activities.length}</strong></div></section>
      <div className="detail-tabs" role="tablist">{tabs.map((name) => <button key={name} role="tab" aria-selected={tab === name} className={tab === name ? "active" : ""} onClick={() => setTab(name)}>{name}</button>)}</div>
      {tab === "Overview" && <section className="ministry-overview-grid"><article className="card guide-panel"><h2>Ministry information</h2><dl className="detail-list"><div><dt>Category</dt><dd>{selected.category || "—"}</dd></div><div><dt>Type</dt><dd>{titleCase(selected.type)}</dd></div><div><dt>Established</dt><dd>{selected.establishedAt ? new Date(`${selected.establishedAt}T00:00:00`).toLocaleDateString() : "—"}</dd></div><div><dt>Meeting</dt><dd>{selected.meetingDay || "—"} {selected.meetingTime || ""}</dd></div><div><dt>Location</dt><dd>{selected.location || "—"}</dd></div><div><dt>Contact</dt><dd>{selected.contactPhone || selected.contactEmail || "—"}</dd></div></dl><h3>Objectives</h3><p>{selected.objectives || "No objectives have been configured."}</p></article><article className="card guide-panel"><h2>Recent leadership</h2>{leaders.filter((leader) => leader.status === "ACTIVE").slice(0, 5).map((leader) => <div className="leader-row" key={leader.id}><div className="avatar">{initials(leader.name)}</div><div><strong>{leader.name}</strong><span>{leader.position}</span></div></div>) || <div className="table-state">No active leaders</div>}</article></section>}
      {tab === "Members" && !isChildren && <article className="card table-card"><div className="card-header"><div><h2>{selected.name} membership</h2><p>Central member profiles assigned to {selected.name}</p></div><div className="header-controls"><button className="secondary-button" onClick={exportMembers}>Export Excel CSV</button><button className="add-button" onClick={openAddForSelected}><Plus size={16} /> {addMemberLabel(selected)}</button></div></div><div className="directory-toolbar"><label className="directory-search"><Search size={16} /><input value={detailSearch} onChange={(event) => setDetailSearch(event.target.value)} placeholder={`Search ${selected.name} members by name, ID, role, phone…`} /></label><select value={memberStatusFilter} onChange={(event) => setMemberStatusFilter(event.target.value)}><option value="">All statuses</option><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option><option value="PENDING">Pending</option><option value="SUSPENDED">Suspended</option><option value="ENDED">Ended</option></select><select value={memberRoleFilter} onChange={(event) => setMemberRoleFilter(event.target.value)}><option value="">All roles</option>{memberRoles.map((role) => <option key={role} value={role}>{role}</option>)}</select></div><div className="table-scroll"><table><thead><tr><th>Member</th><th>Role</th><th>Status</th><th>Joined</th><th>Source</th></tr></thead><tbody>{filteredMembers.map((member) => <tr key={member.assignmentId}><td><div className="member-cell"><div className="avatar">{initials(member.name)}</div><div><div className="member-name">{member.name}</div><div className="member-id">{member.memberNumber}</div></div></div></td><td>{member.role}</td><td><span className={`status ${member.status.toLowerCase()}`}>{titleCase(member.status)}</span></td><td>{member.joinedAt ? new Date(`${member.joinedAt}T00:00:00`).toLocaleDateString() : "—"}</td><td>{member.inherited ? "Inherited from subministry" : "Direct assignment"}</td></tr>)}</tbody></table>{!filteredMembers.length && <div className="table-state">No matching members found</div>}</div></article>}
      {tab === "Members" && isChildren && <article className="card table-card"><div className="card-header"><div><h2>Abana children directory</h2><p>Protected child profiles, Sunday School class placement, and guardians</p></div><div className="header-controls"><button className="secondary-button" onClick={() => setTab("Guardians / Parents")}>Guardians / Parents ({guardianLinks.length})</button><button className="add-button" onClick={() => setChildOpen(true)}><Plus size={16} /> Add Child</button></div></div><div className="directory-toolbar"><label className="directory-search"><Search size={16} /><input value={detailSearch} onChange={(event) => setDetailSearch(event.target.value)} placeholder="Search child name, ID, class, or parent/guardian…" /></label><select value={memberStatusFilter} onChange={(event) => setMemberStatusFilter(event.target.value)}><option value="">All statuses</option><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option></select><select value={childClassFilter} onChange={(event) => setChildClassFilter(event.target.value)}><option value="">All classes</option>{childClasses.map((cls) => <option key={cls.id} value={cls.id}>{cls.name}</option>)}</select></div><div className="table-scroll"><table><thead><tr><th>Child</th><th>Age</th><th>Gender</th><th>Class</th><th>Parent / Guardian</th><th>Status</th><th>Actions</th></tr></thead><tbody>{filteredChildren.map((child) => { const age = child.birthDate ? Math.max(0, new Date().getFullYear() - new Date(child.birthDate).getFullYear()) : null; const primaryGuardian = child.guardians?.[0]; return <tr key={child.id}><td><div className="member-cell"><div className="avatar">{initials(`${child.firstName} ${child.lastName}`)}</div><div><div className="member-name">{child.firstName} {child.middleName ? `${child.middleName} ` : ""}{child.lastName}</div><div className="member-id">{child.childNumber}</div></div></div></td><td>{age === null ? "—" : `${age} yrs`}</td><td>{titleCase(child.gender)}</td><td>{child.className || "Unassigned"}</td><td>{primaryGuardian ? <div><div className="member-name">{String(primaryGuardian.fullName)}</div><div className="member-id">{String(primaryGuardian.relationship || "Guardian")}{primaryGuardian.phone ? ` · ${String(primaryGuardian.phone)}` : ""}</div></div> : "No guardian linked"}</td><td><span className={`status ${child.status.toLowerCase()}`}>{titleCase(child.status)}</span></td><td><button type="button" className="secondary-button compact-button" onClick={() => { setGuardianChildId(child.id); setGuardianOpen(true); }}><Plus size={14} /> Parent/Guardian</button></td></tr>; })}</tbody></table>{!filteredChildren.length && <div className="table-state">No children found</div>}</div></article>}
      {tab === "Guardians / Parents" && isChildren && <article className="card table-card"><div className="card-header"><div><h2>Guardians & Parents</h2><p>Manage parents, guardians, relationships, and authorized Sunday School pickup</p></div><button className="add-button" onClick={() => { setGuardianChildId(childRows[0]?.id || ""); setGuardianOpen(true); }}><Plus size={16} /> Add Guardian / Parent</button></div><div className="directory-toolbar"><label className="directory-search"><Search size={16} /><input value={guardianSearch} onChange={(event) => setGuardianSearch(event.target.value)} placeholder="Search parent/guardian name, phone, email, or child…" /></label><select value={guardianPickupFilter} onChange={(event) => setGuardianPickupFilter(event.target.value)}><option value="">All guardians / parents</option><option value="AUTHORIZED">Authorized pickup only</option><option value="PRIMARY">Primary contacts only</option></select></div><div className="table-scroll"><table><thead><tr><th>Child</th><th>Guardian / Parent</th><th>Relationship</th><th>Contact</th><th>Primary</th><th>Authorized Pickup</th><th>Actions</th></tr></thead><tbody>{filteredGuardianLinks.map((link) => <tr key={`${link.childId}-${link.guardianId}`}><td><div className="member-name">{link.childName}</div><div className="member-id">{link.childNumber}</div></td><td><strong>{link.fullName}</strong></td><td>{link.relationship || "Parent"}</td><td><div>{link.phone || "—"}</div>{link.email && <div className="member-id">{link.email}</div>}</td><td>{link.primaryContact ? "Yes" : "No"}</td><td><button type="button" className={`secondary-button compact-button ${link.authorizedPickup ? "pickup-allowed" : ""}`} onClick={() => void toggleGuardianPickup(link)}>{link.authorizedPickup ? "Authorized" : "Not Authorized"}</button></td><td><button type="button" className="secondary-button compact-button danger-button" onClick={() => void removeGuardian(link)}>Remove</button></td></tr>)}</tbody></table>{!filteredGuardianLinks.length && <div className="table-state">No guardians or parents linked yet</div>}</div></article>}
      {tab === "Leadership" && <article className="card table-card"><div className="card-header"><div><h2>Leadership</h2><p>Current appointments and historical leadership</p></div><button className="add-button" onClick={() => void openLeaderPicker()}><Plus size={16} /> Assign Leader</button></div><div className="directory-toolbar"><label className="directory-search"><Search size={16} /><input value={detailSearch} onChange={(event) => setDetailSearch(event.target.value)} placeholder="Search leader name, ID, or position…" /></label><select value={leaderStatusFilter} onChange={(event) => setLeaderStatusFilter(event.target.value)}><option value="">All statuses</option><option value="ACTIVE">Active</option><option value="ENDED">Ended</option><option value="SUSPENDED">Suspended</option></select></div><div className="table-scroll"><table><thead><tr><th>Leader</th><th>Position</th><th>Start</th><th>End</th><th>Status</th></tr></thead><tbody>{filteredLeaders.map((leader) => <tr key={leader.id}><td><div className="member-cell"><div className="avatar">{initials(leader.name)}</div><div><div className="member-name">{leader.name}</div><div className="member-id">{leader.memberNumber}</div></div></div></td><td>{leader.position}</td><td>{leader.startsOn || "—"}</td><td>{leader.endsOn || "—"}</td><td><span className={`status ${leader.status === "ACTIVE" ? "active" : "inactive"}`}>{titleCase(leader.status)}</span></td></tr>)}</tbody></table>{!filteredLeaders.length && <div className="table-state">No leadership appointments</div>}</div></article>}
      {tab === "Groups" && <article className="card table-card"><div className="card-header"><div><h2>Groups and departments</h2><p>Subgroups operating within this ministry</p></div><button className="add-button" onClick={() => setGroupOpen(true)}><Plus size={16} /> Create Group</button></div><div className="directory-toolbar"><label className="directory-search"><Search size={16} /><input value={detailSearch} onChange={(event) => setDetailSearch(event.target.value)} placeholder="Search group name, description, or location…" /></label></div><div className="module-view">{filteredGroups.map((group) => <article className="card module-card" key={String(group.id)}><h3>{String(group.name)}</h3><p>{String(group.description || "No description")}</p><div className="module-card-meta">{String(group.memberCount)} members · {String(group.location || "Location not set")}</div></article>)}</div>{!filteredGroups.length && <div className="table-state">No groups configured</div>}</article>}
      {tab === "Activities" && <article className="card table-card"><div className="card-header"><div><h2>Activities</h2><p>Events, meetings and ministry programs</p></div><button className="add-button" onClick={() => setActivityOpen(true)}><Plus size={16} /> Create Activity</button></div><div className="directory-toolbar"><label className="directory-search"><Search size={16} /><input value={detailSearch} onChange={(event) => setDetailSearch(event.target.value)} placeholder="Search activity name, type, or location…" /></label><select value={activityStatusFilter} onChange={(event) => setActivityStatusFilter(event.target.value)}><option value="">All statuses</option><option value="PLANNED">Planned</option><option value="CONFIRMED">Confirmed</option><option value="IN_PROGRESS">In progress</option><option value="COMPLETED">Completed</option><option value="CANCELLED">Cancelled</option></select></div><div className="table-scroll"><table><thead><tr><th>Activity</th><th>Type</th><th>Date</th><th>Location</th><th>Status</th></tr></thead><tbody>{filteredActivities.map((activity) => <tr key={String(activity.id)}><td><strong>{String(activity.name)}</strong></td><td>{String(activity.activityType || "—")}</td><td>{String(activity.startsAt || "—")}</td><td>{String(activity.location || "—")}</td><td>{titleCase(String(activity.status))}</td></tr>)}</tbody></table>{!filteredActivities.length && <div className="table-state">No ministry activities</div>}</div></article>}
      {tab === "Attendance" && <article className="card table-card"><div className="card-header"><div><h2>Attendance</h2><p>Meeting and activity attendance history</p></div><button className="add-button" onClick={() => setAttendanceOpen(true)}>Record Attendance</button></div><div className="directory-toolbar"><label className="directory-search"><Search size={16} /><input value={detailSearch} onChange={(event) => setDetailSearch(event.target.value)} placeholder="Search session title or location…" /></label></div><div className="table-scroll"><table><thead><tr><th>Session</th><th>Date</th><th>Present</th><th>Absent</th><th>Excused</th><th>Late</th></tr></thead><tbody>{filteredAttendance.map((session) => <tr key={String(session.id)}><td><strong>{String(session.title)}</strong></td><td>{String(session.sessionAt)}</td><td>{String(session.present)}</td><td>{String(session.absent)}</td><td>{String(session.excused)}</td><td>{String(session.late)}</td></tr>)}</tbody></table>{!filteredAttendance.length && <div className="table-state">No attendance sessions</div>}</div></article>}
      {tab === "Reports" && <section><section className="mini-metrics ministry-detail-metrics">{Object.entries(reports).map(([key,value]) => <div key={key}><span>{titleCase(key.replaceAll(/[A-Z]/g,(match)=>` ${match}`).trim())}</span><strong>{value}</strong></div>)}</section><article className="card guide-panel"><h2>Export ministry report</h2><p>Download the current member roster for spreadsheet analysis or print this report to PDF.</p><div className="header-controls"><button className="secondary-button" onClick={exportMembers}>Export Excel CSV</button><button className="secondary-button" onClick={() => window.print()}>Print / Save PDF</button></div></article></section>}
      {tab === "Settings" && <section className="ministry-overview-grid"><article className="card guide-panel"><h2>Ministry configuration</h2><p>Update the shared ministry attributes, organizational relationship and membership settings.</p><button className="add-button" onClick={editSelected}>Edit Ministry</button></article><article className="card guide-panel"><div className="card-header"><div><h2>Custom fields</h2><p>Ministry-specific values expand without database schema changes</p></div><button className="secondary-button" onClick={() => setFieldOpen(true)}>Add Field</button></div>{selected.customFields?.length ? <ul className="guide-list">{selected.customFields.map((field) => <li key={field.id}>{field.label} · {titleCase(field.type)}{field.required ? " · Required" : ""}</li>)}</ul> : <div className="table-state">No custom fields configured</div>}</article></section>}
    </>}

    {createOpen && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setCreateOpen(false); }}>{ministryForm(Boolean(selected))}</div>}
    {memberOpen && selected && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setMemberOpen(false); }}><form className="member-modal" onSubmit={(event) => void assignSelectedMembers(event)}><div className="modal-header"><div><span className="eyebrow">Central member directory</span><h2>{addMemberLabel(selected)} — {selected.name}</h2></div><button type="button" className="icon-button" onClick={() => setMemberOpen(false)}><X size={19} /></button></div><div className="member-picker"><label className="directory-search"><Search size={16} /><input value={memberSearch} onChange={(event) => void searchMembers(event.target.value)} placeholder="Search central church members" /></label><div className="member-picker-list">{memberDirectory.content.map((member) => <label key={member.id}><input type="checkbox" checked={memberSelection.includes(member.id)} onChange={(event) => setMemberSelection((current) => event.target.checked ? [...current, member.id] : current.filter((id) => id !== member.id))} /><div className="avatar">{initials(`${member.firstName} ${member.lastName}`)}</div><div><strong>{member.firstName} {member.lastName}</strong><span>{member.memberNumber}</span></div></label>)}</div><div className="form-grid"><label>Ministry role<input name="role" defaultValue="Member" /></label><label>Assignment date<input name="joinedAt" type="date" /></label><label className="form-span">Notes<textarea name="notes" /></label></div></div><div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setMemberOpen(false)}>Cancel</button><button className="add-button">{addMemberLabel(selected)}</button></div></form></div>}
    {childOpen && selected && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setChildOpen(false); }}><form className="member-modal ministry-modal" onSubmit={(event) => void createChildInAbana(event)}><div className="modal-header"><div><span className="eyebrow">Abana · Protected child record</span><h2>Add Child</h2></div><button type="button" className="icon-button" onClick={() => setChildOpen(false)}><X size={19} /></button></div><div className="form-grid"><label>First name<input name="firstName" required maxLength={80} /></label><label>Middle name<input name="middleName" maxLength={80} /></label><label>Last name<input name="lastName" required maxLength={80} /></label><label>Gender<select name="gender"><option value="UNSPECIFIED">Unspecified</option><option value="FEMALE">Female</option><option value="MALE">Male</option><option value="OTHER">Other</option></select></label><label>Date of birth<input name="birthDate" type="date" /></label><label>Sunday School class<select name="classId"><option value="">Unassigned</option>{childClasses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>Status<select name="status"><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option></select></label><label>Registered date<input name="registeredAt" type="date" defaultValue="2026-12-02" /></label><label>Parent / Guardian full name<input name="guardianName" maxLength={160} placeholder="Optional — add now or in Guardians / Parents tab" /></label><label>Relationship<input name="guardianRelationship" maxLength={40} defaultValue="Parent" /></label><label>Parent / Guardian phone<input name="guardianPhone" maxLength={30} /></label><label>Parent / Guardian email<input name="guardianEmail" type="email" maxLength={254} /></label><label className="form-span checkbox-inline"><input type="checkbox" name="authorizedPickup" defaultChecked /> Authorized for Sunday School pickup</label><label className="form-span">Restricted safeguarding / allergy notes<textarea name="restrictedNotes" /></label></div><div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setChildOpen(false)}>Cancel</button><button className="add-button">Add Child</button></div></form></div>}
    {guardianOpen && selected && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setGuardianOpen(false); }}><form className="member-modal" onSubmit={(event) => void addGuardianInAbana(event)}><div className="modal-header"><div><span className="eyebrow">Abana · Child safety</span><h2>Add Guardian / Parent</h2></div><button type="button" className="icon-button" onClick={() => setGuardianOpen(false)}><X size={19} /></button></div><div className="form-grid"><label className="form-span">Child<select name="childId" required value={guardianChildId} onChange={(e) => setGuardianChildId(e.target.value)}><option value="">Select child…</option>{childRows.map((c) => <option key={c.id} value={c.id}>{c.firstName} {c.lastName} ({c.childNumber})</option>)}</select></label><label>Parent / Guardian full name<input name="fullName" required maxLength={160} /></label><label>Relationship<input name="relationship" required maxLength={40} defaultValue="Parent" /></label><label>Phone<input name="phone" maxLength={30} /></label><label>Email<input name="email" type="email" maxLength={254} /></label><label className="form-span">Address<input name="address" maxLength={255} /></label><label className="checkbox-inline"><input type="checkbox" name="primaryContact" defaultChecked /> Primary contact</label><label className="checkbox-inline"><input type="checkbox" name="authorizedPickup" defaultChecked /> Authorized for pickup</label></div><div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setGuardianOpen(false)}>Cancel</button><button className="add-button">Save Guardian / Parent</button></div></form></div>}
    {leaderOpen && selected && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setLeaderOpen(false); }}><form className="member-modal" onSubmit={(event) => void assignLeader(event)}><div className="modal-header"><div><span className="eyebrow">Existing member</span><h2>Assign ministry leader</h2></div><button type="button" className="icon-button" onClick={() => setLeaderOpen(false)}><X size={19} /></button></div><div className="form-grid"><label>Central member<select name="memberId" required><option value="">Select member</option>{memberDirectory.content.map((member) => <option key={member.id} value={member.id}>{member.firstName} {member.lastName} · {member.memberNumber}</option>)}</select></label><label>Position<select name="position" required>{["Main Leader","Assistant Leader","Secretary","Treasurer","Coordinator","Department Leader"].map((position) => <option key={position}>{position}</option>)}</select></label><label>Start date<input name="startsOn" type="date" /></label><label className="form-span">Responsibilities<textarea name="responsibilities" /></label><label className="form-span">Notes<textarea name="notes" /></label></div><div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setLeaderOpen(false)}>Cancel</button><button className="add-button">Assign Leader</button></div></form></div>}
    {groupOpen && selected && <div className="modal-backdrop"><form className="member-modal" onSubmit={(event) => void createGroup(event)}><div className="modal-header"><div><span className="eyebrow">Ministry organization</span><h2>Create group</h2></div><button type="button" className="icon-button" onClick={() => setGroupOpen(false)}><X size={19} /></button></div><div className="form-grid"><label>Name<input name="name" required /></label><label>Leader<select name="leaderId"><option value="">No leader</option>{members.map((member) => <option key={member.memberId} value={member.memberId}>{member.name}</option>)}</select></label><label>Meeting schedule<input name="meetingSchedule" /></label><label>Location<input name="location" /></label><label>Capacity<input name="capacity" type="number" min="1" /></label><label className="form-span">Description<textarea name="description" /></label></div><div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setGroupOpen(false)}>Cancel</button><button className="add-button">Create Group</button></div></form></div>}
    {activityOpen && selected && <div className="modal-backdrop"><form className="member-modal" onSubmit={(event) => void createActivity(event)}><div className="modal-header"><div><span className="eyebrow">Ministry activity</span><h2>Create activity</h2></div><button type="button" className="icon-button" onClick={() => setActivityOpen(false)}><X size={19} /></button></div><div className="form-grid"><label>Name<input name="name" required /></label><label>Activity type<input name="activityType" /></label><label>Start date and time<input name="startsAt" type="datetime-local" required /></label><label>End date and time<input name="endsAt" type="datetime-local" /></label><label>Location<input name="location" /></label><label>Responsible leader<select name="responsibleLeaderId"><option value="">No leader selected</option>{leaders.filter((leader) => leader.status === "ACTIVE").map((leader) => <option key={leader.memberId} value={leader.memberId}>{leader.name}</option>)}</select></label><label>Capacity<input name="capacity" type="number" min="1" /></label><label>Status<select name="status"><option value="PLANNED">Planned</option><option value="CONFIRMED">Confirmed</option><option value="IN_PROGRESS">In progress</option><option value="COMPLETED">Completed</option><option value="CANCELLED">Cancelled</option></select></label><label className="form-span">Description<textarea name="description" /></label></div><div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setActivityOpen(false)}>Cancel</button><button className="add-button">Create Activity</button></div></form></div>}
    {attendanceOpen && selected && <div className="modal-backdrop"><form className="member-modal attendance-modal" onSubmit={(event) => void recordAttendance(event)}><div className="modal-header"><div><span className="eyebrow">Meeting attendance</span><h2>Record attendance</h2></div><button type="button" className="icon-button" onClick={() => setAttendanceOpen(false)}><X size={19} /></button></div><div className="form-grid"><label>Session title<input name="title" required /></label><label>Session date and time<input name="sessionAt" type="datetime-local" required /></label><label>Activity<select name="activityId"><option value="">No linked activity</option>{activities.map((activity) => <option key={String(activity.id)} value={String(activity.id)}>{String(activity.name)}</option>)}</select></label><label>Location<input name="location" /></label></div><div className="attendance-roster">{members.filter((member) => !member.inherited).map((member) => <div key={member.memberId}><div className="member-cell"><div className="avatar">{initials(member.name)}</div><div><div className="member-name">{member.name}</div><div className="member-id">{member.memberNumber}</div></div></div><select name={`status-${member.memberId}`} defaultValue="PRESENT"><option value="PRESENT">Present</option><option value="ABSENT">Absent</option><option value="EXCUSED">Excused</option><option value="LATE">Late</option></select></div>)}</div><div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setAttendanceOpen(false)}>Cancel</button><button className="add-button">Save Attendance</button></div></form></div>}
    {fieldOpen && selected && <div className="modal-backdrop"><form className="member-modal" onSubmit={(event) => void createField(event)}><div className="modal-header"><div><span className="eyebrow">Custom attribute</span><h2>Add ministry field</h2></div><button type="button" className="icon-button" onClick={() => setFieldOpen(false)}><X size={19} /></button></div><div className="form-grid"><label>Field key<input name="key" required /></label><label>Label<input name="label" required /></label><label>Type<select name="type"><option value="TEXT">Text</option><option value="NUMBER">Number</option><option value="DATE">Date</option><option value="BOOLEAN">Boolean</option><option value="DROPDOWN">Dropdown</option></select></label><label>Sort order<input name="sortOrder" type="number" defaultValue="0" /></label><label className="form-span">Dropdown options<input name="options" placeholder="Option 1, Option 2" /></label><label className="form-span"><input type="checkbox" name="required" /> Required field</label></div><div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setFieldOpen(false)}>Cancel</button><button className="add-button">Add Field</button></div></form></div>}
  </div>;
}

function MemberTable({ members, loading, onMemberClick }: { members: Member[]; loading: boolean; onMemberClick?: (member: Member) => void }) {
  if (loading) return <div className="table-state">Loading member records…</div>;
  if (!members.length) return <div className="table-state"><Users size={24} /><strong>No members to show</strong><span>New registrations will appear here.</span></div>;
  return <div className="table-scroll"><table><thead><tr><th>Member</th><th>Phone</th><th>Gender</th><th>District</th><th>Ministries</th><th>Status</th><th>Joined</th></tr></thead><tbody>{members.map((m) => <tr key={m.id}><td>{onMemberClick ? <button type="button" className="member-table-open" onClick={() => onMemberClick(m)} aria-label={`Open profile for ${m.firstName} ${m.lastName}`}><div className="member-cell"><div className="avatar">{initials(`${m.firstName} ${m.lastName}`)}</div><div><div className="member-name">{m.firstName} {m.middleName ? `${m.middleName} ` : ""}{m.lastName}</div><div className="member-id">{m.memberNumber} · View profile</div></div></div></button> : <div className="member-cell"><div className="avatar">{initials(`${m.firstName} ${m.lastName}`)}</div><div><div className="member-name">{m.firstName} {m.middleName ? `${m.middleName} ` : ""}{m.lastName}</div><div className="member-id">{m.memberNumber}</div></div></div>}</td><td>{m.phone || "—"}</td><td>{titleCase(m.gender)}</td><td>{m.district || "—"}</td><td>{m.ministryNames?.join(", ") || "—"}</td><td><span className={`status ${m.status.toLowerCase()}`}>{titleCase(m.status)}</span></td><td>{m.joinedAt ? new Date(`${m.joinedAt}T00:00:00`).toLocaleDateString() : "—"}</td></tr>)}</tbody></table></div>;
}

type ModuleView = Exclude<View, "dashboard" | "members">;
type GuideStep = { title: string; detail: string };
type ModuleGuide = {
  title: string;
  description: string;
  icon: typeof Users;
  roles: string[];
  fields: string[];
  steps: GuideStep[];
  capabilities: Array<{ title: string; detail: string }>;
  outcome: string;
};

function ModulePage({ view, demoMode }: { view: ModuleView; demoMode: boolean }) {
  const modules: Record<ModuleView, ModuleGuide> = {
    visitors: {
      title: "Visitors", description: "Register first-time guests and make sure agreed follow-ups are owned and completed.", icon: UserRoundPlus,
      roles: ["Welcome team", "Follow-up coordinator", "Membership clerk"],
      fields: ["Name and preferred contact details", "Visit date, service or event", "Contact consent and preferred contact method", "Assigned staff member, due date and follow-up status"],
      steps: [
        { title: "Record the visit", detail: "Capture only details the visitor agrees to share, note when and how they visited, and check for an existing profile before creating another." },
        { title: "Assign a follow-up", detail: "Choose an owner, contact method and due date. The coordinator's queue groups items by due date and status." },
        { title: "Resolve or connect", detail: "Record the contact outcome. If the person chooses to join, review the details and link or convert the visitor record to a member profile." },
      ],
      capabilities: [
        { title: "Visitor history", detail: "See visits and follow-up attempts together so authorized staff can continue a conversation without duplicate records." },
        { title: "Follow-up queue", detail: "Sort assigned tasks into due, upcoming and completed work, with a clear next action for each visitor." },
        { title: "Member handoff", detail: "Carry approved contact information forward when a visitor becomes a member, while preserving the original visit history." },
      ],
      outcome: "Each visitor has a traceable visit history and, when consent is given, a named owner for the next contact.",
    },
    ministries: {
      title: "Ministries", description: "Organize ministry teams, leadership, and each member's current or past assignment.", icon: Church,
      roles: ["Church administrator", "Ministry coordinator", "Ministry leader"],
      fields: ["Ministry name, description and status", "Leader and leadership term", "Member, assigned role and start date", "End date and reason when an assignment changes"],
      steps: [
        { title: "Set up a ministry", detail: "Create its name and description, choose a leader, and mark whether the ministry is active." },
        { title: "Assign members", detail: "Find a member in the central directory, add their ministry role and start date, and prevent duplicate active assignments." },
        { title: "Review changes", detail: "Transfer or end assignments rather than erasing history. Leaders review the current roster and update membership when responsibilities change." },
      ],
      capabilities: [
        { title: "Team directory", detail: "Browse ministries by active status and see the leader and current roster for each team." },
        { title: "Member assignments", detail: "A member can serve in more than one ministry, with a distinct role and dates for each assignment." },
        { title: "Leadership history", detail: "Retain past leaders and assignment dates for continuity and later review." },
      ],
      outcome: "Leaders can see an accurate current roster, while administrators retain a history of team and role changes.",
    },
    care: {
      title: "Pastoral Care", description: "Coordinate private care cases, appointments, and follow-up actions with restricted access.", icon: HeartHandshake,
      roles: ["Pastoral care lead", "Assigned caregiver", "Authorized pastor"],
      fields: ["Linked member and care category", "Priority, assigned caregiver and next appointment", "Restricted case notes and action history", "Case status, outcome and follow-up date"],
      steps: [
        { title: "Open a care case", detail: "Confirm the person's identity, record the reason for care at an appropriate level of detail, and set its priority." },
        { title: "Assign and schedule", detail: "Assign an authorized caregiver, agree on the next action, and record a visit or follow-up date." },
        { title: "Document and close", detail: "Add confidential notes after each interaction, set a follow-up when needed, and close the case with an outcome when care is complete." },
      ],
      capabilities: [
        { title: "Confidential case access", detail: "Only specifically authorized pastoral roles should be able to view or update sensitive case information." },
        { title: "Visit and counseling schedule", detail: "See upcoming appointments and overdue follow-ups by assigned caregiver and priority." },
        { title: "Case continuity", detail: "Keep decisions, actions and outcomes together so an authorized caregiver can understand the next step." },
      ],
      outcome: "Open cases have a responsible caregiver and a next step, with sensitive notes available only to authorized users.",
    },
    journey: {
      title: "Spiritual Journey", description: "Support a person's requested next steps from first faith conversations through discipleship and integration.", icon: Activity,
      roles: ["Discipleship coordinator", "Assigned mentor", "Authorized pastor"],
      fields: ["Linked person and current journey stage", "Milestone, completion date and mentor", "Lesson or course progress", "Agreed next step and review date"],
      steps: [
        { title: "Start a journey record", detail: "Link the record to the correct member or visitor and capture the stage and next step the person has agreed to pursue." },
        { title: "Assign a mentor", detail: "Choose an authorized mentor, set a check-in date, and enroll the person in the relevant discipleship pathway if applicable." },
        { title: "Review milestones", detail: "Update lesson progress and milestones such as baptism preparation or church integration, then agree on the next step together." },
      ],
      capabilities: [
        { title: "Follow-up timeline", detail: "See stage changes, mentor assignments and completed milestones in chronological order." },
        { title: "Discipleship pathways", detail: "Organize lessons or courses into a pathway and track progress without assuming a person has completed a step." },
        { title: "Baptism and integration", detail: "Record preparation and integration milestones, with dates and follow-up ownership." },
      ],
      outcome: "Mentors and coordinators can see the agreed next step and journey progress without losing its history.",
    },
    activities: {
      title: "Activities", description: "Plan church events and manage participant registration from announcement through close-out.", icon: CalendarDays,
      roles: ["Activity organizer", "Ministry leader", "Communications staff"],
      fields: ["Title, category, description and status", "Start/end time, venue and capacity", "Registration window and participant contact", "Consent, cancellation details and report filters"],
      steps: [
        { title: "Draft the activity", detail: "Enter the event details, organizer, venue, dates and any capacity or registration requirements." },
        { title: "Publish registration", detail: "Review the information, open registration for the chosen dates, and share the approved activity details." },
        { title: "Manage participants", detail: "Review registrations, handle changes or cancellations, and contact participants about relevant updates." },
        { title: "Close and report", detail: "Close registration, record the final activity status, and export a participant report for authorized organizers." },
      ],
      capabilities: [
        { title: "Activity calendar", detail: "Browse planned, open, completed and cancelled activities by date and category." },
        { title: "Participant registration", detail: "Track registration and cancellation status without duplicating member contact details where a member record exists." },
        { title: "Activity reports", detail: "Filter participant lists by activity and export only the details needed by the organizer." },
      ],
      outcome: "Organizers can publish an event, manage its participant list, and close it with a clear status and report.",
    },
    administration: {
      title: "Administration", description: "Control user access and leadership appointments, and review accountability records for sensitive changes.", icon: Shield,
      roles: ["System administrator", "Church administrator", "Authorized auditor"],
      fields: ["User identity and account status", "Assigned role and church scope", "Leadership position and appointment dates", "Audit actor, action, timestamp and target"],
      steps: [
        { title: "Provision an account", detail: "Invite or create the correct user identity, then assign only the role and church scope needed for their work." },
        { title: "Maintain appointments", detail: "Record leadership positions with start and end dates so current appointments are distinguishable from history." },
        { title: "Review access and audit", detail: "Periodically verify active accounts and role assignments, then review audit entries for sensitive administrative changes." },
      ],
      capabilities: [
        { title: "Role-based access", detail: "Use named roles and server-enforced permissions to limit each account to approved functions." },
        { title: "Leadership appointments", detail: "Keep a dated record of who held each leadership position and when the appointment changed." },
        { title: "Audit history", detail: "Record who changed sensitive information, what record was affected and when the action occurred." },
      ],
      outcome: "Administrators can demonstrate who has access and review a traceable history of important changes.",
    },
    finance: {
      title: "Finance", description: "Record church income and expenses, compare activity with budgets, and require review for controlled transactions.", icon: CircleDollarSign,
      roles: ["Treasurer", "Finance officer", "Independent approver"],
      fields: ["Transaction date, fund and category", "Income or expense, amount and currency", "Reference, description and supporting document", "Budget period, preparer and approval status"],
      steps: [
        { title: "Enter a transaction", detail: "Record the date, amount, fund, category and reference, then attach supporting documentation where policy requires it." },
        { title: "Review and reconcile", detail: "Compare entries with source documents and account statements; correct discrepancies with an auditable adjustment rather than deleting history." },
        { title: "Approve and report", detail: "Route transactions through the required independent approval, then report totals against the selected budget period." },
      ],
      capabilities: [
        { title: "Income and expenses", detail: "Separate receipts and spending by fund and category for clear financial reporting." },
        { title: "Budgets and approvals", detail: "Compare actual totals with approved budget lines and show which transactions are pending review." },
        { title: "Restricted financial access", detail: "Limit transaction details and exports to assigned finance roles, with approval actions recorded." },
      ],
      outcome: "Finance staff can prepare traceable reports while separating entry, approval and access responsibilities.",
    },
    settings: {
      title: "Settings", description: "Configure church-wide defaults and policies that shape how records, access, and reports are handled.", icon: Settings,
      roles: ["Church administrator", "System administrator"],
      fields: ["Church name, contact details and locale", "Time zone, date format and regional preferences", "Configurable membership and ministry options", "Security policy and data-retention choices"],
      steps: [
        { title: "Review current configuration", detail: "See the active church profile and defaults before making changes, including which pages or records depend on each setting." },
        { title: "Update and validate", detail: "Change one setting at a time, validate allowed values, and preview the effect on forms and reports before applying it." },
        { title: "Record and communicate", detail: "Save the change with an audit entry, notify affected administrators, and retain prior values where rollback is required." },
      ],
      capabilities: [
        { title: "Church profile and locale", detail: "Set organization details, time zone and date conventions used throughout the application." },
        { title: "Configurable options", detail: "Manage approved membership statuses, ministry categories and other supported lists centrally." },
        { title: "Security and data tools", detail: "Review access policies and governed data operations with confirmations and an auditable history." },
      ],
      outcome: "Administrators can manage consistent church-wide defaults and understand the impact of a change before it is applied.",
    },
  };
  const item = modules[view];
  const Icon = item.icon;
  return <div className="content">
    <div className="page-header"><div><span className="eyebrow">{demoMode ? "DEMO PREVIEW · WORKFLOW GUIDE" : "ItoreroLink workflow guide"}</span><h1>{item.title}</h1><p>{item.description}</p></div></div>
    <section className="module-intro card">
      <span className="module-large-icon"><Icon size={24} /></span>
      <div><span className="guide-status">PLANNED WORKFLOW</span><h2>How {item.title.toLowerCase()} will work</h2><p>This guide describes the intended process. This page is not connected to a live workflow, and it does not save or change records.</p></div>
    </section>
    <section className="guide-overview">
      <article className="card guide-panel"><h2>Who uses this page</h2><div className="guide-tags">{item.roles.map((role) => <span key={role}>{role}</span>)}</div></article>
      <article className="card guide-panel"><h2>Information used</h2><ul className="guide-list">{item.fields.map((field) => <li key={field}>{field}</li>)}</ul></article>
    </section>
    <section className="card guide-workflow">
      <div className="guide-section-heading"><div><span className="eyebrow">Expected process</span><h2>How it works</h2></div><span>{item.steps.length} steps</span></div>
      <ol className="workflow-steps">{item.steps.map((step, index) => <li key={step.title}><span className="workflow-number">{index + 1}</span><div><h3>{step.title}</h3><p>{step.detail}</p></div></li>)}</ol>
    </section>
    <section className="guide-capabilities">
      <div className="guide-section-heading"><div><span className="eyebrow">Planned page features</span><h2>What this page will provide</h2></div></div>
      <div className="module-view">{item.capabilities.map((capability) => <article className="card module-card" key={capability.title}><span className="metric-icon blue"><Icon size={17} /></span><h3>{capability.title}</h3><p>{capability.detail}</p></article>)}</div>
    </section>
    <section className="card guide-outcome"><div><span className="eyebrow">Expected result</span><h2>What success looks like</h2><p>{item.outcome}</p></div></section>
    <div className="api-banner" role="note">Guide only — this module has no live forms, records, or API workflow yet. Do not enter real or sensitive information here.</div>
  </div>;
}

function EmptyState({ title, detail }: { title: string; detail: string }) {
  return <div className="empty-state"><CalendarHeart size={25} /><strong>{title}</strong><span>{detail}</span></div>;
}
