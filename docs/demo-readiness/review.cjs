// Private demo review. No migrations, database writes, installs or cloud deployment.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {spawnSync}=require('node:child_process');
const project=path.resolve(__dirname,'../..');
const root='D:\\SmartWarehouse-Demo-Readiness-2026-11-25';
const bin='C:\\Program Files\\PostgreSQL\\17\\bin';
const dotenv=require(path.join(project,'backend/node_modules/dotenv'));
const postgres=require(path.join(project,'backend/node_modules/postgres')).default;
const hash=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex').toUpperCase();
const json=name=>JSON.parse(fs.readFileSync(path.join(root,name),'utf8').replace(/^\uFEFF/,''));
const save=(name,value)=>fs.writeFileSync(path.join(root,name),JSON.stringify(value,null,2),{flag:'wx'});
const walk=directory=>fs.readdirSync(directory,{withFileTypes:true}).flatMap(entry=>{
 const file=path.join(directory,entry.name);return entry.isDirectory()?walk(file):entry.isFile()?[file]:[];});
function run(name,args,env){
 const r=spawnSync(path.join(bin,name+'.exe'),args,{env,windowsHide:true,encoding:'utf8',timeout:120000});
 if(r.status!==0)throw new Error(name+' failed; diagnostic withheld to protect connection details');return r.stdout;
}
async function backup(){
 const config=dotenv.parse(fs.readFileSync(path.join(project,'backend/.env'))),url=new URL(config.DATABASE_URL);
 if(!url.hostname.endsWith('.pooler.supabase.com')&&!/^db\.[a-z0-9]+\.supabase\.co$/.test(url.hostname))throw new Error('Unexpected source host');
 const env={...process.env};for(const key of Object.keys(env))if(/^PG/i.test(key))delete env[key];
 Object.assign(env,{PGHOST:url.hostname,PGPORT:url.port||'5432',PGDATABASE:decodeURIComponent(url.pathname.slice(1)),
  PGUSER:decodeURIComponent(url.username),PGPASSWORD:decodeURIComponent(url.password),PGSSLMODE:'require',PGCONNECT_TIMEOUT:'8',
  PGOPTIONS:'-c default_transaction_read_only=on -c statement_timeout=60000'});
 const client=postgres(config.DATABASE_URL,{ssl:'require',connect_timeout:8,max:1,onnotice:()=>{}});
 let catalog;
 try{
  catalog=await client.begin('read only',async sql=>{
   await sql.unsafe('SELECT 1');
   // Check that the stable Auth SQL can be planned without retrieving account information.
   await sql.unsafe('SELECT u.user_id,a.email FROM public.users u LEFT JOIN auth.users a ON a.id=u.auth_user_id LIMIT 0');
   const [state]=await sql.unsafe(`SELECT current_setting('transaction_read_only') AS read_only,current_setting('server_version') AS version,
    current_user,(SELECT rolbypassrls FROM pg_roles WHERE rolname=current_user) AS bypass_rls,
    (SELECT count(*)::int FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r') AS tables,
    (SELECT count(*)::int FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' AND c.relrowsecurity) AS rls_tables,
    (SELECT count(*)::int FROM pg_policy p JOIN pg_class c ON c.oid=p.polrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public') AS policies,
    EXISTS(SELECT 1 FROM pg_roles WHERE rolname='warehouse_app') AS runtime_role_created,
    EXISTS(SELECT 1 FROM pg_namespace WHERE nspname='warehouse_private') AS private_schema_created,
    (SELECT count(*)::int FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.prosecdef) AS public_security_definer_functions`);
   return state;
  });
 }finally{await client.end();}
 if(catalog.read_only!=='on'||catalog.tables!==7||catalog.rls_tables!==7)throw new Error('Unexpected live catalog');
 const archive=path.join(root,'business-public-pre-demo.backup');if(fs.existsSync(archive))throw new Error('Backup exists; refusing overwrite');
 run('pg_dump',['-w','-Fc','--schema=public','--file',archive],env);
 const toc=run('pg_restore',['--list',archive],env);
 // Decode the entire archive to the Windows null device, never execute it.
 run('pg_restore',['--no-owner','--no-privileges','--file=NUL',archive],env);
 const count=(toc.match(/^\d+;\s+\d+\s+\d+\s+TABLE public /gm)||[]).length;
 if(count!==7)throw new Error('Expected seven business tables in backup');
 fs.writeFileSync(path.join(root,'business-public-pre-demo.toc'),toc,{flag:'wx'});
 const result={checkedAt:new Date().toISOString(),catalog,archive,bytes:fs.statSync(archive).size,sha256:hash(archive),
  tablesInArchive:count,fullArchiveDecodeExit:0,liveWrites:false,authRowsExported:false,restoreNotPerformed:true,
  limitation:'Public business backup only. Auth/Storage are not a complete Supabase backup.'};
 save('live-backup-verification.json',result);
 console.log(JSON.stringify({backup:'PASS',archive,bytes:result.bytes,tables:count,readOnly:true,
  runtimeOwnerRiskRetained:catalog.bypass_rls,privateSchemaCreated:catalog.private_schema_created}));
}
function verify(){
 const preservation=json('preservation-before.json');
 for(const [name,digest]of Object.entries(preservation))if(hash(path.join(project,name))!==digest)throw new Error('Preserved input changed: '+name);
 const master='D:\\SmartWarehouse-Security-QA-D155A-2026-11-25\\master-20261125T074233Z\\workspace-before';
 const stableFiles=['backend/src/users/users.service.ts','backend/src/main.ts','backend/src/main.spec.ts',
  'backend/test/users.e2e-spec.ts','backend/test/users.postgres.e2e-spec.ts'];
 for(const file of stableFiles)if(hash(path.join(project,file))!==hash(path.join(master,file)))throw new Error('Stable source differs: '+file);
 const archived=json('deferred-source-sha256.json');
 for(const [file,digest]of Object.entries(archived))if(hash(path.join(root,'deferred-hardening',file))!==digest)throw new Error('Deferred source backup differs');
 const source=fs.readFileSync(path.join(project,'backend/src/users/users.service.ts'),'utf8');
 if(/warehouse_private|assertAuthReadBoundary/.test(source)||fs.existsSync(path.join(project,'backend/src/users/users-startup.spec.ts')))throw new Error('Deferred feature still active');
 const buildText=fs.readFileSync(path.join(project,'backend/dist/users/users.service.js'),'utf8')+
  fs.readFileSync(path.join(project,'backend/dist/main.js'),'utf8');
 if(/warehouse_private|assertAuthReadBoundary/.test(buildText))throw new Error('Deferred Auth feature remains in build');
 const env=dotenv.parse(fs.readFileSync(path.join(project,'backend/.env')));
 const secrets=Object.entries(env).filter(([name,value])=>/DATABASE_URL|PASSWORD|SECRET|PRIVATE|SERVICE_ROLE/.test(name)&&value.length>=8);
 if(env.DATABASE_URL){const url=new URL(env.DATABASE_URL);secrets.push(['database-password',decodeURIComponent(url.password)]);}
 const git=spawnSync('git',['ls-files','--cached','--others','--exclude-standard','-z'],{cwd:project,windowsHide:true});
 if(git.status!==0)throw new Error('Git inventory failed');
 const files=git.stdout.toString('utf8').split('\0').filter(Boolean).map(file=>path.join(project,file))
  .filter(file=>/\.(?:ts|tsx|js|mjs|cjs|json|sql|md|html|css)$/.test(file));
 const frontend=walk(path.join(project,'frontend/dist'));
 let scanned=0;for(const file of [...files,...frontend]){
  const text=fs.readFileSync(file,'utf8');scanned++;
  for(const [name,value]of secrets)if(value&&text.includes(value))throw new Error('Secret found in '+path.relative(project,file)+' ('+name+')');
  if(frontend.includes(file)&&/-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/.test(text))throw new Error('Private key in frontend artifact');
 }
 const diff=spawnSync('git',['diff','--no-ext-diff'],{cwd:project,windowsHide:true,encoding:'utf8'}).stdout;
 for(const [name,value]of secrets)if(value&&diff.includes(value))throw new Error('Secret in Git diff ('+name+')');
 const vercel=JSON.parse(fs.readFileSync(path.join(project,'vercel.json')));
 if(vercel.framework!=='vite'||vercel.outputDirectory!=='frontend/dist')throw new Error('Unexpected Vercel configuration');
 for(const directory of ['','backend','frontend']){
  const p=JSON.parse(fs.readFileSync(path.join(project,directory,'package.json')));
  const lock=JSON.parse(fs.readFileSync(path.join(project,directory,'package-lock.json')));
  const normalize=value=>JSON.stringify(Object.fromEntries(Object.entries(value||{}).sort()));
  if(lock.lockfileVersion!==3)throw new Error('Unexpected lockfile version');
  for(const field of ['dependencies','devDependencies','engines'])if(normalize(p[field])!==normalize(lock.packages[''][field]))throw new Error('Manifest/lock mismatch');
 }
 const result={checkedAt:new Date().toISOString(),stableFilesMatchPreMaster:stableFiles.length,authRefactorExcluded:true,
  noMigrationDependencyInBuild:true,envAndLockHashesUnchanged:true,lockfilesMatchManifests:true,archivedChangesVerified:true,
  secretScan:'PASS',filesScanned:scanned,frontendFiles:frontend.length,vercelConfiguration:'PASS'};
 fs.writeFileSync(path.join(root,'source-and-secret-verification.json'),JSON.stringify(result,null,2));
 console.log(JSON.stringify(result));
}
async function main(){if(process.argv[2]==='backup-database')await backup();else if(process.argv[2]==='verify')verify();else throw new Error('Use backup-database or verify');}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
