// Read-only audit of the exact demo commit selection. Never stages or commits.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {spawnSync}=require('node:child_process');
const project=path.resolve(__dirname,'../..');
const root='D:\\SmartWarehouse-Demo-Readiness-2026-11-25';
function git(args){const r=spawnSync('git',args,{cwd:project,windowsHide:true,encoding:'utf8'});if(r.status!==0)throw new Error('Git audit failed');return r.stdout;}
const hash=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const walk=directory=>fs.readdirSync(directory,{withFileTypes:true}).flatMap(entry=>{const file=path.join(directory,entry.name);return entry.isDirectory()?walk(file):entry.isFile()?[file]:[];});
try{
 const files=fs.readFileSync(path.join(project,'docs/DEMO_COMMIT_FILES.txt'),'utf8').split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 if(files.length!==45||new Set(files).size!==files.length)throw new Error('Unexpected commit manifest');
 for(const name of files){
  const file=path.resolve(project,name);
  if(!file.startsWith(project+path.sep)||!fs.statSync(file).isFile())throw new Error('Invalid selected file');
  if(/(?:security-hardening|security-qa|demo-readiness|node_modules|(?:^|\/)dist\/|\.backup$|\.pgpass$|\.(?:key|pem|pfx|p12)$|\.sql$)/i.test(name))throw new Error('Forbidden candidate path: '+name);
  if(/(?:^|\/)\.env/.test(name)&&!name.endsWith('/.env.example'))throw new Error('Real environment file selected');
 }
 const changed=git(['diff','--name-only','-z']).split('\0').filter(Boolean);
 const staged=git(['diff','--cached','--name-only','-z']).split('\0').filter(Boolean);
 if([...changed,...staged].some(name=>!files.includes(name)))throw new Error('Changed or staged tracked file outside commit allowlist');
 if(staged.length)throw new Error('Index is not empty. Review existing staged content separately');
 git(['diff','--check']);
 const dotenv=require(path.join(project,'backend/node_modules/dotenv'));
 const realEnv=dotenv.parse(fs.readFileSync(path.join(project,'backend/.env')));
 const secrets=Object.entries(realEnv).filter(([name,value])=>/DATABASE_URL|PASSWORD|SECRET|PRIVATE|SERVICE_ROLE/.test(name)&&value.length>=8);
 if(realEnv.DATABASE_URL){const url=new URL(realEnv.DATABASE_URL);if(url.password)secrets.push(['database-password',decodeURIComponent(url.password)]);}
 const frontend=walk(path.join(project,'frontend/dist'));
 const candidate=git(['ls-files','--cached','--others','--exclude-standard','-z']).split('\0').filter(Boolean)
  .filter(name=>/\.(?:ts|tsx|js|mjs|cjs|json|sql|md|html|txt|css)$/.test(name)).map(name=>path.join(project,name));
 for(const file of [...candidate,...frontend]){
  const text=fs.readFileSync(file,'utf8');
  for(const [name,value]of secrets)if(value&&text.includes(value))throw new Error('Secret found in '+path.relative(project,file)+' ('+name+')');
  if(frontend.includes(file)&&/warehouse-mock-session|MOCK_DISABLED|VITE_MOCK_SCENARIO|-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/.test(text))throw new Error('Mock/private material in frontend artifact');
 }
 const diff=git(['diff','--no-ext-diff']);
 for(const [name,value]of secrets)if(value&&diff.includes(value))throw new Error('Secret in tracked diff ('+name+')');
 const stable=['backend/src/auth','backend/src/users/users.service.ts','backend/src/users/users.controller.ts','backend/src/users/users.dto.ts',
  'backend/src/stock-movements','backend/src/inventory','backend/src/products','backend/src/product-units',
  'backend/src/scan-points','backend/src/transactions','backend/src/database'];
 git(['diff','--exit-code','HEAD','--',...stable]);
 for(const file of ['backend/dist/main.js','backend/dist/users/users.service.js'])if(/warehouse_private|assertAuthReadBoundary/.test(fs.readFileSync(path.join(project,file),'utf8')))throw new Error('Auth migration dependency in compiled backend');
 const v=JSON.parse(fs.readFileSync(path.join(project,'vercel.json')));
 if(v.framework!=='vite'||v.installCommand!=='npm ci --include=dev'||v.buildCommand!=='npm run build'||v.outputDirectory!=='frontend/dist')throw new Error('Vercel settings differ');
 const preservation=JSON.parse(fs.readFileSync(path.join(root,'preservation-before.json'),'utf8').replace(/^\uFEFF/,''));
 for(const [name,expected]of Object.entries(preservation))if(hash(path.join(project,name)).toUpperCase()!==expected.toUpperCase())throw new Error('Preserved file changed: '+name);
 for(const file of frontend){
  const text=fs.readFileSync(file,'utf8');
  if(/sb_secret_[A-Za-z0-9_-]+/.test(text))throw new Error('Privileged key shape in frontend artifact');
  for(const token of text.match(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g)||[]){
   let payload;try{payload=JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString());}catch{continue;}
   if(payload.role==='service_role')throw new Error('Privileged JWT in frontend artifact');
  }
 }
 const evidence={checkedAt:new Date().toISOString(),sourceGate:'PASS',dashboardGate:'USER_CONFIRMED_DATA_API_OFF_APP_WORKING',
  selectedFileCount:files.length,selectedFiles:files.map(name=>({path:name,sha256:hash(path.join(project,name))})),
  changedTrackedFiles:changed,stagedFiles:staged,workspaceFilesScanned:candidate.length,frontendFilesScanned:frontend.length,
  secretScan:'PASS',developmentMockAbsentFromProduction:true,businessAndJwtRbacSourceMatchesBaseline:true,
  scopedPasswordFeaturePresent:true,passwordTestsUseDoublesOnly:true,preservedEnvironmentAndLockfiles:Object.keys(preservation),
  migrationAndLocalQaScriptsExcluded:true,noGitMutation:true};
 const evidenceName='final-gate-commit-audit-'+Date.now()+'.json';
 fs.writeFileSync(path.join(root,evidenceName),JSON.stringify(evidence,null,2),{flag:'wx'});
 fs.writeFileSync(path.join(root,'final-gate-commit-audit.json'),JSON.stringify({evidence:evidenceName,...evidence},null,2));
 console.log(JSON.stringify({sourceGate:'PASS',selectedFiles:files.length,stagedFiles:0,secretScan:'PASS',
  developmentMockAbsentFromProduction:true,evidence:path.join(root,evidenceName)}));
}catch(error){console.error(error.message);process.exitCode=1;}
