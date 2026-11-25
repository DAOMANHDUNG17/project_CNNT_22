// One-time D1.5.5-A preparation using existing PostgreSQL binaries. No hardening SQL.
const q = require('./local-qa.cjs');
const { spawnSync } = require('node:child_process');
const { fs, path, root, bin, database, port, crypto } = q;
function main() {
  if (process.argv[2] !== '--create-isolated-cluster') throw new Error('Explicit creation flag required');
  const data = path.join(root, 'data');
  if (!fs.existsSync(root) || fs.existsSync(data) || fs.existsSync(path.join(root, 'manifest.json'))) {
    throw new Error('Protected directory missing or cluster already exists. No overwrite allowed');
  }
  const source = q.readJson('source-structure-before.json');
  if (source.version !== '17.11' || source.tables.length !== 7 || source.functions.length !== 2) {
    throw new Error('Review source definitions before creating QA');
  }
  const schemaFile = path.join(root, 'source-public-schema.sql');
  let schema = fs.readFileSync(schemaFile, 'utf8');
  if ((schema.match(/^CREATE SCHEMA public;$/gm) || []).length !== 1 ||
    /^(COPY |INSERT INTO |CREATE POLICY |CREATE ROLE warehouse_app)/m.test(schema)) {
    throw new Error('Unexpected contents in reviewed schema-only capture');
  }
  schema = schema.replace(/^CREATE SCHEMA public;\r?$/m, '-- public already exists in a new PostgreSQL database');
  const adminPassword = crypto.randomBytes(32).toString('hex');
  const ownerPassword = crypto.randomBytes(32).toString('hex');
  const bootstrap = path.join(root, 'initdb-password.tmp');
  fs.writeFileSync(bootstrap, adminPassword + '\n');
  fs.writeFileSync(path.join(root, 'qa.pgpass'),
    `127.0.0.1:${port}:*:qa_cluster_admin:${adminPassword}\n127.0.0.1:${port}:*:postgres:${ownerPassword}\n`);
  try {
    q.run('initdb', ['-D', data, '-U', 'qa_cluster_admin', '--encoding=UTF8', '--locale=C',
      '--auth-host=scram-sha-256', '--auth-local=scram-sha-256', '--pwfile', bootstrap]);
  } finally {
    // A single generated temporary password file in the fixed QA directory.
    if (fs.existsSync(bootstrap)) fs.unlinkSync(bootstrap);
  }
  const cert = path.join(root, 'qa-server.crt');
  const key = path.join(root, 'qa-server.key');
  const openssl = spawnSync('C:\\Program Files\\Git\\usr\\bin\\openssl.exe', [
    'req', '-x509', '-newkey', 'rsa:3072', '-nodes', '-days', '90',
    '-keyout', key, '-out', cert, '-subj', '/CN=localhost', '-addext', 'subjectAltName=IP:127.0.0.1,DNS:localhost',
  ], { windowsHide: true, encoding: 'utf8', timeout: 30000 });
  if (openssl.status !== 0) throw new Error('QA TLS certificate generation failed');
  const marker = crypto.randomUUID();
  fs.appendFileSync(path.join(data, 'postgresql.conf'), `
# D1.5.5-A separate loopback cluster
listen_addresses = '127.0.0.1'
port = ${port}
max_connections = 30
shared_buffers = '32MB'
ssl = on
ssl_cert_file = '${cert.replaceAll('\\', '/')}'
ssl_key_file = '${key.replaceAll('\\', '/')}'
password_encryption = 'scram-sha-256'
log_statement = 'none'
log_min_error_statement = 'panic'
warehouse.qa_marker = '${marker}'
`);
  fs.writeFileSync(path.join(data, 'pg_hba.conf'),
    'hostssl all all 127.0.0.1/32 scram-sha-256\nhostnossl all all 127.0.0.1/32 reject\n');
  const control = q.run('pg_controldata', [data]);
  const systemIdentifier = control.match(/Database system identifier:\s+(\d+)/)?.[1];
  if (!systemIdentifier) throw new Error('Cannot identify new QA cluster');
  q.saveJson('manifest.json', { root, database, port, marker, systemIdentifier,
    sourceSchemaSha256: q.hash(schemaFile), createdAt: new Date().toISOString(),
    purpose: 'Isolated synthetic SQL security QA. No Supabase Auth or Data API.' });
  fs.writeFileSync(path.join(root, 'qa-services.conf'), ['security-qa-admin', 'security-qa-owner'].map((name, i) =>
    `[${name}]\nhost=127.0.0.1\nport=${port}\ndbname=${database}\nuser=${i ? 'postgres' : 'qa_cluster_admin'}\nsslmode=verify-full\nsslrootcert=${cert.replaceAll('\\', '/')}\npassfile=${path.join(root, 'qa.pgpass').replaceAll('\\', '/')}\n`).join('\n'));
  q.run('pg_ctl', ['-D', data, '-l', path.join(root, 'postgres.log'), '-w', '-t', '20', 'start']);
  finishSchema(ownerPassword);
}
function finishSchema(ownerPassword) {
  let schema = fs.readFileSync(path.join(root, 'source-public-schema.sql'), 'utf8');
  schema = schema.replace(/^CREATE SCHEMA public;\r?$/m, '-- public already exists in a new PostgreSQL database');
  const roleSql = `
CREATE ROLE postgres LOGIN INHERIT NOSUPERUSER CREATEDB CREATEROLE REPLICATION BYPASSRLS;
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE ROLE authenticator LOGIN NOINHERIT;
CREATE ROLE supabase_admin NOLOGIN;
CREATE ROLE supabase_auth_admin NOLOGIN;
CREATE ROLE dashboard_user NOLOGIN;
GRANT anon, authenticated, service_role TO authenticator;
GRANT anon, authenticated, service_role, pg_read_all_data, pg_monitor, pg_signal_backend TO postgres;
-- QA superuser is separate. Managed-role memberships are intentionally incomplete.
`;
  // Roles are global to this newly initialized cluster only. Never touches port 5432.
  q.sql(roleSql +
    `ALTER ROLE postgres PASSWORD '${ownerPassword}';\nCREATE DATABASE ${database} OWNER postgres TEMPLATE template0;`, 'postgres');
  fs.writeFileSync(path.join(root, 'roles-baseline.sql'), roleSql);
  const authStub = `
CREATE SCHEMA auth AUTHORIZATION supabase_admin;
SET ROLE supabase_admin;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role, postgres;
GRANT USAGE, CREATE ON SCHEMA auth TO dashboard_user, supabase_auth_admin;
RESET ROLE;
CREATE TABLE auth.users(id uuid PRIMARY KEY, email text UNIQUE);
ALTER TABLE auth.users OWNER TO supabase_auth_admin;
ALTER TABLE auth.users ENABLE ROW LEVEL SECURITY;
SET ROLE supabase_auth_admin;
GRANT ALL ON TABLE auth.users TO dashboard_user;
GRANT ALL ON TABLE auth.users TO postgres;
GRANT SELECT ON TABLE auth.users TO postgres WITH GRANT OPTION;
RESET ROLE;
`;
  q.sql(authStub + schema);
  fs.writeFileSync(path.join(root, 'qa-public-schema-reviewed.sql'), schema);
  fs.writeFileSync(path.join(root, 'auth-stub.sql'), authStub);
  q.sql(fs.readFileSync(path.join(__dirname, 'synthetic-fixture.sql'), 'utf8'), database, true);
  console.log(JSON.stringify({ created: true, database, host: '127.0.0.1', port,
    tls: 'verify-full', data: 'synthetic', hardeningApplied: false }));
}
try { main(); } catch (error) { console.error(error.message); process.exitCode = 1; }
