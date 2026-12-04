# Simple Database Setup Guide (Itorero Rehoboth)

This guide shows the easiest way to create the PostgreSQL database and connect it to the system.

> **Good news:** You do **not** need to create tables manually. Once the database exists and you start the backend, **Flyway** automatically creates all tables for you.

---

## Before You Start

Make sure these are installed on your Windows PC:

- **PostgreSQL 15+** (remember the `postgres` password you set during installation)
- **Java 17+**
- **Maven 3.9+**
- **Node.js 20+**

---

## Method 1: Easiest Way (Automatic Setup Script)

The project already includes a script that creates the database, creates the database user, and saves your connection settings automatically.

### Step 1: Open PowerShell in the project folder

```powershell
Set-Location D:\another\CHURCH
```

### Step 2: Run the database setup script

```powershell
.\scripts\setup-local-db.ps1
```

*(If Windows says scripts are disabled, run this first, then run the command above again:)*

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
```

### Step 3: Follow the two password prompts

1. **Choose a new password** for the app user `itorerolink_app` *(must be at least 16 characters)*.
2. **Enter your `postgres` administrator password** *(the one you chose when installing PostgreSQL)*.

When it finishes:
- Database created: `itorerolink`
- Database user created: `itorerolink_app`
- Connection settings saved to: `.local\itorerolink-env.ps1`

---

## Method 2: Manual Way (Using pgAdmin or `psql`)

If you prefer creating the database yourself in **pgAdmin** or **SQL Shell (`psql`)**, run these commands:

1. Connect to PostgreSQL as `postgres` and run:

```sql
CREATE USER itorerolink_app;
CREATE DATABASE itorerolink OWNER itorerolink_app;
```

Set the new role's password privately: in `psql`, run `\password itorerolink_app` and follow the hidden prompts; in pgAdmin, set it in the role's password field. Do not put a real password in this guide or another project file.

2. Switch/connect to the new `itorerolink` database and run:

```sql
GRANT USAGE, CREATE ON SCHEMA public TO itorerolink_app;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO itorerolink_app;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO itorerolink_app;
```

3. Set these environment variables in PowerShell before starting the backend:

```powershell
$env:DATABASE_URL = "jdbc:postgresql://localhost:5432/itorerolink?sslmode=disable"
$env:DATABASE_USERNAME = "itorerolink_app"
$env:DATABASE_PASSWORD = (New-Object System.Net.NetworkCredential("", (Read-Host "App database password" -AsSecureString))).Password
```

---

## Step 4: Create All Tables & Start the Backend

Once the database is created (by Method 1 or Method 2), start the backend so it automatically verifies/applies tables and creates your first admin login:

```powershell
Set-Location D:\another\CHURCH
.\scripts\start-backend.ps1 -AdminEmail "admin@rehoboth.org"
```

*(You will be prompted to type a password of at least 12 characters for your admin account. After the first time, you can simply run `.\scripts\start-backend.ps1` without `-AdminEmail`.)*

### Check that it worked

Open a second PowerShell window and run:

```powershell
Invoke-RestMethod http://localhost:8080/api/health
```

If you see `status: ok`, your database is connected and all tables are ready.

---

## Step 5: Start the Frontend

In that second PowerShell window:

```powershell
Set-Location D:\another\CHURCH
npm install
npm run dev
```

Open `http://localhost:5173` in your browser and sign in with the `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_PASSWORD` you set in Step 4.

---

## Common Problems & Quick Fixes

| Problem | Fix |
|---|---|
| `psql was not found` | Add PostgreSQL's `bin` folder (e.g. `C:\Program Files\PostgreSQL\16\bin`) to Windows `PATH`, then reopen PowerShell. |
| `running scripts is disabled` | Run `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass` in PowerShell first. |
| `Connection refused` to `localhost:5432` | Open Windows **Services** (`services.msc`) and make sure the `postgresql` service is **Running**. |
| `password authentication failed` | Re-run `.\scripts\setup-local-db.ps1` and check your `postgres` password. |
