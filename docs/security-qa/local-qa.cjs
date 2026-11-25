// Fixed local QA target. No DATABASE_URL, Supabase keys or .env are consumed here.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const crypto = require('node:crypto');
const root = 'D:\\SmartWarehouse-Security-QA-D155A-2026-11-25';
const bin = 'C:\\Program Files\\PostgreSQL\\17\\bin';
const database = 'warehouse_security_qa';
const restoreDatabase = 'warehouse_security_qa_restore';
const hardenedRestoreDatabase = 'warehouse_security_qa_hardened_restore';
const port = 55433;
const project = path.resolve(__dirname, '../..');
const readJson = name => JSON.parse(fs.readFileSync(path.join(root, name), 'utf8'));
const saveJson = (name, value) => fs.writeFileSync(path.join(root, name), JSON.stringify(value, null, 2));
function env(db = database, user = 'qa_cluster_admin') {
  if (![database, restoreDatabase, hardenedRestoreDatabase, 'postgres'].includes(db) || !['qa_cluster_admin', 'postgres'].includes(user)) {
    throw new Error('QA target is not allowlisted');
  }
  const result = { ...process.env };
  for (const key of Object.keys(result)) if (/^PG/i.test(key)) delete result[key];
  return { ...result, PGHOST: '127.0.0.1', PGPORT: String(port), PGDATABASE: db, PGUSER: user,
    PGPASSFILE: path.join(root, 'qa.pgpass'), PGSERVICEFILE: path.join(root, 'qa-services.conf'),
    PGSSLMODE: 'verify-full', PGSSLROOTCERT: path.join(root, 'qa-server.crt'), PGCONNECT_TIMEOUT: '5' };
}
function run(name, args, options = {}) {
  const r = spawnSync(path.join(bin, name + '.exe'), args, {
    env: options.env || env(options.database), encoding: 'utf8', windowsHide: true,
    input: options.input, timeout: 60000, maxBuffer: 16 * 1024 * 1024,
    stdio: name === 'pg_ctl' ? 'ignore' : 'pipe',
  });
  if (r.status !== 0) {
    // These commands have a fixed loopback target. Input SQL can contain QA passwords.
    // Report SQLSTATE only, never stderr or input.
    const error = new Error(`${name} failed with exit ${r.status}. Inspect protected QA logs locally.`);
    error.code = r.error?.code || 'QA_COMMAND_FAILED';
    throw error;
  }
  return r.stdout || '';
}
function guard(db = database) {
  if (![database, restoreDatabase, hardenedRestoreDatabase, 'postgres'].includes(db)) throw new Error('Invalid QA database');
  const manifest = readJson('manifest.json');
  if (manifest.port !== port || manifest.database !== database || manifest.root !== root ||
    !/^\d+$/.test(manifest.systemIdentifier) || !/^[a-f0-9-]{36}$/.test(manifest.marker)) throw new Error('Invalid QA manifest');
  const data = path.join(root, 'data').replaceAll('\\', '/');
  return `DO $qa_guard$ BEGIN
 IF current_database() <> '${db}' OR current_user <> 'qa_cluster_admin'
  OR inet_server_addr() <> '127.0.0.1'::inet OR inet_server_port() <> ${port}
  OR current_setting('server_version_num')::int NOT BETWEEN 170000 AND 179999
  OR (SELECT system_identifier::text FROM pg_catalog.pg_control_system()) <> '${manifest.systemIdentifier}'
  OR replace(current_setting('data_directory'),chr(92),'/') <> '${data}'
  OR current_setting('warehouse.qa_marker',true) IS DISTINCT FROM '${manifest.marker}'
 THEN RAISE EXCEPTION 'Isolated QA identity check failed'; END IF;
 END $qa_guard$;\n`;
}
function sql(text, db = database, owner = false) {
  return run('psql', ['-X', '-qAt', '-w', '-v', 'ON_ERROR_STOP=1'], {
    database: db, input: guard(db) + (owner ? 'SET ROLE postgres;\n' : '') + text,
  }).trim();
}
function hash(file) { return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'); }
function assertSnapshot() {
  const manifest = readJson('snapshot-manifest.json');
  for (const [name, digest] of Object.entries(manifest.sha256)) {
    if (hash(path.join(root, name)) !== digest) throw new Error('Snapshot checksum mismatch');
  }
  return manifest;
}
module.exports = { fs, path, crypto, root, bin, database, restoreDatabase, hardenedRestoreDatabase, port, project,
  readJson, saveJson, env, run, sql, guard, hash, assertSnapshot };
