// Real Nest HTTP + real isolated PostgreSQL warehouse_app. Auth transports are doubles.
// No production environment loading, resets, TRUNCATE, or deletion of business data.
const assert=require('node:assert/strict');
const q=require('./local-qa.cjs');
const {session,capture}=require('./master-qa.cjs');
const {fs,path,project,root,database,port}=q;
const req=name=>require(path.join(project,'backend/node_modules',name));
req('reflect-metadata');
const postgres=req('postgres').default;
const {Test}=req('@nestjs/testing');
const {ValidationPipe}=req('@nestjs/common');
const compiled=path.join(project,'backend/dist');
const load=(name,base=compiled)=>require(path.join(base,name));
const {AppModule}=load('app.module.js');
const {DatabaseService}=load('database/database.service.js');
const {JwtVerifierService}=load('auth/jwt-verifier.service.js');
const {SupabaseAdminService}=load('users/supabase-admin.service.js');
const {UsersService}=load('users/users.service.js');
const results=[],sqlErrors=[];
let app,runtime,owner,base,runKey;
const authIds={admin:'d1555000-0000-4000-8000-000000000001',staff:'d1555000-0000-4000-8000-000000000002',
 viewer:'d1555000-0000-4000-8000-000000000003',inactive:'d1555000-0000-4000-8000-000000000004'};
const authCalls={create:0,remove:0};
const authDouble={
 async create(email) {
  assert.match(email,/@warehouse\.example\.test$/); authCalls.create++;
  const id=q.crypto.randomUUID(); await owner.unsafe('INSERT INTO auth.users(id,email) VALUES($1,$2)',[id,email]); return id;
 },
 async remove() { authCalls.remove++; }, // Invocation only. No account/data deletion in this task.
};
function credential(user) {
 const line=fs.readFileSync(path.join(root,'qa.pgpass'),'utf8').split('\n').find(x=>x.startsWith(`127.0.0.1:${port}:*:${user}:`));
 if(!line) throw new Error('QA credential missing'); return line.split(':')[4];
}
async function test(name,work) {
 try { await work(); results.push({name,result:'PASS'}); }
 catch(error) { results.push({name,result:'FAIL',reason:error.message.slice(0,240)}); throw new Error(name+' failed'); }
}
async function http(method,url,role='admin',body,status=200) {
 const response=await fetch(base+'/api'+url,{method,headers:{...(role?{Authorization:'Bearer qa-'+role}:{}),
  ...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
 const data=await response.json();
 assert.equal(response.status,status,`${method} ${url} expected ${status}, got ${response.status}`);return data;
}
async function deny(text,params=[]) {
 let code;
 try { await runtime.transaction(async execute=>{ await execute(text,params); throw new Error('Unexpected permission'); }); }
 catch(error) {code=error.code;}
 assert.equal(code,'42501','Expected database insufficient_privilege');
}
async function main() {
 q.assertSnapshot();q.sql('SELECT 1;');
 runKey=Date.now().toString(36);
 owner=postgres({host:'127.0.0.1',port,database,username:'qa_cluster_admin',password:credential('qa_cluster_admin'),
  ssl:{ca:fs.readFileSync(path.join(root,'qa-server.crt')),rejectUnauthorized:true},max:2,onnotice:()=>{}});
 // This is the existing application service, with only its ConfigService input supplied in memory.
 runtime=new DatabaseService({get:name=>name==='DATABASE_URL'?
  `postgresql://warehouse_app:${credential('warehouse_app')}@127.0.0.1:${port}/${database}`:undefined});
 await test('Startup refuses the saved legacy QA database before serving a mismatched release',async()=>{
  const legacy=postgres({host:'127.0.0.1',port,database:q.restoreDatabase,username:'qa_cluster_admin',password:credential('qa_cluster_admin'),
    ssl:{ca:fs.readFileSync(path.join(root,'qa-server.crt')),rejectUnauthorized:true},max:1,onnotice:()=>{}});
  try {
   const service=new UsersService({query:(text,params)=>legacy.unsafe(text,params)},authDouble);
   await assert.rejects(service.assertAuthReadBoundary(),{message:'Auth read boundary is unavailable. Apply the reviewed database migration before starting this application build.'});
  } finally {await legacy.end();}
 });
 const originalQuery=runtime.query.bind(runtime),originalTransaction=runtime.transaction.bind(runtime);
 const observe=async(text,params,execute)=>{try{return await execute(text,params);}catch(error){
  sqlErrors.push({state:error.code||'unknown',operation:text.slice(0,160)});throw error;}};
 runtime.query=(text,params)=>observe(text,params,originalQuery);
 runtime.transaction=work=>originalTransaction(execute=>work((text,params)=>observe(text,params,execute)));
 const module=await Test.createTestingModule({imports:[AppModule]})
  .overrideProvider(DatabaseService).useValue(runtime)
  .overrideProvider(JwtVerifierService).useValue({verify:async token=>{
    const id=authIds[token.replace(/^qa-/,'')];if(!id)throw new Error('Synthetic verifier rejection');return id;}})
  .overrideProvider(SupabaseAdminService).useValue(authDouble).compile();
 app=module.createNestApplication({logger:false});app.setGlobalPrefix('api');
 app.useGlobalPipes(new ValidationPipe({whitelist:true,forbidNonWhitelisted:true,transform:true}));
 await app.get(UsersService).assertAuthReadBoundary();
 await app.listen(0,'127.0.0.1');base=await app.getUrl();
 await test('Runtime login and health',async()=>{
  const [id]=await runtime.query('SELECT current_user,current_database(),inet_server_port() AS port');
  assert.equal(id.current_user,'warehouse_app');assert.equal(id.current_database,database);assert.equal(id.port,port);
  assert.equal((await http('GET','/health',null)).database,'connected');
 });
 await test('Auth list API contract equivalent to prior build across filters and pagination',async()=>{
  const {UsersService:OldUsers}=load('users/users.service.js',path.join(session(),'backend-dist-before'));
  const old=new OldUsers({query:(text,params)=>owner.unsafe(text,params)},authDouble);
  const current=app.get(UsersService);
  for(const query of [{page:1,limit:20},{page:2,limit:2},{page:1,limit:10,q:'staff',role:'STAFF',isActive:true},
   {page:1,limit:10,q:'warehouse.example.test'},{page:999,limit:10},{page:1,limit:10,isActive:false}]) {
   assert.deepEqual(await current.findAll(query),await old.findAll(query));
  }
 });
 await test('Auth boundary linked-only and unlinked duplicate detection',async()=>{
  assert.equal((await runtime.query('SELECT id FROM warehouse_private.linked_auth_accounts WHERE email=$1',['unlinked@warehouse.example.test'])).length,0);
  assert.equal((await runtime.query('SELECT warehouse_private.auth_email_exists($1) AS yes',['UNLINKED@WAREHOUSE.EXAMPLE.TEST']))[0].yes,true);
  await deny('SELECT id,email FROM auth.users');
 });
 await test('JWT absent, invalid transport and inactive profile are rejected',async()=>{
  await http('GET','/auth/me',null,undefined,401);await http('GET','/auth/me','invalid',undefined,401);
  await http('GET','/auth/me','inactive',undefined,403);
 });
 for(const role of ['admin','staff','viewer']) await test(role+' permitted read APIs',async()=>{
  for(const endpoint of ['/auth/me','/products','/product-units','/inventory','/transactions','/dashboard','/scan-points','/scan-points/my']) {
   await http('GET',endpoint,role);
  }
 });
 await test('KT3-A denied ADMIN/STAFF/VIEWER operations leave all table hashes unchanged',async()=>{
  const before=capture().data;
  const body={transaction_id:q.crypto.randomUUID(),scan_code:'QA-A-BOX',scan_point_id:'QA-SCAN-01',movement_type:'IN',quantity_packages:1};
  for(const role of ['staff','viewer']) {
   await http('GET','/users',role,undefined,403);await http('GET','/auth/admin-check',role,undefined,403);
   await http('POST','/products',role,{product_id:'QA-DENIED',product_name:'Denied',base_unit:'piece'},403);
   await http('PATCH','/products/QA-ITEM-01',role,{product_name:'Denied'},403);
   await http('POST','/product-units',role,{product_id:'QA-ITEM-01',unit_name:'Denied',scan_code:'QA-DENIED',conversion_factor:1,is_base_unit:false},403);
   await http('PATCH','/product-units/1',role,{unit_name:'Denied'},403);
   await http('POST','/users',role,{username:'denied',display_name:'Denied',email:'denied@warehouse.example.test',role:'VIEWER',password:'Synthetic-QA-Only-123'},403);
   await http('PATCH','/users/2',role,{role:'ADMIN'},403);
   await http('PUT','/users/2/scan-points',role,{scan_point_ids:[]},403);
  }
  await http('POST','/stock-movements','viewer',body,403);
  await http('POST','/stock-movements','viewer',{...body,movement_type:'OUT'},403);
  await http('POST','/stock-movements/replay','viewer',body,403);
  assert.deepEqual(capture().data,before);
 });
 const product='QA-'+runKey,scan='QA-'+runKey+'-BOX';let unit;
 await test('Product create trigger, patch and identity unit CRUD under runtime',async()=>{
  await http('POST','/products','admin',{product_id:product,product_name:'Security QA fixture',base_unit:'piece'},201);
  const [row]=await runtime.query('SELECT quantity_base FROM public.inventory WHERE product_id=$1',[product]);assert.equal(row.quantity_base,'0');
  await http('PATCH','/products/'+product,'admin',{product_name:'Security QA updated'});
  unit=(await http('POST','/product-units','admin',{product_id:product,unit_name:'box',conversion_factor:6,scan_code:scan,is_base_unit:false},201)).data;
  await http('PATCH','/product-units/'+unit.product_unit_id,'admin',{unit_name:'six pieces'});
 });
 const movement={transaction_id:q.crypto.randomUUID(),scan_code:scan,scan_point_id:'QA-SCAN-01',movement_type:'IN',quantity_packages:2};
 await test('KT1 inbound conversion 2x6 and inventory/transaction consistency',async()=>{
  const response=await http('POST','/stock-movements','staff',movement,201);
  assert.equal(response.data.quantity_base,'12');assert.equal(response.data.inventory_before,'0');assert.equal(response.data.inventory_after,'12');
  assert.equal((await runtime.query('SELECT quantity_base FROM public.inventory WHERE product_id=$1',[product]))[0].quantity_base,'12');
 });
 await test('KT2 same UUID replay once, mismatch rejected and state immutable',async()=>{
  const before=capture().data;
  assert.equal((await http('POST','/stock-movements','staff',movement)).is_duplicate,true);
  await http('POST','/stock-movements','staff',{...movement,transaction_id:movement.transaction_id.toUpperCase()});
  await http('POST','/stock-movements','staff',{...movement,quantity_packages:3},409);
  await http('POST','/stock-movements/replay','staff',movement);
  await http('POST','/stock-movements/replay','staff',{...movement,transaction_id:q.crypto.randomUUID()},404);
  assert.deepEqual(capture().data,before);
 });
 await test('KT1 outbound and insufficient inventory rollback',async()=>{
  await http('POST','/stock-movements','staff',{...movement,transaction_id:q.crypto.randomUUID(),movement_type:'OUT',quantity_packages:1},201);
  assert.equal((await runtime.query('SELECT quantity_base FROM public.inventory WHERE product_id=$1',[product]))[0].quantity_base,'6');
  const before=capture().data;
  await http('POST','/stock-movements','staff',{...movement,transaction_id:q.crypto.randomUUID(),movement_type:'OUT',quantity_packages:2},409);
  assert.deepEqual(capture().data,before);
 });
 await test('KT2 concurrent duplicate UUID commits one movement',async()=>{
  const concurrent={...movement,transaction_id:q.crypto.randomUUID(),quantity_packages:1};
  const replies=await Promise.all(Array.from({length:5},async()=>{
   const response=await fetch(base+'/api/stock-movements',{method:'POST',headers:{Authorization:'Bearer qa-staff','Content-Type':'application/json'},body:JSON.stringify(concurrent)});
   return response.status;}));
  assert.deepEqual(replies.sort(),[200,200,200,200,201]);
  assert.equal((await runtime.query('SELECT count(*)::int AS n FROM public.stock_transactions WHERE transaction_id=$1',[concurrent.transaction_id]))[0].n,1);
  assert.equal((await runtime.query('SELECT quantity_base FROM public.inventory WHERE product_id=$1',[product]))[0].quantity_base,'12');
 });
 await test('Users ADMIN reads, last ADMIN protection, duplicate unlinked Auth account',async()=>{
  await http('GET','/auth/admin-check');await http('GET','/users?q=warehouse.example.test&page=1&limit=2');
  await http('PATCH','/users/1','admin',{is_active:false},409);
  const calls=authCalls.create;
  await http('POST','/users','admin',{username:'qa_dup_'+runKey,display_name:'Duplicate QA',email:'UNLINKED@warehouse.example.test',password:'Synthetic-QA-Only-123',role:'VIEWER'},409);
  assert.equal(authCalls.create,calls);
 });
 let created;
 await test('User identity creation and patch preserve profile/email contract',async()=>{
  created=(await http('POST','/users','admin',{username:'qa_'+runKey,display_name:'Synthetic QA user',email:runKey+'@warehouse.example.test',password:'Synthetic-QA-Only-123',role:'STAFF'},201)).data;
  assert.equal(typeof created.user_id,'string');assert.ok(!('password' in created));
  const patched=(await http('PATCH','/users/'+created.user_id,'admin',{display_name:'Updated QA user',role:'VIEWER'})).data;
  assert.equal(patched.email,created.email);assert.equal(patched.role,'VIEWER');
 });
 await test('Scan point grants, FOR SHARE, upsert, revoke and regrant under runtime',async()=>{
  await http('GET','/users/2/scan-points');
  await http('PUT','/users/2/scan-points','admin',{scan_point_ids:['QA-SCAN-01']});
  const before=capture().data;
  await http('PUT','/users/2/scan-points','admin',{scan_point_ids:['QA-SCAN-02']},400);
  assert.deepEqual(capture().data,before);
  await http('PUT','/users/2/scan-points','admin',{scan_point_ids:[]});
  await http('POST','/stock-movements','staff',{...movement,transaction_id:q.crypto.randomUUID()},403);
  await http('PUT','/users/2/scan-points','admin',{scan_point_ids:['QA-SCAN-01']});
 });
 await test('Reconciliation after simulated lost COMMIT acknowledgement retains linked Auth identity',async()=>{
  const service=app.get(UsersService);const original=runtime.transaction;
  runtime.transaction=async work=>{await original(work);throw new Error('Synthetic lost acknowledgement');};
  const removals=authCalls.remove;
  try {
   const actor={user_id:'1',auth_user_id:authIds.admin,role:'ADMIN',is_active:true};
   const response=await service.create({username:'qa_ack_'+runKey,display_name:'QA reconciliation',email:'ack'+runKey+'@warehouse.example.test',role:'VIEWER',password:'Synthetic-QA-Only-123'},actor);
   assert.equal(response.data.email,'ack'+runKey+'@warehouse.example.test');assert.equal(authCalls.remove,removals);
  } finally {runtime.transaction=original;}
 });
 await test('Runtime forbidden SQL privileges and scan point write policy',async()=>{
  for(const text of ['DELETE FROM public.products','TRUNCATE public.products','SELECT nextval(\'public.users_user_id_seq\')',
   'CREATE TABLE public.unexpected_permission(id int)','SELECT * FROM auth.users',
   "UPDATE public.scan_points SET is_active=false WHERE scan_point_id='QA-SCAN-01'",
   "UPDATE public.users SET auth_user_id='d1555000-0000-4000-8000-000000000005' WHERE user_id=3"]) await deny(text);
 });
 await test('No effective Data API privileges on business tables or private Auth facade',async()=>{
  q.sql(`BEGIN READ ONLY; \\i '${path.join(project,'docs/security-hardening/20_verify_design.sql').replaceAll('\\','/')}'\nROLLBACK;`,database,true);
 });
 await test('Default privileges and function PUBLIC execution controlled in DDL transaction',async()=>{
  const result=q.sql(`BEGIN; SET ROLE postgres;
   CREATE TABLE public.qa_default_${runKey}(id int);
   CREATE SEQUENCE public.qa_seq_${runKey};
   CREATE FUNCTION public.qa_fn_${runKey}() RETURNS int LANGUAGE sql AS 'SELECT 1';
   REVOKE EXECUTE ON FUNCTION public.qa_fn_${runKey}() FROM PUBLIC;
   DO $checks$ BEGIN
    IF has_table_privilege('anon','public.qa_default_${runKey}','SELECT,INSERT,UPDATE,DELETE,TRUNCATE')
     OR has_sequence_privilege('authenticated','public.qa_seq_${runKey}','USAGE,SELECT,UPDATE')
     OR has_function_privilege('service_role','public.qa_fn_${runKey}()','EXECUTE')
    THEN RAISE EXCEPTION 'Unexpected default grant'; END IF;
   END $checks$; ROLLBACK; SELECT 'PASS';`);
  assert.equal(result,'PASS');
 });
 await test('All QA stock records satisfy generated quantities and inventory arithmetic',async()=>{
  const [row]=await runtime.query(`SELECT count(*)::int AS bad FROM public.stock_transactions
   WHERE quantity_base<>quantity_packages::bigint*conversion_factor_snapshot::bigint
    OR inventory_after<>inventory_before+CASE WHEN movement_type='IN' THEN quantity_base ELSE -quantity_base END`);
  assert.equal(row.bad,0);
 });
}
main().catch(error=>{console.error(error.message);process.exitCode=1;}).finally(async()=>{
 try{if(app)await app.close();else if(runtime)await runtime.onModuleDestroy();if(owner)await owner.end();}
 finally{
  const evidence={checkedAt:new Date().toISOString(),scope:'Real HTTP and PostgreSQL. Synthetic JWT verifier and Auth Admin transport.',
   runtime:'warehouse_app',results,pass:results.filter(x=>x.result==='PASS').length,fail:results.filter(x=>x.result==='FAIL').length,sqlErrors,
   fixturesRetained:true,noProductionWrites:true};
  const file=path.join(session(),'regression-'+runKey+'.json');fs.writeFileSync(file,JSON.stringify(evidence,null,2));
  console.log(JSON.stringify({pass:evidence.pass,fail:evidence.fail,evidence:file}));
 }
});
