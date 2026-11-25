// Current production catalog evidence only. No data export or SQL mutations.
const q=require('./local-qa.cjs');
const {session}=require('./master-qa.cjs');
const {fs,path,project}=q;
const dotenv=require(path.join(project,'backend/node_modules/dotenv'));
const postgres=require(path.join(project,'backend/node_modules/postgres')).default;
async function main(){
 const config=dotenv.parse(fs.readFileSync(path.join(project,'backend/.env')));
 const url=new URL(config.DATABASE_URL);
 if(!url.hostname.endsWith('.pooler.supabase.com')&&!/^db\.[a-z0-9]+\.supabase\.co$/.test(url.hostname))throw new Error('Unexpected source host');
 const output=path.join(session(),'production-readonly-audit.json');if(fs.existsSync(output))throw new Error('Production audit evidence exists');
 const client=postgres(config.DATABASE_URL,{ssl:'require',connect_timeout:8,max:1,onnotice:()=>{},
  connection:{application_name:'MASTER-readonly-catalog'}});
 try{
  const state=await client.begin('read only',async sql=>{
   const [row]=await sql.unsafe(`SELECT current_setting('transaction_read_only') AS read_only,current_user,
    (SELECT rolbypassrls FROM pg_roles WHERE rolname=current_user) AS runtime_bypass,
    EXISTS(SELECT 1 FROM pg_roles WHERE rolname='warehouse_app') AS warehouse_app_exists,
    EXISTS(SELECT 1 FROM pg_namespace WHERE nspname='warehouse_private') AS private_schema_exists,
    (SELECT count(*)::int FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' AND c.relrowsecurity) AS rls_business_tables,
    (SELECT count(*)::int FROM pg_policy p JOIN pg_class c ON c.oid=p.polrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public') AS public_policies`);
   return row;
  });
  if(state.read_only!=='on')throw new Error('Source audit was not read-only');
  fs.writeFileSync(output,JSON.stringify({checkedAt:new Date().toISOString(),...state,
    productionChangesApplied:false,securityAcceptance:'BLOCKED'},null,2),{flag:'wx'});
  console.log(JSON.stringify({readOnly:true,runtimeRole:state.current_user,bypassRls:state.runtime_bypass,
   warehouseAppExists:state.warehouse_app_exists,privateSchemaExists:state.private_schema_exists,securityAcceptance:'BLOCKED'}));
 }finally{await client.end();}
}
main().catch(error=>{console.error(JSON.stringify({operation:'read-only production catalog',failed:true,code:error.code||'AUDIT_FAILED'}));process.exitCode=1;});
