-- DESIGN ONLY | Roll back after restoring the prior backend build and secret reference.
-- Drain all warehouse_app sessions first. Capture 00_snapshot.sql again after rollback.
\ir assert_reviewed_target.sql
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
\set d154_acl_phase hardened
\ir assert_acl.sql

DO $rollback_guard$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_stat_activity WHERE usename = 'warehouse_app') THEN
    RAISE EXCEPTION 'Drain warehouse_app sessions before rollback.';
  END IF;
END
$rollback_guard$;
ALTER ROLE warehouse_app NOLOGIN;

-- Restore observed direct grants with the original grantor and no grant option.
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN
  ON TABLE public.user_scan_point_access TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.set_updated_at()
  TO PUBLIC, anon, authenticated, service_role;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN
  ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;

DROP POLICY warehouse_app_products_select ON public.products;
DROP POLICY warehouse_app_products_insert ON public.products;
DROP POLICY warehouse_app_products_update ON public.products;
DROP POLICY warehouse_app_product_units_select ON public.product_units;
DROP POLICY warehouse_app_product_units_insert ON public.product_units;
DROP POLICY warehouse_app_product_units_update ON public.product_units;
DROP POLICY warehouse_app_inventory_select ON public.inventory;
DROP POLICY warehouse_app_inventory_insert ON public.inventory;
DROP POLICY warehouse_app_inventory_update ON public.inventory;
DROP POLICY warehouse_app_stock_transactions_select ON public.stock_transactions;
DROP POLICY warehouse_app_stock_transactions_insert ON public.stock_transactions;
DROP POLICY warehouse_app_users_select ON public.users;
DROP POLICY warehouse_app_users_insert ON public.users;
DROP POLICY warehouse_app_users_update ON public.users;
DROP POLICY warehouse_app_scan_points_select ON public.scan_points;
DROP POLICY warehouse_app_scan_points_update ON public.scan_points;
DROP POLICY warehouse_app_user_scan_point_access_select ON public.user_scan_point_access;
DROP POLICY warehouse_app_user_scan_point_access_insert ON public.user_scan_point_access;
DROP POLICY warehouse_app_user_scan_point_access_update ON public.user_scan_point_access;

-- PostgreSQL revokes the corresponding column grants with a table REVOKE.
REVOKE ALL PRIVILEGES ON TABLE
  public.products, public.product_units, public.inventory, public.stock_transactions, public.users, public.scan_points, public.user_scan_point_access
  FROM warehouse_app RESTRICT;
REVOKE USAGE ON SCHEMA public FROM warehouse_app RESTRICT;
DO $disconnect$
BEGIN
  EXECUTE format('REVOKE CONNECT ON DATABASE %I FROM warehouse_app RESTRICT', current_database());
END
$disconnect$;

DROP FUNCTION warehouse_private.auth_email_exists(text) RESTRICT;
DROP VIEW warehouse_private.linked_auth_accounts RESTRICT;
DROP SCHEMA warehouse_private RESTRICT;
DROP ROLE warehouse_app;

\set d154_acl_phase baseline
\ir assert_acl.sql
COMMIT;
