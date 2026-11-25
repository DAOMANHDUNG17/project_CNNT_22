# Auth Access Refactor · D1.5.5-B

Ngày 25/11/2026. **PASS trong SQL QA cô lập. Supabase compatibility chưa được nghiệm thu.**

## Thay đổi

Ba LEFT JOIN trong UsersService dùng `warehouse_private.linked_auth_accounts` thay cho `auth.users`. Nhánh kiểm tra email trùng gọi `warehouse_private.auth_email_exists($2::text)`. Giữ nguyên tham số, LEFT JOIN, filter, pagination, DTO, response, last-ADMIN check, transaction, reconciliation và compensation. Runtime không có quyền trực tiếp trên Auth.

View chỉ trả `id,email` của identity có profile liên kết. Owner là postgres, `security_barrier=true`, `security_invoker=false`. Function SQL STABLE chỉ trả boolean, SECURITY DEFINER, owner postgres và `search_path=pg_catalog,pg_temp`. PUBLIC và các role Data API không có USAGE/SELECT/EXECUTE trên facade. `warehouse_app` nhận SELECT view và EXECUTE function. Không chỉnh schema/policy managed Auth. [PostgreSQL CREATE VIEW](https://www.postgresql.org/docs/17/sql-createview.html), [SECURITY DEFINER](https://www.postgresql.org/docs/17/sql-createfunction.html)

`05_auth_read_boundary.sql` được include trong transaction của `10_apply_design.sql`. Production chạy toàn bộ migration sau phê duyệt, không chạy riêng 05 rồi chạy 10 vì prerequisite của 10 yêu cầu schema private chưa tồn tại. Lỗi nối `text || "char"` trong snapshot/assertion đã sửa bằng `defaclobjtype::text`.

UsersService kiểm tra facade khi khởi động bằng SELECT không trả hàng và lời gọi function với NULL. Build mới dừng bằng lỗi cấu hình đã loại thông tin database nếu facade thiếu hoặc không có quyền. Điều này ngăn phục vụ một release mới với database chưa tương thích. Backend cũ đang chạy ở cổng 3000 được giữ nguyên trong bộ nhớ, không restart vào build mới với credential production hiện tại.

## Bằng chứng

- Transaction thử facade bằng role probe không có đặc quyền đã PASS. View không lộ identity chưa liên kết, function vẫn phát hiện email chưa liên kết không phân biệt hoa/thường. SELECT trực tiếp Auth bị từ chối. ROLLBACK trả ACL về đúng snapshot trước đó.
- So sánh `findAll` của build trước với service mới trên database QA thật đạt ở sáu bộ filter/pagination, kể cả email, inactive và trang rỗng. So sánh toàn bộ response bằng deep equality.
- Các API tạo/patch user trả đúng profile/email và BIGINT string. Không trả password. Duplicate email của identity chưa liên kết bị chặn trước Auth transport.
- Mô phỏng mất ACK sau COMMIT thật trên QA đã trả lại profile liên kết qua facade và không gọi compensation.
- Regression còn kiểm tra phân công/revoke/regrant điểm quét, upsert và khóa FOR SHARE bằng runtime role mới.
- Build backend, unit test và e2e dùng doubles được ghi số liệu cuối tại [Final Report](FINAL_CLOUD_READINESS_REPORT.md). Startup gate có test riêng và ca thử với database QA baseline thật chưa có facade.

Auth Admin trong regression dùng transport double ghi identity tổng hợp vào stub. Không gọi Supabase Auth thật. Luồng remove được theo dõi như invocation, không xóa account/data trong nhiệm vụ. Các nhánh compensation khác có test HTTP doubles. Đây không phải bằng chứng Auth Admin API hoặc JWT Supabase đã PASS.

## Tệp ứng dụng

- `backend/src/users/users.service.ts`.
- `backend/src/main.ts`, gọi compatibility check trước listen. `backend/src/main.spec.ts` kiểm tra thứ tự và đóng app khi thiếu facade.
- `backend/src/users/users-startup.spec.ts`.
- `backend/test/users.e2e-spec.ts`, cập nhật kỳ vọng đối tượng SQL mới, giữ assertion nghiệp vụ.
- `backend/test/users.postgres.e2e-spec.ts`, bổ sung facade cho fixture tối giản khi suite đó được bật trên database riêng. Chưa chạy suite destructive này trên baseline security QA.

Không sửa stock movements, inventory, idempotency hoặc role nghiệp vụ. Snapshot và build cũ ở `D:\SmartWarehouse-Security-QA-D155A-2026-11-25\master-20261125T074233Z`. Các JSON `auth-boundary-transaction`, `rollback-verification` và `regression-*` ghi kết quả. Build cũ đã được chạy lại thành công sau rollback đầy đủ. Production chưa nhận refactor/migration hay credential mới.
