// Production build on local HTTPS fixtures. No cloud domain or real Auth credential.
const q=require('./local-qa.cjs');
const {session}=require('./master-qa.cjs');
const {fs,path,project,root,port,database}=q;
const https=require('node:https'),http=require('node:http'),net=require('node:net');
const {spawn,spawnSync}=require('node:child_process');
const assert=require('node:assert/strict');
let backend,api,front,stage='initialization';
const statuses={};
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function listen(server){await new Promise((resolve,reject)=>server.listen(0,'127.0.0.1',resolve).once('error',reject));return server.address().port;}
async function unusedPort(){const server=net.createServer();const port=await listen(server);await new Promise(resolve=>server.close(resolve));return port;}
function request(url,ca,options={}) {
 return new Promise((resolve,reject)=>{
  const r=https.request(url,{ca,rejectUnauthorized:true,
   lookup:(_host,opts,cb)=>opts.all?cb(null,[{address:'127.0.0.1',family:4}]):cb(null,'127.0.0.1',4),...options},response=>{
    const chunks=[];response.on('data',part=>chunks.push(part));response.on('end',()=>resolve({status:response.statusCode,
     headers:response.headers,body:Buffer.concat(chunks).toString('utf8')}));});r.on('error',reject);r.end();
 });
}
async function main(){
 q.sql('SELECT 1;');
 const dir=path.join(session(),'production-'+Date.now());fs.mkdirSync(dir);
 const key=path.join(dir,'production-fixture.key'),crt=path.join(dir,'production-fixture.crt');
 if(fs.existsSync(key)||fs.existsSync(crt))throw new Error('Production fixture certificate already exists');
 const certResult=spawnSync('C:\\Program Files\\Git\\usr\\bin\\openssl.exe',['req','-x509','-newkey','rsa:3072','-nodes','-days','30',
  '-keyout',key,'-out',crt,'-subj','/CN=frontend.warehouse.example.test',
  '-addext','subjectAltName=DNS:api.warehouse.example.test,DNS:frontend.warehouse.example.test'],{windowsHide:true,encoding:'utf8'});
 assert.equal(certResult.status,0);
 const ca=fs.readFileSync(crt),tls={key:fs.readFileSync(key),cert:ca};
 const backendPort=await unusedPort();
 api=https.createServer(tls,(req,res)=>{
  const upstream=http.request({host:'127.0.0.1',port:backendPort,path:req.url,method:req.method,headers:req.headers},reply=>{
   res.writeHead(reply.statusCode,reply.headers);reply.pipe(res);});
  upstream.on('error',()=>{res.writeHead(502);res.end();});req.pipe(upstream);
 });
 const apiPort=await listen(api);
 // Use a fresh protected output. Existing dist can be owned by the sandbox user.
 const dist=path.join(dir,'frontend-dist');
 const config=JSON.parse(fs.readFileSync(path.join(project,'vercel.json')));
 front=https.createServer(tls,(req,res)=>{
  let pathname=new URL(req.url,'https://fixture.invalid').pathname;
  const rewrite=config.rewrites.find(rule=>new RegExp('^'+rule.source+'$').test(pathname));
  if(rewrite)pathname=rewrite.destination;
  const file=path.resolve(dist,'.'+pathname);
  if(!file.startsWith(dist+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
  const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json'};
  res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');res.end(fs.readFileSync(file));
 });
 const frontPort=await listen(front);
 const apiOrigin=`https://api.warehouse.example.test:${apiPort}`,frontOrigin=`https://frontend.warehouse.example.test:${frontPort}`;
 const password=fs.readFileSync(path.join(root,'qa.pgpass'),'utf8').split('\n').find(x=>x.startsWith(`127.0.0.1:${port}:*:warehouse_app:`)).split(':')[4];
 const env={...process.env,NODE_ENV:'production',HOST:'127.0.0.1',PORT:String(backendPort),FRONTEND_URL:frontOrigin,
  DATABASE_URL:`postgresql://warehouse_app:${password}@127.0.0.1:${port}/${database}`,
  SUPABASE_URL:'https://auth.warehouse.example.test',SUPABASE_SERVICE_ROLE_KEY:''};
 const stdout=fs.openSync(path.join(dir,'production-backend.stdout.log'),'wx'),stderr=fs.openSync(path.join(dir,'production-backend.stderr.log'),'wx');
 backend=spawn(process.execPath,['dist/main.js'],{cwd:path.join(project,'backend'),env,windowsHide:true,stdio:['ignore',stdout,stderr]});
 fs.closeSync(stdout);fs.closeSync(stderr);
 stage='HTTPS health readiness';let ready=false;const connectionErrors=[];
 for(let i=0;i<80;i++){
  if(backend.exitCode!==null)throw new Error('QA production backend exited');
  try{const health=await request(apiOrigin+'/api/health',ca);if(health.status===200){ready=true;break;}connectionErrors.push('HTTP '+health.status);}
  catch(error){connectionErrors.push(error.code||'REQUEST_FAILED');}
  await wait(250);
 }
 if(!ready)console.error(JSON.stringify({stage,connectionErrors:[...new Set(connectionErrors)],logs:dir}));
 assert.equal(ready,true);
 stage='backend routes';
 for(const [url,expected] of [['/api/health',200],['/api/docs',200],['/api/docs-json',200],['/api/auth/me',401],
  ['/api/products',401],['/health',404]]){
  const response=await request(apiOrigin+url,ca);assert.equal(response.status,expected);statuses[url]=response.status;
  if(url==='/api/docs-json')assert.ok(JSON.parse(response.body).paths['/api/health']);
 }
 stage='CORS and TLS';
 const preflight=await request(apiOrigin+'/api/auth/me',ca,{method:'OPTIONS',headers:{Origin:frontOrigin,
  'Access-Control-Request-Method':'GET','Access-Control-Request-Headers':'authorization'}});
 assert.equal(preflight.status,204);assert.equal(preflight.headers['access-control-allow-origin'],frontOrigin);
 assert.match(preflight.headers['access-control-allow-headers'],/authorization/i);
 const rejected=await request(apiOrigin+'/api/auth/me',ca,{method:'OPTIONS',headers:{Origin:'https://untrusted.example.test',
  'Access-Control-Request-Method':'GET'}});assert.equal(rejected.headers['access-control-allow-origin'],undefined);
 let untrustedRejected=false,wrongNameRejected=false;
 try{await request(apiOrigin+'/api/health',undefined);}catch{untrustedRejected=true;}
 try{await request(`https://wrong.warehouse.example.test:${apiPort}/api/health`,ca);}catch(error){wrongNameRejected=error.code==='ERR_TLS_CERT_ALTNAME_INVALID';}
 assert.ok(untrustedRejected&&wrongNameRejected);
 stage='frontend production build';const npmCli=path.join(path.dirname(process.execPath),'node_modules/npm/bin/npm-cli.js');
 const buildLog=fs.openSync(path.join(dir,'frontend-production-build.log'),'wx');
 const build=spawn(process.execPath,[npmCli,'run','build','--','--outDir',dist],{cwd:path.join(project,'frontend'),windowsHide:true,stdio:['ignore',buildLog,buildLog],
  env:{...process.env,VITE_API_URL:apiOrigin,VITE_SUPABASE_URL:'https://auth.warehouse.example.test',
   VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_security_qa_fixture',VITE_SUPABASE_ANON_KEY:'',NPM_CONFIG_UPDATE_NOTIFIER:'false'}});
 fs.closeSync(buildLog);
 const buildExit=await new Promise(resolve=>build.on('exit',resolve));assert.equal(buildExit,0);
 console.log('Frontend production fixture build passed');
 for(const endpoint of ['/login','/inventory','/transactions','/users','/swagger','/api/unmatched']){
  const response=await request(frontOrigin+endpoint,ca);const expected=endpoint==='/api/unmatched'?404:200;
  assert.equal(response.status,expected);statuses['frontend'+endpoint]=response.status;
  if(endpoint==='/swagger')assert.ok(response.body.includes(apiOrigin+'/api/docs'));
 }
 const index=await request(frontOrigin+'/login',ca);
 const assets=[...index.body.matchAll(/(?:src|href)="(\/assets\/[^"#]+)"/g)].map(match=>match[1]);
 assert.ok(assets.length>=2);
 for(const asset of assets)assert.equal((await request(frontOrigin+asset,ca)).status,200);
 const activeRole=q.sql(`SELECT EXISTS(SELECT 1 FROM pg_stat_activity WHERE datname='${database}' AND usename='warehouse_app');`);
 assert.equal(activeRole,'t');
 const result={checkedAt:new Date().toISOString(),scope:'local production build and HTTPS reverse proxy only',
  frontendBuildExit:buildExit,frontendOutput:dist,statuses,preflight204:true,authorizationHeaderAllowed:true,otherOriginDenied:true,
  untrustedCertificateRejected:untrustedRejected,wrongHostnameRejected:wrongNameRejected,assetCount:assets.length,
  runtimeRole:'warehouse_app',activeRuntimeConnectionConfirmed:true,fixtureOrigins:{apiOrigin,frontOrigin},
  supabaseAuth:'not exercised, synthetic configuration',cloudDeployment:'not performed'};
 const evidence=JSON.stringify({...result,logs:dir},null,2);
 const latest=path.join(session(),'production-https-verification.json');
 if(fs.existsSync(latest))fs.copyFileSync(latest,path.join(dir,'prior-production-verification.json'),fs.constants.COPYFILE_EXCL);
 fs.writeFileSync(path.join(dir,'production-https-verification.json'),evidence,{flag:'wx'});
 fs.writeFileSync(latest,evidence);
 console.log(JSON.stringify(result));
}
main().catch(error=>{console.error(JSON.stringify({stage,message:error.message,location:String(error.stack).split('\n').find(x=>x.includes('production-probe.cjs:'))?.trim()}));process.exitCode=1;}).finally(async()=>{
 if(backend&&backend.exitCode===null){backend.kill();await Promise.race([new Promise(resolve=>backend.once('exit',resolve)),wait(3000)]);}
 for(const server of [api,front])if(server?.listening){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
});
