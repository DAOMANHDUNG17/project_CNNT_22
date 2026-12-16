const qa = require('../security-qa/local-qa.cjs');

const database = 'warehouse_network_e12';
const staffAuthId = 'e1200000-0000-4000-8000-000000000001';
const scenarios = Object.freeze({
  E1: { product: 'QA-E-01', code: 'QA-E-BOX24-A', movement: 'OUT', finalStock: '52' },
  E2: { product: 'QA-E-02', code: 'QA-E-BOX24-B', movement: 'IN', finalStock: '148' },
});

function guardedSql(sql, variables = {}, readOnly = true) {
  // Reuse the reviewed cluster guard and restrict the substituted target to this fixed database.
  const guard = qa.guard('postgres').replace("current_database() <> 'postgres'", `current_database() <> '${database}'`);
  const args = ['-X', '-qAt', '-w', '-v', 'ON_ERROR_STOP=1'];
  for (const [name, value] of Object.entries(variables)) args.push('-v', `${name}=${value}`);
  return qa.run('psql', args, {
    env: { ...qa.env('postgres'), PGDATABASE: database, PGCLIENTENCODING: 'UTF8' },
    input: `BEGIN ${readOnly ? 'ISOLATION LEVEL REPEATABLE READ READ ONLY' : ''};\n${guard}SET LOCAL ROLE postgres;\n${sql}\nCOMMIT;`,
  }).trim();
}

function setup() {
  const exists = qa.sql(`SELECT count(*) FROM pg_database WHERE datname = '${database}';`, 'postgres');
  if (exists === '0') qa.sql(`CREATE DATABASE ${database} OWNER postgres TEMPLATE template0;`, 'postgres');
  const tableCount = guardedSql("SELECT count(*) FROM pg_tables WHERE schemaname IN ('public','auth');");
  if (tableCount === '0') {
    const schema = qa.run('pg_restore', ['--schema-only', '--no-owner', '--no-privileges', '--file=-', qa.path.join(qa.root, 'baseline.backup')]);
    const fixture = qa.fs.readFileSync(qa.path.join(__dirname, 'fixture.sql'), 'utf8');
    guardedSql(`${schema}\nSET LOCAL search_path TO public;\n${fixture}`, {}, false);
  }
  return verify();
}

function verify() {
  const identity = JSON.parse(guardedSql(`SELECT jsonb_build_object(
    'database', current_database(), 'host', host(inet_server_addr()), 'port', inet_server_port(),
    'tls', (SELECT ssl FROM pg_stat_ssl WHERE pid = pg_backend_pid()),
    'staff', (SELECT to_jsonb(s) FROM (
      SELECT u.user_id::text, u.username, u.role, a.scan_point_id
      FROM public.users u JOIN public.user_scan_point_access a USING (user_id)
      JOIN public.scan_points p USING (scan_point_id)
      WHERE u.auth_user_id = '${staffAuthId}' AND u.is_active AND a.is_active AND p.is_active
    ) s),
    'units', (SELECT jsonb_agg(to_jsonb(u) ORDER BY product_id) FROM (
      SELECT product_id, scan_code, conversion_factor FROM public.product_units WHERE scan_code IN ('QA-E-BOX24-A','QA-E-BOX24-B')
    ) u)
  );`));
  if (identity.tls !== true || identity.staff?.role !== 'STAFF' || identity.staff.scan_point_id !== 'QA-E-SCAN' ||
      JSON.stringify(identity.units?.map(unit => [unit.product_id, unit.scan_code, unit.conversion_factor])) !==
      JSON.stringify(Object.values(scenarios).map(item => [item.product, item.code, 24]))) {
    throw new Error('QA fixture did not match the demo configuration.');
  }
  return identity;
}

function snapshot(scenario, uuid = '') {
  if (!Object.hasOwn(scenarios, scenario) || (uuid && !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(uuid))) {
    throw new Error('Use E1 or E2 and, optionally, a valid transaction UUID.');
  }
  const sql = qa.fs.readFileSync(qa.path.join(__dirname, 'snapshot.sql'), 'utf8');
  return JSON.parse(guardedSql(sql, { audit_product: scenarios[scenario].product, audit_uuid: uuid }));
}

function reset(scenario, uuid) {
  if (!uuid) throw new Error('Reset requires the UUID of the completed QA transaction.');
  snapshot(scenario, uuid);
  const item = scenarios[scenario];
  const deleted = guardedSql(`
SELECT product_id FROM public.products WHERE product_id = :'audit_product' FOR UPDATE \\gset
SELECT quantity_base FROM public.inventory WHERE product_id = :'audit_product' FOR UPDATE \\gset
WITH removed AS (
  DELETE FROM public.stock_transactions t
  USING public.users u
  WHERE t.transaction_id = :'audit_uuid'::uuid AND t.product_id = :'audit_product'
    AND t.user_id = u.user_id AND u.auth_user_id = :'audit_staff'::uuid
    AND t.scan_code_snapshot = :'audit_code' AND t.movement_type = :'audit_movement' AND t.scan_point_id = 'QA-E-SCAN'
    AND t.quantity_packages = 2 AND t.conversion_factor_snapshot = 24
    AND t.inventory_before = 100 AND t.inventory_after = :'audit_final'::bigint
    AND :'quantity_base'::bigint = :'audit_final'::bigint
    AND (SELECT count(*) FROM public.stock_transactions s WHERE s.product_id = t.product_id) = 1
  RETURNING t.product_id
)
UPDATE public.inventory i SET quantity_base = 100 FROM removed
WHERE i.product_id = removed.product_id RETURNING i.product_id;`, {
    audit_product: item.product, audit_uuid: uuid, audit_staff: staffAuthId,
    audit_code: item.code, audit_movement: item.movement, audit_final: item.finalStock,
  }, false);
  if (deleted !== item.product) throw new Error('Nothing changed. Reset requires exactly one matching demo transaction and its expected final stock.');
  return snapshot(scenario, uuid);
}

function connectionUrl() {
  verify();
  const prefix = `127.0.0.1:${qa.port}:*:postgres:`;
  const entry = qa.fs.readFileSync(qa.path.join(qa.root, 'qa.pgpass'), 'utf8').split(/\r?\n/).find(line => line.startsWith(prefix));
  if (!entry) throw new Error('QA local credential is missing.');
  const url = new URL(`postgresql://postgres@127.0.0.1:${qa.port}/${database}`);
  url.password = entry.slice(prefix.length).replace(/\\([\\:])/g, '$1');
  return url.href;
}

if (require.main === module) {
  const [command, scenario, uuid] = process.argv.slice(2);
  try {
    const operations = { setup, verify, snapshot: () => snapshot(scenario, uuid), reset: () => reset(scenario, uuid) };
    if (!Object.hasOwn(operations, command)) throw new Error('Use setup, verify, snapshot E1|E2 [UUID], or reset E1|E2 UUID.');
    console.log(JSON.stringify(operations[command](), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = { connectionUrl, database, staffAuthId, scenarios, snapshot };
