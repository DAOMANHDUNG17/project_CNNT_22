INSERT INTO auth.users (id, email)
VALUES ('e1200000-0000-4000-8000-000000000001', 'staff@warehouse-e12.example.test');

INSERT INTO public.users (auth_user_id, username, display_name, role, is_active)
VALUES ('e1200000-0000-4000-8000-000000000001', 'e12_staff', 'STAFF QA E1.2', 'STAFF', true);

INSERT INTO public.scan_points (scan_point_id, point_name, is_active)
VALUES ('QA-E-SCAN', 'Diem quet QA E1.2', true);

INSERT INTO public.user_scan_point_access (user_id, scan_point_id)
SELECT user_id, 'QA-E-SCAN' FROM public.users WHERE username = 'e12_staff';

INSERT INTO public.products (product_id, product_name, base_unit)
VALUES ('QA-E-01', 'San pham QA E1', 'cai'), ('QA-E-02', 'San pham QA E2', 'cai');

INSERT INTO public.product_units (product_id, unit_name, conversion_factor, scan_code, is_base_unit)
VALUES ('QA-E-01', 'cai', 1, 'QA-E-BASE-A', true), ('QA-E-01', 'hop', 24, 'QA-E-BOX24-A', false),
       ('QA-E-02', 'cai', 1, 'QA-E-BASE-B', true), ('QA-E-02', 'hop', 24, 'QA-E-BOX24-B', false);

UPDATE public.inventory SET quantity_base = 100 WHERE product_id IN ('QA-E-01', 'QA-E-02');
