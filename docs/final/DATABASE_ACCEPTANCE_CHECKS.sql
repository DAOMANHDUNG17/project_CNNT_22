-- Run on the source snapshot and restored QA to compare results.
-- Keep output with timestamps outside the source tree if it contains business data.
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL TIME ZONE 'UTC';

SELECT current_database() AS database_name, current_setting('server_version') AS postgres_version,
       statement_timestamp() AS checked_at_utc;

SELECT 'products' AS table_name, count(*) AS row_count FROM public.products
UNION ALL SELECT 'product_units', count(*) FROM public.product_units
UNION ALL SELECT 'inventory', count(*) FROM public.inventory
UNION ALL SELECT 'scan_points', count(*) FROM public.scan_points
UNION ALL SELECT 'users', count(*) FROM public.users
UNION ALL SELECT 'user_scan_point_access', count(*) FROM public.user_scan_point_access
UNION ALL SELECT 'stock_transactions', count(*) FROM public.stock_transactions
ORDER BY table_name;

SELECT conrelid::regclass AS table_name, conname, contype, convalidated
FROM pg_constraint
WHERE conrelid IN (
  'public.products'::regclass, 'public.product_units'::regclass, 'public.inventory'::regclass,
  'public.scan_points'::regclass, 'public.users'::regclass,
  'public.user_scan_point_access'::regclass, 'public.stock_transactions'::regclass
) AND contype IN ('p', 'f')
ORDER BY conrelid::regclass::text, conname;

SELECT 'inventory_product' AS relation, count(*) AS orphans FROM public.inventory i
LEFT JOIN public.products p ON p.product_id = i.product_id WHERE p.product_id IS NULL
UNION ALL SELECT 'unit_product', count(*) FROM public.product_units u
LEFT JOIN public.products p ON p.product_id = u.product_id WHERE p.product_id IS NULL
UNION ALL SELECT 'user_auth', count(*) FROM public.users u
LEFT JOIN auth.users a ON a.id = u.auth_user_id WHERE a.id IS NULL
UNION ALL SELECT 'access_user', count(*) FROM public.user_scan_point_access a
LEFT JOIN public.users u ON u.user_id = a.user_id WHERE u.user_id IS NULL
UNION ALL SELECT 'access_scan_point', count(*) FROM public.user_scan_point_access a
LEFT JOIN public.scan_points s ON s.scan_point_id = a.scan_point_id WHERE s.scan_point_id IS NULL
UNION ALL SELECT 'access_assigned_by', count(*) FROM public.user_scan_point_access a
LEFT JOIN public.users u ON u.user_id = a.assigned_by WHERE a.assigned_by IS NOT NULL AND u.user_id IS NULL
UNION ALL SELECT 'transaction_product', count(*) FROM public.stock_transactions t
LEFT JOIN public.products p ON p.product_id = t.product_id WHERE p.product_id IS NULL
UNION ALL SELECT 'transaction_unit_product', count(*) FROM public.stock_transactions t
LEFT JOIN public.product_units u ON (u.product_unit_id, u.product_id) = (t.product_unit_id, t.product_id)
WHERE u.product_unit_id IS NULL
UNION ALL SELECT 'transaction_scan_point', count(*) FROM public.stock_transactions t
LEFT JOIN public.scan_points s ON s.scan_point_id = t.scan_point_id WHERE s.scan_point_id IS NULL
UNION ALL SELECT 'transaction_user', count(*) FROM public.stock_transactions t
LEFT JOIN public.users u ON u.user_id = t.user_id WHERE u.user_id IS NULL
ORDER BY relation;

SELECT count(*) FILTER (WHERE quantity_base < 0) AS negative_inventory FROM public.inventory;
SELECT count(*) FILTER (WHERE quantity_base IS DISTINCT FROM quantity_packages::bigint * conversion_factor_snapshot) AS bad_conversion,
       count(*) FILTER (WHERE inventory_after IS DISTINCT FROM inventory_before +
         CASE movement_type WHEN 'IN' THEN quantity_base WHEN 'OUT' THEN -quantity_base END) AS bad_inventory_math
FROM public.stock_transactions;

SELECT transaction_id, count(*) AS occurrences
FROM public.stock_transactions GROUP BY transaction_id HAVING count(*) > 1;

COMMIT;
