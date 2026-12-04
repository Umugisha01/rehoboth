# ItoreroLink

ItoreroLink is a React/TypeScript frontend and Spring Boot API backed by PostgreSQL. This guide explains how to create a local database, connect all three parts, or use Neon PostgreSQL.

## What is currently implemented

Working end to end:

- PostgreSQL schema migration for core church records and the planned modules.
- Session login, BCrypt password hashing, CSRF protection, and API authorization.
- Member registration, database-backed member directory search/status/gender filters, pagination, and CSV export. Selecting a member opens a full profile with personal/contact details, household and skills, ministry assignments, leadership and group history, ministry activities and attendance, youth information where linked, and membership status history.
- Dashboard summary counts, demographics, and recent members backed by PostgreSQL.
- Administration workflows for user account creation and maintenance, server-enforced role assignment, session revocation after access changes, cross-ministry leadership appointments, role/permission review, and searchable, date-filtered audit history with CSV export. An `AUDITOR` role has read-only audit access. Permission grants are displayed for review; changing authorization policy requires a reviewed server-side update. Migration V5 adds the auditor role.
- Visitors, Pastoral Care, and Spiritual Journey are database-backed workflows. Visitors supports consent-aware registration, visit and contact history, member matching/linking, follow-up ownership, filters and CSV export. Pastoral Care supports restricted case records, caregiver assignment, priority/status management and scheduled/completed follow-ups. Spiritual Journey supports member or visitor journey records, stage history, mentors, milestones, conversion/baptism records, discipleship programs, enrollments, lesson progress and CSV reports. Migration V6 adds visitor consent fields, role grants and journey history tables.
- Activities is a database-backed church event workflow using the existing `church_events` and `event_participants` records. It supports event creation/editing, ministry and organizer assignment, registration windows, capacity and waitlists, member/visitor registration, cancellation and automatic waitlist promotion, search/filtering, a month calendar, reports, and CSV exports. Migration V7 adds registration-window fields and grants the `ACTIVITY_COORDINATOR` role access. Ministries appears directly after Members in the navigation.

Attendance is no longer available in the interface or dashboard API. Existing attendance tables, permissions, and records are retained in the database; no attendance data is deleted.

The Ministries module is database-backed and includes dynamic ministry creation, parent/subministry relationships, central-directory member assignments, leadership history, groups, activities, attendance, custom fields, role-scoped access, audit records and CSV/print exports.
Demo preview is available from the sign-in screen in development and production. The Dashboard, Members, Ministries, Visitors, Pastoral Care, Spiritual Journey, Activities, and Administration modules use clearly labeled fictional records. Their forms, searches, filters, details, reports, exports, registrations, follow-ups, role changes, and leadership appointments are simulated in browser memory; changes remain available while navigating modules and reset when the preview is exited or the page is reloaded. Demo API requests are intercepted in the frontend and never reach the backend or database.

Children and youth are integrated into the Ministries structure: **Abana** contains the complete child profiles, Sunday School classes, guardians, authorized pickup, check-in/check-out, safeguarding notes and reports; **Urubyiruko** contains youth profiles linked to central members, youth groups, leadership, activities, attendance and reports. Standalone Children and Youth navigation entries have been removed.

Finance and Settings remain clearly labeled workflow guides rather than live record-management workflows. Notifications, imports, and member profile editing also do not save changes in the preview.

In authenticated mode, the Visitors, Pastoral Care, and Spiritual Journey workflows require an authorized role. Pastoral case notes are restricted to pastoral roles and should contain only information necessary for care. Visitor follow-up is blocked unless the visitor has given contact consent. Preview records in these modules are fictional and are not connected to real people or accounts.

## Requirements

- Windows PowerShell
- Node.js 20+
- Java 17+
- Maven 3.9+
- PostgreSQL 15+ and its `psql` command-line tool

## Option A: create a local database with the setup script

The script creates a PostgreSQL login and database (or reuses them if they already exist), grants the app login access, and saves local connection settings. It prompts for the PostgreSQL administrator password and securely prompts for a new app database password. It does not store the PostgreSQL administrator password.

Open PowerShell in the project directory:

```powershell
Set-Location D:\another\CHURCH
.\scripts\setup-local-db.ps1
```

Defaults:

- PostgreSQL server: `localhost:5432`
- Database: `itorerolink`
- Application database login: `itorerolink_app`
- PostgreSQL administrator login: `postgres`

The script asks for the `postgres` administrator password. If your administrator role has a different name, supply it:

```powershell
.\scripts\setup-local-db.ps1 -AdminUser my_postgres_admin
```

You can also change the database or app login:

```powershell
.\scripts\setup-local-db.ps1 -DatabaseName itorerolink_dev -AppUser itorerolink_dev_app
```

It saves the application connection settings in `.local\itorerolink-env.ps1`. That file contains the app database password in reversible Base64 form, is excluded by `.gitignore`, and has Windows folder permissions restricted to the current user. It is **not encrypted**: keep it private and do not send or commit it.

If PowerShell blocks the script because of the current execution policy, run this once in that PowerShell window, then rerun the script:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
```

If `psql` cannot be found, install PostgreSQL command-line tools or add the PostgreSQL `bin` folder (for example `C:\Program Files\PostgreSQL\18\bin`) to `PATH`, then open a new PowerShell window.

## Option B: use Neon PostgreSQL

The local database script is for a PostgreSQL server you administer; it does not provision Neon resources.

1. Sign in to Neon and create a project and branch.
2. In the Neon project dashboard, open **Connect** and choose the branch, database, and database role.
3. Copy the PostgreSQL connection details. Use the JDBC URL/host and database in `DATABASE_URL`, the displayed role name in `DATABASE_USERNAME`, and that role's password in `DATABASE_PASSWORD`.
4. Ensure the JDBC URL uses TLS, for example by including `sslmode=require` in its query options. Do not use the local script's `sslmode=disable` value with Neon.
5. Keep the connection details in your private password manager or deployment secret store. Never paste them into source files, screenshots, chat, or commits.

The exact Connect-panel labels and URL format can change. If Neon supplies a standard `postgresql://` URL, convert it to JDBC form by replacing the scheme with `jdbc:postgresql://`; keep its host, database path, and TLS query parameters. Put the username and password in their separate environment variables rather than hard-coding them in the URL.

## Configure and run the complete local stack

### 1. Start the backend and apply migrations

Open a PowerShell terminal in the project directory. Load the settings created by the local setup script (skip this and set the variables yourself when using Neon):

```powershell
Set-Location D:\another\CHURCH
. .\.local\itorerolink-env.ps1
```

Set the first administrator credentials for ItoreroLink. This is the **application login**, not the PostgreSQL administrator login:

```powershell
$env:BOOTSTRAP_ADMIN_EMAIL = "admin@example.org"
$env:BOOTSTRAP_ADMIN_PASSWORD = "choose-a-unique-password-at-least-12-characters"
$env:BOOTSTRAP_ADMIN_NAME = "ItoreroLink Administrator"
$env:FRONTEND_ORIGIN = "http://localhost:5173"
$env:COOKIE_SECURE = "false"
```

Then start Spring Boot:

```powershell
Set-Location D:\another\CHURCH\backend
mvn spring-boot:run
```

On startup, Flyway applies the schema migration to the configured PostgreSQL database. The application admin account is inserted only when its email does not already exist. There is no default password. If you have already created an admin account, changing the bootstrap environment variables does **not** reset its password.

Confirm the API and database connection in another PowerShell window:

```powershell
Invoke-RestMethod http://localhost:8080/api/health
```

Expected response:

```text
status
------
ok
```

If startup fails, check that PostgreSQL is reachable and the database URL, username, and password are correct. Do not share the resulting connection URL because it may contain private infrastructure details.

### 2. Start the frontend

Open a second PowerShell terminal:

```powershell
Set-Location D:\another\CHURCH
npm install
npm run dev
```

Open `http://localhost:5173` and sign in with `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_PASSWORD`. Vite forwards `/api` requests to `http://localhost:8080`; the browser does not connect directly to PostgreSQL.

### Install ItoreroLink on a phone or computer

The production frontend is an installable Progressive Web App (PWA). Deploy it to an HTTPS address, open that address in a supported browser, and choose **Install app** in ItoreroLink or the browser's install menu. On iPhone or iPad, open the site in Safari, tap **Share**, then choose **Add to Home Screen**. Once installed, ItoreroLink opens in its own app window without browser controls.

The service worker caches only the built frontend shell and static assets. Sign-in, the API, and church records still require an internet connection; API responses and sensitive records are not cached for offline use. The local Vite development server is for development and is not an installable production distribution.

## How the connections fit together

```text
Browser
  └── http://localhost:5173 (Vite / React)
        └── /api/* proxy → http://localhost:8080 (Spring Boot)
                              └── JDBC → PostgreSQL / Neon
```

| Connection | Configuration | Where it is used |
|---|---|---|
| Browser → frontend | `http://localhost:5173` | Open this URL in your browser |
| Frontend → API | Vite `/api` proxy to `http://localhost:8080` | `vite.config.ts`; no database credentials belong in the frontend |
| API → database | `DATABASE_URL`, `DATABASE_USERNAME`, `DATABASE_PASSWORD` | Backend process environment |
| API CORS origin | `FRONTEND_ORIGIN` | Set to the exact frontend origin |
| Admin bootstrap | `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_PASSWORD`, `BOOTSTRAP_ADMIN_NAME` | Creates the first ItoreroLink sign-in account if it does not exist |

PowerShell environment variables are scoped to that terminal process. Load `.local\itorerolink-env.ps1` and set the bootstrap variables in the same terminal where you run Maven. The `.env.example` file is a reference template; neither Maven nor Spring Boot automatically reads it.

## Test the implemented functionality

1. Sign in with the bootstrap ItoreroLink application account.
2. Register a member and check the returned member ID and member directory.
3. Search by name, member ID, phone, and email; try the status and gender filters and pagination.
4. Export the displayed directory page to CSV.
5. Confirm dashboard counts change after registering records; use the reporting period selector and refresh.
6. In Administration, create a non-admin test account, assign only its required role, and verify that the new account can sign in. Disable it and confirm its active sessions are revoked.
7. Review the Roles & access matrix, create and end a leadership appointment, then filter the Audit trail and export the visible entries.
8. As an authorized visitor coordinator, register a visitor with and without contact consent. Record additional visits, search the directory, and verify that follow-up cannot be recorded without consent. Link the visitor to an existing member; try a duplicate email match and confirm the API rejects creation of a duplicate member.
9. As an authorized pastor or pastoral-care lead, open a case for an existing member, assign a caregiver, add a follow-up, and mark it complete. Verify a case cannot be closed while follow-ups remain open. Sign out and confirm a user without a pastoral role cannot access the care endpoints.
10. As an authorized pastor or discipleship coordinator, start journeys for a member and a visitor, change stages, assign a mentor, record milestones, create a program and lessons, enroll a member, and update lesson attendance/completion. Link a visitor with an active journey to a member and verify the journey history remains accessible from that member profile.
11. As an administrator, pastor, or Activity Coordinator, create an activity, assign an organizer and ministry, configure its registration window and capacity, and add existing members/visitors. Verify duplicate registration is rejected, a full event waitlists new participants, and cancelling a registered participant promotes the next person. Check event status/date/ministry filters, calendar, reports, and CSV exports. Confirm an unauthorized role cannot access `/api/activities/**`.
12. To verify the API requires login, call `Invoke-RestMethod http://localhost:8080/api/dashboard` in a fresh terminal without a session; it should return HTTP 401.
13. Run the existing build checks:

```powershell
Set-Location D:\another\CHURCH
npm run build
mvn -f D:\another\CHURCH\backend\pom.xml test
```

There are currently no backend test classes, so `mvn test` verifies compilation but does not yet test module behavior. Database migrations and the new query paths should also be exercised against a configured PostgreSQL database.

### Preview the interface without database credentials (development only)

For a UI walkthrough, start the frontend with `npm run dev` and choose **Open demo preview — no login required** on the sign-in page. This button is only included in Vite development mode. It opens a clearly labeled preview using fictional sample data; adding a demo member changes browser memory only. Reloading or leaving preview discards those changes.

Demo preview does not disable or bypass API authentication. In the preview, the frontend does not call protected APIs. The backend remains authenticated and continues enforcing its normal authorization rules. Do not use demo preview to enter real member information.

## Currently available API

- `GET /api/health`
- `GET /api/auth/csrf`
- `POST /api/auth/login`
- `GET /api/auth/me`
- `POST /api/auth/logout`
- `GET /api/dashboard?period=week|month|year`
- `GET /api/members?search=&status=&gender=&page=0&size=20`
- `GET|POST /api/visitors`
- `GET /api/visitors/summary`
- `GET /api/visitors?search=&status=&due=ALL|OVERDUE|UPCOMING&page=0&size=20`
- `GET|PATCH /api/visitors/{id}`
- `POST /api/visitors/{id}/visits`, `/followups`, and `/convert`
- `GET|POST /api/pastoral-care`
- `GET /api/pastoral-care/summary` and `/api/pastoral-care/members?search=`
- `GET|PATCH /api/pastoral-care/{id}`
- `POST /api/pastoral-care/{id}/followups` and `PATCH /api/pastoral-care/{id}/followups/{followupId}`
- `GET /api/spiritual-journey/summary`, `/records`, `/people`, and `/programs`
- `POST /api/spiritual-journey/records` and `/programs`
- `GET|PATCH /api/spiritual-journey/records/{id}`
- `POST /api/spiritual-journey/records/{id}/milestones`, `/enrollments`, and `/conversion`
- `POST /api/spiritual-journey/programs/{id}/lessons`
- `PUT /api/spiritual-journey/enrollments/{enrollmentId}/lessons/{lessonId}`
- `GET /api/administration/overview`
- `GET|POST /api/administration/users`
- `PATCH /api/administration/users/{id}`
- `GET /api/administration/roles`
- `GET|POST /api/administration/leadership`
- `PATCH /api/administration/leadership/{id}`
- `GET /api/administration/audit?search=&action=&from=&to=&page=0&size=50`
- `POST /api/members`
- `GET /api/activities/summary`, `/events`, `/ministries`, `/people`, and `/reports`
- `GET|POST /api/activities/events`
- `GET|PUT /api/activities/events/{id}`
- `GET|POST /api/activities/events/{id}/participants`
- `PATCH /api/activities/events/{id}/participants/{type}/{personId}`

Authentication uses a server-side session cookie and CSRF tokens for state-changing requests. The backend checks authorization; hiding frontend controls alone is not treated as security.

## Before production

The app is not yet a complete production ChMS. Complete the missing module workflows and fine-grained permissions, add automated tests, perform a security review, configure HTTPS and secure cookies, set up backups and verify restores, monitoring, data-retention policies, and production secret management before using real member, child, pastoral-care, or financial data. In production, set `COOKIE_SECURE=true` and set `FRONTEND_ORIGIN` to the exact HTTPS frontend origin.
