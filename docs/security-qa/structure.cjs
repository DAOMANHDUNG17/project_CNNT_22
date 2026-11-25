// Stable structure evidence without cluster OIDs, credentials, or table data.
exports.structureQuery = `
WITH scope AS (
 SELECT c.oid,c.relname,c.relowner,c.relrowsecurity,c.relforcerowsecurity
 FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
 WHERE n.nspname='public' AND c.relkind='r'
), tables AS (
 SELECT relname,pg_catalog.pg_get_userbyid(relowner) AS owner,relrowsecurity,relforcerowsecurity,
 (SELECT jsonb_agg(jsonb_build_array(a.attname,pg_catalog.format_type(a.atttypid,a.atttypmod),
   a.attnotnull,a.attidentity,a.attgenerated,pg_catalog.pg_get_expr(d.adbin,d.adrelid)) ORDER BY a.attnum)
  FROM pg_catalog.pg_attribute a LEFT JOIN pg_catalog.pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum
  WHERE a.attrelid=scope.oid AND a.attnum>0 AND NOT a.attisdropped) AS columns,
 (SELECT jsonb_agg(jsonb_build_array(con.conname,pg_catalog.pg_get_constraintdef(con.oid)) ORDER BY con.conname)
  FROM pg_catalog.pg_constraint con WHERE con.conrelid=scope.oid) AS constraints,
 (SELECT jsonb_agg(pg_catalog.pg_get_indexdef(i.indexrelid) ORDER BY pg_catalog.pg_get_indexdef(i.indexrelid))
  FROM pg_catalog.pg_index i WHERE i.indrelid=scope.oid) AS indexes,
 (SELECT jsonb_agg(pg_catalog.pg_get_triggerdef(t.oid) ORDER BY t.tgname)
  FROM pg_catalog.pg_trigger t WHERE t.tgrelid=scope.oid AND NOT t.tgisinternal) AS triggers
 FROM scope
)
SELECT jsonb_build_object('version',current_setting('server_version'),
 'tables',COALESCE((SELECT jsonb_agg(to_jsonb(t) ORDER BY relname) FROM tables t),'[]'::jsonb),
 'functions',COALESCE((SELECT jsonb_agg(pg_catalog.pg_get_functiondef(p.oid) ORDER BY p.proname)
   FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
   WHERE n.nspname='public' AND p.proname IN ('create_inventory_for_product','set_updated_at','record_stock_movement')),'[]'::jsonb)) AS structure`;
