SELECT jsonb_build_object(
 'database', current_database(), 'host', host(inet_server_addr()), 'port', inet_server_port(),
 'tls', (SELECT ssl FROM pg_stat_ssl WHERE pid = pg_backend_pid()),
 'accounts', (SELECT jsonb_agg(jsonb_build_object('id', user_id::text, 'role', role, 'active', is_active) ORDER BY user_id)
              FROM public.users WHERE username IN ('e42_admin','e42_staff','e42_viewer')),
 'assignment', (SELECT jsonb_build_object('point', a.scan_point_id, 'active', a.is_active, 'assigned_by', a.assigned_by::text)
                FROM public.user_scan_point_access a JOIN public.users u USING (user_id)
                WHERE u.username = 'e42_staff' AND a.scan_point_id = 'QA-E4-A'),
 'inventory', (SELECT to_jsonb(i) FROM (SELECT quantity_base::text, updated_at FROM public.inventory WHERE product_id = 'QA-E4-01') i),
 'transactions', (SELECT COALESCE(jsonb_agg(to_jsonb(t) ORDER BY t.created_at), '[]'::jsonb) FROM (
     SELECT transaction_id, movement_type, scan_point_id, quantity_packages, conversion_factor_snapshot,
            quantity_base::text, inventory_before::text, inventory_after::text, created_at
     FROM public.stock_transactions WHERE product_id = 'QA-E4-01'
 ) t)
);
