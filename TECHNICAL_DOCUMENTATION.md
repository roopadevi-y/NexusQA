# NexusQA — Technical Documentation

**Version:** 2.0  
**Stack:** Node.js · Express · Playwright · Vanilla JS · JSON  
**Port:** 3333  

---

## Table of Contents

1. [Application Overview](#1-application-overview)
2. [System Architecture](#2-system-architecture)
3. [Technology Stack](#3-technology-stack)
4. [Project Structure](#4-project-structure)
5. [Frontend](#5-frontend)
6. [Backend (Server)](#6-backend-server)
7. [Data Store (Database)](#7-data-store-database)
8. [Authentication & Authorization](#8-authentication--authorization)
9. [Test Execution Engine](#9-test-execution-engine)
10. [Real-Time Streaming (SSE)](#10-real-time-streaming-sse)
11. [API Reference](#11-api-reference)
12. [Data Models](#12-data-models)
13. [Configuration](#13-configuration)
14. [LLM / AI Components](#14-llm--ai-components)
15. [Security Considerations](#15-security-considerations)
16. [Extending the Application](#16-extending-the-application)

---

## 1. Application Overview

NexusQA is a **web-based QA test automation runner** built to execute Playwright end-to-end test suites on demand. It provides a structured hierarchy to organise tests by Business Unit → Module → Functionality, with role-based access control so different teams only see the tests relevant to them.

### Key Capabilities

| Capability | Description |
|---|---|
| Test Execution | Trigger Playwright `.spec.ts` files via the browser UI |
| Live Streaming | Real-time terminal output streamed to the browser via SSE |
| Hierarchy Management | Admin-controlled BU → Module → Functionality tree |
| User Access Control | Module-level permissions per user |
| Run History | In-memory execution log with pass/fail/duration stats |
| Admin Panel | Full CRUD for BUs, Modules, Functionalities, and Users |

---

## 2. System Architecture

```
┌────────────────────────────────────────────────────────────┐
│                         BROWSER                            │
│                                                            │
│  ┌─────────────────────┐   ┌──────────────────────────┐   │
│  │   index.html        │   │   admin.html             │   │
│  │   (Runner UI)       │   │   (Admin Panel)          │   │
│  │                     │   │                          │   │
│  │  Login → BU pill    │   │  Login → CRUD tabs       │   │
│  │  → Module → Func    │   │  BU / Module / Func /    │   │
│  │  → Run Tests        │   │  Users / Settings        │   │
│  └────────┬────────────┘   └──────────┬───────────────┘   │
│           │  HTTP/SSE                 │  HTTP              │
└───────────┼───────────────────────────┼────────────────────┘
            │                           │
┌───────────▼───────────────────────────▼────────────────────┐
│                    EXPRESS SERVER (server.js)               │
│                    Node.js · Port 3333                      │
│                                                             │
│  ┌─────────────┐  ┌──────────────┐  ┌──────────────────┐  │
│  │ Public APIs │  │  Admin APIs  │  │   User Auth API  │  │
│  │ /api/config │  │ /api/admin/* │  │   /api/login     │  │
│  │ /api/run    │  │ (token-gated)│  │   /api/logout    │  │
│  │ /api/stream │  │              │  │   /api/me        │  │
│  │ /api/runs   │  │              │  │                  │  │
│  └──────┬──────┘  └──────┬───────┘  └──────────────────┘  │
│         │                │                                  │
│  ┌──────▼────────────────▼──────────────────────────────┐  │
│  │               In-Memory State                         │  │
│  │  runs[]  ·  activeRun  ·  adminTokens  ·  userTokens │  │
│  └──────────────────────────────────────────────────────┘  │
│                                                             │
│  ┌─────────────────────┐   ┌────────────────────────────┐  │
│  │   JSON File Store   │   │   Playwright Child Process │  │
│  │  data/config.json   │   │   npx playwright test ...  │  │
│  │  (BUs/Modules/Users)│   │   stdout/stderr → SSE      │  │
│  └─────────────────────┘   └────────────────────────────┘  │
└────────────────────────────────────────────────────────────┘
```

### Request Flow — Running a Test

```
User clicks "Run Tests"
       │
       ▼
POST /api/run  {environment, businessUnit, module, functionality, headed}
       │
       ▼
server.js validates → looks up func in config.json → gets specFile
       │
       ▼
spawn(npx playwright test <specFile> --reporter=dot)
       │
  ┌────┴────┐
  │ stdout  │──► pushLine() ──► SSE event: "output" ──► terminal UI
  │ stderr  │──► pushLine() ──► SSE event: "output" ──► terminal UI
  └────┬────┘
       │ on close
       ▼
parseResults() → update run record → SSE event: "complete" → UI finish
```

---

## 3. Technology Stack

| Layer | Technology | Version | Purpose |
|---|---|---|---|
| Runtime | Node.js | ≥18 | Server runtime |
| Web Framework | Express.js | ^4.19 | HTTP server & routing |
| Test Framework | Playwright | ^1.60 | E2E browser test runner |
| Frontend | Vanilla HTML/CSS/JS | ES2020 | No framework — zero build step |
| Data Store | JSON file (`fs` module) | — | Persistent configuration |
| Real-time | Server-Sent Events (SSE) | — | Live test output streaming |
| Process | `child_process.spawn` | Node built-in | Launch Playwright subprocess |
| Dev Server | Nodemon | ^3.1 | Auto-restart on file changes |
| **LLM / AI** | **None** | — | Not used in this application |

---

## 4. Project Structure

```
TestRunner-App/
│
├── server.js                  # Express backend — all API routes
├── package.json               # Dependencies & npm scripts
│
├── public/                    # Static files served by Express
│   ├── index.html             # Runner UI (login + test launcher)
│   └── admin.html             # Admin panel (CRUD management)
│
├── data/
│   └── config.json            # Persistent data store (BUs, Users, etc.)
│
├── *.spec.ts                  # Playwright spec files (in root dir)
│   ├── V1-complaint-registration.spec.ts
│   ├── V2-without-sc-registration.spec.ts
│   ├── ComplaintTypConfig.spec.ts
│   ├── StatusWorkflow.spec.ts
│   └── V1.0EventE2E.spec.ts   # (and any future uploads)
│
├── node_modules/              # npm dependencies
└── playwright.config.ts       # (if present) Playwright global config
```

---

## 5. Frontend

NexusQA uses **zero build-step, framework-free** frontend code. Both pages are self-contained HTML files with embedded CSS and JavaScript, served as static files by Express.

### 5.1 Runner — `public/index.html`

**Purpose:** The main interface for QA engineers to select and run tests.

#### Page Lifecycle

```
Page Load
    │
    ▼
Show Login Overlay
    │
    ▼  POST /api/login
Validate credentials on server
    │
    ▼
Store { token, user } in JS variables
    │
    ▼
GET /api/config  →  filter by user.allowedModules
    │
    ▼
Render BU pills → Module dropdown → Functionality dropdown
    │
    ▼
User selects BU + Module + Functionality + Environment
    │
    ▼
POST /api/run  →  open EventSource /api/stream/:runId
    │
    ▼
Stream output to terminal panel  →  finishRun() on "complete" event
```

#### Key UI Components

| Component | Element ID | Description |
|---|---|---|
| Login overlay | `#loginOverlay` | Full-screen login, hidden after auth |
| BU pills | `#buPills` | Clickable pills per Business Unit |
| Module dropdown | `#selModule` | Filtered by selected BU |
| Functionality dropdown | `#selFunc` | Filtered by selected Module |
| Environment selector | `#selEnv` | Stage / Dev / Prod |
| Browser mode | `#selHeaded` | Headless (CI) or Headed (debug) |
| Live terminal | `#terminalBody` | Streaming Playwright output |
| Progress bar | `#progressFill` | Animated fill during run |
| Results table | `#runsBody` | All run history for the session |
| Stats cards | `.stat-card` | Total runs, pass rate, last status, avg duration |

#### Permission Filtering (client-side)

```javascript
function filterConfigForUser(fullConfig) {
  // Admin and full-access users → see everything
  if (user.role === 'admin' || user.access === 'full') return fullConfig;

  // Restricted users → filter BUs and Modules
  const allowed = new Set(user.allowedModules);  // e.g. ["CIS/CSC", "GIM/ICCC"]
  return {
    businessUnits: fullConfig.businessUnits
      .map(bu => ({
        ...bu,
        modules: bu.modules.filter(m =>
          allowed.has(`${bu.id}/${m.id}`) || allowed.has(`${bu.id}/*`)
        )
      }))
      .filter(bu => bu.modules.length > 0)
  };
}
```

---

### 5.2 Admin Panel — `public/admin.html`

**Purpose:** Configuration management for admins only.

#### Tabs

| Tab | What it manages |
|---|---|
| 🏢 Business Units | Add / Edit / Delete top-level BUs (AMI, CIS, GIM, …) |
| 📦 Modules | Add / Edit / Delete modules within a BU (CSC, ICCC, …) |
| 🔧 Functionalities | Add / Edit / Delete spec mappings within a Module |
| 👤 Users | Add / Edit / Delete users with module-level access |
| 🔑 Settings | Change admin password |

#### Spec File Upload Flow

```
Admin clicks upload area
    │
    ▼
<input type="file" accept=".spec.ts"> → FileReader.readAsText()
    │
    ▼
Count tests: match /\btest\s*\(/g + /\bit\s*\(/g
    │
    ▼
Auto-fill TEST COUNT field
    │
    ▼
Admin clicks Save
    │
    ▼
POST /api/admin/upload-spec  { filename, content }  → saved to SPEC_DIR
POST /api/admin/business-units/:buId/modules/:modId/functionalities  → config saved
```

#### Permission Tree (Users tab)

When creating/editing a user with **Restricted** access, a dynamic BU/Module checkbox tree is rendered:

```
☑ AMI  (Advanced Metering Infrastructure)
    ☐  UHES
    ☑  MDMS
    ☐  SPM
☑ CIS  (Customer Information System)
    ☑  CSC
☐ GIM  (Geographic Information Management)
    ☐  ICCC
    ☐  RBAC
    ☐  Field Team App
```

Checking a BU header checks all its child modules. The resulting `allowedModules` array is stored as `["AMI/MDMS", "CIS/CSC"]`.

---

## 6. Backend (Server)

**File:** `server.js`  
**Framework:** Express 4.x  
**Entry:** `node server.js` or `npm start`

### 6.1 Startup Sequence

```
1. Load express, fs, crypto, child_process, path, os
2. Determine NPX binary (npx.cmd on Windows, npx on Unix)
3. Define ENVIRONMENTS object (Stage/Dev/Prod credentials)
4. Define helper functions: loadConfig(), saveConfig(), findFunctionality()
5. Initialise in-memory stores: runs[], activeRun, sseClients, adminTokens, userTokens
6. Register middleware: express.json({ limit: '10mb' }), express.static('./public')
7. Register all API routes
8. app.listen(3333)
```

### 6.2 Middleware

| Middleware | Config | Purpose |
|---|---|---|
| `express.json()` | `limit: '10mb'` | Parse JSON bodies (large limit for spec file upload) |
| `express.static()` | `./public` | Serve index.html and admin.html |
| `requireAdmin` | Custom | Validate `X-Admin-Token` header for admin routes |

### 6.3 Environment Configuration

Defined as a hardcoded object in `server.js`. **Credentials are not stored in config.json.**

```javascript
const ENVIRONMENTS = {
  Stage: { baseUrl: 'https://stage.mpower.in', username: 'test', password: 'Product@321#', ready: true  },
  Dev:   { baseUrl: 'https://dev.mpower.in',   username: '',     password: '',             ready: false },
  Prod:  { baseUrl: 'https://prod.mpower.in',  username: '',     password: '',             ready: false },
};
```

`ready: false` environments are blocked at run time — the server returns HTTP 400 if selected.

### 6.4 In-Memory State

| Variable | Type | Lifespan | Purpose |
|---|---|---|---|
| `runs[]` | Array | Server process | All test run records (summary + output lines) |
| `activeRun` | Object / null | Per run | Currently executing run; blocks new runs |
| `sseClients` | Map | Per connection | `runId → res` for SSE |
| `adminTokens` | Set | 8 hours | Valid admin session tokens |
| `userTokens` | Map | 8 hours | `token → userId` for runner sessions |

> ⚠ In-memory state is lost on server restart. Run history is not persisted to disk.

---

## 7. Data Store (Database)

NexusQA uses a **flat JSON file** as its database. There is no SQL, MongoDB, or any other database engine.

**File:** `data/config.json`  
**Read:** `fs.readFileSync()` on every API call (always fresh)  
**Write:** `fs.writeFileSync()` after every mutation (atomic per call)

### Why a JSON file?

- Zero additional dependencies
- Human-readable and manually editable
- Suitable for the scale (tens of BUs, modules, users — not millions of rows)
- No migration scripts needed

### Schema Overview

```json
{
  "businessUnits": [
    {
      "id": "CIS",
      "name": "CIS",
      "description": "Customer Information System",
      "modules": [
        {
          "id": "CSC",
          "name": "CSC",
          "description": "Customer Service Center",
          "functionalities": [
            {
              "id": "func-abc123",
              "name": "Complaint Registration (V1)",
              "description": "...",
              "specFile": "V1-complaint-registration.spec.ts",
              "tests": 16
            }
          ]
        }
      ]
    }
  ],
  "users": [
    {
      "id": "u001",
      "username": "admin",
      "password": "Admin@123",
      "role": "admin",
      "name": "Administrator",
      "email": "",
      "access": "full",
      "allowedModules": [],
      "createdAt": "2024-01-01T00:00:00.000Z"
    }
  ],
  "adminPassword": "Admin@123"
}
```

### Concurrency Note

`fs.readFileSync` + `fs.writeFileSync` are synchronous. For a local single-user tool this is fine. In a multi-user production environment you would replace this with a proper database (SQLite, PostgreSQL, etc.) with transactional writes.

---

## 8. Authentication & Authorization

NexusQA has **two separate auth systems**:

### 8.1 Admin Authentication

| Aspect | Detail |
|---|---|
| Endpoint | `POST /api/admin/login` |
| Credential | Single shared admin password (stored in `config.json → adminPassword`) |
| Token store | `adminTokens` — a `Set<string>` in memory |
| Token header | `X-Admin-Token: <token>` |
| Token expiry | 8 hours (auto-deleted via `setTimeout`) |
| Protected routes | All `/api/admin/*` routes |

### 8.2 User Authentication

| Aspect | Detail |
|---|---|
| Endpoint | `POST /api/login` |
| Credential | Username + password from `config.json → users[]` |
| Token store | `userTokens` — a `Map<token, userId>` in memory |
| Token header | `X-User-Token: <token>` (stored in JS variable, not cookie) |
| Token expiry | 8 hours |
| Protected routes | None currently — token used for identity only |

### 8.3 Authorization (Access Control)

Authorization is **client-side filtered** for the runner UI:

```
User logs in → server returns user object including:
  { role: "user", access: "restricted", allowedModules: ["GIM/CCC", "GIM/RBAC"] }
         │
         ▼
Browser calls GET /api/config (returns full tree, unfiltered)
         │
         ▼
filterConfigForUser() removes BUs/Modules the user has no access to
         │
         ▼
Only allowed options are rendered in the dropdown UI
```

> The server does not enforce module-level filtering on `/api/config`. It trusts the client filtering for UX, but the spec files themselves can only be run if the server can locate them in SPEC_DIR.

### 8.4 Role Summary

| Role | Admin Panel | Runner | Modules Visible |
|---|---|---|---|
| `admin` | ✅ Full access | ✅ All | All BUs and Modules |
| `user` (full) | ❌ | ✅ | All BUs and Modules |
| `user` (restricted) | ❌ | ✅ | Only `allowedModules` |

---

## 9. Test Execution Engine

### 9.1 How a Test Run Works

```javascript
const proc = spawn('npx.cmd', ['playwright', 'test', specFile, '--reporter=dot'], {
  cwd:   SPEC_DIR,          // TestRunner-App root
  env:   { ...process.env, TEST_ENV, BASE_URL, TEST_USERNAME, TEST_PASSWORD },
  shell: true,
  stdio: ['ignore', 'pipe', 'pipe'],
});
```

- `--reporter=dot` — minimal output (one character per test), avoids ANSI cursor-movement codes
- `shell: true` — required on Windows for `.cmd` files
- `FORCE_COLOR: '0'` — disables ANSI color codes in output
- Environment variables (`BASE_URL`, `TEST_USERNAME`, etc.) are injected per-environment

### 9.2 ANSI Stripping

Playwright emits ANSI escape codes for colors and cursor movement. These are stripped before sending to the browser:

```javascript
const ANSI_RE = /\x1b\[[0-9;]*[A-Za-z]|\x1b\][^\x07]*\x07|\r/g;
function stripAnsi(str) { return str.replace(ANSI_RE, ''); }
```

### 9.3 Result Parsing

After the process exits, pass/fail counts are extracted from the combined output:

```javascript
function parseResults(output) {
  const passed  = parseInt(output.match(/(\d+)\s+passed/)?.[1]  || '0');
  const failed  = parseInt(output.match(/(\d+)\s+failed/)?.[1]  || '0');
  const skipped = parseInt(output.match(/(\d+)\s+skipped/)?.[1] || '0');
  return { passed, failed, skipped, total: passed + failed + skipped };
}
```

### 9.4 Concurrency Control

Only **one test run at a time** is permitted. The `activeRun` variable gates this:

```javascript
if (activeRun) {
  return res.status(409).json({ error: 'A test run is already in progress.' });
}
```

### 9.5 SC Number Override

For the V1 Complaint Registration spec, a custom service connection number can be passed:

```javascript
...(scNumber ? { SC_NUMBER: scNumber } : {})
// spec reads: process.env.SC_NUMBER || '183212P471000141'
```

---

## 10. Real-Time Streaming (SSE)

NexusQA uses **Server-Sent Events (SSE)** to stream Playwright output to the browser in real time.

### How SSE Works Here

```
Browser                                    Server
   │                                          │
   │── GET /api/stream/:runId ───────────────►│
   │◄── HTTP 200 text/event-stream ───────────│
   │                                          │
   │          (Playwright running...)         │
   │◄── event: output  data: {...} ───────────│  stdout line
   │◄── event: output  data: {...} ───────────│  stderr line
   │◄── event: output  data: {...} ───────────│  ...
   │                                          │
   │          (Playwright exits)              │
   │◄── event: complete  data: {...} ─────────│  final stats
   │                                          │
   │  (browser closes EventSource)            │
```

### SSE Event Types

| Event | Payload | When |
|---|---|---|
| `output` | `{ type: "stdout"/"stderr", text: "...", ts: 1234 }` | Each line of Playwright output |
| `complete` | `{ status, passed, failed, skipped, total, duration }` | Run finished |

### Reconnect Support

If the browser reconnects to `/api/stream/:runId`, buffered `outputLines` are replayed, and if the run is already complete, a `complete` event is immediately sent.

---

## 11. API Reference

### Public Endpoints

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/api/config` | None | Returns full BU → Module → Functionality tree |
| `POST` | `/api/login` | None | User login → returns `{ token, user }` |
| `POST` | `/api/logout` | User token | Invalidates user session |
| `GET` | `/api/me` | User token | Returns current user info |
| `POST` | `/api/run` | None* | Starts a Playwright test run |
| `GET` | `/api/stream/:runId` | None | SSE stream for a run's output |
| `GET` | `/api/runs` | None | Returns run history (no outputLines) |
| `GET` | `/api/runs/:runId` | None | Returns single run with full outputLines |
| `GET` | `/api/health` | None | Server health + active run info |

> *`/api/run` is not token-gated but requires a valid functionality ID resolvable in config.json.

### Admin Endpoints (all require `X-Admin-Token`)

| Method | Path | Description |
|---|---|---|
| `POST` | `/api/admin/login` | Admin login → returns `{ token }` |
| `POST` | `/api/admin/logout` | Invalidate admin session |
| `PUT` | `/api/admin/password` | Change admin password |
| `POST` | `/api/admin/upload-spec` | Upload a `.spec.ts` file to SPEC_DIR |
| `GET` | `/api/admin/business-units` | List all BUs |
| `POST` | `/api/admin/business-units` | Create BU |
| `PUT` | `/api/admin/business-units/:buId` | Update BU |
| `DELETE` | `/api/admin/business-units/:buId` | Delete BU (cascades) |
| `GET` | `/api/admin/business-units/:buId/modules` | List modules in a BU |
| `POST` | `/api/admin/business-units/:buId/modules` | Create module |
| `PUT` | `/api/admin/business-units/:buId/modules/:modId` | Update module |
| `DELETE` | `/api/admin/business-units/:buId/modules/:modId` | Delete module |
| `GET` | `/api/admin/business-units/:buId/modules/:modId/functionalities` | List functionalities |
| `POST` | `/api/admin/business-units/:buId/modules/:modId/functionalities` | Create functionality |
| `PUT` | `/api/admin/business-units/:buId/modules/:modId/functionalities/:funcId` | Update functionality |
| `DELETE` | `/api/admin/business-units/:buId/modules/:modId/functionalities/:funcId` | Delete functionality |
| `GET` | `/api/admin/users` | List users (passwords excluded) |
| `POST` | `/api/admin/users` | Create user |
| `PUT` | `/api/admin/users/:userId` | Update user |
| `DELETE` | `/api/admin/users/:userId` | Delete user |

---

## 12. Data Models

### Business Unit

```typescript
interface BusinessUnit {
  id:          string;      // Uppercase key, e.g. "CIS"
  name:        string;      // Display name, e.g. "CIS"
  description: string;      // e.g. "Customer Information System"
  modules:     Module[];
}
```

### Module

```typescript
interface Module {
  id:              string;          // Uppercase key, e.g. "CSC"
  name:            string;          // Display name
  description:     string;
  functionalities: Functionality[];
}
```

### Functionality

```typescript
interface Functionality {
  id:          string;   // Generated: "func-" + 4 random hex bytes
  name:        string;   // e.g. "Complaint Registration (V1)"
  description: string;
  specFile:    string;   // Filename only: "V1-complaint-registration.spec.ts"
  tests:       number;   // Approximate test count (auto-detected on upload)
}
```

### User

```typescript
interface User {
  id:             string;    // Generated: "u" + 4 random hex bytes
  username:       string;    // Unique login name
  password:       string;    // Plaintext (see Security section)
  name:           string;    // Display name
  email:          string;
  role:           "admin" | "user";
  access:         "full" | "restricted";
  allowedModules: string[];  // e.g. ["CIS/CSC", "GIM/CCC"] — empty means all
  createdAt:      string;    // ISO 8601
}
```

### Run Record (in-memory only)

```typescript
interface RunRecord {
  runId:        string;    // 4 random hex bytes, uppercase
  environment:  string;    // "Stage" | "Dev" | "Prod"
  businessUnit: string;
  module:       string;
  functionality: string;
  specFile:     string;
  headed:       boolean;
  startTime:    string;    // ISO 8601
  endTime:      string | null;
  status:       "running" | "passed" | "failed" | "error";
  passed:       number;
  failed:       number;
  skipped:      number;
  total:        number;
  duration:     number;    // seconds
  outputLines:  { type: string; text: string; ts: number }[];
}
```

---

## 13. Configuration

### npm Scripts

```bash
npm start      # node server.js
npm run dev    # nodemon server.js  (auto-restart on change)
```

### Environment Variables (injected into Playwright process)

| Variable | Source | Purpose |
|---|---|---|
| `TEST_ENV` | Selected environment name | Available inside specs |
| `BASE_URL` | `ENVIRONMENTS[env].baseUrl` | Application URL to test against |
| `TEST_USERNAME` | `ENVIRONMENTS[env].username` | Login credential |
| `TEST_PASSWORD` | `ENVIRONMENTS[env].password` | Login credential |
| `SC_NUMBER` | User input (optional) | Override for V1 complaint spec |
| `FORCE_COLOR` | Hardcoded `"0"` | Disable ANSI colors in output |

### Adding a New Environment

Edit the `ENVIRONMENTS` object in `server.js`:

```javascript
UAT: {
  baseUrl:  'https://uat.mpower.in',
  username: 'uat_user',
  password: 'uat_password',
  ready:    true,
},
```

Then add `<option value="UAT">UAT</option>` to the `#selEnv` select in `index.html`.

---

## 14. LLM / AI Components

**NexusQA does not use any LLM, AI, or machine learning components.**

The application is entirely deterministic:
- Test counting uses regex pattern matching on spec file content (`/\btest\s*\(/g`)
- All routing and logic is hand-coded Express.js
- No API calls to OpenAI, Anthropic, Azure AI, or any other AI service
- No vector databases, embeddings, or model inference

---

## 15. Security Considerations

| Area | Current State | Production Recommendation |
|---|---|---|
| Passwords | Stored **plaintext** in config.json | Hash with `bcrypt` before storing |
| Tokens | Random hex strings in memory, 8hr expiry | Use JWT with proper signing key |
| Admin auth | Single shared password | Individual admin accounts |
| Config.json | World-readable on the filesystem | Restrict file permissions, encrypt secrets |
| Module access filtering | Client-side only | Enforce server-side on `/api/run` |
| HTTPS | Not configured (HTTP only) | Use HTTPS in production (nginx/TLS) |
| CORS | `Access-Control-Allow-Origin: *` on SSE | Restrict to known origins |
| Body limit | 10 MB (for spec upload) | Add rate limiting |

> NexusQA is designed as an **internal local tool**. For internet-facing deployment, address all items in the table above before go-live.

---

## 16. Extending the Application

### Add a new Business Unit / Module

Use the **Admin Panel → Business Units / Modules tab**. Changes take effect immediately — no restart needed.

### Add a new spec file / functionality

Use **Admin Panel → Functionalities tab → upload .spec.ts**. The file is copied into the `TestRunner-App` root directory and registered in config.json automatically.

### Persist run history across restarts

Currently run history is in-memory. To persist it:
1. Install `better-sqlite3` or use a JSON append file
2. Write a new run record to disk in the `proc.on('close', ...)` handler
3. Load history from disk in `loadHistory()` on startup

### Add a new environment

1. Add entry to `ENVIRONMENTS` in `server.js`
2. Add `<option>` to `#selEnv` in `index.html`
3. Restart server

### Replace JSON file with a real database

The two functions to update are:
- `loadConfig()` → query DB instead of `fs.readFileSync`
- `saveConfig(cfg)` → write to DB instead of `fs.writeFileSync`

All other code uses only these two functions to interact with data.

---

*NexusQA v2.0 — Internal QA Automation Platform*
