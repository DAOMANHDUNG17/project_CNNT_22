const { randomBytes } = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { createRequire } = require('node:module');
const path = require('node:path');
const qa = require('../security-qa/local-qa.cjs');
const { connectionUrl, database, staffAuthId, scenarios } = require('./database.cjs');

const host = '127.0.0.1';
const port = 4310;
const origin = `http://${host}:${port}`;
const backendRoot = path.join(qa.project, 'backend');
const frontendRoot = path.join(qa.project, 'frontend');
const backendRequire = createRequire(path.join(backendRoot, 'package.json'));
const frontendRequire = createRequire(path.join(frontendRoot, 'package.json'));
const buildRoot = path.join(backendRoot, 'node_modules', '.cache', 'warehouse-network-e12');
const webRoot = path.join(qa.root, 'network-e12-web');
const authEmail = 'staff@warehouse-e12.example.test';
const authPassword = 'E12-Demo-Staff!';
const accessToken = randomBytes(32).toString('base64url');
const refreshToken = randomBytes(32).toString('base64url');

const movementPath = '/api/stock-movements';
const allowedReads = new Set([
  '/api/health', '/api/auth/me', '/api/products', '/api/product-units', '/api/inventory',
  '/api/scan-points', '/api/scan-points/my', '/api/transactions', '/api/dashboard',
]);

async function buildApps() {
  const tsc = backendRequire.resolve('typescript/bin/tsc');
  const result = spawnSync(process.execPath, [tsc, '-p', 'tsconfig.build.json', '--outDir', buildRoot, '--incremental', 'false'], {
    cwd: backendRoot, stdio: 'inherit', windowsHide: true,
  });
  if (result.status !== 0) throw new Error('Could not compile the backend source for QA.');
  const { build } = frontendRequire('vite');
  const react = frontendRequire('@vitejs/plugin-react').default;
  await build({
    root: frontendRoot, configFile: false, envFile: false, envPrefix: [],
    plugins: [react()],
    define: {
      'import.meta.env.VITE_API_URL': JSON.stringify('/api'),
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(`${origin}/qa-auth`),
      'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify('qa-local-public-e12'),
    },
    build: { outDir: webRoot, emptyOutDir: false },
  });
}

async function startBackend(databaseUrl) {
  const { Test } = backendRequire('@nestjs/testing');
  const { ValidationPipe } = backendRequire('@nestjs/common');
  const load = file => require(path.join(buildRoot, `${file}.js`));
  const { DatabaseService } = load('database/database.service');
  const { JwtVerifierService } = load('auth/jwt-verifier.service');
  const imports = [
    load('auth/auth.module').AuthModule,
    load('health/health.module').HealthModule,
    load('products/products.module').ProductsModule,
    load('product-units/product-units.module').ProductUnitsModule,
    load('inventory/inventory.module').InventoryModule,
    load('scan-points/scan-points.module').ScanPointsModule,
    load('stock-movements/stock-movements.module').StockMovementsModule,
    load('transactions/transactions.module').TransactionsModule,
    load('dashboard/dashboard.module').DashboardModule,
  ];
  const db = new DatabaseService({ get: name => name === 'DATABASE_URL' ? databaseUrl : undefined });
  try {
    const [target] = await db.query(`SELECT current_database() AS database, host(inet_server_addr()) AS host,
      inet_server_port() AS port, (SELECT ssl FROM pg_stat_ssl WHERE pid = pg_backend_pid()) AS tls`);
    if (target.database !== database || target.host !== host || target.port !== qa.port || target.tls !== true) {
      throw new Error('Backend database target did not match the isolated QA instance.');
    }
    const testModule = await Test.createTestingModule({ imports })
      .overrideProvider(DatabaseService).useValue(db)
      .overrideProvider(JwtVerifierService).useValue({
        async verify(token) {
          if (token !== accessToken) throw new Error('Invalid QA token');
          return staffAuthId;
        },
      }).compile();
    const app = testModule.createNestApplication({ logger: false });
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.listen(0, host);
    return app;
  } catch (error) {
    await db.onModuleDestroy();
    throw error;
  }
}

function qaSession() {
  const expiresIn = 8 * 60 * 60;
  return {
    access_token: accessToken, refresh_token: refreshToken, token_type: 'bearer',
    expires_in: expiresIn, expires_at: Math.floor(Date.now() / 1000) + expiresIn,
    user: { id: staffAuthId, email: authEmail, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} },
  };
}

function demoPayload(raw) {
  const body = JSON.parse(raw.toString('utf8'));
  if (!body || typeof body !== 'object') return null;
  const { transaction_id, scan_code, scan_point_id, movement_type, quantity_packages } = body;
  if (!Object.values(scenarios).some(item => item.code === scan_code) || scan_point_id !== 'QA-E-SCAN' ||
      !['IN', 'OUT'].includes(movement_type) || !Number.isInteger(quantity_packages) ||
      typeof transaction_id !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(transaction_id)) return null;
  return { transaction_id, scan_code, scan_point_id, movement_type, quantity_packages };
}

function createGateway(upstream) {
  const express = backendRequire('express');
  const app = express();
  let movementPosts = 0;
  const events = [];

  function record(event) {
    const entry = { at: new Date().toISOString(), ...event };
    events.push(entry);
    if (events.length > 30) events.shift();
    console.log(JSON.stringify(entry));
  }

  app.use((req, res, next) => {
    if (req.headers.host !== `${host}:${port}` || (req.headers.origin && req.headers.origin !== origin)) return res.sendStatus(403);
    res.set('Cache-Control', 'no-store');
    res.set('Content-Security-Policy', "default-src 'self'; connect-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; object-src 'none'; base-uri 'none'");
    next();
  });

  app.get('/qa-control/status', (_req, res) => res.json({
    environment: 'Smart Warehouse E1.2 Local QA', auth: 'mock', database, movementPosts, events,
  }));

  app.post('/qa-auth/auth/v1/token', express.json({ limit: '8kb' }), (req, res) => {
    const passwordLogin = req.query.grant_type === 'password' && req.body?.email === authEmail && req.body?.password === authPassword;
    const refresh = req.query.grant_type === 'refresh_token' && req.body?.refresh_token === refreshToken;
    if (!passwordLogin && !refresh) return res.status(400).json({ code: 'invalid_credentials', msg: 'Invalid QA login' });
    return res.json(qaSession());
  });
  app.post('/qa-auth/auth/v1/logout', (_req, res) => res.sendStatus(204));
  app.use('/qa-auth', (_req, res) => res.sendStatus(404));

  app.use('/api', express.raw({ type: 'application/json', limit: '32kb' }), async (req, res) => {
    const [pathname] = req.originalUrl.split('?');
    const movement = pathname === movementPath && req.method === 'POST';
    if (!movement && !(req.method === 'GET' && allowedReads.has(pathname))) return res.sendStatus(404);
    if (movement && !Buffer.isBuffer(req.body)) return res.sendStatus(400);

    let payload;
    if (movement) {
      try { payload = demoPayload(req.body); }
      catch { return res.sendStatus(400); }
    }
    const attempt = movement ? ++movementPosts : undefined;
    if (movement) record({ event: 'post_received', attempt, payload });

    try {
      // Reconstruct only the approved loopback target and forward the original JSON bytes once.
      const headers = {};
      if (req.headers.authorization) headers.Authorization = req.headers.authorization;
      if (movement) headers['Content-Type'] = 'application/json';
      const response = await fetch(`${upstream}${req.originalUrl}`, {
        method: req.method, headers, body: movement ? req.body : undefined, redirect: 'error',
      });
      const bytes = Buffer.from(await response.arrayBuffer());
      if (movement) {
        const result = JSON.parse(bytes.toString('utf8'));
        const proof = { status: response.status, is_duplicate: result.is_duplicate, uuid: result.data?.transaction_id };
        record({ event: 'upstream_response', attempt, ...proof });
      }
      res.status(response.status).type(response.headers.get('content-type') ?? 'application/json').send(bytes);
    } catch {
      if (movement) record({ event: 'upstream_unavailable', attempt });
      res.status(502).json({ message: 'QA backend response unavailable.' });
    }
  });

  app.use(express.static(webRoot));
  app.get(['/login', '/stock-movement', '/inventory', '/transactions', '/products', '/scan-points'], (_req, res) => {
    res.sendFile(path.join(webRoot, 'index.html'));
  });
  app.use((error, _req, res, _next) => res.status(error.status === 413 ? 413 : 400).json({ message: 'Invalid QA request.' }));
  return app;
}

async function main() {
  const databaseUrl = connectionUrl();
  await buildApps();
  const backend = await startBackend(databaseUrl);
  const upstream = `http://${host}:${backend.getHttpServer().address().port}`;
  const gateway = createGateway(upstream).listen(port, host);
  gateway.once('error', async error => {
    console.error(`QA gateway could not listen on ${origin} (${error.code ?? 'unknown'}).`);
    await backend.close();
    process.exitCode = 1;
  });
  gateway.once('listening', () => console.log(`QA READY ${origin}/stock-movement — auth mock, PostgreSQL ${host}:${qa.port}/${database}`));
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => gateway.close(() => void backend.close()));
  }
}

main().catch(error => {
  console.error(`QA startup failed (${error.code ?? error.name}). Check the fixed local cluster and build output.`);
  process.exitCode = 1;
});
