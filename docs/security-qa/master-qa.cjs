// MASTER TASK orchestration. Every SQL mutation is pinned to isolated Local QA.
const q = require('./local-qa.cjs');
const { spawnSync } = require('node:child_process');
const { fs,path,root,project,database } = q;
const scope = ['users','products','product_units','inventory','stock_transactions','scan_points','user_scan_point_access'];
function session() {
  const name = q.readJson('master-session.json').directory;
  if (!/^master-\d{8}T\d{6}Z$/.test(name)) throw new Error('Invalid master session');
  return path.join(root,name);
}
function save(name,value) {
  const file = path.join(session(),name);
  if (fs.existsSync(file)) throw new Error('Evidence exists, refusing overwrite: '+name);
  fs.writeFileSync(file,JSON.stringify(value,null,2));
}
function capture(db=database) {
  const snapshotFile = path.join(project,'docs/security-hardening/00_snapshot.sql').replaceAll('\\','/');
  const acl = JSON.parse(q.sql(`\\i '${snapshotFile}'`,db,true));
  const data = {};
  for (const table of [...scope.map(x=>'public.'+x),'auth.users']) {
    data[table] = JSON.parse(q.sql(`BEGIN READ ONLY; SELECT jsonb_build_object('count',count(*),
      'digest',md5(COALESCE(string_agg(value,'|' ORDER BY value),'')))
      FROM (SELECT to_jsonb(t)::text AS value FROM ${table} t) s; COMMIT;`,db,true));
  }
  const sequenceState=JSON.parse(q.sql(`BEGIN READ ONLY; SELECT jsonb_build_object(
    'users',(SELECT jsonb_build_array(last_value,is_called) FROM public.users_user_id_seq),
    'product_units',(SELECT jsonb_build_array(last_value,is_called) FROM public.product_units_product_unit_id_seq)); COMMIT;`,db,true));
  return { acl,data,sequenceState };
}
function backupRestoreHardened() {
  const target=q.hardenedRestoreDatabase;
  if(q.sql(`SELECT NOT EXISTS(SELECT 1 FROM pg_database WHERE datname='${target}');`)!=='t') throw new Error('Hardened restore target exists');
  const archive=path.join(session(),'hardened.backup');
  if(fs.existsSync(archive)) throw new Error('Hardened backup exists');
  const before=capture();save('hardened-backup-state.json',before);
  q.run('pg_dump',['-w','-Fc','--file',archive]);
  q.run('pg_dumpall',['-w','--roles-only','--no-role-passwords','--file',path.join(session(),'hardened-roles-no-secrets.sql')]);
  const toc=q.run('pg_restore',['--list',archive]);
  const listFile=path.join(session(),'hardened-restore.toc');
  fs.writeFileSync(listFile,toc.replace(/^\d+;\s+\d+\s+\d+\s+SCHEMA - public .+$/gm,line=>';'+line));
  q.sql(`CREATE DATABASE ${target} OWNER postgres TEMPLATE template0;`);
  q.sql('SELECT 1;',target);
  q.run('pg_restore',['-w','--single-transaction','--exit-on-error','--use-list',listFile,'--dbname',target,archive],{database:target});
  q.sql(`GRANT CONNECT ON DATABASE ${target} TO warehouse_app;`,target,true);
  const after=capture(target);
  const normalize=value=>{
   const result=JSON.parse(JSON.stringify(value)); result.acl.database='<QA>';
   for(const row of result.acl.acl)if(row.scope==='database')row.object_name='<QA>';
   return result;
  };
  if(JSON.stringify(normalize(before))!==JSON.stringify(normalize(after))) throw new Error('Hardened restore mismatch');
  q.sql(`BEGIN READ ONLY; \\i '${path.join(project,'docs/security-hardening/20_verify_design.sql').replaceAll('\\','/')}'\nROLLBACK;`,target,true);
  save('hardened-restore-verification.json',{checkedAt:new Date().toISOString(),target,archive,
   sha256:q.hash(archive),bytes:fs.statSync(archive).size,aclDataSequencesExactlyRestored:true,verification:'PASS'});
  console.log(JSON.stringify({hardenedBackupRestore:'PASS',target,bytes:fs.statSync(archive).size}));
}
function init() {
  if (fs.existsSync(path.join(root,'master-session.json'))) throw new Error('Master session exists');
  q.assertSnapshot(); q.sql('SELECT 1;');
  const directory='master-'+new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
  fs.mkdirSync(path.join(root,directory));
  q.saveJson('master-session.json',{directory});
  const git=spawnSync('git',['ls-files','--cached','--others','--exclude-standard','-z'],{cwd:project,windowsHide:true});
  if(git.status!==0) throw new Error('Cannot inventory workspace');
  const hashes={};
  for(const relative of git.stdout.toString('utf8').split('\0').filter(Boolean)) {
    const source=path.resolve(project,relative);
    if(!source.startsWith(project+path.sep)||!fs.statSync(source).isFile()) continue;
    const target=path.join(session(),'workspace-before',relative);
    fs.mkdirSync(path.dirname(target),{recursive:true}); fs.copyFileSync(source,target);
    hashes[relative]=q.hash(source);
  }
  for(const relative of ['backend/.env','frontend/.env','frontend/.env.lan.local']) {
    const source=path.join(project,relative); if(fs.existsSync(source)) hashes[relative]=q.hash(source);
  }
  fs.cpSync(path.join(project,'backend/dist'),path.join(session(),'backend-dist-before'),{recursive:true,errorOnExist:true});
  fs.symlinkSync(path.join(project,'backend/node_modules'),path.join(session(),'node_modules'),'junction');
  save('workspace-hashes-before.json',hashes);
  // Pre-edit snapshot uses the already reviewed read-only derivative from A.
  const acl=JSON.parse(q.sql(fs.readFileSync(path.join(root,'snapshot-readonly.sql'),'utf8'),database,true));
  save('acl-before.json',acl);
  q.run('pg_dump',['-w','-Fc','--file',path.join(session(),'pre-hardening.backup')]);
  save('pre-hardening-checksum.json',{sha256:q.hash(path.join(session(),'pre-hardening.backup'))});
  console.log(JSON.stringify({preflight:'PASS',backup:session(),snapshot:'pre-hardening.backup'}));
}
function script(name) {
  if(!['10_apply_design.sql','20_verify_design.sql','90_rollback_design.sql'].includes(name)) throw new Error('Script not allowed');
  const file=path.join(project,'docs/security-hardening',name).replaceAll('\\','/');
  const input=q.guard()+`SET ROLE postgres;\n\\set d154_approved_database ${database}\n\\i '${file}'\n`;
  const r=spawnSync(path.join(q.bin,'psql.exe'),['-X','-qAt','-w','-v','ON_ERROR_STOP=1'],
    {env:q.env(),input,encoding:'utf8',windowsHide:true,timeout:60000});
  fs.writeFileSync(path.join(session(),name+'.last.log'),r.stdout+'\n'+r.stderr);
  if(r.status!==0) {
    // Script input contains no credentials. Strip server connection diagnostics.
    const diagnostic=(r.stderr||'').split('\n').filter(x=>/ERROR:|HINT:|CONTEXT:/.test(x)).join('\n');
    console.error(diagnostic.slice(0,1500)); throw new Error(name+' failed with exit '+r.status);
  }
  console.log(JSON.stringify({script:name,exit:0,target:database}));
}
function activate() {
  q.sql('SELECT 1;');
  const passfile=path.join(root,'qa.pgpass');
  const existing=fs.readFileSync(passfile,'utf8').split('\n').find(line=>line.startsWith(`127.0.0.1:${q.port}:*:warehouse_app:`));
  if(existing) {
    const password=existing.split(':')[4];
    q.sql(`ALTER ROLE warehouse_app LOGIN PASSWORD '${password}';`);
    console.log(JSON.stringify({activated:'warehouse_app',scope:'local QA only',reusedQaCredential:true})); return;
  }
  const password=q.crypto.randomBytes(32).toString('hex');
  q.sql(`ALTER ROLE warehouse_app LOGIN PASSWORD '${password}';`);
  // Append once, keeping earlier QA credentials and all production credentials intact.
  fs.appendFileSync(passfile,`127.0.0.1:${q.port}:*:warehouse_app:${password}\n`);
  console.log(JSON.stringify({activated:'warehouse_app',scope:'local QA only'}));
}
function compareRollback(label='rollback') {
  const before=JSON.parse(fs.readFileSync(path.join(session(),'acl-before.json')));
  const after=capture().acl;
  if(JSON.stringify(before)!==JSON.stringify(after)) { save('rollback-acl-different.json',after); throw new Error('Rollback ACL snapshot differs'); }
  save(label+'-verification.json',{checkedAt:new Date().toISOString(),aclExactlyRestored:true});
  console.log(JSON.stringify({rollback:'PASS',aclExactlyRestored:true}));
}
function authBoundaryCheck() {
  const file=path.join(project,'docs/security-hardening/05_auth_read_boundary.sql').replaceAll('\\','/');
  const output=q.sql(`BEGIN;
    CREATE ROLE warehouse_auth_probe NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
    \\i '${file}'
    GRANT USAGE ON SCHEMA warehouse_private TO warehouse_auth_probe;
    GRANT SELECT ON warehouse_private.linked_auth_accounts TO warehouse_auth_probe;
    GRANT EXECUTE ON FUNCTION warehouse_private.auth_email_exists(text) TO warehouse_auth_probe;
    SET LOCAL ROLE warehouse_auth_probe;
    DO $checks$ BEGIN
      IF (SELECT count(*) FROM warehouse_private.linked_auth_accounts)<>4
        OR EXISTS(SELECT 1 FROM warehouse_private.linked_auth_accounts WHERE email='unlinked@warehouse.example.test')
        OR NOT warehouse_private.auth_email_exists('UNLINKED@WAREHOUSE.EXAMPLE.TEST')
        OR warehouse_private.auth_email_exists('new@warehouse.example.test')
      THEN RAISE EXCEPTION 'Auth read boundary mismatch'; END IF;
      BEGIN
        PERFORM id FROM auth.users;
        RAISE EXCEPTION 'Probe unexpectedly read auth.users';
      EXCEPTION WHEN insufficient_privilege THEN NULL; END;
    END $checks$;
    SELECT jsonb_build_object('linkedOnly',true,'unlinkedDuplicateCaseInsensitive',true,'directAuthDenied',true);
    ROLLBACK;`,database,true);
  save('auth-boundary-transaction.json',JSON.parse(output));
  compareRollback();
  console.log(JSON.stringify({authBoundary:'PASS',temporaryObjectsRolledBack:true}));
}
if(require.main===module) try {
  const action=process.argv[2];
  if(action==='init') init();
  else if(action==='apply') script('10_apply_design.sql');
  else if(action==='verify') script('20_verify_design.sql');
  else if(action==='rollback') script('90_rollback_design.sql');
  else if(action==='activate') activate();
  else if(action==='compare-rollback') compareRollback('full-rollback');
  else if(action==='auth-boundary-check') authBoundaryCheck();
  else if(action==='backup-restore-hardened') backupRestoreHardened();
  else if(action==='capture') {save(process.argv[3],capture()); console.log('QA evidence captured');}
  else throw new Error('Use init, apply, verify, rollback, activate, compare-rollback or capture');
} catch(error) {console.error(error.message);process.exitCode=1;}
module.exports={session,capture,scope};
