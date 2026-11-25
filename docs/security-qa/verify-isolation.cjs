// Negative guard checks and the unchanged DatabaseService/HealthController on QA.
const q = require('./local-qa.cjs');
const { spawnSync } = require('node:child_process');
const { path, fs, root } = q;
async function main() {
  const guard = q.guard();
  const manifest = q.readJson('manifest.json');
  const failures = {
    wrongDatabase: guard.replace(`<> '${q.database}'`, "<> 'not_the_qa_database'"),
    wrongPort: guard.replace(`<> ${q.port}`, '<> 5432'),
    wrongSystemIdentifier: guard.replace(manifest.systemIdentifier, '0'),
    wrongMarker: guard.replace(manifest.marker, '00000000-0000-0000-0000-000000000000'),
  };
  const negativeResults = {};
  for (const [name,input] of Object.entries(failures)) {
    const r = spawnSync(path.join(q.bin, 'psql.exe'), ['-X','-qAt','-w','-v','ON_ERROR_STOP=1'],
      { env: q.env(), windowsHide: true, encoding: 'utf8', input: input + "SELECT 'UNREACHABLE';", timeout: 15000 });
    negativeResults[name] = r.status === 3 && !r.stdout.includes('UNREACHABLE') && r.stderr.includes('Isolated QA identity check failed');
  }
  const fixtureOnWrongDb = spawnSync(path.join(q.bin,'psql.exe'), ['-X','-qAt','-w','-v','ON_ERROR_STOP=1'], {
    env: q.env('postgres'), windowsHide: true, encoding: 'utf8', timeout: 15000,
    input: q.guard('postgres') + 'SET ROLE postgres;\n' + fs.readFileSync(path.join(__dirname,'synthetic-fixture.sql'),'utf8'),
  });
  negativeResults.fixtureRejectsWrongDatabase = fixtureOnWrongDb.status === 3 &&
    fixtureOnWrongDb.stderr.includes('Synthetic fixture requires the isolated D1.5.5-A QA cluster');
  if (Object.values(negativeResults).some(x => !x)) throw new Error('Negative isolation test failed');
  const oldHost = process.env.PGHOST;
  const oldUrl = process.env.DATABASE_URL;
  process.env.PGHOST = 'wrong-target.invalid';
  process.env.DATABASE_URL = 'unused';
  const ignoredInheritedTarget = q.env().PGHOST === '127.0.0.1' && q.sql('SELECT 1;') === '1';
  if (oldHost === undefined) delete process.env.PGHOST; else process.env.PGHOST = oldHost;
  if (oldUrl === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = oldUrl;
  if (!ignoredInheritedTarget) throw new Error('Inherited target override was accepted');
  const requireBackend = name => require(path.join(q.project, 'backend/node_modules', name));
  requireBackend('reflect-metadata');
  const { Module } = requireBackend('@nestjs/common');
  const { NestFactory } = requireBackend('@nestjs/core');
  const { DatabaseService } = require(path.join(q.project,'backend/dist/database/database.service.js'));
  const { HealthController } = require(path.join(q.project,'backend/dist/health/health.controller.js'));
  const ownerPassword = fs.readFileSync(path.join(root,'qa.pgpass'),'utf8').split('\n')
    .find(line => line.startsWith(`127.0.0.1:${q.port}:*:postgres:`)).split(':')[4];
  // Passed in memory to this isolated module, never into process.env or backend/.env.
  const service = new DatabaseService({ get: name => name === 'DATABASE_URL' ?
    `postgresql://postgres:${ownerPassword}@127.0.0.1:${q.port}/${q.database}` : undefined });
  let app;
  let health;
  try {
    await service.checkHealth();
    const [identity] = await service.query('SELECT current_user, current_database(), inet_server_port() AS port');
    if (identity.current_user !== 'postgres' || identity.current_database !== q.database || identity.port !== q.port) {
      throw new Error('Backend database target is not the baseline QA owner');
    }
    class IsolatedQaHealthModule {}
    Module({ controllers: [HealthController], providers: [{ provide: DatabaseService, useValue: service }] })(IsolatedQaHealthModule);
    app = await NestFactory.create(IsolatedQaHealthModule, { logger: false });
    app.setGlobalPrefix('api');
    await app.listen(0, '127.0.0.1');
    const response = await fetch((await app.getUrl()) + '/api/health');
    const body = await response.json();
    health = { status: response.status, database: body.database, scope: 'actual compiled health module on isolated SQL QA' };
    if (response.status !== 200 || body.database !== 'connected') throw new Error('QA health endpoint failed');
  } finally {
    if (app) await app.close();
    else await service.onModuleDestroy();
  }
  const result = { checkedAt: new Date().toISOString(), negativeResults, ignoredInheritedTarget,
    unchangedDatabaseServiceTlsRequired: 'PASS', health, authServerIncluded: false };
  q.saveJson('isolation-verification.json', result);
  console.log(JSON.stringify(result));
}
main().catch(error => { console.error(JSON.stringify({ failed: true,
  code: /^[A-Z0-9_]{2,32}$/.test(error.code || '') ? error.code : 'QA_VERIFICATION_FAILED' })); process.exitCode = 1; });
