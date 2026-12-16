INSERT INTO auth.users (id, email) VALUES
 ('e4200000-0000-4000-8000-000000000001','admin@warehouse-e42.example.test'),
 ('e4200000-0000-4000-8000-000000000002','staff@warehouse-e42.example.test'),
 ('e4200000-0000-4000-8000-000000000003','viewer@warehouse-e42.example.test');
INSERT INTO public.users (auth_user_id, username, display_name, role) VALUES
 ('e4200000-0000-4000-8000-000000000001','e42_admin','QA E4 ADMIN','ADMIN'),
 ('e4200000-0000-4000-8000-000000000002','e42_staff','QA E4 STAFF','STAFF'),
 ('e4200000-0000-4000-8000-000000000003','e42_viewer','QA E4 VIEWER','VIEWER');
INSERT INTO public.scan_points (scan_point_id, point_name) VALUES ('QA-E4-A', 'QA E4 A');
INSERT INTO public.user_scan_point_access (user_id, scan_point_id, assigned_by)
SELECT s.user_id, 'QA-E4-A', a.user_id FROM public.users s CROSS JOIN public.users a
WHERE s.username = 'e42_staff' AND a.username = 'e42_admin';
INSERT INTO public.products (product_id, product_name, base_unit) VALUES ('QA-E4-01','QA E4 Product','cai');
INSERT INTO public.product_units (product_id, unit_name, conversion_factor, scan_code, is_base_unit) VALUES
 ('QA-E4-01','cai',1,'QA-E4-BASE',true), ('QA-E4-01','hop',12,'QA-E4-BOX12',false);
UPDATE public.inventory SET quantity_base = 100 WHERE product_id = 'QA-E4-01';
