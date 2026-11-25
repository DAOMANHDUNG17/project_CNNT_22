# Smart Warehouse · Supabase Security Readiness

**D1.5.2 · 25/11/2026 · FAIL cho điều kiện public**

Kiểm toán xác nhận các quyền vượt nhu cầu ở role kết nối backend, bảng `user_scan_point_access` và quyền mặc định của đối tượng mới. Catalog và Data API đã được kiểm tra trực tiếp. Security Advisor trên Dashboard còn chờ xác minh. Kết quả này đánh giá khả năng public, không khẳng định đã xảy ra truy cập trái phép.

## 1. Phạm vi và phương pháp

- Nhánh `deploy/cloud-readiness`, `HEAD`, `main` và tag `v1.0.0-pre-deploy` tại `992845e`. Kết quả tích hợp Local của ADMIN, STAFF và VIEWER ở D1.5.1 do người dùng xác nhận. D1.5.2 kiểm tra quyền Data API riêng với luồng đăng nhập qua backend.
- Dùng kết nối Supabase PostgreSQL v17 của backend. Tất cả truy vấn SQL chạy trong giao dịch có `transaction_read_only=on`. Kiểm tra `pg_class`, `pg_roles`, `pg_policy`, `pg_proc`, `pg_trigger`, `pg_depend`, `pg_default_acl` và các hàm `has_*_privilege`, `aclexplode`, `row_security_active`. Quyền `PUBLIC` được đọc từ ACL có grantee OID 0. Quyền hiệu lực của các role khác bao gồm quyền kế thừa và quyền qua `PUBLIC`. [PostgreSQL Privilege Inquiry Functions](https://www.postgresql.org/docs/17/functions-info.html)
- Chỉ đọc metadata của 7 bảng nghiệp vụ và metadata quyền `auth.users` vì backend tham chiếu bảng này. Đọc định nghĩa routine để phân tích, không chạy routine nghiệp vụ. HTTP chỉ kiểm tra schema, JWKS và phản hồi Data API với `limit=0`. Báo cáo ghi nhận metadata, mã HTTP và hướng xử lý.

## 2. Role và schema

| Role PostgreSQL | LOGIN | BYPASSRLS | Vai trò trong kiến trúc và bằng chứng |
| --- | --- | --- | --- |
| `anon` | Không | Không | Role Data API khi chưa có JWT người dùng |
| `authenticated` | Không | Không | Role Data API dùng chung cho các phiên xác thực. NestJS quyết định quyền ADMIN, STAFF, VIEWER từ `public.users` |
| `service_role` | Không | Có | Role server có khả năng bypass RLS. Quyền trên từng đối tượng vẫn được kiểm tra riêng |
| `postgres` | Có | Có | Cả `current_user` và `session_user` của kết nối backend. Chủ database và 7 bảng nghiệp vụ, có `CREATEROLE`, `CREATEDB`, `REPLICATION` và kế thừa `pg_read_all_data`, `pg_signal_backend`, `pg_monitor` cùng các role quản trị khác. Catalog báo `rolsuper=false` |
| `authenticator` | Có | Không | Có thể chuyển sang `anon`, `authenticated` và `service_role` theo role membership |
| `PUBLIC` | — | — | Pseudo-role áp dụng cho mọi role |

Các role `anon`, `authenticated` và `service_role` có `CONNECT, TEMPORARY` hiệu lực trên database qua `PUBLIC`. Backend còn có `CREATE` trên database. Quyền `CONNECT` và thuộc tính `LOGIN` được kiểm tra riêng. [PostgreSQL Privilege Inquiry Functions](https://www.postgresql.org/docs/17/functions-info.html)

| Schema | Owner | PUBLIC | anon / authenticated / service_role | postgres |
| --- | --- | --- | --- | --- |
| `public` | `pg_database_owner` | USAGE | USAGE | USAGE, CREATE |
| `auth` | `supabase_admin` | — | USAGE | USAGE |
| `extensions` | `postgres` | — | USAGE | USAGE, CREATE |
| `graphql`, `graphql_public`, `storage` | `supabase_admin` | — | USAGE | USAGE |

Backend truy vấn các bảng nghiệp vụ trong `public` và đọc `auth.users` để đối chiếu tài khoản. `extensions` nằm trong path của kết nối. Catalog còn có `pgbouncer`, `realtime` và `vault`. Chúng nằm ngoài phạm vi kiểm tra đối tượng nghiệp vụ. PostgREST xác nhận `public` là schema được expose, xem mục 6.

## 3. RLS, policy và quyền bảng

Ký hiệu **Đầy đủ** trong bảng là 8 quyền hiệu lực `SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN`. Dấu **—** là không có quyền trong nhóm kiểm tra. Mọi dòng bên dưới đều đã đối chiếu cả ACL cấp bảng và ACL cấp cột.

| Bảng | Owner | RLS | FORCE | Policy | PUBLIC | anon | authenticated | service_role | postgres |
| --- | --- | --- | --- | ---: | --- | --- | --- | --- | --- |
| `public.users` | postgres | Bật | Tắt | 0 | — | — | — | — | Đầy đủ |
| `public.products` | postgres | Bật | Tắt | 0 | — | — | — | — | Đầy đủ |
| `public.product_units` | postgres | Bật | Tắt | 0 | — | — | — | — | Đầy đủ |
| `public.inventory` | postgres | Bật | Tắt | 0 | — | — | — | — | Đầy đủ |
| `public.stock_transactions` | postgres | Bật | Tắt | 0 | — | — | — | — | Đầy đủ |
| `public.scan_points` | postgres | Bật | Tắt | 0 | — | — | — | — | Đầy đủ |
| `public.user_scan_point_access` | postgres | Bật | Tắt | 0 | — | Đầy đủ | Đầy đủ | Đầy đủ | Đầy đủ |
| `auth.users` · bổ sung | supabase_auth_admin | Bật | Tắt | 0 | — | — | — | — | Đầy đủ |

- `pg_policy` không có bản ghi cho 7 bảng nghiệp vụ. Tên policy, role, thao tác, biểu thức `USING` và `WITH CHECK` đều không áp dụng. Các role Data API chịu RLS và không có policy cấp quyền theo hàng. Điều này phù hợp với kiến trúc mà NestJS là điểm truy cập dữ liệu nghiệp vụ.
- `user_scan_point_access` có grant trực tiếp cấp bởi `postgres` cho `anon`, `authenticated` và `service_role`. Với `anon` và `authenticated`, RLS mặc định từ chối thao tác theo hàng. `TRUNCATE` và `REFERENCES` nằm ngoài phạm vi RLS. Phát hiện grant SQL này không chứng minh có đường gọi `TRUNCATE` từ Data API, và không thực hiện thao tác đó để kiểm thử. `service_role` có cả grant và khả năng bypass RLS trên bảng này. [PostgreSQL Row Security](https://www.postgresql.org/docs/17/ddl-rowsecurity.html)
- `row_security_active` trả `false` cho kết nối backend trên 7 bảng và `auth.users`. Backend hiện đọc và ghi qua `postgres`, nên authorization của các route phụ thuộc vào guard và logic nghiệp vụ. Bật FORCE RLS riêng lẻ không giới hạn role đang có `BYPASSRLS`. [PostgreSQL Row Security](https://www.postgresql.org/docs/17/ddl-rowsecurity.html)
- Quyền đọc `auth.users` của `postgres` có grant option trong ACL hiện tại. Source chỉ cần đọc dữ liệu phục vụ liên kết tài khoản và đối chiếu email từ bảng Auth. Việc quản trị tài khoản Auth gọi API server bằng service role. [Users Service](../backend/src/users/users.service.ts) · [Supabase Admin Service](../backend/src/users/supabase-admin.service.ts)

## 4. Sequence và quyền mặc định

Hai sequence nghiệp vụ thuộc sở hữu `postgres`.

| Sequence | Cột sở hữu | postgres | PUBLIC / anon / authenticated / service_role |
| --- | --- | --- | --- |
| `public.product_units_product_unit_id_seq` | `public.product_units.product_unit_id` | USAGE, SELECT, UPDATE | — |
| `public.users_user_id_seq` | `public.users.user_id` | USAGE, SELECT, UPDATE | — |

| Creator và scope | Bảng mới | Sequence mới | Function mới |
| --- | --- | --- | --- |
| `postgres` trong `public` | Cấp 8 quyền cho `anon`, `authenticated`, `service_role` | Cấp USAGE, SELECT, UPDATE cho ba role | Cấp EXECUTE cho ba role |
| `supabase_admin` trong `public` và `graphql_public` | Cùng nhóm grant cho ba role | Cùng nhóm grant cho ba role | Cùng nhóm grant cho ba role |
| `supabase_admin` trong `extensions` | Grant cho `postgres` với grant option | Grant cho `postgres` với grant option | Grant cho `postgres` với grant option |
| `supabase_auth_admin` trong `auth` | Grant cho `postgres` và `dashboard_user` | Grant cho hai role này | Grant cho hai role này |

Không thấy bản ghi mặc định global thay thế `PUBLIC EXECUTE` trong các loại đối tượng đã kiểm tra. `acldefault('f', ...)` xác nhận PostgreSQL cấp EXECUTE cho `PUBLIC` theo mặc định. Các bản ghi theo schema bổ sung quyền vào mặc định global. Đây là hai lớp riêng cần đánh giá khi tạo function mới. Các ACL mặc định chỉ tác động đối tượng tạo sau thay đổi. [PostgreSQL pg_default_acl](https://www.postgresql.org/docs/17/catalog-pg-default-acl.html) · [Supabase Securing the API](https://supabase.com/docs/guides/api/securing-your-api)

## 5. Function và trigger

| Routine | Owner | Kiểu bảo mật | search_path | EXECUTE hiệu lực | Kết quả rà soát định nghĩa |
| --- | --- | --- | --- | --- | --- | --- |
| `public.create_inventory_for_product()` | postgres | INVOKER | `pg_catalog, public, pg_temp` | postgres | Trigger function tạo hàng `public.inventory` cho sản phẩm mới. Bảng đích có schema rõ ràng |
| `public.set_updated_at()` | postgres | INVOKER | `pg_catalog, public` | PUBLIC, anon, authenticated, service_role, postgres | Trigger function gán `NEW.updated_at` từ `NOW()`. Thân hàm không có truy vấn bảng hoặc SQL động |
| `graphql_public.graphql(text, text, jsonb, jsonb)` | supabase_admin | INVOKER | Không pin ở function | PUBLIC, anon, authenticated, service_role, postgres | Stub trả thông báo JSON theo phiên bản server. Catalog không có extension `pg_graphql`. Schema này không nằm trong danh sách PostgREST kiểm chứng. Endpoint GraphQL riêng chưa được gọi |

**`record_stock_movement`** không có trong các routine catalog tại lần kiểm tra và không được source runtime gọi. Backend hiện xử lý stock movement bằng giao dịch NestJS qua PostgreSQL, dùng advisory lock theo UUID, khóa hàng tồn kho, cập nhật tồn và ghi lịch sử trong cùng transaction. Catalog xác nhận `stock_transactions_pkey` là `PRIMARY KEY (transaction_id)`. Backend có EXECUTE trên các primitive đã kiểm tra gồm `pg_advisory_xact_lock(bigint)`, `hashtextextended(text,bigint)`, `now()` và `nextval(regclass)`. Kiểm toán chỉ đọc metadata các primitive này. [Stock Movements Service](../backend/src/stock-movements/stock-movements.service.ts)

| Bảng | Trigger ngoài trigger hệ thống | Sự kiện | Routine |
| --- | --- | --- | --- |
| `public.products` | `trg_product_inventory` | AFTER INSERT, mỗi hàng | `create_inventory_for_product` |
| `public.products` | `trg_products_updated_at` | BEFORE UPDATE, mỗi hàng | `set_updated_at` |
| `public.inventory` | `trg_inventory_updated_at` | BEFORE UPDATE, mỗi hàng | `set_updated_at` |
| `public.users` | `trg_users_updated_at` | BEFORE UPDATE, mỗi hàng | `set_updated_at` |

Cả bốn trigger hoạt động ở chế độ origin. Catalog có 38 trigger nội bộ trên 7 bảng. Không tìm thấy SECURITY DEFINER trong các routine nghiệp vụ đã kiểm tra. Quyền EXECUTE rộng của `set_updated_at` cần dọn theo quyền tối thiểu. Routine có kiểu trả về `trigger` và được gắn qua trigger, nên audit không xem quyền này là bằng chứng của một RPC nghiệp vụ công khai. [Supabase Database Functions](https://supabase.com/docs/guides/database/functions)

## 6. Auth và Data API

- Frontend và backend trỏ tới cùng Supabase origin. Frontend dùng publishable key cho Supabase Auth. API dữ liệu nghiệp vụ đi qua NestJS. Backend giữ Service Role Key trong service quản trị. Quét `frontend/dist` không phát hiện secret backend đã cấu hình, connection string hoặc JWT nguyên dạng. [Frontend Supabase Client](../frontend/src/lib/supabase.ts) · [Supabase API Keys](https://supabase.com/docs/guides/getting-started/api-keys)
- JWT verifier kiểm tra chữ ký qua JWKS, issuer `/auth/v1`, audience `authenticated`, thuật toán `ES256` hoặc `RS256`, claim bắt buộc `exp`, `sub` và UUID subject. JWKS thật trả HTTP 200 với một khóa `ES256`, tương thích source. Guard đối chiếu hồ sơ active rồi áp dụng vai trò nghiệp vụ. [JWT Verifier](../backend/src/auth/jwt-verifier.service.ts) · [Auth Guard](../backend/src/auth/auth.guard.ts)
- PostgREST chọn profile không hợp lệ trên request `limit=0` trả HTTP 406 mã `PGRST106` và xác nhận danh sách exposed schema chỉ gồm `public`. Request `products` với profile `public` và public key trả 401 mã `42501`. Request `user_scan_point_access` cùng profile trả 200 với mảng rỗng vì giới hạn 0. Kết quả sau xác minh đường gọi được chấp nhận, không xác minh khả năng đọc hàng. OpenAPI ở root qua public key trả 401 nên không dùng để suy luận phạm vi endpoint.
- Đối với phiên `authenticated`, kết luận dựa trên quyền SQL hiệu lực, `BYPASSRLS=false` và không có policy. Sáu bảng không cấp quyền bảng hoặc cột cho role đó. `user_scan_point_access` cấp quyền đối tượng và chặn thao tác theo hàng qua RLS. D1.5.2 không lấy JWT trình duyệt và chưa kiểm tra HTTP Data API bằng phiên thật. [Supabase Securing the API](https://supabase.com/docs/guides/api/securing-your-api)

## 7. Security Advisor

**Chưa xác minh.** Không có kết nối Supabase Dashboard hoặc credential Management API được cấp sẵn cho phiên audit. Supabase plugin đã được đề xuất và chưa được kết nối. Các nhóm Critical, High, Medium, Low và Informational của Advisor đều chưa có số liệu. Bảng ở mục 8 do kiểm toán này đánh giá dựa trên metadata, không đại diện kết quả Advisor.

Người quản lý dự án mở **Supabase Dashboard → Advisors → Security Advisor** cho đúng project. Ghi lại tên, mức có sẵn và đối tượng liên quan của từng cảnh báo. Đối chiếu mức cảnh báo với khả năng truy cập thật và mức độ ảnh hưởng của dự án. Chia sẻ tên và mức cảnh báo để bổ sung đánh giá, giữ credential trong Dashboard. [Supabase Advisors](https://supabase.com/docs/guides/observability/advisors) · [Security Advisor Management API](https://supabase.com/docs/reference/api/v1-get-security-advisors)

## 8. Đánh giá rủi ro

| ID | Thành phần | Phát hiện | Mức độ | Bằng chứng | Ảnh hưởng | Đề xuất xử lý |
| --- | --- | --- | --- | --- | --- | --- |
| D152-01 | Role backend | Xác nhận. Backend dùng role owner `postgres` có BYPASSRLS và quyền quản trị rộng | High | `current_user`, `pg_roles`, membership, ACL và `row_security_active=false` | Credential hoặc lỗi tại backend có phạm vi ảnh hưởng tới tồn kho, lịch sử, tài khoản và kiểm soát dữ liệu | Trước public, thiết kế role runtime riêng không là owner và không BYPASSRLS. Tách role migration/backup. Định nghĩa grants và policy chỉ cho runtime, nghiệm thu KT1–KT3 trên môi trường cô lập |
| D152-02 | `user_scan_point_access` | Xác nhận. Ba role Data API có đủ 8 quyền SQL | High | ACL trực tiếp, RLS bật và 0 policy, exposed schema `public`, probe limit 0 trả 200 | RLS chặn theo hàng với hai role công khai hiện tại. Grant `TRUNCATE` và `REFERENCES` nằm ngoài RLS. `service_role` có bypass. Policy mở rộng hoặc một đường SQL khác có thể làm tăng phạm vi truy cập | Trước public, xác định quyền trực tiếp nào còn được sử dụng. Loại quyền thừa sau khi duyệt. Giữ truy cập backend cần cho phân công điểm quét và kiểm tra STAFF |
| D152-03 | Quyền mặc định | Xác nhận. Đối tượng mới trong `public` nhận grant rộng và function có mặc định EXECUTE qua PUBLIC | High | `pg_default_acl` cho `postgres` và `supabase_admin`, `acldefault('f')`, schema exposed | Migration mới có thể mở bảng thiếu RLS hoặc routine cho Data API. Hai lớp default ACL cần được kiểm soát | Trước public, xác minh cấu hình tự expose và chuẩn quyền mặc định của các creator. Quản lý ACL trong migration đã duyệt, kiểm tra cả grant trực tiếp lẫn PUBLIC |
| D152-04 | `set_updated_at` | Xác nhận. EXECUTE rộng trên trigger function | Low | `prorettype=trigger`, INVOKER, ACL PUBLIC và ba role | Tăng quyền kỹ thuật thừa. Định nghĩa hiện tại chỉ cập nhật timestamp trên bản ghi trigger | Dọn quyền khi duyệt hardening, giữ quyền cần để tạo và phục hồi trigger, kiểm thử timestamp trong KT1/KT3 |
| D152-05 | Auth, RLS và tách lớp API | Hợp lệ theo kiến trúc. Bảy bảng bật RLS và 0 policy, frontend dùng khóa public, Auth qua NestJS | Informational | Catalog, PostgREST profile, source, JWKS và quét dist | Quyền ADMIN/STAFF/VIEWER nằm ở NestJS. RLS mặc định từ chối theo hàng đối với các role Data API thông thường | Giữ phân quyền ở backend. Thêm kiểm tra chỉ đọc với phiên hợp lệ khi đã có môi trường nghiệm thu được cấp |
| D152-06 | Cấu hình Auth quản trị | Tiềm ẩn. Cài đặt Dashboard chưa xác minh | Medium | Chưa có quyền đọc Dashboard để xem signup, anonymous sign-in, Site URL và redirect allowlist | Chính sách đăng ký có thể khác mô hình cấp tài khoản từ backend | Trước public, đối chiếu các mục Auth Settings và Security Advisor trong Dashboard |
| D152-07 | GraphQL | Tiềm ẩn. Wrapper nền tảng còn EXECUTE rộng, hiện là stub và không có `pg_graphql` | Low | Catalog extension, định nghĩa routine và profile PostgREST | Nếu GraphQL được bật sau này, bề mặt truy cập và quyền cần đánh giá lại | Kiểm tra tùy chọn GraphQL khi bật tính năng. Giữ cấu hình managed trong phạm vi đã duyệt |

Không xác nhận phát hiện mức Critical trong phạm vi đã kiểm tra. Security Advisor và Auth Settings chưa được xác minh.

## 9. Điều kiện trước khi triển khai public

1. Duyệt và kiểm thử quyền tối thiểu cho role runtime. **KT1** cần giữ trigger tạo tồn khi thêm sản phẩm, các quyền khóa hàng và ghi tồn/giao dịch. **KT2** cần giữ advisory lock, ràng buộc UUID và replay/idempotency. **KT3** cần giữ kiểm tra quyền, cập nhật phân công điểm quét, đọc phần cần thiết từ `auth.users` và tách quyền backup/restore.
2. Duyệt xử lý grant trên `user_scan_point_access` và quyền mặc định tạo đối tượng. Dùng migration đã duyệt cho creator do dự án quản lý. Với `supabase_admin`, kiểm tra tùy chọn tự expose và cơ chế được Supabase hỗ trợ. Kiểm tra lại các role Data API, backend và migration trên môi trường cô lập. Khi thu hẹp quyền, đối chiếu read/write của backend với quyền schema, hai sequence, các trigger và policy dành riêng cho runtime. Giữ các vai trò Data API ngoài policy ghi nghiệp vụ nếu kiến trúc vẫn đi qua NestJS.
3. Trong Dashboard, xác nhận Exposed Schemas, tùy chọn tự expose đối tượng mới, signup/anonymous sign-in và Site URL/redirect allowlist. Bổ sung danh sách Security Advisor thật và xử lý các cảnh báo liên quan trước khi public.
4. Xác minh quyền đọc Data API bằng tài khoản demo đã cấp trong môi trường kiểm thử phù hợp. Ghi nhận kết quả chỉ đọc và dùng regression KT1–KT3 ở database cô lập sau khi áp dụng bản sửa đã duyệt. Việc dọn EXECUTE thừa của trigger đơn giản và các cải tiến theo dõi định kỳ có thể lên lịch sau khi các điều kiện public đã đạt.

## 10. Kết luận

**FAIL cho điều kiện public ở D1.5.2.** Các phát hiện High về role backend, quyền bảng cấp điểm quét và quyền mặc định đã được xác nhận. Kết quả Security Advisor và cấu hình Auth Dashboard còn thiếu. D1.5.2 chỉ thêm báo cáo này. Kiểm toán giữ nguyên schema, quyền, RLS, dữ liệu, Auth, các tệp môi trường và source. Không commit, push hoặc triển khai. Các đề xuất chờ người dùng duyệt ở nhiệm vụ tiếp theo.
