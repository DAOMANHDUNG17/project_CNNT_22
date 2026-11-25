// D1.5.5-A. Capture definitions only. Never reads business rows or auth accounts.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const project = path.resolve(__dirname, '../..');
const root = 'D:\\SmartWarehouse-Security-QA-D155A-2026-11-25';
const bin = 'C:\\Program Files\\PostgreSQL\\17\\bin';
const dotenv = require(path.join(project, 'backend/node_modules/dotenv'));
const postgres = require(path.join(project, 'backend/node_modules/postgres')).default;
const { structureQuery } = require('./structure.cjs');
function run(name, args, env) {
  const r = spawnSync(path.join(bin, name + '.exe'), args, { env, encoding: 'utf8', windowsHide: true });
  if (r.status !== 0) {
    let diagnostic = r.stderr || r.error?.code || 'No diagnostic';
    for (const key of ['PGPASSWORD', 'PGHOST', 'PGUSER', 'PGDATABASE']) {
      if (env[key]) diagnostic = diagnostic.split(env[key]).join(`<${key}>`);
    }
    console.error(name + ' exit ' + r.status + ' ' + diagnostic.slice(0, 900));
    throw new Error(name + ' failed');
  }
  return r.stdout;
}
async function main() {
  const phase = process.argv[2];
  if (!['before', 'after'].includes(phase)) throw new Error('Use before or after');
  if (!fs.existsSync(root)) throw new Error('Create the protected external directory first');
  if (phase === 'before' && fs.existsSync(path.join(root, 'source-public-schema.sql'))) {
    throw new Error('Source capture already exists. Refusing overwrite');
  }
  const config = dotenv.parse(fs.readFileSync(path.join(project, 'backend/.env')));
  const url = new URL(config.DATABASE_URL);
  if (!url.hostname.endsWith('.pooler.supabase.com') && !/^db\.[a-z0-9]+\.supabase\.co$/.test(url.hostname)) {
    throw new Error('Unexpected read-only source host');
  }
  const env = { ...process.env, PGHOST: url.hostname, PGPORT: url.port || '5432',
    PGDATABASE: decodeURIComponent(url.pathname.slice(1)), PGUSER: decodeURIComponent(url.username),
    PGPASSWORD: decodeURIComponent(url.password), PGSSLMODE: 'require', PGCONNECT_TIMEOUT: '8',
    PGOPTIONS: '-c default_transaction_read_only=on -c statement_timeout=30000' };
  for (const key of ['PGSERVICE', 'PGSERVICEFILE', 'PGPASSFILE']) delete env[key];
  const client = postgres(config.DATABASE_URL, { ssl: 'require', connect_timeout: 8,
    max: 1, onnotice: () => {}, connection: { application_name: 'D155A-schema-read-only' } });
  try {
    const structures = await client.begin('read only', async sql => {
      await sql.unsafe('SET LOCAL search_path=pg_catalog');
      return (await sql.unsafe(structureQuery))[0].structure;
    });
    fs.writeFileSync(path.join(root, `source-structure-${phase}.json`), JSON.stringify(structures, null, 2));
    // PG17 needs an explicit cast for concatenating catalog type "char".
    // Keep the original DESIGN ONLY scripts intact. This derivative is READ ONLY.
    const snapshotFile = path.join(root, 'snapshot-readonly.sql');
    fs.writeFileSync(snapshotFile, fs.readFileSync(path.join(project,
      'docs/security-hardening/00_snapshot.sql'), 'utf8').replace('||d.defaclobjtype,', '||d.defaclobjtype::text,'));
    const snap = run('psql', ['-X', '-qAt', '-w', '-v', 'ON_ERROR_STOP=1', '-f', snapshotFile], env).trim();
    const snapshot = JSON.parse(snap);
    if (snapshot.read_only !== 'on') throw new Error('Read-only snapshot guard failed');
    fs.writeFileSync(path.join(root, `source-acl-${phase}.json`), JSON.stringify(snapshot, null, 2));
    if (phase === 'before') {
      const file = path.join(root, 'source-public-schema.sql');
      if (fs.existsSync(file)) throw new Error('Source capture already exists');
      run('pg_dump', ['--no-password', '--schema-only', '--schema=public', '--strict-names',
        '--format=plain', '--file', file], env);
    } else {
      const beforeStructure = JSON.parse(fs.readFileSync(path.join(root, 'source-structure-before.json')));
      const beforeAcl = JSON.parse(fs.readFileSync(path.join(root, 'source-acl-before.json')));
      if (JSON.stringify(beforeStructure) !== JSON.stringify(structures) || JSON.stringify(beforeAcl) !== JSON.stringify(snapshot)) {
        throw new Error('Source metadata changed. Investigate independently.');
      }
    }
    console.log(JSON.stringify({ phase, readOnly: true, businessTables: structures.tables.length,
      routines: structures.functions.length, sourceMetadataUnchanged: phase === 'after' }));
  } finally { await client.end(); }
}
main().catch(error => {
  console.error(JSON.stringify({ operation: 'read-only metadata capture', failed: true,
    code: /^[A-Z0-9_]{2,32}$/.test(error.code || '') ? error.code : 'WITHHELD',
    location: String(error.stack || '').split('\n').find(line => line.includes('capture-source.cjs:'))?.trim().replace(project, '<project>') }));
  process.exitCode = 1;
});
