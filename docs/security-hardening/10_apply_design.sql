-- DESIGN ONLY | PostgreSQL 17 | Never run before review and an isolated QA restore.
-- Use psql. Capture 00_snapshot.sql before this script.
\ir assert_reviewed_target.sql
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
\set d154_acl_phase baseline
\ir assert_acl.sql

DO $prerequisites$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'warehouse_app')
    OR EXISTS (SELECT 1 FROM pg_catalog.pg_namespace WHERE nspname = 'warehouse_private') THEN
    RAISE EXCEPTION 'D1.5.4 role or private schema already exists. Stop and review.';
  END IF;

  IF EXISTS (SELECT 1 FROM pg_catalog.pg_policy
      WHERE polrelid IN ('public.products'::regclass, 'public.product_units'::regclass, 'public.inventory'::regclass, 'public.stock_transactions'::regclass, 'public.users'::regclass, 'public.scan_points'::regclass, 'public.user_scan_point_access'::regclass))
    OR EXISTS (SELECT 1 FROM pg_catalog.pg_class
      WHERE oid IN ('public.products'::regclass, 'public.product_units'::regclass, 'public.inventory'::regclass, 'public.stock_transactions'::regclass, 'public.users'::regclass, 'public.scan_points'::regclass, 'public.user_scan_point_access'::regclass)
        AND (NOT relrowsecurity OR relforcerowsecurity OR relowner <> 'postgres'::regrole)) THEN
    RAISE EXCEPTION 'Unexpected business-table RLS or ownership. Stop and review.';
  END IF;

  IF NOT pg_catalog.has_column_privilege(current_user, 'auth.users', 'id', 'SELECT')
    OR NOT pg_catalog.has_column_privilege(current_user, 'auth.users', 'email', 'SELECT')
    OR pg_catalog.row_security_active('auth.users'::regclass) THEN
    RAISE EXCEPTION 'Owner cannot implement the reviewed read boundary for Supabase Auth.';
  END IF;

  IF (SELECT count(*) FROM pg_catalog.pg_attribute a
      WHERE a.attidentity = 'a'
        AND ((a.attrelid = 'public.product_units'::regclass AND a.attname = 'product_unit_id')
          OR (a.attrelid = 'public.users'::regclass AND a.attname = 'user_id'))) <> 2 THEN
    RAISE EXCEPTION 'Expected GENERATED ALWAYS identity on both primary key columns.';
  END IF;
END
$prerequisites$;

CREATE ROLE warehouse_app NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB
  NOCREATEROLE NOREPLICATION NOBYPASSRLS;
ALTER ROLE warehouse_app SET search_path TO pg_catalog, pg_temp;
DO $connect$
BEGIN
  EXECUTE format('GRANT CONNECT ON DATABASE %I TO warehouse_app', current_database());
END
$connect$;

GRANT USAGE ON SCHEMA public TO warehouse_app;

\ir 05_auth_read_boundary.sql
GRANT USAGE ON SCHEMA warehouse_private TO warehouse_app;
GRANT SELECT ON TABLE warehouse_private.linked_auth_accounts TO warehouse_app;
GRANT EXECUTE ON FUNCTION warehouse_private.auth_email_exists(text) TO warehouse_app;

-- Both sequences are backend-generated identity dependencies. No direct sequence grant.
-- The scan_points UPDATE column privilege and policy permit row locks, not changed rows.
GRANT SELECT (product_id, product_name, base_unit, is_active, created_at, updated_at)
  ON TABLE public.products TO warehouse_app;
CREATE POLICY warehouse_app_products_select ON public.products
  FOR SELECT TO warehouse_app USING (true);
GRANT INSERT (product_id, product_name, base_unit)
  ON TABLE public.products TO warehouse_app;
CREATE POLICY warehouse_app_products_insert ON public.products
  FOR INSERT TO warehouse_app WITH CHECK (true);
GRANT UPDATE (product_name, base_unit, is_active)
  ON TABLE public.products TO warehouse_app;
CREATE POLICY warehouse_app_products_update ON public.products
  FOR UPDATE TO warehouse_app USING (true) WITH CHECK (true);

GRANT SELECT (product_unit_id, product_id, unit_name, conversion_factor, scan_code, is_base_unit, created_at)
  ON TABLE public.product_units TO warehouse_app;
CREATE POLICY warehouse_app_product_units_select ON public.product_units
  FOR SELECT TO warehouse_app USING (true);
GRANT INSERT (product_id, unit_name, conversion_factor, scan_code, is_base_unit)
  ON TABLE public.product_units TO warehouse_app;
CREATE POLICY warehouse_app_product_units_insert ON public.product_units
  FOR INSERT TO warehouse_app WITH CHECK (true);
GRANT UPDATE (unit_name, scan_code, conversion_factor)
  ON TABLE public.product_units TO warehouse_app;
CREATE POLICY warehouse_app_product_units_update ON public.product_units
  FOR UPDATE TO warehouse_app USING (true) WITH CHECK (true);

GRANT SELECT (product_id, quantity_base, updated_at)
  ON TABLE public.inventory TO warehouse_app;
CREATE POLICY warehouse_app_inventory_select ON public.inventory
  FOR SELECT TO warehouse_app USING (true);
GRANT INSERT (product_id)
  ON TABLE public.inventory TO warehouse_app;
CREATE POLICY warehouse_app_inventory_insert ON public.inventory
  FOR INSERT TO warehouse_app WITH CHECK (true);
GRANT UPDATE (quantity_base)
  ON TABLE public.inventory TO warehouse_app;
CREATE POLICY warehouse_app_inventory_update ON public.inventory
  FOR UPDATE TO warehouse_app USING (true) WITH CHECK (true);

GRANT SELECT (transaction_id, product_id, product_unit_id, scan_point_id, user_id, movement_type, quantity_packages, conversion_factor_snapshot, quantity_base, inventory_after, created_at, scan_code_snapshot, inventory_before)
  ON TABLE public.stock_transactions TO warehouse_app;
CREATE POLICY warehouse_app_stock_transactions_select ON public.stock_transactions
  FOR SELECT TO warehouse_app USING (true);
GRANT INSERT (transaction_id, product_id, product_unit_id, scan_point_id, user_id, movement_type, quantity_packages, conversion_factor_snapshot, inventory_before, inventory_after, scan_code_snapshot)
  ON TABLE public.stock_transactions TO warehouse_app;
CREATE POLICY warehouse_app_stock_transactions_insert ON public.stock_transactions
  FOR INSERT TO warehouse_app WITH CHECK (true);

GRANT SELECT (user_id, username, display_name, role, is_active, created_at, auth_user_id, updated_at)
  ON TABLE public.users TO warehouse_app;
CREATE POLICY warehouse_app_users_select ON public.users
  FOR SELECT TO warehouse_app USING (true);
GRANT INSERT (auth_user_id, username, display_name, role, is_active)
  ON TABLE public.users TO warehouse_app;
CREATE POLICY warehouse_app_users_insert ON public.users
  FOR INSERT TO warehouse_app WITH CHECK (true);
GRANT UPDATE (username, display_name, role, is_active, updated_at)
  ON TABLE public.users TO warehouse_app;
CREATE POLICY warehouse_app_users_update ON public.users
  FOR UPDATE TO warehouse_app USING (true) WITH CHECK (true);

GRANT SELECT (scan_point_id, point_name, is_active, created_at)
  ON TABLE public.scan_points TO warehouse_app;
CREATE POLICY warehouse_app_scan_points_select ON public.scan_points
  FOR SELECT TO warehouse_app USING (true);
GRANT UPDATE (is_active)
  ON TABLE public.scan_points TO warehouse_app;
CREATE POLICY warehouse_app_scan_points_update ON public.scan_points
  FOR UPDATE TO warehouse_app USING (true) WITH CHECK (false);

GRANT SELECT (user_id, scan_point_id, is_active, assigned_by, assigned_at)
  ON TABLE public.user_scan_point_access TO warehouse_app;
CREATE POLICY warehouse_app_user_scan_point_access_select ON public.user_scan_point_access
  FOR SELECT TO warehouse_app USING (true);
GRANT INSERT (user_id, scan_point_id, is_active, assigned_by, assigned_at)
  ON TABLE public.user_scan_point_access TO warehouse_app;
CREATE POLICY warehouse_app_user_scan_point_access_insert ON public.user_scan_point_access
  FOR INSERT TO warehouse_app WITH CHECK (true);
GRANT UPDATE (is_active, assigned_by, assigned_at)
  ON TABLE public.user_scan_point_access TO warehouse_app;
CREATE POLICY warehouse_app_user_scan_point_access_update ON public.user_scan_point_access
  FOR UPDATE TO warehouse_app USING (true) WITH CHECK (true);

-- Existing six other business tables and two sequences already have no client grants.
REVOKE ALL PRIVILEGES ON TABLE public.user_scan_point_access
  FROM anon, authenticated, service_role RESTRICT;
REVOKE EXECUTE ON FUNCTION public.set_updated_at()
  FROM PUBLIC, anon, authenticated, service_role RESTRICT;

-- Change defaults only for the project DDL owner in public. Managed roles are untouched.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON TABLES FROM anon, authenticated, service_role RESTRICT;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON SEQUENCES FROM anon, authenticated, service_role RESTRICT;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE EXECUTE ON FUNCTIONS FROM anon, authenticated, service_role RESTRICT;

-- Pre-commit catalog checks. Password provisioning and LOGIN are separate QA steps.
\ir 20_verify_design.sql
COMMIT;
