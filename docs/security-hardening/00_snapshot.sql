-- DESIGN ONLY. Read-only before/after evidence. Use psql -X -qAt with an approved service profile.
\set ON_ERROR_STOP on
BEGIN READ ONLY;
WITH relation_scope AS (
  SELECT c.oid, c.relname, c.relkind, c.relowner, c.relacl,
    c.relrowsecurity, c.relforcerowsecurity, n.nspname
  FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
  WHERE (n.nspname='public' AND c.relname IN (
    'users','products','product_units','inventory','stock_transactions','scan_points','user_scan_point_access',
    'product_units_product_unit_id_seq','users_user_id_seq'))
    OR (n.nspname='auth' AND c.relname='users')
    OR n.nspname='warehouse_private'
), routine_scope AS (
  SELECT p.oid, p.proname, p.proowner, p.proacl, p.prosecdef, p.proconfig, n.nspname,
    pg_catalog.pg_get_function_identity_arguments(p.oid) AS args
  FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
  WHERE (n.nspname='public' AND p.proname IN ('create_inventory_for_product','set_updated_at','record_stock_movement'))
    OR n.nspname='warehouse_private'
), acl_sources(scope, object_name, acl) AS (
  SELECT 'relation', r.nspname||'.'||r.relname,
    COALESCE(r.relacl, pg_catalog.acldefault(CASE WHEN r.relkind='S' THEN 's'::"char" ELSE 'r'::"char" END,r.relowner))
  FROM relation_scope r
  UNION ALL
  SELECT 'column', r.nspname||'.'||r.relname||'.'||a.attname, a.attacl
  FROM relation_scope r JOIN pg_catalog.pg_attribute a ON a.attrelid=r.oid
  WHERE a.attnum>0 AND NOT a.attisdropped AND a.attacl IS NOT NULL
  UNION ALL
  SELECT 'routine', f.nspname||'.'||f.proname||'('||f.args||')',
    COALESCE(f.proacl, pg_catalog.acldefault('f',f.proowner))
  FROM routine_scope f
  UNION ALL
  SELECT 'schema', n.nspname, COALESCE(n.nspacl, pg_catalog.acldefault('n',n.nspowner))
  FROM pg_catalog.pg_namespace n WHERE n.nspname IN ('public','auth','warehouse_private')
  UNION ALL
  SELECT 'database', d.datname, COALESCE(d.datacl, pg_catalog.acldefault('d',d.datdba))
  FROM pg_catalog.pg_database d WHERE d.datname=current_database()
  UNION ALL
  SELECT 'default', r.rolname||'.'||COALESCE(n.nspname,'global')||'.'||d.defaclobjtype::text, d.defaclacl
  FROM pg_catalog.pg_default_acl d JOIN pg_catalog.pg_roles r ON r.oid=d.defaclrole
  LEFT JOIN pg_catalog.pg_namespace n ON n.oid=d.defaclnamespace
  WHERE r.rolname IN ('postgres','supabase_admin','warehouse_app')
    AND (d.defaclnamespace=0 OR n.nspname IN ('public','warehouse_private'))
), normalized_acl AS (
  SELECT s.scope,s.object_name,
    CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_catalog.pg_get_userbyid(a.grantee)::text END AS grantee,
    pg_catalog.pg_get_userbyid(a.grantor)::text AS grantor,a.privilege_type,a.is_grantable
  FROM acl_sources s CROSS JOIN LATERAL pg_catalog.aclexplode(s.acl) a
), policies AS (
  SELECT r.nspname,r.relname,p.polname,p.polcmd,p.polpermissive,
    ARRAY(SELECT CASE WHEN id=0 THEN 'PUBLIC' ELSE pg_catalog.pg_get_userbyid(id)::text END
      FROM unnest(p.polroles) AS roles(id) ORDER BY 1) AS roles,
    pg_catalog.pg_get_expr(p.polqual,p.polrelid) AS using_expression,
    pg_catalog.pg_get_expr(p.polwithcheck,p.polrelid) AS check_expression
  FROM relation_scope r JOIN pg_catalog.pg_policy p ON p.polrelid=r.oid
)
SELECT jsonb_build_object(
  'database',current_database(),
  'read_only',current_setting('transaction_read_only'),
  'roles',COALESCE((SELECT jsonb_agg(jsonb_build_object(
    'name',rolname,'login',rolcanlogin,'inherit',rolinherit,'superuser',rolsuper,
    'bypass',rolbypassrls,'create_role',rolcreaterole,'create_database',rolcreatedb,'replication',rolreplication)
    ORDER BY rolname) FROM pg_catalog.pg_roles
    WHERE rolname IN ('postgres','anon','authenticated','authenticator','service_role','warehouse_app')),'[]'::jsonb),
  'membership',COALESCE((SELECT jsonb_agg(jsonb_build_array(
    parent.rolname,member.rolname,grantor.rolname,a.admin_option,a.inherit_option,a.set_option)
    ORDER BY parent.rolname,member.rolname,grantor.rolname)
    FROM pg_catalog.pg_auth_members a
    JOIN pg_catalog.pg_roles parent ON parent.oid=a.roleid
    JOIN pg_catalog.pg_roles member ON member.oid=a.member
    JOIN pg_catalog.pg_roles grantor ON grantor.oid=a.grantor
    WHERE parent.rolname='warehouse_app' OR member.rolname='warehouse_app'),'[]'::jsonb),
  'relations',COALESCE((SELECT jsonb_agg(jsonb_build_array(nspname,relname,
    pg_catalog.pg_get_userbyid(relowner),relrowsecurity,relforcerowsecurity,relkind)
    ORDER BY nspname,relname) FROM relation_scope),'[]'::jsonb),
  'routines',COALESCE((SELECT jsonb_agg(jsonb_build_array(nspname,proname,args,
    pg_catalog.pg_get_userbyid(proowner),prosecdef,
    ARRAY(SELECT setting FROM unnest(proconfig) AS config(setting) WHERE setting LIKE 'search_path=%'))
    ORDER BY nspname,proname,args) FROM routine_scope),'[]'::jsonb),
  'triggers',COALESCE((SELECT jsonb_agg(jsonb_build_array(r.nspname,r.relname,t.tgname,t.tgenabled,
    pg_catalog.md5(pg_catalog.pg_get_triggerdef(t.oid))) ORDER BY r.nspname,r.relname,t.tgname)
    FROM relation_scope r JOIN pg_catalog.pg_trigger t ON t.tgrelid=r.oid
    WHERE NOT t.tgisinternal),'[]'::jsonb),
  'identity',COALESCE((SELECT jsonb_agg(jsonb_build_array(r.nspname,r.relname,a.attname,a.attidentity)
    ORDER BY r.nspname,r.relname,a.attnum)
    FROM relation_scope r JOIN pg_catalog.pg_attribute a ON a.attrelid=r.oid
    WHERE a.attnum>0 AND NOT a.attisdropped AND a.attidentity <> ''),'[]'::jsonb),
  'acl',COALESCE((SELECT jsonb_agg(to_jsonb(a) ORDER BY scope,object_name,grantee,grantor,privilege_type,is_grantable)
    FROM normalized_acl a),'[]'::jsonb),
  'policies',COALESCE((SELECT jsonb_agg(to_jsonb(p) ORDER BY nspname,relname,polname) FROM policies p),'[]'::jsonb)
);
COMMIT;
