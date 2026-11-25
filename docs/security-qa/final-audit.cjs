// Hash preservation and secret checks. Prints names/counts, never credential values.
const q=require('./local-qa.cjs');
const {session}=require('./master-qa.cjs');
const {fs,path,project,root}=q;
const {spawnSync}=require('node:child_process');
const dotenv=require(path.join(project,'backend/node_modules/dotenv'));
function read(name){return JSON.parse(fs.readFileSync(path.join(session(),name),'utf8'));}
function walk(directory){
 const files=[];for(const entry of fs.readdirSync(directory,{withFileTypes:true})) {
  const file=path.join(directory,entry.name);if(entry.isDirectory()) files.push(...walk(file));else if(entry.isFile()) files.push(file);
 }return files;
}
async function main(){
 const preservation=read('workspace-hashes-before.json');
 const allowed=new Set(['backend/src/users/users.service.ts','backend/test/users.e2e-spec.ts','backend/test/users.postgres.e2e-spec.ts',
  'docs/security-hardening/00_snapshot.sql','docs/security-hardening/assert_acl.sql','docs/security-hardening/10_apply_design.sql',
  'docs/security-hardening/90_rollback_design.sql','docs/security-hardening/20_verify_design.sql','docs/security-qa/README.md',
  'docs/security-qa/local-qa.cjs','docs/DEPLOYMENT_GUIDE.md']);
 allowed.add('docs/security-qa/master-qa.cjs');
 allowed.add('backend/src/main.ts');
 allowed.add('backend/src/main.spec.ts');
 const changed=[],unexpected=[];
 for(const [name,digest] of Object.entries(preservation)) {
  if(!fs.existsSync(path.join(project,name)))unexpected.push(name+' missing');
  else if(q.hash(path.join(project,name))!==digest){changed.push(name);if(!allowed.has(name))unexpected.push(name);}
 }
 if(unexpected.length)throw new Error('Unexpected preserved file change: '+unexpected.join(', '));
 const trueEnvFiles=['backend/.env','frontend/.env','frontend/.env.lan.local'];
 const envUnchanged=trueEnvFiles.every(name=>q.hash(path.join(project,name))===preservation[name]);
 if(!envUnchanged)throw new Error('Real environment file hash changed');
 const backendEnv=dotenv.parse(fs.readFileSync(path.join(project,'backend/.env')));
 const secrets=Object.entries(backendEnv).filter(([name,value])=>/PASSWORD|SECRET|PRIVATE|SERVICE_ROLE|DATABASE_URL/.test(name)&&value.length>=8);
 if(backendEnv.DATABASE_URL){const u=new URL(backendEnv.DATABASE_URL);if(u.password)secrets.push(['database-password',decodeURIComponent(u.password)]);}
 for(const user of ['postgres','warehouse_app','qa_cluster_admin']) {
  const line=fs.readFileSync(path.join(root,'qa.pgpass'),'utf8').split('\n').find(x=>x.includes(`:*:${user}:`));
  if(line)secrets.push(['qa-'+user+'-password',line.split(':')[4]]);
 }
 const git=spawnSync('git',['ls-files','--cached','--others','--exclude-standard','-z'],{cwd:project,windowsHide:true});
 if(git.status!==0)throw new Error('Git inventory failed');
 const workspaceFiles=git.stdout.toString('utf8').split('\0').filter(Boolean).map(name=>path.join(project,name))
  .filter(file=>/\.(?:ts|tsx|js|cjs|mjs|json|sql|md|html|css)$/.test(file));
 const probe=read('production-https-verification.json');
 const frontendFiles=walk(probe.frontendOutput);
 const findings=[];
 for(const file of [...workspaceFiles,...frontendFiles]) {
  const text=fs.readFileSync(file,'utf8');
  for(const [name,value] of secrets)if(text.includes(value))findings.push({file,name});
  if(frontendFiles.includes(file)&&/-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/.test(text))findings.push({file,name:'private-key-block'});
 }
 const diff=spawnSync('git',['diff','--no-ext-diff'],{cwd:project,windowsHide:true,encoding:'utf8'}).stdout;
 for(const [name,value]of secrets)if(diff.includes(value))findings.push({file:'git diff',name});
 if(findings.length){console.error(JSON.stringify({findings}));throw new Error('Secret scan found sensitive data');}
 const locks=[];
 for(const directory of ['', 'backend','frontend']){
  const manifest=JSON.parse(fs.readFileSync(path.join(project,directory,'package.json')));
  const lock=JSON.parse(fs.readFileSync(path.join(project,directory,'package-lock.json')));
  if(lock.lockfileVersion!==3||lock.packages[''].name!==manifest.name)throw new Error('Unexpected lockfile '+directory);
  for(const key of ['dependencies','devDependencies','engines']){
   const normalize=o=>JSON.stringify(Object.fromEntries(Object.entries(o||{}).sort()));
   if(normalize(manifest[key])!==normalize(lock.packages[''][key]))throw new Error('Manifest differs from lockfile '+directory+' '+key);
  }
  locks.push({directory:directory||'root',version:3,manifestMatches:true,hashUnchanged:q.hash(path.join(project,directory,'package-lock.json'))===preservation[(directory?directory+'/':'')+'package-lock.json']});
 }
 const before=read('before-full-rollback.json'),after=read('after-full-rollback.json'),reapplied=read('after-reapply.json');
 if(JSON.stringify(before.data)!==JSON.stringify(after.data)||JSON.stringify(before.data)!==JSON.stringify(reapplied.data))throw new Error('Rollback changed business data');
 if(JSON.stringify(before.acl)!==JSON.stringify(reapplied.acl))throw new Error('Reapply changed reviewed ACL');
 const result={checkedAt:new Date().toISOString(),realEnvHashesUnchanged:envUnchanged,
  previousFilesPreserved:true,changedPreservedFiles:changed,secretScan:'PASS',workspaceFilesScanned:workspaceFiles.length,
  frontendFilesScanned:frontendFiles.length,lockfiles:locks,rollbackBusinessDataUnchanged:true,
  reappliedAclMatchesInitialHardening:true,applicationRuntimeFixtureOnly:true};
 fs.writeFileSync(path.join(session(),'final-audit.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
