# Smart Warehouse · Kế hoạch gia cố Supabase

**D1.5.4 · 25/11/2026 · DESIGN ONLY · Chờ duyệt và QA**

Nhánh `deploy/cloud-readiness` tại `992845e`, tag `v1.0.0-pre-deploy`. Thiết kế dùng role runtime `warehouse_app`, giữ NestJS làm điểm kiểm soát quyền nghiệp vụ và tách đường đọc email Auth ra khỏi bảng được Supabase quản lý. Kiểm toán lại catalog PostgreSQL 17.11 qua giao dịch `READ ONLY`. Các script chỉ là bản nháp và chưa được thực thi.

## 1. Security Advisor do người dùng cung cấp

| Mức của Advisor | Kết quả | Xử lý trong thiết kế |
| --- | --- | --- |
| Error | 0 | Kết quả người dùng kiểm tra ở D1.5.3 |
| Warning | 1, **Leaked Password Protection Disabled** | Ghi nhận rủi ro mật khẩu đã lộ. Kiểm tra lại khả năng hỗ trợ của project và quy trình cấp tài khoản khi duyệt. Source đã yêu cầu mật khẩu tối thiểu 12 ký tự cho luồng tạo tài khoản nội bộ. Yêu cầu mật khẩu riêng cho từng dịch vụ và xem xét các biện pháp Auth sẵn có là phần của quyết định triển khai. Không tạo đề xuất nâng gói trong D1.5.4. [Supabase Password Security](https://supabase.com/docs/guides/auth/password-security) |
| Info | 7, **RLS Enabled No Policy** | Tương ứng 7 bảng nghiệp vụ. Giữ Data API theo hướng mặc định từ chối. Chỉ thêm policy cho role backend cần thao tác, theo đúng lệnh SQL trong source. [Supabase Advisors](https://supabase.com/docs/guides/observability/advisors) |

Các kết quả Advisor này do người dùng cung cấp. Ba điểm High của D1.5.2 được đánh giá riêng dựa trên quyền thực tế. [Báo cáo D1.5.2](SUPABASE_SECURITY_READINESS.md)

## 2. Kiến trúc hiện tại và đích

- **Frontend** dùng Supabase Auth để đăng nhập, đọc session và đăng xuất. Rà soát source không thấy truy vấn nghiệp vụ `supabase.from()`, `supabase.rpc()` hoặc gọi Data API. Các client nghiệp vụ gửi Bearer JWT tới NestJS. [AuthProvider](../frontend/src/auth/AuthProvider.tsx) · [Backend API client](../frontend/src/lib/backend-api.ts)
- **Backend hiện tại** đọc và ghi PostgreSQL bằng `postgres`. `AuthGuard` kiểm tra JWT bằng JWKS, lấy tài khoản active từ `public.users`. `RolesGuard` áp dụng ADMIN, STAFF và VIEWER. Đây là vai trò nghiệp vụ. `anon`, `authenticated`, `service_role`, `postgres` và `warehouse_app` là role PostgreSQL. Auth Admin qua HTTPS tiếp tục dùng secret backend cho tạo tài khoản và thao tác bù trừ. [Auth Guard](../backend/src/auth/auth.guard.ts) · [Roles Guard](../backend/src/auth/roles.guard.ts) · [Supabase Admin Service](../backend/src/users/supabase-admin.service.ts)
- **Đích** là một login server-only, `warehouse_app`, không sở hữu đối tượng, không thành viên role khác, không `BYPASSRLS`, `CREATEDB`, `CREATEROLE`, `REPLICATION`, superuser hay quyền `CREATE` trên database và schema nghiệp vụ. Không cấp membership cho `authenticator` hoặc các role Data API. Runtime giữ `CONNECT`, chỉ có `USAGE` trên schema cần thiết và quyền tại mục 3. Giữ `postgres` cho vận hành DDL/rollback hoặc dùng tài khoản quản trị riêng được duyệt. [Supabase Postgres Roles](https://supabase.com/docs/guides/database/postgres/roles) · [PostgreSQL RLS](https://www.postgresql.org/docs/17/ddl-rowsecurity.html)
- **Đọc Auth** cần xử lý trước cutover. `auth.users` bật RLS. Role mới chỉ có grant cột vẫn không thấy hàng khi thiếu policy. Thiết kế giữ nguyên schema và policy Auth. View `warehouse_private.linked_auth_accounts` chỉ trả `id, email` của tài khoản có liên kết `public.users`. Hàm `warehouse_private.auth_email_exists(text)` chỉ trả boolean để giữ kiểm tra email trùng kể cả tài khoản Auth chưa liên kết. Hai đối tượng do `postgres` sở hữu. View dùng `security_barrier` và quyền của owner ở bảng gốc. Hàm SQL tĩnh dùng `SECURITY DEFINER`, tên bảng có schema rõ ràng, `search_path=pg_catalog, pg_temp` và EXECUTE riêng cho runtime. Schema riêng không được đưa vào Exposed Schemas hoặc extra search path của Data API. [PostgreSQL CREATE VIEW](https://www.postgresql.org/docs/17/sql-createview.html) · [Supabase Database Functions](https://supabase.com/docs/guides/database/functions)
- **Điều kiện về source ở bước triển khai sau**. Ba nhánh SQL join `auth.users` trong `UsersService` phải chuyển sang view riêng. Nhánh kiểm tra email trùng gọi hàm boolean với cùng tham số. Giữ nguyên LEFT JOIN, điều kiện lọc, kiểu kết quả, kiểm tra trùng email chưa liên kết và luồng bù trừ Auth. D1.5.4 không sửa source. Build hiện tại phải tiếp tục dùng credential hiện tại cho tới khi build ứng viên có thay đổi hẹp này được duyệt và test. [Users Service](../backend/src/users/users.service.ts)

## 3. Ma trận quyền trước và sau dự kiến

Catalog xác nhận cả 7 bảng hiện có owner `postgres`, RLS bật, FORCE tắt, 0 policy. Role `warehouse_app` và schema `warehouse_private` hiện vắng mặt. Sáu bảng ngoài `user_scan_point_access` và hai sequence nghiệp vụ có ACL quan sát được chỉ cho owner. Table `user_scan_point_access` cấp đủ 8 quyền cho từng role `anon`, `authenticated`, `service_role`, với grantor `postgres` và không có grant option. Trigger `set_updated_at()` cấp EXECUTE cho ba role này và PUBLIC. Script snapshot phân biệt quyền trực tiếp, grantor và grant option.

| Đối tượng | Trước | Đích `warehouse_app` | Đích `anon` / `authenticated` / `PUBLIC` / `service_role` |
| --- | --- | --- | --- |
| `public.products` | Owner đầy đủ | SELECT các cột hiện được đọc, INSERT mã/tên/đơn vị, UPDATE tên/đơn vị/trạng thái | Không có quyền bảng hoặc cột |
| `public.product_units` | Owner đầy đủ | SELECT các cột hiện được đọc, INSERT trường đơn vị, UPDATE tên đơn vị, mã quét và hệ số | Không có quyền bảng hoặc cột |
| `public.inventory` | Owner đầy đủ | SELECT mã, lượng và timestamp. INSERT `product_id` qua trigger sản phẩm. UPDATE `quantity_base` | Không có quyền bảng hoặc cột |
| `public.stock_transactions` | Owner đầy đủ | SELECT trường lịch sử và kết quả trả về. INSERT 11 cột chỉ định trong source, DB sinh `quantity_base` | Không có quyền bảng hoặc cột |
| `public.users` | Owner đầy đủ | SELECT profile. INSERT trường hồ sơ, UPDATE `username`, `display_name`, `role`, `is_active`, `updated_at` | Không có quyền bảng hoặc cột |
| `public.scan_points` | Owner đầy đủ | SELECT trường điểm quét. UPDATE privilege chỉ trên `is_active` phục vụ khóa hàng, policy từ chối giá trị ghi | Không có quyền bảng hoặc cột |
| `public.user_scan_point_access` | Owner và ba role Data API có 8 quyền. PUBLIC không có quyền | SELECT và INSERT 5 trường được dùng, UPDATE `is_active`, `assigned_by`, `assigned_at` cho cập nhật/upsert | Thu hồi quyền trực tiếp trên bảng. PUBLIC tiếp tục không có quyền |
| `auth.users` | Supabase-managed, backend hiện có quyền rộng | Không có quyền trực tiếp. Đọc qua hai đối tượng riêng | Giữ quyền hiện tại |
| Hai sequence identity của `users` và `product_units` | Owner có USAGE, SELECT, UPDATE | Không cấp quyền trực tiếp | Giữ hiện trạng không có quyền |
| Hai trigger function hiện tại | `create_inventory_for_product()` cho owner. `set_updated_at()` cho owner, PUBLIC và ba role Data API | Không cần quyền tạo trigger hoặc gọi trực tiếp routine. Kiểm thử trigger chạy khi INSERT/UPDATE | Bỏ EXECUTE ngoài owner trên `set_updated_at()`. Giữ ACL hẹp của hàm tạo tồn |
| View và hàm Auth riêng | Chưa tồn tại | SELECT view giới hạn, EXECUTE hàm boolean | Không có USAGE schema, SELECT view hoặc EXECUTE hàm |

Dùng grant cấp cột cho từng lệnh thực tế. Không cấp DELETE, TRUNCATE, REFERENCES, TRIGGER hoặc MAINTAIN. Hai cột ID là `GENERATED ALWAYS AS IDENTITY`, có dependency `i`. Source không gọi sequence trực tiếp. PostgreSQL thực thi identity qua sequence nội bộ, và QA phải chứng minh INSERT/RETURNING hoạt động với ACL sequence vẫn đóng. `postgres` giữ nguyên ownership và quyền vận hành. Quyền database kế thừa qua PUBLIC như TEMPORARY nằm ngoài thay đổi toàn cục của kế hoạch. [PostgreSQL Privileges](https://www.postgresql.org/docs/17/ddl-priv.html) · [PostgreSQL Identity Columns](https://www.postgresql.org/docs/17/ddl-identity-columns.html) · [PostgreSQL 17 Identity Execution](https://raw.githubusercontent.com/postgres/postgres/REL_17_STABLE/src/backend/executor/execExprInterp.c)

## 4. RLS, grants, trigger và default privileges

- Tạo policy SELECT, INSERT, UPDATE theo từng bảng cho **riêng `warehouse_app`**. `USING (true)` và `WITH CHECK (true)` chỉ dùng ở các thao tác cần thiết của connection pool server, vì pool phục vụ nhiều người dùng đã qua NestJS. Không thêm policy `TO PUBLIC`, `anon`, `authenticated` hoặc `service_role`. Không tạo policy DELETE. Giữ nguyên RLS và FORCE RLS hiện tại. [PostgreSQL CREATE POLICY](https://www.postgresql.org/docs/17/sql-createpolicy.html)
- `FOR UPDATE` và `FOR SHARE` đòi UPDATE privilege và dùng policy UPDATE. Trên `scan_points`, cấp đúng một cột và đặt `USING (true) WITH CHECK (false)` để khóa hàng, trong khi UPDATE ghi dữ liệu phải bị từ chối. QA phải chạy cả hai nhánh trên fixture có hàng. `RETURNING`, `ON CONFLICT DO UPDATE` và phép đọc điều kiện trong upsert cần SELECT cùng INSERT/UPDATE trên đúng cột và policy tương ứng. [PostgreSQL Privileges](https://www.postgresql.org/docs/17/ddl-priv.html) · [PostgreSQL INSERT](https://www.postgresql.org/docs/17/sql-insert.html)
- `record_stock_movement` không có trong catalog và source runtime không gọi hàm đó, vì vậy không cấp EXECUTE hoặc tạo lại. Stock movement vẫn dùng transaction của NestJS, advisory lock theo UUID, khóa theo thứ tự hiện tại, ghi tồn và lịch sử cùng transaction, cùng PK `stock_transactions(transaction_id)`. Quyền gọi primitive `pg_catalog` đã có qua mặc định PostgreSQL. [Stock Movements Service](../backend/src/stock-movements/stock-movements.service.ts)
- Trigger `create_inventory_for_product` là INVOKER và cần INSERT `inventory.product_id` cùng policy INSERT khi chạy dưới runtime. `set_updated_at` vẫn là INVOKER. Catalog ghi nhận đúng bốn trigger tham chiếu hai hàm, đều trong `public`, và không có trigger ngoài trigger hệ thống trên `auth.users`. Owner giữ EXECUTE và quyền DDL để tạo hoặc phục hồi trigger. Dự kiến runtime không cần EXECUTE trực tiếp trên hàm trigger đã gắn. QA phải kiểm tra trigger, timestamp và restore tạo được trigger. [PostgreSQL CREATE TRIGGER](https://www.postgresql.org/docs/17/sql-createtrigger.html)
- Catalog chứng minh `postgres` đang sở hữu đối tượng nghiệp vụ và có default ACL theo schema `public`. Catalog không ghi lịch sử ai thực thi DDL đầu tiên. Repo không có pipeline migration được xác nhận. Kế hoạch chỉ định **`postgres` cho DDL do dự án quản lý ở giai đoạn này**. Mỗi migration sau phải xác nhận `current_user` đúng role đã duyệt và đặt ACL trong cùng transaction tạo đối tượng. Nếu đổi creator, kiểm tra lại default privileges của chính role đó, vì defaults không kế thừa từ membership. [PostgreSQL Default Privileges](https://www.postgresql.org/docs/17/sql-alterdefaultprivileges.html)
- Thu hồi default grant rộng của **`postgres` trong `public`** cho table, sequence, routine. Không sửa default ACL của `supabase_admin`, `supabase_auth_admin` hay schema managed. PUBLIC EXECUTE toàn cục cho function mới vẫn còn, vì thu hồi theo schema không loại quyền global. Thiết kế yêu cầu mỗi routine nghiệp vụ do `postgres` tạo phải bỏ PUBLIC EXECUTE và cấp quyền cần thiết **trong cùng transaction trước COMMIT**. QA và quy trình review phải kiểm tra trường hợp này. Nếu cần thay đổi cách Supabase tự expose đối tượng, xác minh công cụ được hỗ trợ và phạm vi ảnh hưởng từ Dashboard trước khi quyết định. [Supabase Managed Defaults](https://supabase.com/kb/troubleshooting/cant-change-the-default-privileges-of-supabase_admin-in-the-public-schema-448af9) · [Supabase Securing the API](https://supabase.com/docs/guides/api/securing-your-api)

## 5. Tác động từng nhóm API

| API | Quyền SQL và tác động cần xác minh sau cutover |
| --- | --- |
| `GET /health`, `/health/database`, Swagger | CONNECT và `SELECT 1`. Swagger dùng metadata ứng dụng. Health 200 chưa đủ chứng minh các grant nghiệp vụ |
| `GET /auth/me`, `/auth/admin-check` | SELECT profile `public.users` qua guard. JWT và active state giữ nguyên. Chỉ ADMIN vào được admin-check |
| `GET /dashboard`, `GET /inventory`, `GET /transactions` | SELECT theo cột trên bảng tham chiếu. Giữ tổng hợp, filter, tên sản phẩm và JOIN người dùng/điểm quét |
| `GET /products`, `GET /product-units` | SELECT bảng sản phẩm và đơn vị đóng gói. Giữ UI đọc cho ba vai trò |
| `POST /products` | ADMIN. INSERT/RETURNING sản phẩm cùng INSERT tồn qua trigger trong cùng statement |
| `PATCH /products/:id` | ADMIN. Khóa sản phẩm và tồn, đọc trạng thái, UPDATE và RETURNING. Giữ timestamp, kiểm tra ngừng hoạt động |
| `POST /product-units` | ADMIN. SELECT kiểm tra trùng, INSERT/RETURNING với identity. Cần ACL seq vẫn đóng trong test |
| `PATCH /product-units/:id` | ADMIN. Khóa sản phẩm, tồn và đơn vị. SELECT lịch sử để chặn đổi hệ số sai. Có thể cập nhật `products.base_unit` và cột đơn vị |
| `GET /scan-points`, `GET /scan-points/my` | SELECT điểm quét, hồ sơ và quyền phân công. Kiểm tra STAFF không có hoặc có sai số điểm |
| `POST /stock-movements` | ADMIN/STAFF. Khóa hồ sơ, phân công và điểm quét. Khóa hàng tồn, cập nhật tồn, INSERT lịch sử với UUID. Kiểm tra cả nhập và xuất |
| `POST /stock-movements/replay` | STAFF. Giữ advisory lock, kiểm tra quyền và đọc bản ghi cũ. Kiểm tra UUID chưa tồn tại không tạo giao dịch |
| `GET /users` | ADMIN. SELECT hồ sơ và join email qua view riêng sau khi sửa đường dẫn, giữ filter và phân trang |
| `POST /users` | ADMIN. Lock và kiểm tra username/email, gọi Auth Admin, INSERT hồ sơ identity. Test trùng email kể cả chưa liên kết, và compensation khi lỗi |
| `PATCH /users/:id` | ADMIN. Lock hồ sơ, đếm ADMIN active, kiểm tra số điểm STAFF. UPDATE cột được phép và tải lại email qua view |
| `GET /users/:id/scan-points`, `PUT /users/:id/scan-points` | ADMIN. SELECT phân công. PUT dùng khóa điểm quét và upsert, bỏ phân công bằng UPDATE `is_active`, giữ lịch sử |

Các đường dẫn nằm dưới prefix `/api`. Các guard và quyền ở bảng là yêu cầu giữ nguyên cho build ứng viên.

## 6. Script dự kiến, thứ tự áp dụng và rollback

| Tệp | Mục đích |
| --- | --- |
| [00_snapshot.sql](security-hardening/00_snapshot.sql) | Snapshot JSON chỉ đọc về owner, role, membership, ACL, policy, grantor và grant option. Lưu trước và sau, ngoài Git |
| [10_apply_design.sql](security-hardening/10_apply_design.sql) | Transaction tạo role ở NOLOGIN, tạo đối tượng Auth riêng, cài policy/grant và thu hẹp ACL đã kiểm toán |
| [20_verify_design.sql](security-hardening/20_verify_design.sql) | So sánh grant cấp cột, policy, RLS, quyền role, sequence và ranh giới Auth. Được gọi trước COMMIT |
| [90_rollback_design.sql](security-hardening/90_rollback_design.sql) | Khôi phục ACL baseline theo grantor ban đầu, bỏ policy và đối tượng riêng vừa tạo, thu quyền và bỏ login role |
| [assert_acl.sql](security-hardening/assert_acl.sql) · [assert_reviewed_target.sql](security-hardening/assert_reviewed_target.sql) | Từ chối khi ACL đổi so với giai đoạn dự kiến hoặc chưa khai báo database đã duyệt trong psql |

Đã đối chiếu tĩnh 92 quyền cấp cột với catalog và ma trận, kiểm tra 19 policy có lệnh rollback tương ứng, và xác minh các tệp include cùng liên kết cục bộ. Đây là kiểm tra cấu trúc. Chạy apply, kiểm tra role và diễn tập rollback trên database QA vẫn chờ duyệt.

1. **Sau khi được duyệt**, tạo môi trường QA cô lập có PostgreSQL 17, sơ đồ ACL đã kiểm tra và Supabase Auth riêng phù hợp để test. Kiểm tra đúng project host ngoài SQL. Biến psql `d154_approved_database` xác nhận tên database. Tên database có thể trùng ở nhiều project, nên biến này chỉ là một kiểm tra bổ sung. Lưu snapshot quyền và bản sao phục hồi QA theo KT3 ở vị trí được bảo vệ.
2. Chạy apply bằng psql với `ON_ERROR_STOP`, kết nối DDL được duyệt và tên database đã kiểm tra. Script có `lock_timeout`, transaction và assertion trước/sau. Nếu có sai khác, dừng và xem lại snapshot. Chỉ khi đã có build ứng viên chuyển bốn chỗ đọc Auth sang schema riêng và mô tả ở mục 2 đã được duyệt mới chuẩn bị cutover. Các scripts không ghi credential.
3. Sau khi xác minh metadata, cấp mật khẩu qua kênh quản lý secret. Có thể dùng lệnh tương tác `\password warehouse_app` trong psql ở giai đoạn được duyệt. Sau đó mới chuyển role sang LOGIN. Kiểm tra login qua Supavisor session mode bằng custom username dạng `warehouse_app.<project-ref>`. Chỉ cập nhật tham chiếu `DATABASE_URL` của build ứng viên trong secret manager của môi trường đang kiểm thử. Giữ cấu hình TLS hiện có và kiểm tra `current_user = warehouse_app` trên connection mới. [Supabase Database Connections](https://supabase.com/docs/guides/database/connecting-to-postgres)
4. Chạy đầy đủ QA mục 7. Chụp snapshot sau apply và sau activation. Bảo đảm profile public không liệt kê schema riêng. Với mỗi vòng rollout, theo dõi health, 401/403 đúng kỳ vọng và lỗi quyền PostgreSQL `42501`.
5. **Rollback** bằng cách quay lại build trước cùng tham chiếu secret trước, rồi drain connection pool ứng viên. Chạy rollback bằng đúng role DDL và target đã duyệt. Script dừng nếu còn session `warehouse_app` hoặc ACL không ở trạng thái sau apply. Grantor, quyền cụ thể và grant option được khôi phục theo baseline đã xác minh. Dọn đối tượng riêng bằng RESTRICT để phát hiện dependency phát sinh. Chụp lại snapshot chuẩn hóa và so sánh với file trước apply. Chạy health và luồng read-only trên build đã phục hồi. Rollback đổi quyền và cấu hình release. Phục hồi dữ liệu là quy trình KT3 riêng. [PostgreSQL REVOKE](https://www.postgresql.org/docs/17/sql-revoke.html)

Ví dụ nối các script sau khi được duyệt, với tên service profile cục bộ và tên database do người vận hành xác nhận. Lưu snapshot ngoài kho mã.

```powershell
psql -X -qAt -d 'service=warehouse-approved-qa' -f docs/security-hardening/00_snapshot.sql
psql -X -d 'service=warehouse-approved-qa' -v 'd154_approved_database=REVIEWED_DATABASE_NAME' -f docs/security-hardening/10_apply_design.sql
psql -X -d 'service=warehouse-approved-qa' -c 'BEGIN READ ONLY' -f docs/security-hardening/20_verify_design.sql -c 'ROLLBACK'
```

## 7. Kế hoạch QA và regression

| Bước | Dữ liệu và kiểm tra | Tiêu chí |
| --- | --- | --- |
| Baseline và rollback thử | Tạo fixture QA, chạy snapshot và so ACL. Apply rồi rollback một lần trước cutover thật | Snapshot chuẩn hóa trở về đúng baseline, owner/RLS/Auth source schema giữ nguyên. Kiểm tra lại quyền, health và rollback release |
| Kết nối và health | Dùng login mới trên session pooler, kiểm tra role của connection, startup và health 200 | Runtime xác minh là `warehouse_app`. Không có quyền admin, role membership thừa hoặc quyền trực tiếp `auth.users` |
| Auth và API | Phiên ADMIN/STAFF/VIEWER, JWT thiếu và hết hạn, mở danh sách, admin PATCH username, tạo account QA, đường trùng email có/không liên kết và bù trừ | Route, filter và status như baseline. Dữ liệu Auth không rò qua view hoặc Data API. Khi quyền bị từ chối app trả lỗi phù hợp |
| KT1 | Tạo sản phẩm sinh đúng một hàng tồn, sửa sản phẩm/đơn vị, nhập/xuất fixture, từ chối xuất quá tồn hoặc điểm quét inactive | Tồn và snapshot giao dịch nhất quán. UPDATE trigger giữ timestamp. `FOR SHARE` khóa được `scan_points` và UPDATE trực tiếp gặp RLS rejection |
| KT2 | Retry cùng UUID, nhiều request cùng UUID, payload khác, upper/lower case và replay-only UUID chưa tồn tại. Kiểm tra cạnh tranh phân công điểm quét | Mỗi UUID chỉ ghi một lần, tồn đổi một lần. Replays hợp lệ đúng status, mismatch bị từ chối |
| KT3-A | VIEWER đọc đúng dữ liệu, thử các API ghi bị cấm trên QA. STAFF bị từ chối quản trị. ADMIN quản lý điểm quét, kiểm tra giữ ít nhất một ADMIN | VIEWER đọc được, thao tác ghi bị từ chối trước DB. Permission admin và scan-point assignment giữ nguyên |
| KT3-B | Backup/restore từ tài khoản quản trị hoặc tài khoản backup được duyệt, trong QA riêng. Dùng fixture và đọc lại số đếm, FK, trigger, identity, RLS/ACL sau restore | Role app không có quyền backup quản trị. Restore tái tạo schema, ACL/policy và trigger. Checksum/đối chiếu dữ liệu đạt |
| Quyền ngoài thiết kế | So catalog trước/sau. Kiểm tra `anon`, `authenticated`, `PUBLIC`, `service_role`, role app và quyền mặc định tạo fixture. Test Data API với cả public và phiên QA thật | Không truy cập bảng/RPC ngoài thiết kế. Runtime không được ghi cột bị cấm, gọi sequence trực tiếp, TRUNCATE, DELETE, tạo trigger hoặc xem toàn bộ `auth.users`. Routine mới đã được loại PUBLIC EXECUTE trước khi commit |

Dùng database QA riêng hoặc môi trường Supabase cục bộ với fixture tổng hợp, tương thích version và quyền của project. Tách secret của production khỏi fixture. Các test có ghi, reset hoặc restore chỉ được phép trên QA đã chọn. Chạy lại 131 unit test và các kiểm thử tích hợp dùng target QA đã xác minh tại giai đoạn triển khai sau. D1.5.4 chỉ chuẩn bị kế hoạch.

## 8. Rủi ro còn lại

- Role runtime vẫn phải đọc dữ liệu của nhiều người dùng để phục vụ API. JWT và RolesGuard tiếp tục là ranh giới quyền nghiệp vụ. Bảo vệ credential runtime và giữ query có tham số. View chỉ trả email liên kết, còn hàm boolean có thể kiểm tra tồn tại của email qua role runtime. Giới hạn quyền đến cùng phạm vi backend hiện có và duy trì sự tách biệt khỏi Data API.
- `SECURITY DEFINER` riêng có owner đặc quyền. Mọi sửa đổi nội dung, search_path hoặc ACL cần review lại. Kiểm tra định nghĩa và khoanh schema private trước mọi đợt phát hành.
- PUBLIC defaults và ACL do Supabase quản lý còn tồn tại ngoài các đối tượng đã duyệt. Dùng review migration và kiểm tra cấu hình hỗ trợ ở Dashboard. Role runtime vẫn có quyền mặc định qua PUBLIC như TEMPORARY và quyền thực thi primitive PostgreSQL.
- Supavisor custom login, khả năng chạy DDL/rollback trên project được chọn, trigger invoker, identity và lock-only policy cần thử trên QA tương đồng trước production. Thiết kế chưa chứng minh migration chạy thành công.
- Leaked Password Protection và các thông báo RLS ở Advisor cần được đánh giá sau QA. Việc tạo policy theo runtime chỉ phục vụ nghiệp vụ, còn đánh giá password protection được xử lý độc lập.

## 9. Điều kiện trước khi áp dụng

1. Duyệt phạm vi role `warehouse_app`, 19 policy, ranh giới Auth riêng và thay đổi hẹp trong `UsersService`. Xác minh role thực thi DDL và target từ Supabase Dashboard.
2. Xác nhận QA có version, ACL, RLS và trigger tương đương hoặc giải thích sai khác. Chụp snapshot baseline và ghi tham chiếu release/secret để rollback. Dừng nếu assertion phát hiện drift.
3. Hoàn thành QA, thử rollback thành công, xác minh lại Security Advisor và các quyền Data API. Duyệt thay đổi cho production ở một bước riêng.
4. D1.5.4 dừng ở metadata chỉ đọc, script dự kiến và tài liệu thiết kế. Chưa có migration nào được thực thi, kể cả QA. Supabase thật, Auth, dữ liệu, source và `.env` giữ nguyên.
