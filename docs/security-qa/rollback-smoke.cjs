// Verify the saved pre-refactor application against the restored QA baseline.
const q=require('./local-qa.cjs');
const {session}=require('./master-qa.cjs');
const assert=require('node:assert/strict');
const {fs,path,project,root,database,port}=q;
const req=name=>require(path.join(project,'backend/node_modules',name));
req('reflect-metadata');
const {Test}=req('@nestjs/testing');
const {ValidationPipe}=req('@nestjs/common');
const old=name=>require(path.join(session(),'backend-dist-before',name));
const {AppModule}=old('app.module.js');
const {DatabaseService}=old('database/database.service.js');
const {JwtVerifierService}=old('auth/jwt-verifier.service.js');
const {SupabaseAdminService}=old('users/supabase-admin.service.js');
let app,databaseService;
async function main() {
 q.sql('SELECT 1;');
 assert.equal(q.sql("SELECT NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='warehouse_app') AND NOT EXISTS(SELECT 1 FROM pg_namespace WHERE nspname='warehouse_private');"),'t');
 const password=fs.readFileSync(path.join(root,'qa.pgpass'),'utf8').split('\n').find(x=>x.startsWith(`127.0.0.1:${port}:*:postgres:`)).split(':')[4];
 databaseService=new DatabaseService({get:name=>name==='DATABASE_URL'?`postgresql://postgres:${password}@127.0.0.1:${port}/${database}`:undefined});
 const module=await Test.createTestingModule({imports:[AppModule]})
  .overrideProvider(DatabaseService).useValue(databaseService)
  .overrideProvider(JwtVerifierService).useValue({verify:async()=> 'd1555000-0000-4000-8000-000000000001'})
  .overrideProvider(SupabaseAdminService).useValue({create:async()=>{throw new Error('Read-only rollback smoke');}}).compile();
 app=module.createNestApplication({logger:false});app.setGlobalPrefix('api');
 app.useGlobalPipes(new ValidationPipe({whitelist:true,forbidNonWhitelisted:true,transform:true}));
 await app.listen(0,'127.0.0.1');
 const origin=await app.getUrl(),statuses={};
 for(const path of ['/health','/users','/products','/inventory','/transactions','/scan-points']) {
  const response=await fetch(origin+'/api'+path,{headers:{Authorization:'Bearer synthetic-rollback-admin'}});
  statuses[path]=response.status;assert.equal(response.status,200);
 }
 fs.writeFileSync(q.path.join(session(),'old-application-rollback-smoke.json'),JSON.stringify({
  checkedAt:new Date().toISOString(),application:'saved pre-refactor build',databaseRole:'postgres on QA only',statuses,
  authTransport:'synthetic verifier',result:'PASS'},null,2));
 console.log(JSON.stringify({oldApplicationCompatibility:'PASS',statuses}));
}
main().catch(error=>{console.error(error.message);process.exitCode=1;}).finally(async()=>{
 if(app)await app.close();else if(databaseService)await databaseService.onModuleDestroy();
});
