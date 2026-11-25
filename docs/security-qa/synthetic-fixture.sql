-- Executed ONLY through provision-local.cjs after the fixed local cluster guard.
-- Every ID and email is synthetic. No passwords, tokens or production accounts.
\set ON_ERROR_STOP on
BEGIN;
DO $qa_fixture_guard$ BEGIN
 IF current_database() <> 'warehouse_security_qa' OR current_user <> 'postgres'
  OR inet_server_addr() <> '127.0.0.1'::inet OR inet_server_port() <> 55433
  OR current_setting('warehouse.qa_marker',true) IS NULL
 THEN RAISE EXCEPTION 'Synthetic fixture requires the isolated D1.5.5-A QA cluster'; END IF;
END $qa_fixture_guard$;
INSERT INTO auth.users(id,email) VALUES
 ('d1555000-0000-4000-8000-000000000001','admin@warehouse.example.test'),
 ('d1555000-0000-4000-8000-000000000002','staff@warehouse.example.test'),
 ('d1555000-0000-4000-8000-000000000003','viewer@warehouse.example.test'),
 ('d1555000-0000-4000-8000-000000000004','inactive@warehouse.example.test'),
 ('d1555000-0000-4000-8000-000000000005','unlinked@warehouse.example.test');
INSERT INTO public.users(auth_user_id,username,display_name,role,is_active) VALUES
 ('d1555000-0000-4000-8000-000000000001','qa_admin','QA Administrator','ADMIN',true),
 ('d1555000-0000-4000-8000-000000000002','qa_staff','QA Staff','STAFF',true),
 ('d1555000-0000-4000-8000-000000000003','qa_viewer','QA Viewer','VIEWER',true),
 ('d1555000-0000-4000-8000-000000000004','qa_inactive','QA Inactive','STAFF',false);
INSERT INTO public.products(product_id,product_name,base_unit) VALUES
 ('QA-ITEM-01','Synthetic item A','piece'),('QA-ITEM-02','Synthetic item B','piece');
-- The product trigger creates the two zero-quantity inventory rows.
INSERT INTO public.product_units(product_id,unit_name,conversion_factor,scan_code,is_base_unit) VALUES
 ('QA-ITEM-01','piece',1,'QA-A-PIECE',true),('QA-ITEM-01','box',6,'QA-A-BOX',false),
 ('QA-ITEM-02','piece',1,'QA-B-PIECE',true);
INSERT INTO public.scan_points(scan_point_id,point_name,is_active) VALUES
 ('QA-SCAN-01','Synthetic active scanner',true),('QA-SCAN-02','Synthetic inactive scanner',false);
INSERT INTO public.user_scan_point_access(user_id,scan_point_id,assigned_by)
SELECT s.user_id,'QA-SCAN-01',a.user_id FROM public.users s CROSS JOIN public.users a
WHERE s.username='qa_staff' AND a.username='qa_admin';
INSERT INTO public.stock_transactions(transaction_id,product_id,product_unit_id,scan_point_id,user_id,
 movement_type,quantity_packages,conversion_factor_snapshot,inventory_before,inventory_after,scan_code_snapshot)
SELECT 'd1555000-0000-4000-8000-000000000101','QA-ITEM-01',pu.product_unit_id,'QA-SCAN-01',u.user_id,
 'IN',2,6,0,12,'QA-A-BOX' FROM public.product_units pu CROSS JOIN public.users u
WHERE pu.scan_code='QA-A-BOX' AND u.username='qa_staff';
UPDATE public.inventory SET quantity_base=12 WHERE product_id='QA-ITEM-01';
COMMIT;
