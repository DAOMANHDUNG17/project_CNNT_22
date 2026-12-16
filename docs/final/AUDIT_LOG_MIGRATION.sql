-- Smart Warehouse · Nhật ký hệ thống (audit log)
-- Tạo bảng public.audit_logs chỉ cho phép GHI THÊM. Không sửa, không xóa, không TRUNCATE.
-- Chạy một lần trong Supabase SQL Editor (hoặc bằng tài khoản postgres). Chạy lại nhiều lần vẫn an toàn.
-- Hoàn tác: xem khối ROLLBACK ở cuối file (chỉ dùng khi chưa có dữ liệu cần giữ).

BEGIN;

CREATE TABLE IF NOT EXISTS public.audit_logs (
  log_id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  created_at         timestamptz  NOT NULL DEFAULT now(),
  action             varchar(40)  NOT NULL CHECK (action ~ '^[A-Z][A-Z_]{2,39}$'),
  result             varchar(10)  NOT NULL CHECK (result IN ('SUCCESS', 'FAILURE', 'DENIED')),
  -- Ảnh chụp người thực hiện tại thời điểm ghi: vẫn đọc được dù tài khoản bị đổi tên hay xóa sau này.
  actor_user_id      bigint,
  actor_username     varchar(50),
  actor_display_name varchar(120),
  actor_role         varchar(20),
  -- Đối tượng bị tác động (tài khoản, điểm quét...), cũng là ảnh chụp.
  target_type        varchar(20),
  target_id          varchar(64),
  target_label       varchar(150),
  details            jsonb        NOT NULL DEFAULT '{}'::jsonb,
  ip_address         varchar(64),
  user_agent         varchar(300)
);

COMMENT ON TABLE public.audit_logs IS 'Nhật ký hệ thống chỉ ghi thêm: đăng nhập, quản trị tài khoản, mật khẩu, phân quyền, truy cập bị từ chối.';

CREATE INDEX IF NOT EXISTS audit_logs_created_idx ON public.audit_logs (created_at DESC, log_id DESC);
CREATE INDEX IF NOT EXISTS audit_logs_action_idx  ON public.audit_logs (action, created_at DESC);
CREATE INDEX IF NOT EXISTS audit_logs_actor_idx   ON public.audit_logs (actor_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS audit_logs_target_idx  ON public.audit_logs (target_type, target_id, created_at DESC);

-- Chỉ ghi thêm: mọi UPDATE / DELETE / TRUNCATE đều bị từ chối, kể cả từ backend.
CREATE OR REPLACE FUNCTION public.audit_logs_append_only() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs chỉ cho phép ghi thêm (append-only)' USING ERRCODE = 'insufficient_privilege';
END;
$$;

DROP TRIGGER IF EXISTS audit_logs_no_update_delete ON public.audit_logs;
CREATE TRIGGER audit_logs_no_update_delete BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.audit_logs_append_only();
DROP TRIGGER IF EXISTS audit_logs_no_truncate ON public.audit_logs;
CREATE TRIGGER audit_logs_no_truncate BEFORE TRUNCATE ON public.audit_logs
  FOR EACH STATEMENT EXECUTE FUNCTION public.audit_logs_append_only();

-- Không mở cho Data API của Supabase: chỉ backend (kết nối PostgreSQL trực tiếp) đọc/ghi.
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.audit_logs FROM PUBLIC;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN EXECUTE 'REVOKE ALL ON public.audit_logs FROM anon'; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN EXECUTE 'REVOKE ALL ON public.audit_logs FROM authenticated'; END IF;
  -- Nếu sau này dùng role ít quyền warehouse_app: chỉ SELECT + INSERT.
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'warehouse_app') THEN
    EXECUTE 'GRANT SELECT, INSERT ON public.audit_logs TO warehouse_app';
    EXECUTE 'CREATE POLICY warehouse_app_audit_select ON public.audit_logs FOR SELECT TO warehouse_app USING (true)';
    EXECUTE 'CREATE POLICY warehouse_app_audit_insert ON public.audit_logs FOR INSERT TO warehouse_app WITH CHECK (true)';
  END IF;
END $$;

COMMIT;

-- Kiểm tra sau khi chạy (kỳ vọng: lệnh DELETE báo lỗi "append-only"):
--   INSERT INTO public.audit_logs (action, result, details) VALUES ('MIGRATION_CHECK', 'SUCCESS', '{"note":"kiem tra"}');
--   DELETE FROM public.audit_logs WHERE action = 'MIGRATION_CHECK';   -- phải lỗi

-- ROLLBACK (chỉ khi cần gỡ bỏ hoàn toàn, sẽ mất toàn bộ nhật ký):
--   BEGIN;
--   DROP TABLE public.audit_logs;
--   DROP FUNCTION public.audit_logs_append_only();
--   COMMIT;
