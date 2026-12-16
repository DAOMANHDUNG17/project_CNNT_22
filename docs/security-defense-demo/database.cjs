const qa = require('../security-qa/local-qa.cjs');

const database = 'warehouse_security_e42';
const controlUuid = 'e4200000-0000-4000-8000-000000000101';
const deniedUuid = 'e4200000-0000-4000-8000-000000000102';
const runtimeRoot = qa.path.join(qa.root, 'security-e42');
const accounts = Object.fromEntries(['ADMIN','STAFF','VIEWER'].map((role, index) => [role, {
  id: String(index + 1), subject: `e4200000-0000-4000-8000-00000000000${index + 1}`,
  username: `e42_${role.toLowerCase()}`, email: `${role.toLowerCase()}@warehouse-e42.example.test`,
}]));

function guardedSql(sql, readOnly = true, target = database) {
  const guard = qa.guard('postgres').replace("current_database() <> 'postgres'", `current_database() <> '${target}'`);
  return qa.run('psql', ['-X', '-qAt', '-w', '-v', 'ON_ERROR_STOP=1'], {
    env: { ...qa.env('postgres'), PGDATABASE: target, PGCLIENTENCODING: 'UTF8' },
    input: `BEGIN ${readOnly ? 'ISOLATION LEVEL REPEATABLE READ READ ONLY' : ''};\n${guard}SET LOCAL ROLE postgres;\n${sql}\nCOMMIT;`,
  }).trim();
}

function snapshot() {
  return JSON.parse(guardedSql(qa.fs.readFileSync(qa.path.join(__dirname, 'snapshot.sql'), 'utf8')));
}

function verify() {
  const observed = snapshot();
  if (!observed.tls || observed.database !== database || observed.host !== '127.0.0.1' || observed.port !== qa.port ||
      JSON.stringify(observed.accounts?.map(row => [row.id, row.role, row.active])) !==
      JSON.stringify(Object.entries(accounts).map(([role, account]) => [account.id, role, true])) || !observed.inventory) {
    throw new Error('E4.2 database or fixture identity did not match.');
  }
  return observed;
}

function setup() {
  const hasDatabase = qa.sql(`SELECT count(*) FROM pg_database WHERE datname = '${database}';`, 'postgres');
  if (hasDatabase === '0') qa.sql(`CREATE DATABASE ${database} OWNER postgres TEMPLATE template0;`, 'postgres');
  if (guardedSql("SELECT count(*) FROM pg_tables WHERE schemaname IN ('public','auth');") === '0') {
    const schema = qa.run('pg_restore', ['--schema-only', '--no-owner', '--no-privileges', '--file=-', qa.path.join(qa.root, 'baseline.backup')]);
    const fixture = qa.fs.readFileSync(qa.path.join(__dirname, 'fixture.sql'), 'utf8');
    guardedSql(`${schema}\nSET LOCAL search_path TO public;\n${fixture}`, false);
  }
  return verify();
}

function resetMovement() {
  const changed = guardedSql(`
SELECT product_id FROM public.products WHERE product_id = 'QA-E4-01' FOR UPDATE \\gset
SELECT quantity_base FROM public.inventory WHERE product_id = 'QA-E4-01' FOR UPDATE \\gset
WITH removed AS (
  DELETE FROM public.stock_transactions AS t USING public.users AS u
  WHERE t.product_id = 'QA-E4-01' AND t.transaction_id = '${controlUuid}' AND t.user_id = u.user_id
    AND u.username = 'e42_staff' AND t.scan_point_id = 'QA-E4-A' AND t.movement_type = 'IN'
    AND t.scan_code_snapshot = 'QA-E4-BOX12' AND t.quantity_packages = 1 AND t.conversion_factor_snapshot = 12
    AND t.inventory_before = 100 AND t.inventory_after = 112 AND :'quantity_base' = '112'
    AND (SELECT count(*) FROM public.stock_transactions WHERE product_id = t.product_id) = 1
    AND EXISTS (SELECT 1 FROM public.user_scan_point_access g WHERE g.user_id = t.user_id AND g.scan_point_id = t.scan_point_id AND g.is_active)
  RETURNING t.product_id
)
UPDATE public.inventory i SET quantity_base = 100 FROM removed WHERE i.product_id = removed.product_id RETURNING i.product_id;`, false);
  if (changed !== 'QA-E4-01') throw new Error('Reset made no change. Restore the grant through the ADMIN route and verify the control row.');
  return verify();
}

function connectionUrl() {
  verify();
  const prefix = `127.0.0.1:${qa.port}:*:postgres:`;
  const entry = qa.fs.readFileSync(qa.path.join(qa.root, 'qa.pgpass'), 'utf8').split(/\r?\n/).find(line => line.startsWith(prefix));
  if (!entry) throw new Error('Missing local QA credential.');
  const url = new URL(`postgresql://postgres@127.0.0.1:${qa.port}/${database}`);
  url.password = entry.slice(prefix.length).replace(/\\([\\:])/g, '$1');
  return url.href;
}

if (require.main === module) {
  try {
    const command = process.argv[2];
    const commands = { setup, verify, snapshot, 'reset-movement': resetMovement };
    if (!Object.hasOwn(commands, command)) throw new Error('Use setup, verify, snapshot or reset-movement.');
    console.log(JSON.stringify(commands[command](), null, 2));
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}

module.exports = { accounts, database, controlUuid, deniedUuid, runtimeRoot, connectionUrl, verify, snapshot, resetMovement };
