// Stable demo services against the existing Local QA only. No new infrastructure.
const q=require('../security-qa/local-qa.cjs');
const assert=require('node:assert/strict');
const {fs,path,project,root,database,port}=q;
require(path.join(project,'backend/node_modules/reflect-metadata'));
const load=name=>require(path.join(project,'backend/dist',name));
const {DatabaseService}=load('database/database.service.js');
const {StockMovementsService}=load('stock-movements/stock-movements.service.js');
const {ProductsService}=load('products/products.service.js');
const {ProductUnitsService}=load('product-units/product-units.service.js');
const {UsersService}=load('users/users.service.js');
const evidenceRoot='D:\\SmartWarehouse-Demo-Readiness-2026-11-25';
const results=[];let db;
async function test(name,work){try{await work();results.push({name,result:'PASS'});}catch(error){results.push({name,result:'FAIL'});throw error;}}
async function main(){
 q.sql('SELECT 1;'); // Pinned system identifier, marker, data directory and loopback.
 const line=fs.readFileSync(path.join(root,'qa.pgpass'),'utf8').split('\n').find(x=>x.startsWith(`127.0.0.1:${port}:*:postgres:`));
 if(!line)throw new Error('QA owner credential unavailable');
 db=new DatabaseService({get:key=>key==='DATABASE_URL'?`postgresql://postgres:${line.split(':')[4]}@127.0.0.1:${port}/${database}`:undefined});
 const [identity]=await db.query('SELECT current_user,current_database(),inet_server_port() AS port');
 assert.equal(identity.current_user,'postgres');assert.equal(identity.current_database,database);assert.equal(identity.port,port);
 const prefix=Date.now().toString(36),product='D22-'+prefix,scan='D22-'+prefix+'-BOX';
 const stock=new StockMovementsService(db),products=new ProductsService(db),units=new ProductUnitsService(db);
 let authCalls=0;
 const users=new UsersService(db,{create:async()=>{authCalls++;throw new Error('QA Auth provisioning disabled');},remove:async()=>{throw new Error('QA account deletion disabled');}});
 const [staff]=await db.query("SELECT user_id,auth_user_id,role,is_active FROM public.users WHERE username='qa_staff'");
 const [viewer]=await db.query("SELECT user_id,auth_user_id,role,is_active FROM public.users WHERE username='qa_viewer'");
 const [admin]=await db.query("SELECT user_id,auth_user_id,role,is_active FROM public.users WHERE username='qa_admin'");
 assert.equal(staff.role,'STAFF');assert.equal(viewer.role,'VIEWER');assert.equal(admin.role,'ADMIN');
 const state=async()=>{
  const [row]=await db.query(`SELECT (SELECT quantity_base::text FROM public.inventory WHERE product_id=$1) AS quantity,
    (SELECT count(*)::int FROM public.stock_transactions WHERE product_id=$1) AS transactions`,[product]);return row;
 };
 let movement;
 await test('Product trigger and identity unit on stable source',async()=>{
  await products.create({product_id:product,product_name:'BTL22 synthetic fixture',base_unit:'piece'});
  assert.equal((await state()).quantity,'0');
  await units.create({product_id:product,unit_name:'box',conversion_factor:6,scan_code:scan,is_base_unit:false});
 });
 await test('KT1 inbound and unit conversion',async()=>{
  movement={transaction_id:q.crypto.randomUUID(),scan_code:scan,scan_point_id:'QA-SCAN-01',movement_type:'IN',quantity_packages:2};
  const result=await stock.create(movement,staff);assert.equal(result.replay,false);assert.equal(result.data.quantity_base,'12');
  assert.equal((await state()).quantity,'12');
 });
 await test('KT2 replay and conflicting UUID do not change state',async()=>{
  const before=await state();assert.equal((await stock.create(movement,staff)).replay,true);
  await assert.rejects(stock.create({...movement,quantity_packages:3},staff),error=>error.getStatus()===409);
  assert.deepEqual(await state(),before);
 });
 await test('KT1 outbound and overdraw rejection',async()=>{
  await stock.create({...movement,transaction_id:q.crypto.randomUUID(),movement_type:'OUT',quantity_packages:1},staff);
  const before=await state();assert.equal(before.quantity,'6');
  await assert.rejects(stock.create({...movement,transaction_id:q.crypto.randomUUID(),movement_type:'OUT',quantity_packages:2},staff),error=>error.getStatus()===409);
  assert.deepEqual(await state(),before);
 });
 await test('KT2 concurrent UUID commits once',async()=>{
  const body={...movement,transaction_id:q.crypto.randomUUID(),quantity_packages:1};
  const replies=await Promise.all(Array.from({length:3},()=>stock.create(body,staff)));
  assert.equal(replies.filter(r=>!r.replay).length,1);assert.deepEqual(await state(),{quantity:'12',transactions:3});
 });
 await test('KT3 VIEWER cannot write and legacy Auth query remains compatible',async()=>{
  const before=await state();await assert.rejects(stock.create({...movement,transaction_id:q.crypto.randomUUID()},viewer),error=>error.getStatus()===403);
  assert.deepEqual(await state(),before);
  const list=await users.findAll({page:1,limit:10,q:'qa_staff'});assert.equal(list.count,1);assert.equal(list.data[0].role,'STAFF');
  await assert.rejects(users.create({username:'d22dup_'+prefix,display_name:'Synthetic duplicate',email:'UNLINKED@warehouse.example.test',
    password:'Synthetic-QA-Only-123',role:'VIEWER'},admin),error=>error.getStatus()===409);assert.equal(authCalls,0);
 });
}
main().catch(error=>{console.error(JSON.stringify({failed:true,code:error.code||'DEMO_QA_FAILED',message:error.message.slice(0,150)}));process.exitCode=1;})
 .finally(async()=>{
  if(db)await db.onModuleDestroy();
  const evidence={checkedAt:new Date().toISOString(),database,role:'postgres on existing Local QA only',
   source:'stable pre-MASTER Auth and business services',results,pass:results.filter(x=>x.result==='PASS').length,
   fail:results.filter(x=>x.result==='FAIL').length,newInfrastructure:false,productionWrites:false,syntheticFixturesRetained:true,
   limits:'Service-level SQL integration. No real Supabase login or Auth Admin provisioning.'};
  fs.writeFileSync(path.join(evidenceRoot,'stable-demo-qa-regression.json'),JSON.stringify(evidence,null,2),{flag:'wx'});
  console.log(JSON.stringify({pass:evidence.pass,fail:evidence.fail}));
 });
