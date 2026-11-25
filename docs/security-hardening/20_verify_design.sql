-- DESIGN ONLY. Catalog assertions. Included before COMMIT by 10_apply_design.sql.
-- Can also run independently inside a READ ONLY transaction after activation.
\set ON_ERROR_STOP on
\set d154_acl_phase hardened
\ir assert_acl.sql

DO $verify$
DECLARE
  runtime oid;
  api_role name;
BEGIN
  SELECT oid INTO STRICT runtime FROM pg_catalog.pg_roles
    WHERE rolname = 'warehouse_app'
      AND NOT (rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls OR rolinherit);

  IF EXISTS (SELECT 1 FROM pg_catalog.pg_auth_members WHERE member = runtime)
    OR EXISTS (SELECT 1 FROM pg_catalog.pg_roles
      WHERE rolname IN ('anon','authenticated','service_role','authenticator')
        AND pg_catalog.pg_has_role(oid, runtime, 'MEMBER'))
    OR EXISTS (SELECT 1 FROM pg_catalog.pg_class WHERE relowner = runtime)
    OR EXISTS (SELECT 1 FROM pg_catalog.pg_proc WHERE proowner = runtime)
    OR EXISTS (SELECT 1 FROM pg_catalog.pg_namespace WHERE nspowner = runtime) THEN
    RAISE EXCEPTION 'Unexpected role membership or ownership for warehouse_app.';
  END IF;

  IF NOT pg_catalog.has_database_privilege(runtime, current_database(), 'CONNECT')
    OR pg_catalog.has_database_privilege(runtime, current_database(), 'CREATE')
    OR NOT pg_catalog.has_schema_privilege(runtime, 'public', 'USAGE')
    OR pg_catalog.has_schema_privilege(runtime, 'public', 'CREATE')
    OR NOT pg_catalog.has_schema_privilege(runtime, 'warehouse_private', 'USAGE')
    OR pg_catalog.has_schema_privilege(runtime, 'warehouse_private', 'CREATE')
    OR pg_catalog.has_schema_privilege(runtime, 'auth', 'USAGE')
    OR pg_catalog.has_any_column_privilege(runtime, 'auth.users', 'SELECT')
    OR pg_catalog.has_table_privilege(runtime, 'auth.users', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN')
    OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_db_role_setting s
      WHERE s.setrole = runtime AND s.setdatabase = 0 AND 'search_path=pg_catalog, pg_temp' = ANY (s.setconfig)) THEN
    RAISE EXCEPTION 'Database or schema privileges are outside the reviewed runtime contract.';
  END IF;

  IF EXISTS (SELECT 1 FROM pg_catalog.pg_class c
    WHERE c.oid IN ('public.products'::regclass, 'public.product_units'::regclass, 'public.inventory'::regclass, 'public.stock_transactions'::regclass, 'public.users'::regclass, 'public.scan_points'::regclass, 'public.user_scan_point_access'::regclass)
      AND (NOT c.relrowsecurity OR c.relforcerowsecurity OR c.relowner <> 'postgres'::regrole
        OR pg_catalog.has_table_privilege(runtime, c.oid, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN')))
    OR EXISTS (SELECT 1 FROM pg_catalog.pg_class c
      WHERE c.oid IN ('public.product_units_product_unit_id_seq'::regclass, 'public.users_user_id_seq'::regclass)
        AND pg_catalog.has_sequence_privilege(runtime, c.oid, 'USAGE, SELECT, UPDATE')) THEN
    RAISE EXCEPTION 'Unexpected business-table or direct sequence privilege.';
  END IF;

  IF NOT pg_catalog.has_table_privilege(runtime, 'warehouse_private.linked_auth_accounts', 'SELECT')
    OR pg_catalog.has_table_privilege(runtime, 'warehouse_private.linked_auth_accounts',
      'INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN')
    OR NOT pg_catalog.has_function_privilege(runtime, 'warehouse_private.auth_email_exists(text)', 'EXECUTE')
    OR (SELECT array_agg(attname::text ORDER BY attnum) FROM pg_catalog.pg_attribute
      WHERE attrelid = 'warehouse_private.linked_auth_accounts'::regclass AND attnum > 0 AND NOT attisdropped)
      IS DISTINCT FROM ARRAY['id','email']::text[]
    OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_class
      WHERE oid = 'warehouse_private.linked_auth_accounts'::regclass
        AND relkind = 'v' AND relowner = 'postgres'::regrole
        AND reloptions @> ARRAY['security_barrier=true','security_invoker=false'])
    OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_proc
      WHERE oid = 'warehouse_private.auth_email_exists(text)'::regprocedure AND prosecdef
        AND proowner = 'postgres'::regrole AND 'search_path=pg_catalog, pg_temp' = ANY (proconfig)) THEN
    RAISE EXCEPTION 'Private Auth facade differs from the reviewed definition.';
  END IF;

  FOR api_role IN SELECT rolname FROM pg_catalog.pg_roles
      WHERE rolname IN ('anon', 'authenticated', 'service_role', 'authenticator')
  LOOP
    IF pg_catalog.has_schema_privilege(api_role, 'warehouse_private', 'USAGE, CREATE')
      OR pg_catalog.has_table_privilege(api_role, 'warehouse_private.linked_auth_accounts', 'SELECT')
      OR pg_catalog.has_function_privilege(api_role, 'warehouse_private.auth_email_exists(text)', 'EXECUTE')
    THEN
      RAISE EXCEPTION 'The private Auth facade is accessible to a Data API role.';
    END IF;

    IF EXISTS (SELECT 1 FROM pg_catalog.pg_class c
        WHERE c.oid IN ('public.products'::regclass, 'public.product_units'::regclass,
          'public.inventory'::regclass, 'public.stock_transactions'::regclass, 'public.users'::regclass,
          'public.scan_points'::regclass, 'public.user_scan_point_access'::regclass)
          AND (pg_catalog.has_table_privilege(api_role, c.oid,
                 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN')
            OR pg_catalog.has_any_column_privilege(api_role, c.oid, 'SELECT, INSERT, UPDATE, REFERENCES')))
      OR pg_catalog.has_sequence_privilege(api_role, 'public.product_units_product_unit_id_seq', 'USAGE, SELECT, UPDATE')
      OR pg_catalog.has_sequence_privilege(api_role, 'public.users_user_id_seq', 'USAGE, SELECT, UPDATE')
      OR pg_catalog.has_function_privilege(api_role, 'public.set_updated_at()', 'EXECUTE')
      OR pg_catalog.has_function_privilege(api_role, 'public.create_inventory_for_product()', 'EXECUTE')
    THEN
      RAISE EXCEPTION 'A Data API role retains effective warehouse privileges.';
    END IF;
  END LOOP;
END
$verify$;

WITH expected_columns(relation, column_name, privilege) AS (
  VALUES
    ('products', 'product_id', 'SELECT'),
    ('products', 'product_name', 'SELECT'),
    ('products', 'base_unit', 'SELECT'),
    ('products', 'is_active', 'SELECT'),
    ('products', 'created_at', 'SELECT'),
    ('products', 'updated_at', 'SELECT'),
    ('products', 'product_id', 'INSERT'),
    ('products', 'product_name', 'INSERT'),
    ('products', 'base_unit', 'INSERT'),
    ('products', 'product_name', 'UPDATE'),
    ('products', 'base_unit', 'UPDATE'),
    ('products', 'is_active', 'UPDATE'),
    ('product_units', 'product_unit_id', 'SELECT'),
    ('product_units', 'product_id', 'SELECT'),
    ('product_units', 'unit_name', 'SELECT'),
    ('product_units', 'conversion_factor', 'SELECT'),
    ('product_units', 'scan_code', 'SELECT'),
    ('product_units', 'is_base_unit', 'SELECT'),
    ('product_units', 'created_at', 'SELECT'),
    ('product_units', 'product_id', 'INSERT'),
    ('product_units', 'unit_name', 'INSERT'),
    ('product_units', 'conversion_factor', 'INSERT'),
    ('product_units', 'scan_code', 'INSERT'),
    ('product_units', 'is_base_unit', 'INSERT'),
    ('product_units', 'unit_name', 'UPDATE'),
    ('product_units', 'scan_code', 'UPDATE'),
    ('product_units', 'conversion_factor', 'UPDATE'),
    ('inventory', 'product_id', 'SELECT'),
    ('inventory', 'quantity_base', 'SELECT'),
    ('inventory', 'updated_at', 'SELECT'),
    ('inventory', 'product_id', 'INSERT'),
    ('inventory', 'quantity_base', 'UPDATE'),
    ('stock_transactions', 'transaction_id', 'SELECT'),
    ('stock_transactions', 'product_id', 'SELECT'),
    ('stock_transactions', 'product_unit_id', 'SELECT'),
    ('stock_transactions', 'scan_point_id', 'SELECT'),
    ('stock_transactions', 'user_id', 'SELECT'),
    ('stock_transactions', 'movement_type', 'SELECT'),
    ('stock_transactions', 'quantity_packages', 'SELECT'),
    ('stock_transactions', 'conversion_factor_snapshot', 'SELECT'),
    ('stock_transactions', 'quantity_base', 'SELECT'),
    ('stock_transactions', 'inventory_after', 'SELECT'),
    ('stock_transactions', 'created_at', 'SELECT'),
    ('stock_transactions', 'scan_code_snapshot', 'SELECT'),
    ('stock_transactions', 'inventory_before', 'SELECT'),
    ('stock_transactions', 'transaction_id', 'INSERT'),
    ('stock_transactions', 'product_id', 'INSERT'),
    ('stock_transactions', 'product_unit_id', 'INSERT'),
    ('stock_transactions', 'scan_point_id', 'INSERT'),
    ('stock_transactions', 'user_id', 'INSERT'),
    ('stock_transactions', 'movement_type', 'INSERT'),
    ('stock_transactions', 'quantity_packages', 'INSERT'),
    ('stock_transactions', 'conversion_factor_snapshot', 'INSERT'),
    ('stock_transactions', 'inventory_before', 'INSERT'),
    ('stock_transactions', 'inventory_after', 'INSERT'),
    ('stock_transactions', 'scan_code_snapshot', 'INSERT'),
    ('users', 'user_id', 'SELECT'),
    ('users', 'username', 'SELECT'),
    ('users', 'display_name', 'SELECT'),
    ('users', 'role', 'SELECT'),
    ('users', 'is_active', 'SELECT'),
    ('users', 'created_at', 'SELECT'),
    ('users', 'auth_user_id', 'SELECT'),
    ('users', 'updated_at', 'SELECT'),
    ('users', 'auth_user_id', 'INSERT'),
    ('users', 'username', 'INSERT'),
    ('users', 'display_name', 'INSERT'),
    ('users', 'role', 'INSERT'),
    ('users', 'is_active', 'INSERT'),
    ('users', 'username', 'UPDATE'),
    ('users', 'display_name', 'UPDATE'),
    ('users', 'role', 'UPDATE'),
    ('users', 'is_active', 'UPDATE'),
    ('users', 'updated_at', 'UPDATE'),
    ('scan_points', 'scan_point_id', 'SELECT'),
    ('scan_points', 'point_name', 'SELECT'),
    ('scan_points', 'is_active', 'SELECT'),
    ('scan_points', 'created_at', 'SELECT'),
    ('scan_points', 'is_active', 'UPDATE'),
    ('user_scan_point_access', 'user_id', 'SELECT'),
    ('user_scan_point_access', 'scan_point_id', 'SELECT'),
    ('user_scan_point_access', 'is_active', 'SELECT'),
    ('user_scan_point_access', 'assigned_by', 'SELECT'),
    ('user_scan_point_access', 'assigned_at', 'SELECT'),
    ('user_scan_point_access', 'user_id', 'INSERT'),
    ('user_scan_point_access', 'scan_point_id', 'INSERT'),
    ('user_scan_point_access', 'is_active', 'INSERT'),
    ('user_scan_point_access', 'assigned_by', 'INSERT'),
    ('user_scan_point_access', 'assigned_at', 'INSERT'),
    ('user_scan_point_access', 'is_active', 'UPDATE'),
    ('user_scan_point_access', 'assigned_by', 'UPDATE'),
    ('user_scan_point_access', 'assigned_at', 'UPDATE')
), actual_columns AS (
  SELECT c.relname::text, a.attname::text, acl.privilege_type
  FROM pg_catalog.pg_attribute a
  JOIN pg_catalog.pg_class c ON c.oid = a.attrelid
  CROSS JOIN LATERAL pg_catalog.aclexplode(a.attacl) acl
  WHERE c.oid IN ('public.products'::regclass, 'public.product_units'::regclass, 'public.inventory'::regclass, 'public.stock_transactions'::regclass, 'public.users'::regclass, 'public.scan_points'::regclass, 'public.user_scan_point_access'::regclass)
    AND a.attnum > 0 AND NOT a.attisdropped
    AND acl.grantee = 'warehouse_app'::regrole
    AND acl.grantor = 'postgres'::regrole AND NOT acl.is_grantable
), expected_policies(relation, policy_name, command, using_expression, check_expression) AS (
  VALUES
    ('products', 'warehouse_app_products_select', 'r', 'true', NULL::text),
    ('products', 'warehouse_app_products_insert', 'a', NULL::text, 'true'),
    ('products', 'warehouse_app_products_update', 'w', 'true', 'true'),
    ('product_units', 'warehouse_app_product_units_select', 'r', 'true', NULL::text),
    ('product_units', 'warehouse_app_product_units_insert', 'a', NULL::text, 'true'),
    ('product_units', 'warehouse_app_product_units_update', 'w', 'true', 'true'),
    ('inventory', 'warehouse_app_inventory_select', 'r', 'true', NULL::text),
    ('inventory', 'warehouse_app_inventory_insert', 'a', NULL::text, 'true'),
    ('inventory', 'warehouse_app_inventory_update', 'w', 'true', 'true'),
    ('stock_transactions', 'warehouse_app_stock_transactions_select', 'r', 'true', NULL::text),
    ('stock_transactions', 'warehouse_app_stock_transactions_insert', 'a', NULL::text, 'true'),
    ('users', 'warehouse_app_users_select', 'r', 'true', NULL::text),
    ('users', 'warehouse_app_users_insert', 'a', NULL::text, 'true'),
    ('users', 'warehouse_app_users_update', 'w', 'true', 'true'),
    ('scan_points', 'warehouse_app_scan_points_select', 'r', 'true', NULL::text),
    ('scan_points', 'warehouse_app_scan_points_update', 'w', 'true', 'false'),
    ('user_scan_point_access', 'warehouse_app_user_scan_point_access_select', 'r', 'true', NULL::text),
    ('user_scan_point_access', 'warehouse_app_user_scan_point_access_insert', 'a', NULL::text, 'true'),
    ('user_scan_point_access', 'warehouse_app_user_scan_point_access_update', 'w', 'true', 'true')
), actual_policies AS (
  SELECT c.relname::text, p.polname::text, p.polcmd::text,
    pg_catalog.pg_get_expr(p.polqual, p.polrelid),
    pg_catalog.pg_get_expr(p.polwithcheck, p.polrelid)
  FROM pg_catalog.pg_policy p JOIN pg_catalog.pg_class c ON c.oid = p.polrelid
  WHERE c.oid IN ('public.products'::regclass, 'public.product_units'::regclass, 'public.inventory'::regclass, 'public.stock_transactions'::regclass, 'public.users'::regclass, 'public.scan_points'::regclass, 'public.user_scan_point_access'::regclass)
    AND p.polroles = ARRAY['warehouse_app'::regrole::oid] AND p.polpermissive
)
SELECT NOT EXISTS ((SELECT * FROM expected_columns) EXCEPT (SELECT * FROM actual_columns))
   AND NOT EXISTS ((SELECT * FROM actual_columns) EXCEPT (SELECT * FROM expected_columns))
   AND NOT EXISTS ((SELECT * FROM expected_policies) EXCEPT (SELECT * FROM actual_policies))
   AND NOT EXISTS ((SELECT * FROM actual_policies) EXCEPT (SELECT * FROM expected_policies))
   AND (SELECT count(*) FROM pg_catalog.pg_policy WHERE polrelid IN ('public.products'::regclass, 'public.product_units'::regclass, 'public.inventory'::regclass, 'public.stock_transactions'::regclass, 'public.users'::regclass, 'public.scan_points'::regclass, 'public.user_scan_point_access'::regclass))
       = (SELECT count(*) FROM expected_policies)
   AND (SELECT count(*) FROM pg_catalog.pg_attribute a
       CROSS JOIN LATERAL pg_catalog.aclexplode(a.attacl) acl
       WHERE a.attrelid IN ('public.products'::regclass, 'public.product_units'::regclass, 'public.inventory'::regclass, 'public.stock_transactions'::regclass, 'public.users'::regclass, 'public.scan_points'::regclass, 'public.user_scan_point_access'::regclass) AND a.attnum > 0 AND NOT a.attisdropped)
       = (SELECT count(*) FROM expected_columns)
   AS d154_runtime_exact
\gset
\if :d154_runtime_exact
SELECT rolname, rolcanlogin, rolbypassrls FROM pg_catalog.pg_roles WHERE rolname = 'warehouse_app';
\else
DO $guard$ BEGIN
  RAISE EXCEPTION 'Runtime column grants or RLS policies do not match the reviewed design.';
END $guard$;
\endif
