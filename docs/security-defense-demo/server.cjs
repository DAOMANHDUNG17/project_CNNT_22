const { randomBytes } = require('node:crypto');
const { spawn, spawnSync } = require('node:child_process');
const https = require('node:https');
const { createRequire } = require('node:module');
const qa = require('../security-qa/local-qa.cjs');
const { accounts, database, runtimeRoot, connectionUrl, verify } = require('./database.cjs');
const { attachAuth } = require('./auth.cjs');

const host = '127.0.0.1';
const api = `http://${host}:4320`;
const allowed = `https://${host}:4321`;
const other = `https://${host}:4322`;
const { fs, path } = qa;
const backendRoot = path.join(qa.project, 'backend');
const frontendRoot = path.join(qa.project, 'frontend');
const backendRequire = createRequire(path.join(backendRoot, 'package.json'));
const frontendRequire = createRequire(path.join(frontendRoot, 'package.json'));
const buildRoot = path.join(backendRoot, 'node_modules', '.cache', 'warehouse-security-e42');
const webRoot = path.join(runtimeRoot, 'web');
const certPath = path.join(qa.root, 'qa-server.crt');
const secretsPath = path.join(runtimeRoot, 'local-auth-fixtures.json');

function loadSecrets() { return JSON.parse(fs.readFileSync(secretsPath, 'utf8')); }

function stopServer() {
  return new Promise((resolve, reject) => {
    const request = https.request(`${allowed}/qa-control/stop`, {
      method: 'POST', ca: fs.readFileSync(certPath), timeout: 5000,
      headers: { 'X-E42-Control': loadSecrets().service },
    }, response => {
      response.resume();
      if (response.statusCode === 204) { console.log('E4 QA stop requested.'); resolve(); }
      else reject(new Error('The local E4 QA instance did not accept shutdown.'));
    });
    request.on('timeout', () => request.destroy(new Error('Local E4 stop timed out.')));
    request.on('error', () => reject(new Error('The local E4 QA service is not available.')));
    request.end();
  });
}

function ensureSecrets() {
  fs.mkdirSync(runtimeRoot, { recursive: true });
  if (!fs.existsSync(secretsPath)) {
    const password = () => `E42!${randomBytes(24).toString('base64url')}`;
    const passwords = Object.fromEntries(Object.keys(accounts).map(role => [role, password()]));
    fs.writeFileSync(secretsPath, JSON.stringify({ passwords, service: randomBytes(32).toString('base64url') }), { flag: 'wx', mode: 0o600 });
  }
  return loadSecrets();
}

async function build() {
  fs.mkdirSync(runtimeRoot, { recursive: true });
  const tsc = backendRequire.resolve('typescript/bin/tsc');
  const result = spawnSync(process.execPath, [tsc, '-p', 'tsconfig.build.json', '--outDir', buildRoot, '--incremental', 'false'], {
    cwd: backendRoot, stdio: 'inherit', windowsHide: true,
  });
  if (result.status !== 0) throw new Error('Backend QA compilation failed.');
  const { build: buildWeb } = frontendRequire('vite');
  const react = frontendRequire('@vitejs/plugin-react').default;
  await buildWeb({
    root: frontendRoot, configFile: false, envFile: false, envPrefix: [],
    plugins: [react()],
    define: {
      'import.meta.env.VITE_API_URL': JSON.stringify(`${api}/api`),
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(allowed),
      'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify('local-public-e42'),
    },
    build: { outDir: webRoot, emptyOutDir: false },
  });
}

function corsPage(title) {
  return `<!doctype html><html lang="vi"><meta charset="utf-8"><title>E4-TC03</title><main><h1>E4-TC03</h1><p>${title}</p><p id="outcome">Đang chờ phép thử trong trình duyệt.</p></main></html>`;
}

function listen(app, port, tls) {
  return new Promise((resolve, reject) => {
    const server = https.createServer(tls, app);
    server.once('error', reject);
    server.listen(port, host, () => resolve(server));
  });
}

async function serve() {
  const databaseUrl = connectionUrl();
  if (!fs.existsSync(path.join(buildRoot, 'main.js')) || !fs.existsSync(path.join(webRoot, 'index.html'))) throw new Error('Run build first.');
  const childCwd = path.join(runtimeRoot, 'backend-cwd');
  fs.mkdirSync(childCwd, { recursive: true });
  if (fs.existsSync(path.join(childCwd, '.env'))) throw new Error('Unexpected .env in the isolated QA directory.');
  const secrets = ensureSecrets();
  const express = backendRequire('express');
  const tls = { cert: fs.readFileSync(certPath), key: fs.readFileSync(path.join(qa.root, 'qa-server.key')) };
  const app = express();
  app.use((req, res, next) => {
    if (req.headers.host !== `${host}:4321` || (req.headers.origin && req.headers.origin !== allowed)) return res.sendStatus(403);
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use('/auth/v1', express.json({ limit: '12kb' }));
  await attachAuth(app, backendRequire('jose'), secrets, allowed);
  app.get('/qa-status', (_req, res) => res.json({ environment: 'E4.2', database, allowed, other, api, mockAuth: true }));
  app.post('/qa-control/stop', (req, res) => {
    if (req.headers['x-e42-control'] !== secrets.service) return res.sendStatus(403);
    res.status(204).end(() => stop());
  });
  app.get('/qa-cors', (_req, res) => res.type('html').send(corsPage('Origin được cấu hình cho phép.')));
  app.use('/auth/v1', (_req, res) => res.sendStatus(404));
  app.use(express.static(webRoot));
  app.get(['/login','/stock-movement','/inventory','/transactions','/products','/scan-points','/settings','/users'],
    (_req, res) => res.sendFile(path.join(webRoot, 'index.html')));
  const alternate = express();
  alternate.get('/qa-cors', (_req, res) => res.type('html').send(corsPage('Origin thử nghiệm ngoài danh sách.')));

  const listeners = [];
  let backend;
  let stopping = false;
  function stop() {
    if (stopping) return;
    stopping = true;
    if (backend && !backend.killed) backend.kill();
    for (const server of listeners) server.close();
  }
  try {
    listeners.push(await listen(app, 4321, tls));
    listeners.push(await listen(alternate, 4322, tls));
    const inherited = Object.fromEntries(['SystemRoot', 'Path', 'TEMP', 'TMP'].filter(key => process.env[key]).map(key => [key, process.env[key]]));
    backend = spawn(process.execPath, [path.join(buildRoot, 'main.js')], {
      cwd: childCwd, windowsHide: true, stdio: ['ignore', 'inherit', 'inherit'],
      env: { ...inherited, NODE_ENV: 'production', HOST: host, PORT: '4320', FRONTEND_URL: allowed,
        SUPABASE_URL: allowed, SUPABASE_SERVICE_ROLE_KEY: secrets.service, DATABASE_URL: databaseUrl, NODE_EXTRA_CA_CERTS: certPath },
    });
    backend.once('error', stop);
    backend.once('exit', code => { if (!stopping && code) process.exitCode = 1; stop(); });
    for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, stop);
    for (let attempt = 0; attempt < 40; attempt++) {
      const response = await fetch(`${api}/api/health`, { signal: AbortSignal.timeout(700), redirect: 'error' }).catch(() => null);
      if (response?.ok && (await response.json()).database === 'connected' && backend.exitCode === null) {
        console.log(`E4 QA READY | Frontend ${allowed} | Backend ${api} | PostgreSQL ${database}`);
        return;
      }
      if (backend.exitCode !== null) break;
      await new Promise(resolve => setTimeout(resolve, 250));
    }
    throw new Error('QA Backend did not become healthy.');
  } catch (error) { stop(); throw error; }
}

if (require.main === module) {
  const operations = { build, serve, stop: stopServer };
  const command = process.argv[2];
  Promise.resolve().then(() => {
    if (!Object.hasOwn(operations, command)) throw new Error('Use build, serve or stop.');
    if (command !== 'stop') verify();
    return operations[command]();
  }).catch(error => { console.error(`E4 QA: ${error.message}`); process.exitCode = 1; });
}

module.exports = { api, allowed, other, loadSecrets };
