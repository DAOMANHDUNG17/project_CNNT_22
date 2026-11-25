-- psql include. d154_acl_phase must be baseline or hardened.
\set ON_ERROR_STOP on
WITH baseline(scope, object_name, grantee, grantor, grantable, privileges) AS (
  VALUES
    ('relation', 'public.inventory', 'postgres', 'postgres', false, ARRAY['DELETE', 'INSERT', 'MAINTAIN', 'REFERENCES', 'SELECT', 'TRIGGER', 'TRUNCATE', 'UPDATE']::text[]),
    ('relation', 'public.product_units', 'postgres', 'postgres', false, ARRAY['DELETE', 'INSERT', 'MAINTAIN', 'REFERENCES', 'SELECT', 'TRIGGER', 'TRUNCATE', 'UPDATE']::text[]),
    ('relation', 'public.product_units_product_unit_id_seq', 'postgres', 'postgres', false, ARRAY['SELECT', 'UPDATE', 'USAGE']::text[]),
    ('relation', 'public.products', 'postgres', 'postgres', false, ARRAY['DELETE', 'INSERT', 'MAINTAIN', 'REFERENCES', 'SELECT', 'TRIGGER', 'TRUNCATE', 'UPDATE']::text[]),
    ('relation', 'public.scan_points', 'postgres', 'postgres', false, ARRAY['DELETE', 'INSERT', 'MAINTAIN', 'REFERENCES', 'SELECT', 'TRIGGER', 'TRUNCATE', 'UPDATE']::text[]),
    ('relation', 'public.stock_transactions', 'postgres', 'postgres', false, ARRAY['DELETE', 'INSERT', 'MAINTAIN', 'REFERENCES', 'SELECT', 'TRIGGER', 'TRUNCATE', 'UPDATE']::text[]),
    ('relation', 'public.user_scan_point_access', 'anon', 'postgres', false, ARRAY['DELETE', 'INSERT', 'MAINTAIN', 'REFERENCES', 'SELECT', 'TRIGGER', 'TRUNCATE', 'UPDATE']::text[]),
    ('relation', 'public.user_scan_point_access', 'authenticated', 'postgres', false, ARRAY['DELETE', 'INSERT', 'MAINTAIN', 'REFERENCES', 'SELECT', 'TRIGGER', 'TRUNCATE', 'UPDATE']::text[]),
    ('relation', 'public.user_scan_point_access', 'postgres', 'postgres', false, ARRAY['DELETE', 'INSERT', 'MAINTAIN', 'REFERENCES', 'SELECT', 'TRIGGER', 'TRUNCATE', 'UPDATE']::text[]),
    ('relation', 'public.user_scan_point_access', 'service_role', 'postgres', false, ARRAY['DELETE', 'INSERT', 'MAINTAIN', 'REFERENCES', 'SELECT', 'TRIGGER', 'TRUNCATE', 'UPDATE']::text[]),
    ('relation', 'public.users', 'postgres', 'postgres', false, ARRAY['DELETE', 'INSERT', 'MAINTAIN', 'REFERENCES', 'SELECT', 'TRIGGER', 'TRUNCATE', 'UPDATE']::text[]),
    ('relation', 'public.users_user_id_seq', 'postgres', 'postgres', false, ARRAY['SELECT', 'UPDATE', 'USAGE']::text[]),
    ('routine', 'public.create_inventory_for_product()', 'postgres', 'postgres', false, ARRAY['EXECUTE']::text[]),
    ('routine', 'public.set_updated_at()', 'PUBLIC', 'postgres', false, ARRAY['EXECUTE']::text[]),
    ('routine', 'public.set_updated_at()', 'postgres', 'postgres', false, ARRAY['EXECUTE']::text[]),
    ('routine', 'public.set_updated_at()', 'anon', 'postgres', false, ARRAY['EXECUTE']::text[]),
    ('routine', 'public.set_updated_at()', 'authenticated', 'postgres', false, ARRAY['EXECUTE']::text[]),
    ('routine', 'public.set_updated_at()', 'service_role', 'postgres', false, ARRAY['EXECUTE']::text[]),
    ('default', 'postgres.public.S', 'anon', 'postgres', false, ARRAY['SELECT', 'UPDATE', 'USAGE']::text[]),
    ('default', 'postgres.public.S', 'authenticated', 'postgres', false, ARRAY['SELECT', 'UPDATE', 'USAGE']::text[]),
    ('default', 'postgres.public.S', 'postgres', 'postgres', false, ARRAY['SELECT', 'UPDATE', 'USAGE']::text[]),
    ('default', 'postgres.public.S', 'service_role', 'postgres', false, ARRAY['SELECT', 'UPDATE', 'USAGE']::text[]),
    ('default', 'postgres.public.f', 'anon', 'postgres', false, ARRAY['EXECUTE']::text[]),
    ('default', 'postgres.public.f', 'authenticated', 'postgres', false, ARRAY['EXECUTE']::text[]),
    ('default', 'postgres.public.f', 'postgres', 'postgres', false, ARRAY['EXECUTE']::text[]),
    ('default', 'postgres.public.f', 'service_role', 'postgres', false, ARRAY['EXECUTE']::text[]),
    ('default', 'postgres.public.r', 'anon', 'postgres', false, ARRAY['DELETE', 'INSERT', 'MAINTAIN', 'REFERENCES', 'SELECT', 'TRIGGER', 'TRUNCATE', 'UPDATE']::text[]),
    ('default', 'postgres.public.r', 'authenticated', 'postgres', false, ARRAY['DELETE', 'INSERT', 'MAINTAIN', 'REFERENCES', 'SELECT', 'TRIGGER', 'TRUNCATE', 'UPDATE']::text[]),
    ('default', 'postgres.public.r', 'postgres', 'postgres', false, ARRAY['DELETE', 'INSERT', 'MAINTAIN', 'REFERENCES', 'SELECT', 'TRIGGER', 'TRUNCATE', 'UPDATE']::text[]),
    ('default', 'postgres.public.r', 'service_role', 'postgres', false, ARRAY['DELETE', 'INSERT', 'MAINTAIN', 'REFERENCES', 'SELECT', 'TRIGGER', 'TRUNCATE', 'UPDATE']::text[]),
    ('default', 'supabase_admin.public.S', 'anon', 'supabase_admin', false, ARRAY['SELECT', 'UPDATE', 'USAGE']::text[]),
    ('default', 'supabase_admin.public.S', 'authenticated', 'supabase_admin', false, ARRAY['SELECT', 'UPDATE', 'USAGE']::text[]),
    ('default', 'supabase_admin.public.S', 'postgres', 'supabase_admin', false, ARRAY['SELECT', 'UPDATE', 'USAGE']::text[]),
    ('default', 'supabase_admin.public.S', 'service_role', 'supabase_admin', false, ARRAY['SELECT', 'UPDATE', 'USAGE']::text[]),
    ('default', 'supabase_admin.public.f', 'anon', 'supabase_admin', false, ARRAY['EXECUTE']::text[]),
    ('default', 'supabase_admin.public.f', 'authenticated', 'supabase_admin', false, ARRAY['EXECUTE']::text[]),
    ('default', 'supabase_admin.public.f', 'postgres', 'supabase_admin', false, ARRAY['EXECUTE']::text[]),
    ('default', 'supabase_admin.public.f', 'service_role', 'supabase_admin', false, ARRAY['EXECUTE']::text[]),
    ('default', 'supabase_admin.public.r', 'anon', 'supabase_admin', false, ARRAY['DELETE', 'INSERT', 'MAINTAIN', 'REFERENCES', 'SELECT', 'TRIGGER', 'TRUNCATE', 'UPDATE']::text[]),
    ('default', 'supabase_admin.public.r', 'authenticated', 'supabase_admin', false, ARRAY['DELETE', 'INSERT', 'MAINTAIN', 'REFERENCES', 'SELECT', 'TRIGGER', 'TRUNCATE', 'UPDATE']::text[]),
    ('default', 'supabase_admin.public.r', 'postgres', 'supabase_admin', false, ARRAY['DELETE', 'INSERT', 'MAINTAIN', 'REFERENCES', 'SELECT', 'TRIGGER', 'TRUNCATE', 'UPDATE']::text[]),
    ('default', 'supabase_admin.public.r', 'service_role', 'supabase_admin', false, ARRAY['DELETE', 'INSERT', 'MAINTAIN', 'REFERENCES', 'SELECT', 'TRIGGER', 'TRUNCATE', 'UPDATE']::text[])
), actual_raw AS (
  SELECT 'relation'::text AS scope, 'public.' || c.relname AS object_name,
         a.grantee, a.grantor, a.is_grantable, a.privilege_type
  FROM pg_catalog.pg_class c
  JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
  CROSS JOIN LATERAL pg_catalog.aclexplode(COALESCE(c.relacl,
    pg_catalog.acldefault(CASE WHEN c.relkind = 'S' THEN 's'::"char" ELSE 'r'::"char" END, c.relowner))) a
  WHERE n.nspname = 'public'
    AND ((c.relkind IN ('r','p') AND c.relname IN ('products','product_units','inventory','stock_transactions','users','scan_points','user_scan_point_access'))
      OR (c.relkind = 'S' AND c.relname IN ('product_units_product_unit_id_seq','users_user_id_seq')))
  UNION ALL
  SELECT 'routine', 'public.' || p.proname || '()', a.grantee, a.grantor, a.is_grantable, a.privilege_type
  FROM pg_catalog.pg_proc p
  JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
  CROSS JOIN LATERAL pg_catalog.aclexplode(COALESCE(p.proacl, pg_catalog.acldefault('f', p.proowner))) a
  WHERE n.nspname = 'public' AND p.pronargs = 0
    AND p.proname IN ('create_inventory_for_product','set_updated_at')
  UNION ALL
  SELECT 'default', creator.rolname || '.' || COALESCE(n.nspname, 'global') || '.' || d.defaclobjtype::text,
         a.grantee, a.grantor, a.is_grantable, a.privilege_type
  FROM pg_catalog.pg_default_acl d
  JOIN pg_catalog.pg_roles creator ON creator.oid = d.defaclrole
  LEFT JOIN pg_catalog.pg_namespace n ON n.oid = d.defaclnamespace
  CROSS JOIN LATERAL pg_catalog.aclexplode(d.defaclacl) a
  WHERE creator.rolname IN ('postgres','supabase_admin')
    AND (d.defaclnamespace = 0 OR n.nspname = 'public')
    AND d.defaclobjtype IN ('r','S','f')
), actual AS (
  SELECT scope, object_name,
         CASE WHEN grantee = 0 THEN 'PUBLIC' ELSE pg_catalog.pg_get_userbyid(grantee)::text END,
         pg_catalog.pg_get_userbyid(grantor)::text, is_grantable,
         array_agg(privilege_type ORDER BY privilege_type)
  FROM actual_raw GROUP BY scope, object_name, grantee, grantor, is_grantable
), expected AS (
  SELECT * FROM baseline
  WHERE :'d154_acl_phase' = 'baseline'
     OR NOT (
       (object_name = 'public.user_scan_point_access' AND grantee IN ('anon','authenticated','service_role'))
       OR (object_name = 'public.set_updated_at()' AND grantee IN ('PUBLIC','anon','authenticated','service_role'))
       OR (scope = 'default' AND object_name LIKE 'postgres.public.%'
         AND grantee IN ('anon','authenticated','service_role'))
     )
)
SELECT :'d154_acl_phase' IN ('baseline','hardened')
   AND NOT EXISTS ((SELECT * FROM actual) EXCEPT (SELECT * FROM expected))
   AND NOT EXISTS ((SELECT * FROM expected) EXCEPT (SELECT * FROM actual)) AS d154_acl_ok
\gset
\if :d154_acl_ok
\else
DO $guard$ BEGIN
  RAISE EXCEPTION 'D1.5.4 ACL differs from the reviewed phase. Inspect the snapshot and stop.';
END $guard$;
\endif
