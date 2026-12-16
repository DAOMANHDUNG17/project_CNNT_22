-- Variables are passed by database.cjs after checking the local QA identity.
SELECT jsonb_build_object(
  'database', current_database(),
  'host', host(inet_server_addr()),
  'port', inet_server_port(),
  'inventory', (
    SELECT to_jsonb(i) FROM (
      SELECT product_id, quantity_base::text, updated_at
      FROM public.inventory WHERE product_id = :'audit_product'
    ) AS i
  ),
  'product_transaction_count', (
    SELECT count(*) FROM public.stock_transactions WHERE product_id = :'audit_product'
  ),
  'transaction_id', NULLIF(:'audit_uuid', ''),
  'uuid_count', CASE WHEN :'audit_uuid' <> '' THEN (
    SELECT count(*) FROM public.stock_transactions WHERE transaction_id = NULLIF(:'audit_uuid', '')::uuid
  ) END,
  'transaction', (
    SELECT to_jsonb(t) FROM (
      SELECT transaction_id, product_id, product_unit_id::text, scan_point_id, user_id::text,
             movement_type, scan_code_snapshot, quantity_packages, conversion_factor_snapshot,
             quantity_base::text, inventory_before::text, inventory_after::text, created_at
      FROM public.stock_transactions WHERE transaction_id = NULLIF(:'audit_uuid', '')::uuid
    ) AS t
  )
);
