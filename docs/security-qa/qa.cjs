// Local QA operations only. No production profile and no migration/apply command.
const q = require('./local-qa.cjs');
const { fs, path, root, database, restoreDatabase } = q;
const { structureQuery } = require('./structure.cjs');
const scope = ['users','products','product_units','inventory','stock_transactions','scan_points','user_scan_point_access'];
function structure(db = database) {
  return JSON.parse(q.sql(`BEGIN READ ONLY; SET LOCAL search_path=pg_catalog; ${structureQuery}; COMMIT;`, db));
}
function acl(db = database) {
  return JSON.parse(q.sql(fs.readFileSync(path.join(root, 'snapshot-readonly.sql'), 'utf8'), db, true));
}
function data(db = database) {
  const counts = {};
  for (const table of [...scope.map(x => 'public.' + x), 'auth.users']) {
    counts[table] = JSON.parse(q.sql(`BEGIN READ ONLY;
      SELECT jsonb_build_object('count',count(*),'digest',md5(COALESCE(string_agg(row_value,'|' ORDER BY row_value),'')))
      FROM (SELECT to_jsonb(t)::text AS row_value FROM ${table} t) s; COMMIT;`, db, true));
  }
  const sequences = JSON.parse(q.sql(`BEGIN READ ONLY;
    SELECT jsonb_build_object('users',(SELECT jsonb_build_array(last_value,is_called) FROM public.users_user_id_seq),
      'product_units',(SELECT jsonb_build_array(last_value,is_called) FROM public.product_units_product_unit_id_seq)); COMMIT;`, db, true));
  return { tables: counts, sequences };
}
function equal(a, b, name) {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(name + ' differs');
}
function normalizeStructure(value) {
  const result = JSON.parse(JSON.stringify(value));
  result.functions = result.functions.map(text => text.replaceAll('\r\n','\n'));
  // Accept only the two exact, reviewed representations of these ARRAY casts.
  for (const t of result.tables) for (const c of t.constraints) {
    const approved = c[0] === 'users_role_check' ? ['role',['ADMIN','STAFF','VIEWER']] :
      c[0] === 'stock_transactions_movement_type_check' ? ['movement_type',['IN','OUT']] : null;
    if (!approved) continue;
    const [column,values] = approved;
    const a = `CHECK (((${column})::text = ANY ((ARRAY[${values.map(v => `'${v}'::character varying`).join(', ')}])::text[])))`;
    const b = `CHECK (((${column})::text = ANY (ARRAY[${values.map(v => `('${v}'::character varying)::text`).join(', ')}])))`;
    if (c[1] !== a && c[1] !== b) throw new Error('Unreviewed CHECK representation');
    c[1] = a;
  }
  return result;
}
function normalizeAcl(snapshot) {
  const result = JSON.parse(JSON.stringify(snapshot));
  result.database = '<qa-database>';
  for (const row of result.acl) if (row.scope === 'database') row.object_name = '<qa-database>';
  return result;
}
function capture(db = database) { return { structure: structure(db), acl: acl(db), data: data(db) }; }
function verify() {
  const current = capture();
  q.saveJson('qa-observed.json', current);
  equal(normalizeStructure(q.readJson('source-structure-before.json')), normalizeStructure(current.structure), 'Business definitions');
  const sourceAcl = q.readJson('source-acl-before.json');
  const withoutDatabaseAcl = s => s.acl.filter(row => row.scope !== 'database');
  equal(withoutDatabaseAcl(sourceAcl), withoutDatabaseAcl(current.acl), 'Scoped ACL baseline');
  for (const key of ['roles','relations','routines','triggers','identity','policies','membership']) {
    equal(sourceAcl[key], current.acl[key], key);
  }
  // Existing design assertion also concatenates catalog "char". Check a read-only derivative.
  let assertion = fs.readFileSync(path.join(q.project, 'docs/security-hardening/assert_acl.sql'), 'utf8');
  assertion = assertion.replace(/\|\| d\.defaclobjtype,/g, '|| d.defaclobjtype::text,');
  const assertionSql = '\\set d154_acl_phase baseline\nBEGIN READ ONLY;\n' + assertion + '\nROLLBACK;';
  fs.writeFileSync(path.join(root, 'assert-baseline-readonly.sql'), assertionSql);
  q.sql(assertionSql, database, true);
  const authQueries = JSON.parse(q.sql(`BEGIN READ ONLY;
    SELECT jsonb_build_object(
      'list_join',(SELECT count(*)=4 AND count(a.email)=4 FROM public.users u LEFT JOIN auth.users a ON a.id=u.auth_user_id),
      'reconciliation_join',(SELECT a.email='admin@warehouse.example.test' FROM public.users u LEFT JOIN auth.users a ON a.id=u.auth_user_id
        WHERE u.auth_user_id='d1555000-0000-4000-8000-000000000001'),
      'patch_result_join',(SELECT a.email='staff@warehouse.example.test' FROM public.users u LEFT JOIN auth.users a ON a.id=u.auth_user_id
        WHERE u.user_id=(SELECT user_id FROM public.users WHERE username='qa_staff')),
      'duplicate_unlinked',EXISTS(SELECT 1 FROM auth.users WHERE lower(email)=lower('UNLINKED@WAREHOUSE.EXAMPLE.TEST')),
      'new_email_absent',NOT EXISTS(SELECT 1 FROM auth.users WHERE lower(email)=lower('new@warehouse.example.test')),
      'unlinked_not_in_profiles',NOT EXISTS(SELECT 1 FROM public.users WHERE auth_user_id='d1555000-0000-4000-8000-000000000005'),
      'no_runtime_role',NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='warehouse_app'),
      'no_private_schema',NOT EXISTS(SELECT 1 FROM pg_namespace WHERE nspname='warehouse_private'),
      'no_policies',NOT EXISTS(SELECT 1 FROM pg_policy p JOIN pg_class c ON c.oid=p.polrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public'));
    COMMIT;`, database, true));
  if (Object.values(authQueries).some(x => x !== true)) throw new Error('Synthetic Auth query verification failed');
  const rls = JSON.parse(q.sql(`BEGIN READ ONLY;
    SET LOCAL ROLE authenticated;
    SELECT jsonb_build_object('authenticated_access_rows',count(*)) FROM public.user_scan_point_access;
    ROLLBACK;`));
  if (rls.authenticated_access_rows !== 0) throw new Error('Expected baseline RLS default denial');
  const result = { checkedAt: new Date().toISOString(), localConnection: 'PASS',
    host: '127.0.0.1', port: q.port, database, tls: 'verify-full',
    businessStructureMatchesSourceAfterReviewedNormalization: true,
    structureNormalization: ['CRLF to LF in two trigger bodies', 'Two exact equivalent ARRAY casts in CHECK constraints'],
    scopedAclMatchesSource: true, baselineAssertionReadOnlyDerivative: 'PASS',
    businessTables: current.structure.tables.length,
    constraints: current.structure.tables.reduce((sum, t) => sum + t.constraints.length, 0),
    triggers: current.acl.triggers.length, identities: current.acl.identity.length, policies: current.acl.policies.length,
    authQueries, baselineRls: rls, counts: Object.fromEntries(Object.entries(current.data.tables).map(([k,v]) => [k,v.count])),
    migrationApplied: false, limitations: ['Synthetic auth.users(id,email) only', 'No Supabase Auth, JWKS, Data API or Supavisor'] };
  q.saveJson('verification.json', result);
  console.log(JSON.stringify(result));
}
function snapshot() {
  const archive = path.join(root, 'baseline.backup');
  if (fs.existsSync(archive)) throw new Error('Baseline backup exists. Refusing overwrite');
  const baseline = capture();
  q.saveJson('qa-baseline.json', baseline);
  q.sql('BEGIN READ ONLY; SELECT 1; COMMIT;');
  q.run('pg_dump', ['-w', '-Fc', '--file', archive]);
  q.run('pg_dumpall', ['-w', '--roles-only', '--no-role-passwords', '--file', path.join(root, 'roles-no-secrets.sql')]);
  const list = q.run('pg_restore', ['--list', archive]);
  fs.writeFileSync(path.join(root, 'baseline.toc'), list);
  const files = ['baseline.backup','baseline.toc','roles-no-secrets.sql','qa-baseline.json',
    'source-public-schema.sql','source-structure-before.json','source-acl-before.json'];
  q.saveJson('snapshot-manifest.json', { createdAt: new Date().toISOString(), database,
    systemIdentifier: q.readJson('manifest.json').systemIdentifier,
    sha256: Object.fromEntries(files.map(name => [name,q.hash(path.join(root,name))])) });
  console.log(JSON.stringify({ snapshot: 'PASS', archive, bytes: fs.statSync(archive).size, data: 'synthetic' }));
}
function restoreCheck() {
  q.assertSnapshot();
  const toc = fs.readFileSync(path.join(root, 'baseline.toc'), 'utf8');
  const schema = /^\d+;\s+\d+\s+\d+\s+SCHEMA - public .+$/gm;
  // A full database dump can omit the built-in public schema creation entry.
  if ((toc.match(schema) || []).length > 1) throw new Error('Unexpected public schema TOC');
  const listFile = path.join(root, 'restore-reviewed.toc');
  fs.writeFileSync(listFile, toc.replace(schema, line => '; public preexists in template0\n;' + line));
  if (q.sql(`SELECT NOT EXISTS(SELECT 1 FROM pg_database WHERE datname='${restoreDatabase}');`) === 't') {
    q.sql(`CREATE DATABASE ${restoreDatabase} OWNER postgres TEMPLATE template0;`);
  }
  const empty = q.sql(`BEGIN READ ONLY;
    SELECT NOT EXISTS(SELECT 1 FROM pg_namespace WHERE nspname NOT LIKE 'pg_%' AND nspname NOT IN ('public','information_schema'))
      AND NOT EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public')
      AND NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public')
      AND NOT EXISTS(SELECT 1 FROM pg_default_acl) AND NOT EXISTS(SELECT 1 FROM pg_extension WHERE extname<>'plpgsql'); COMMIT;`, restoreDatabase);
  if (empty !== 't') throw new Error('Restore QA database is not empty. Refusing overwrite');
  q.sql('BEGIN READ ONLY; SELECT 1; COMMIT;', restoreDatabase);
  q.run('pg_restore', ['-w', '--single-transaction', '--exit-on-error', '--use-list', listFile,
    '--dbname', restoreDatabase, path.join(root, 'baseline.backup')], { database: restoreDatabase });
  const restored = capture(restoreDatabase);
  const baseline = q.readJson('qa-baseline.json');
  equal(baseline.structure, restored.structure, 'Restored structure');
  equal(normalizeAcl(baseline.acl), normalizeAcl(restored.acl), 'Restored ACL');
  equal(baseline.data, restored.data, 'Restored data and sequence state');
  q.saveJson('restore-verification.json', { checkedAt: new Date().toISOString(), database: restoreDatabase,
    result: 'PASS', structure: true, ownersRlsAcl: true, rowDigests: true, sequences: true });
  console.log(JSON.stringify(q.readJson('restore-verification.json')));
}
function lifecycle(action) {
  const manifest = q.readJson('manifest.json');
  const control = q.run('pg_controldata', [path.join(root, 'data')]);
  if (!control.includes(manifest.systemIdentifier)) throw new Error('Cluster identity mismatch');
  if (action === 'stop') q.sql('SELECT 1;');
  q.run('pg_ctl', ['-D',path.join(root,'data'),'-l',path.join(root,'postgres.log'),'-w','-t','20',
    ...(action === 'stop' ? ['-m','fast','stop'] : ['start'])]);
  if (action === 'start') q.sql('SELECT 1;');
  console.log(JSON.stringify({ action, database, port: q.port, success: true }));
}
try {
  const action = process.argv[2];
  if (action === 'verify') verify();
  else if (action === 'snapshot') snapshot();
  else if (action === 'restore-check') restoreCheck();
  else if (action === 'start' || action === 'stop') lifecycle(action);
  else throw new Error('Use verify, snapshot, restore-check, start or stop');
} catch (error) { console.error(error.message); process.exitCode = 1; }
