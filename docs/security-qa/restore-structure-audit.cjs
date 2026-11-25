// Compare metadata after hardened restore. No table rows or production access.
const q=require('./local-qa.cjs');
const {session}=require('./master-qa.cjs');
const {structureQuery}=require('./structure.cjs');
function metadata(db){
 const structure=JSON.parse(q.sql(`BEGIN READ ONLY; SET LOCAL search_path=pg_catalog; ${structureQuery}; COMMIT;`,db,true));
 const facade=JSON.parse(q.sql(`BEGIN READ ONLY; SET LOCAL search_path=pg_catalog;
  SELECT jsonb_build_object('view',pg_get_viewdef('warehouse_private.linked_auth_accounts'::regclass),
   'function',pg_get_functiondef('warehouse_private.auth_email_exists(text)'::regprocedure)); COMMIT;`,db,true));
 return {structure,facade};
}
try{
 const source=metadata(q.database),restored=metadata(q.hardenedRestoreDatabase);
 if(JSON.stringify(source)!==JSON.stringify(restored))throw new Error('Hardened restored structure differs');
 const constraints=source.structure.tables.flatMap(table=>table.constraints);
 const result={checkedAt:new Date().toISOString(),result:'PASS',tables:source.structure.tables.length,
  constraints:constraints.length,primaryKeys:constraints.filter(c=>c[1].startsWith('PRIMARY KEY')).length,
  foreignKeys:constraints.filter(c=>c[1].startsWith('FOREIGN KEY')).length,
  columnsTypesDefaultsIdentityGeneratedIndexesTriggersFunctions:true,privateFacadeDefinitions:true};
 q.fs.writeFileSync(q.path.join(session(),'hardened-structure-verification.json'),JSON.stringify(result,null,2),{flag:'wx'});
 console.log(JSON.stringify(result));
}catch(error){console.error(error.message);process.exitCode=1;}
