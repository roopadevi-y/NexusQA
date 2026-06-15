/**
 * QA Test Runner — Backend Server
 * Runs Playwright specs on demand and streams output to the frontend via SSE.
 *
 * Start: node server.js  (or npm start)
 * URL:   http://localhost:3333
 * Admin: http://localhost:3333/admin
 */

const express  = require('express');
const { spawn } = require('child_process');
const path     = require('path');
const crypto   = require('crypto');
const os       = require('os');
const fs       = require('fs');

// On Windows use npx.cmd; on Mac/Linux use npx
const NPX = os.platform() === 'win32' ? 'npx.cmd' : 'npx';

const app  = express();
const PORT = 3333;

// ── Spec files live in the same folder as server.js ──────────────────────────
const SPEC_DIR   = __dirname;
const CONFIG_FILE = path.join(__dirname, 'data', 'config.json');

// ── Environment config (URL + credentials) ────────────────────────────────────
const ENVIRONMENTS = {
  Stage: { baseUrl: 'https://stage.mpower.in', username: 'test', password: 'Product@321#', ready: true },
  Dev:   { baseUrl: 'https://dev.mpower.in',   username: '',     password: '',             ready: false },
  Prod:  { baseUrl: 'https://prod.mpower.in',  username: '',     password: '',             ready: false },
};

// ── Config helpers ────────────────────────────────────────────────────────────
function loadConfig() {
  try {
    return JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
  } catch {
    const def = getDefaultConfig();
    saveConfig(def);
    return def;
  }
}

function saveConfig(cfg) {
  fs.mkdirSync(path.dirname(CONFIG_FILE), { recursive: true });
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(cfg, null, 2), 'utf8');
}

function getDefaultConfig() {
  return { businessUnits: [], users: [], adminPassword: 'Admin@123' };
}

// Find functionality across all BUs/Modules by funcId
function findFunctionality(cfg, funcId) {
  for (const bu of cfg.businessUnits) {
    for (const mod of bu.modules) {
      const func = mod.functionalities.find(f => f.id === funcId);
      if (func) return { bu, mod, func };
    }
  }
  return null;
}

// ── In-memory results store ───────────────────────────────────────────────────
const runs      = [];
let   activeRun = null;

// ── SSE client registry ───────────────────────────────────────────────────────
const sseClients = new Map(); // runId → res

// ── Admin session tokens ──────────────────────────────────────────────────────
const adminTokens = new Set();

// ── User session tokens ───────────────────────────────────────────────────────
const userTokens = new Map(); // token → userId

// ─────────────────────────────────────────────────────────────────────────────
// Middleware
// ─────────────────────────────────────────────────────────────────────────────
app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// Admin auth middleware
function requireAdmin(req, res, next) {
  const token = req.headers['x-admin-token'];
  if (!token || !adminTokens.has(token)) {
    return res.status(401).json({ error: 'Unauthorized — admin login required' });
  }
  next();
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────
function sendSSE(runId, event, data) {
  const client = sseClients.get(runId);
  if (client) client.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

// eslint-disable-next-line no-control-regex
const ANSI_RE = /\x1b\[[0-9;]*[A-Za-z]|\x1b\][^\x07]*\x07|\r/g;
function stripAnsi(str) { return str.replace(ANSI_RE, ''); }

function parseResults(output) {
  const passed  = parseInt(output.match(/(\d+)\s+passed/)?.[1]  || '0');
  const failed  = parseInt(output.match(/(\d+)\s+failed/)?.[1]  || '0');
  const skipped = parseInt(output.match(/(\d+)\s+skipped/)?.[1] || '0');
  return { passed, failed, skipped, total: passed + failed + skipped };
}

// ─────────────────────────────────────────────────────────────────────────────
// Admin Panel route
// ─────────────────────────────────────────────────────────────────────────────
app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

// ─────────────────────────────────────────────────────────────────────────────
// API: public config (BU/Module/Functionality tree — no passwords)
// ─────────────────────────────────────────────────────────────────────────────
app.get('/api/config', (req, res) => {
  const cfg = loadConfig();
  res.json({ businessUnits: cfg.businessUnits });
});

// ─────────────────────────────────────────────────────────────────────────────
// API: stream live output
// ─────────────────────────────────────────────────────────────────────────────
app.get('/api/stream/:runId', (req, res) => {
  res.setHeader('Content-Type',  'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection',    'keep-alive');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.flushHeaders();

  const { runId } = req.params;
  sseClients.set(runId, res);

  const run = runs.find(r => r.runId === runId);
  if (run) {
    run.outputLines.forEach(line =>
      res.write(`event: output\ndata: ${JSON.stringify(line)}\n\n`)
    );
    if (run.status !== 'running') {
      res.write(`event: complete\ndata: ${JSON.stringify(run)}\n\n`);
    }
  }

  req.on('close', () => sseClients.delete(runId));
});

// ─────────────────────────────────────────────────────────────────────────────
// API: run history
// ─────────────────────────────────────────────────────────────────────────────
app.get('/api/runs', (req, res) => {
  res.json(runs.map(({ outputLines, ...r }) => r));
});

app.get('/api/runs/:runId', (req, res) => {
  const run = runs.find(r => r.runId === req.params.runId);
  run ? res.json(run) : res.status(404).json({ error: 'Run not found' });
});

// ─────────────────────────────────────────────────────────────────────────────
// API: start a test run
// ─────────────────────────────────────────────────────────────────────────────
app.post('/api/run', (req, res) => {
  if (activeRun) {
    return res.status(409).json({ error: 'A test run is already in progress. Please wait.' });
  }

  const { environment, businessUnit, module: moduleId, functionality: funcId, headed, scNumber } = req.body;

  if (!ENVIRONMENTS[environment]) {
    return res.status(400).json({ error: `Unknown environment: "${environment}"` });
  }
  if (!ENVIRONMENTS[environment].ready) {
    return res.status(400).json({ error: `"${environment}" environment is not configured yet. Only Stage is available.` });
  }

  const cfg = loadConfig();
  const found = findFunctionality(cfg, funcId);
  if (!found) {
    return res.status(400).json({ error: `Functionality "${funcId}" not found in configuration.` });
  }

  const { bu, mod, func } = found;
  const runId    = crypto.randomBytes(4).toString('hex').toUpperCase();
  const specFile = func.specFile;
  const isHeaded = headed === 'Yes';

  const run = {
    runId,
    environment,
    businessUnit: bu.name,
    module:       mod.name,
    functionality: func.name,
    specFile,
    headed:       isHeaded,
    startTime:    new Date().toISOString(),
    endTime:      null,
    status:       'running',
    passed:       0,
    failed:       0,
    skipped:      0,
    total:        0,
    duration:     0,
    outputLines:  [],
  };

  activeRun = run;
  runs.unshift(run);
  res.json({ runId, message: 'Test run started' });

  // ── Spawn Playwright ──────────────────────────────────────────────────────
  const playwrightArgs = ['playwright', 'test', specFile, '--reporter=dot'];
  if (isHeaded) playwrightArgs.push('--headed');

  const envCfg = ENVIRONMENTS[environment];
  const env = {
    ...process.env,
    TEST_ENV:      environment,
    BASE_URL:      envCfg.baseUrl,
    TEST_USERNAME: envCfg.username,
    TEST_PASSWORD: envCfg.password,
    FORCE_COLOR:   '0',
    PWDEBUG:       '',
    ...(scNumber ? { SC_NUMBER: scNumber } : {}),
  };

  console.log(`\n▶ [${runId}] ${environment} | ${bu.name} > ${mod.name} > ${func.name} | headed=${isHeaded}`);
  console.log(`  spec: ${specFile}`);

  const proc = spawn(NPX, playwrightArgs, {
    cwd: SPEC_DIR, env, shell: true, stdio: ['ignore', 'pipe', 'pipe'],
  });

  const pushLine = (text, type) => {
    const line = { type, text, ts: Date.now() };
    run.outputLines.push(line);
    sendSSE(runId, 'output', line);
  };

  proc.stdout.on('data', d => { const t = stripAnsi(d.toString('utf8')); if (t.trim()) pushLine(t, 'stdout'); });
  proc.stderr.on('data', d => { const t = stripAnsi(d.toString('utf8')); if (t.trim()) pushLine(t, 'stderr'); });

  proc.on('close', code => {
    run.endTime  = new Date().toISOString();
    run.status   = code === 0 ? 'passed' : 'failed';
    run.duration = Math.round((new Date(run.endTime) - new Date(run.startTime)) / 1000);
    const parsed = parseResults(run.outputLines.map(l => l.text).join(''));
    Object.assign(run, parsed);
    activeRun = null;
    console.log(`✔ [${runId}] Done — ${run.status} | ${run.passed}p ${run.failed}f ${run.duration}s`);
    sendSSE(runId, 'complete', { status: run.status, passed: run.passed, failed: run.failed, skipped: run.skipped, total: run.total, duration: run.duration });
    setTimeout(() => { const c = sseClients.get(runId); if (c) { c.end(); sseClients.delete(runId); } }, 3000);
  });

  proc.on('error', err => {
    pushLine(`\nERROR: ${err.message}\n`, 'stderr');
    run.status  = 'error';
    run.endTime = new Date().toISOString();
    run.duration = Math.round((new Date(run.endTime) - new Date(run.startTime)) / 1000);
    activeRun   = null;
    sendSSE(runId, 'complete', { status: 'error', error: err.message });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// API: server health
// ─────────────────────────────────────────────────────────────────────────────
app.get('/api/health', (req, res) => res.json({
  status:    'ok',
  activeRun: activeRun ? { runId: activeRun.runId, module: activeRun.module } : null,
  totalRuns: runs.length,
  specDir:   SPEC_DIR,
}));

// =============================================================================
// ADMIN APIs
// =============================================================================

// ── Upload spec file ──────────────────────────────────────────────────────────
app.post('/api/admin/upload-spec', requireAdmin, (req, res) => {
  const { filename, content } = req.body;
  if (!filename || !content) {
    return res.status(400).json({ error: 'filename and content are required' });
  }
  if (!filename.endsWith('.spec.ts')) {
    return res.status(400).json({ error: 'Only .spec.ts files are allowed' });
  }
  // Sanitise — no path traversal
  const safe = path.basename(filename);
  try {
    fs.writeFileSync(path.join(SPEC_DIR, safe), content, 'utf8');
    res.json({ filename: safe });
  } catch (err) {
    res.status(500).json({ error: `Could not save file: ${err.message}` });
  }
});

// ── Admin login ───────────────────────────────────────────────────────────────
app.post('/api/admin/login', (req, res) => {
  const { password } = req.body;
  const cfg = loadConfig();
  if (password !== cfg.adminPassword) {
    return res.status(401).json({ error: 'Incorrect admin password' });
  }
  const token = crypto.randomBytes(16).toString('hex');
  adminTokens.add(token);
  // Auto-expire token after 8 hours
  setTimeout(() => adminTokens.delete(token), 8 * 60 * 60 * 1000);
  res.json({ token });
});

app.post('/api/admin/logout', requireAdmin, (req, res) => {
  adminTokens.delete(req.headers['x-admin-token']);
  res.json({ ok: true });
});

// ── Change admin password ─────────────────────────────────────────────────────
app.put('/api/admin/password', requireAdmin, (req, res) => {
  const { newPassword } = req.body;
  if (!newPassword || newPassword.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters' });
  }
  const cfg = loadConfig();
  cfg.adminPassword = newPassword;
  saveConfig(cfg);
  res.json({ ok: true });
});

// ─── Business Units ───────────────────────────────────────────────────────────
app.get('/api/admin/business-units', requireAdmin, (req, res) => {
  res.json(loadConfig().businessUnits);
});

app.post('/api/admin/business-units', requireAdmin, (req, res) => {
  const { name, description } = req.body;
  if (!name) return res.status(400).json({ error: 'Name is required' });
  const cfg = loadConfig();
  if (cfg.businessUnits.find(b => b.id === name.toUpperCase())) {
    return res.status(409).json({ error: 'Business unit already exists' });
  }
  const bu = { id: name.toUpperCase(), name: name.toUpperCase(), description: description || '', modules: [] };
  cfg.businessUnits.push(bu);
  saveConfig(cfg);
  res.status(201).json(bu);
});

app.put('/api/admin/business-units/:buId', requireAdmin, (req, res) => {
  const cfg = loadConfig();
  const bu  = cfg.businessUnits.find(b => b.id === req.params.buId);
  if (!bu) return res.status(404).json({ error: 'Business unit not found' });
  if (req.body.name)        bu.name        = req.body.name;
  if (req.body.description !== undefined) bu.description = req.body.description;
  saveConfig(cfg);
  res.json(bu);
});

app.delete('/api/admin/business-units/:buId', requireAdmin, (req, res) => {
  const cfg = loadConfig();
  const idx = cfg.businessUnits.findIndex(b => b.id === req.params.buId);
  if (idx === -1) return res.status(404).json({ error: 'Business unit not found' });
  cfg.businessUnits.splice(idx, 1);
  saveConfig(cfg);
  res.json({ ok: true });
});

// ─── Modules ──────────────────────────────────────────────────────────────────
app.get('/api/admin/business-units/:buId/modules', requireAdmin, (req, res) => {
  const cfg = loadConfig();
  const bu  = cfg.businessUnits.find(b => b.id === req.params.buId);
  if (!bu) return res.status(404).json({ error: 'Business unit not found' });
  res.json(bu.modules);
});

app.post('/api/admin/business-units/:buId/modules', requireAdmin, (req, res) => {
  const { name, description } = req.body;
  if (!name) return res.status(400).json({ error: 'Name is required' });
  const cfg = loadConfig();
  const bu  = cfg.businessUnits.find(b => b.id === req.params.buId);
  if (!bu) return res.status(404).json({ error: 'Business unit not found' });
  if (bu.modules.find(m => m.id === name.toUpperCase())) {
    return res.status(409).json({ error: 'Module already exists in this BU' });
  }
  const mod = { id: name.toUpperCase(), name: name.toUpperCase(), description: description || '', functionalities: [] };
  bu.modules.push(mod);
  saveConfig(cfg);
  res.status(201).json(mod);
});

app.put('/api/admin/business-units/:buId/modules/:moduleId', requireAdmin, (req, res) => {
  const cfg = loadConfig();
  const bu  = cfg.businessUnits.find(b => b.id === req.params.buId);
  if (!bu) return res.status(404).json({ error: 'Business unit not found' });
  const mod = bu.modules.find(m => m.id === req.params.moduleId);
  if (!mod) return res.status(404).json({ error: 'Module not found' });
  if (req.body.name)        mod.name        = req.body.name;
  if (req.body.description !== undefined) mod.description = req.body.description;
  saveConfig(cfg);
  res.json(mod);
});

app.delete('/api/admin/business-units/:buId/modules/:moduleId', requireAdmin, (req, res) => {
  const cfg = loadConfig();
  const bu  = cfg.businessUnits.find(b => b.id === req.params.buId);
  if (!bu) return res.status(404).json({ error: 'Business unit not found' });
  const idx = bu.modules.findIndex(m => m.id === req.params.moduleId);
  if (idx === -1) return res.status(404).json({ error: 'Module not found' });
  bu.modules.splice(idx, 1);
  saveConfig(cfg);
  res.json({ ok: true });
});

// ─── Functionalities ──────────────────────────────────────────────────────────
app.get('/api/admin/business-units/:buId/modules/:moduleId/functionalities', requireAdmin, (req, res) => {
  const cfg = loadConfig();
  const bu  = cfg.businessUnits.find(b => b.id === req.params.buId);
  if (!bu) return res.status(404).json({ error: 'Business unit not found' });
  const mod = bu.modules.find(m => m.id === req.params.moduleId);
  if (!mod) return res.status(404).json({ error: 'Module not found' });
  res.json(mod.functionalities);
});

app.post('/api/admin/business-units/:buId/modules/:moduleId/functionalities', requireAdmin, (req, res) => {
  const { name, description, specFile, tests } = req.body;
  if (!name || !specFile) return res.status(400).json({ error: 'Name and specFile are required' });
  const cfg = loadConfig();
  const bu  = cfg.businessUnits.find(b => b.id === req.params.buId);
  if (!bu) return res.status(404).json({ error: 'Business unit not found' });
  const mod = bu.modules.find(m => m.id === req.params.moduleId);
  if (!mod) return res.status(404).json({ error: 'Module not found' });
  const func = {
    id:          'func-' + crypto.randomBytes(4).toString('hex'),
    name,
    description: description || '',
    specFile,
    tests:       parseInt(tests) || 0,
  };
  mod.functionalities.push(func);
  saveConfig(cfg);
  res.status(201).json(func);
});

app.put('/api/admin/business-units/:buId/modules/:moduleId/functionalities/:funcId', requireAdmin, (req, res) => {
  const cfg = loadConfig();
  const bu  = cfg.businessUnits.find(b => b.id === req.params.buId);
  if (!bu) return res.status(404).json({ error: 'Business unit not found' });
  const mod = bu.modules.find(m => m.id === req.params.moduleId);
  if (!mod) return res.status(404).json({ error: 'Module not found' });
  const func = mod.functionalities.find(f => f.id === req.params.funcId);
  if (!func) return res.status(404).json({ error: 'Functionality not found' });
  if (req.body.name        !== undefined) func.name        = req.body.name;
  if (req.body.description !== undefined) func.description = req.body.description;
  if (req.body.specFile    !== undefined) func.specFile    = req.body.specFile;
  if (req.body.tests       !== undefined) func.tests       = parseInt(req.body.tests) || 0;
  saveConfig(cfg);
  res.json(func);
});

app.delete('/api/admin/business-units/:buId/modules/:moduleId/functionalities/:funcId', requireAdmin, (req, res) => {
  const cfg = loadConfig();
  const bu  = cfg.businessUnits.find(b => b.id === req.params.buId);
  if (!bu) return res.status(404).json({ error: 'Business unit not found' });
  const mod = bu.modules.find(m => m.id === req.params.moduleId);
  if (!mod) return res.status(404).json({ error: 'Module not found' });
  const idx = mod.functionalities.findIndex(f => f.id === req.params.funcId);
  if (idx === -1) return res.status(404).json({ error: 'Functionality not found' });
  mod.functionalities.splice(idx, 1);
  saveConfig(cfg);
  res.json({ ok: true });
});

// ─── Users ────────────────────────────────────────────────────────────────────
app.get('/api/admin/users', requireAdmin, (req, res) => {
  const cfg = loadConfig();
  // Never expose passwords
  res.json(cfg.users.map(({ password, ...u }) => u));
});

app.post('/api/admin/users', requireAdmin, (req, res) => {
  const { username, password, name, email, role, access, allowedModules } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'Username and password are required' });
  const cfg = loadConfig();
  if (cfg.users.find(u => u.username === username)) {
    return res.status(409).json({ error: 'Username already exists' });
  }
  const user = {
    id:             'u' + crypto.randomBytes(4).toString('hex'),
    username,
    password,
    name:           name || '',
    email:          email || '',
    role:           role || 'user',
    access:         access || 'full',
    allowedModules: allowedModules || [],
    createdAt:      new Date().toISOString(),
  };
  cfg.users.push(user);
  saveConfig(cfg);
  const { password: _, ...safe } = user;
  res.status(201).json(safe);
});

app.put('/api/admin/users/:userId', requireAdmin, (req, res) => {
  const cfg  = loadConfig();
  const user = cfg.users.find(u => u.id === req.params.userId);
  if (!user) return res.status(404).json({ error: 'User not found' });
  if (req.body.name           !== undefined) user.name           = req.body.name;
  if (req.body.email          !== undefined) user.email          = req.body.email;
  if (req.body.role           !== undefined) user.role           = req.body.role;
  if (req.body.access         !== undefined) user.access         = req.body.access;
  if (req.body.allowedModules !== undefined) user.allowedModules = req.body.allowedModules;
  if (req.body.password !== undefined && req.body.password) user.password = req.body.password;
  saveConfig(cfg);
  const { password: _, ...safe } = user;
  res.json(safe);
});

app.delete('/api/admin/users/:userId', requireAdmin, (req, res) => {
  const cfg = loadConfig();
  const idx = cfg.users.findIndex(u => u.id === req.params.userId);
  if (idx === -1) return res.status(404).json({ error: 'User not found' });
  cfg.users.splice(idx, 1);
  saveConfig(cfg);
  res.json({ ok: true });
});

// =============================================================================
// USER AUTH APIs  (used by the runner page, not the admin panel)
// =============================================================================

app.post('/api/login', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'Username and password required' });
  const cfg  = loadConfig();
  const user = cfg.users.find(u => u.username === username && u.password === password);
  if (!user) return res.status(401).json({ error: 'Invalid username or password' });
  const token = crypto.randomBytes(16).toString('hex');
  userTokens.set(token, user.id);
  setTimeout(() => userTokens.delete(token), 8 * 60 * 60 * 1000);
  const { password: _, ...safe } = user;
  res.json({ token, user: safe });
});

app.post('/api/logout', (req, res) => {
  const t = req.headers['x-user-token'];
  if (t) userTokens.delete(t);
  res.json({ ok: true });
});

app.get('/api/me', (req, res) => {
  const t = req.headers['x-user-token'];
  if (!t || !userTokens.has(t)) return res.status(401).json({ error: 'Not logged in' });
  const cfg    = loadConfig();
  const userId = userTokens.get(t);
  const user   = cfg.users.find(u => u.id === userId);
  if (!user) return res.status(404).json({ error: 'User not found' });
  const { password: _, ...safe } = user;
  res.json(safe);
});

// ─────────────────────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n╔══════════════════════════════════════════╗`);
  console.log(`║  🧪  QA Test Runner  →  localhost:${PORT}  ║`);
  console.log(`║  Admin panel  →  localhost:${PORT}/admin   ║`);
  console.log(`╚══════════════════════════════════════════╝\n`);
});
