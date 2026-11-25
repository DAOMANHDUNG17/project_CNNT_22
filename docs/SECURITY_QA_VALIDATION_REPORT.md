# Security QA Validation · D1.5.5-C và diễn tập rollback

Ngày 25/11/2026. **PASS cho SQL QA Local. Compatibility gate Supabase BLOCKED.**

## Đích và bảo toàn

Cluster `127.0.0.1:55433`, database `warehouse_security_qa`. Tất cả SQL thay đổi chạy sau guard cùng phiên, kiểm tra host/port, database, PostgreSQL 17, data directory, system identifier và marker. Không kết nối ghi vào Supabase production hoặc PostgreSQL 5432. Các fixture, snapshot A và database KT3-B hiện hữu không bị reset/xóa.

Backup MASTER TASK nằm tại `D:\SmartWarehouse-Security-QA-D155A-2026-11-25\master-20261125T074233Z`. Có bản sao working files trước sửa, checksum `.env` thật, compiled backend cũ, `pre-hardening.backup` mới và snapshot ACL trước hardening. Passfile/chứng chỉ QA riêng vẫn ngoài Git, thư mục chỉ cho tài khoản Windows hiện tại và SYSTEM truy cập.

## Migration và quyền hiệu lực

`10_apply_design.sql` và `20_verify_design.sql` đều exit 0. Runtime QA `warehouse_app` đã LOGIN bằng credential tổng hợp riêng, không superuser, BYPASSRLS, CREATEDB, CREATEROLE, REPLICATION hoặc membership kế thừa quyền ngoài thiết kế. Không sở hữu bảng/schema/function. Không có CREATE schema, DELETE, TRUNCATE hoặc quyền trực tiếp trên hai identity sequence.

Đã kiểm 19 policy và 92 quyền cấp cột theo ma trận. Các policy chỉ dành cho runtime backend. Policy UPDATE scan_points có USING true, WITH CHECK false để cho khóa hàng nhưng từ chối thay đổi. Product trigger tạo inventory, update timestamp, identity INSERT/RETURNING và SQL lock/upsert đều chạy được bằng runtime thật.

Grants thừa trên `user_scan_point_access` và EXECUTE của `set_updated_at()` đã thu hồi trên QA. `anon`, `authenticated`, `service_role`, `authenticator` không có quyền hiệu lực trên bảy bảng, sequence hoặc facade. Bỏ default grants public của creator postgres cho ba role API. Default privileges của supabase_admin và managed Auth được giữ, không suy diễn đã thu hẹp toàn bộ defaults của nền tảng. Routine mới do dự án tạo phải REVOKE PUBLIC EXECUTE trong cùng transaction. Ca DDL thử điều này đã PASS rồi rollback.

## Regression thực tế

Harness `regression.cjs` dùng compiled Nest AppModule, AuthGuard/RolesGuard thật, ValidationPipe, HTTP loopback thật và DatabaseService thật qua TLS dưới role `warehouse_app`. JWT verifier và Auth Admin là doubles, được nêu rõ trong JSON. Không đưa credential qua process environment của backend đang chạy.

| Nhóm | Kết quả SQL/HTTP Local |
| --- | --- |
| KT1 | IN 2 hộp × 6 thành 12, OUT 1 hộp còn 6, xuất vượt tồn 409 và hash không đổi. Product trigger, patch, identity unit INSERT/patch đều đạt |
| KT2 | UUID mới 201. Replay cùng UUID và uppercase 200, không đổi hash. Payload khác 409. Replay-only UUID chưa có 404. Năm request cạnh tranh cùng UUID cho một 201 và bốn 200, một hàng lịch sử và tồn chỉ cộng một lần |
| KT3-A | Ba role đọc đúng API. STAFF/VIEWER bị chặn quản trị. VIEWER bị chặn IN/OUT/replay. Đối chiếu hash toàn bộ bảng trước/sau các request bị cấm giống nhau |
| Users | List/filter/page tương đương build cũ, duplicate unlinked email, create/patch profile, last ADMIN 409, reconciliation sau mất ACK đạt |
| Điểm quét | GET cho ba role theo contract cũ. ADMIN assign/upsert/revoke/regrant đạt. Điểm inactive bị chặn. STAFF sau revoke bị từ chối nhập kho |
| Quyền âm | Direct auth.users, DELETE/TRUNCATE, nextval, CREATE TABLE, sửa auth_user_id và ghi scan_points đều bị từ chối SQLSTATE 42501. Thử trong transaction có rollback để không thể làm mất dữ liệu nếu assertion thất bại |
| Tính nhất quán | Tất cả stock records QA đúng generated quantity và công thức tồn |

VIEWER vẫn được GET `/scan-points` và `/scan-points/my` theo source/KT3 runbook đã nghiệm thu. Không thay đổi thành 403 chỉ vì tên giao diện quản trị. VIEWER nhận danh sách “my” rỗng theo service hiện có.

Số lượng cuối và đường dẫn JSON của từng lần chạy nằm trong [Final Report](FINAL_CLOUD_READINESS_REPORT.md). Unit/e2e doubles được phân biệt với regression PostgreSQL thật. Không chạy các suite cổng 55432 có TRUNCATE/DROP, hoặc suite Supabase cần môi trường chưa được cấp.

## Rollback và áp dụng lại

1. Lưu `before-full-rollback.json`, dừng các connection của harness mới.
2. `90_rollback_design.sql` exit 0. Grants, grantor, grant option, default ACL, policy, runtime role và facade trả về snapshot `acl-before.json` chính xác.
3. Chạy compiled backend cũ đã backup với credential postgres **QA**. Health, users, products, inventory, transactions, scan-points đều HTTP 200.
4. Lưu `after-full-rollback.json`. Hash dữ liệu nghiệp vụ trước/sau giống nhau.
5. Áp dụng lại migration exit 0, kích hoạt role bằng credential QA đã giữ và verify exit 0. `after-reapply.json` khớp ACL sau hardening lần đầu và giữ nguyên hash dữ liệu.
6. Backend production candidate sau reapply chạy health/CORS/Swagger qua HTTPS, xác nhận connection warehouse_app trên QA.

Lần rollback-smoke đầu thiếu ValidationPipe trong harness nên GET users trả 500 do DTO defaults không được tạo. Đã sửa harness khớp bootstrap, không sửa nghiệp vụ, và chạy lại đủ sáu route thành công. ACL rollback đã PASS ngay trước lỗi harness đó.

## Backup và restore sau hardening

`hardened.backup` 51.391 byte, custom format, nằm ở thư mục MASTER. Tạo bằng tài khoản quản trị QA riêng, không dùng role app. Có role dump `--no-role-passwords` và checksum trong `hardened-restore-verification.json`.

Đã restore vào database mới `warehouse_security_qa_hardened_restore`, không ghi đè bản restore baseline A. So sánh số hàng/hash tám bảng, cấu trúc trong archive, owner/RLS/ACL, facade, policies và trạng thái hai sequence đạt. Catalog verifier hardening chạy thành công trên bản restore. Cấp CONNECT ở database đích bằng owner để khôi phục đúng ACL database mà dump không `--create` không mang theo.

Archive là checkpoint sau regression đầu tiên. Các fixture của lần kiểm tra tiếp theo được giữ và có JSON riêng, không giả định mọi database QA luôn có cùng số hàng với checkpoint đó.

Đối chiếu metadata bổ sung bằng `restore-structure-audit.cjs` đạt cho 7 bảng, 32 constraint gồm 7 PK/10 FK, cột/type/default/identity/generated, index/trigger/function và định nghĩa view/function private. Bằng chứng được lưu ở `hardened-structure-verification.json`.

Role là đối tượng toàn cluster. Sau khi tạo bản restore hardened có grants tham chiếu warehouse_app, rollback muốn DROP ROLE trên database chính sẽ gặp dependency từ bản restore. Diễn tập DROP ROLE đã thực hiện thành công trước khi tạo bản sao hardened. Nếu diễn tập tiếp, cần xử lý quyền/metadata trong bản sao QA một cách được duyệt hoặc dùng cluster khác, giữ nguyên dữ liệu. Không bỏ qua lỗi dependency hoặc dùng CASCADE.

## Production và giới hạn

Không chạy hardening, backup dữ liệu hoặc cập nhật credential production. Audit chỉ đọc sau nhiệm vụ xác nhận production vẫn dùng postgres có BYPASSRLS, chưa có warehouse_app/private schema. Những kiểm tra Auth thật, Auth Admin, Data API và custom login Supavisor vẫn cần Supabase QA. Người dùng đã xác nhận chưa có môi trường đó. SQL Local PASS không đóng được compatibility gate này.
