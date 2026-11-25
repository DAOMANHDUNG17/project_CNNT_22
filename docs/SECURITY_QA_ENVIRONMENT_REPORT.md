# Smart Warehouse · Môi trường Security QA cô lập

**D1.5.5-A · 25/11/2026 · Kết quả tổng thể PARTIAL**

Đã chuẩn bị và kiểm chứng PostgreSQL SQL QA độc lập, gồm snapshot và restore thực tế. Phần chuẩn bị SQL QA đạt **PASS**. Chưa có Supabase QA đầy đủ để nghiệm thu Auth, Data API và Supavisor. Chưa chạy migration hardening. Nhánh vẫn là `deploy/cloud-readiness`, HEAD `992845e8d72600041ff63eb819f1a7d32316e133`.

## 1. Môi trường đã kiểm tra

| Thành phần | Kết quả thực tế |
| --- | --- |
| PostgreSQL Local | Dịch vụ `postgresql-x64-17` đang chạy. Binaries `initdb`, `pg_ctl`, `psql`, `pg_dump`, `pg_restore` 17.11 tại `C:\Program Files\PostgreSQL\17\bin` |
| PostgreSQL hiện hữu | Cổng 5432 có phản hồi PostgreSQL. Lệnh `psql -X -w` từ chối do chưa cấp password local. Không lấy credential từ pgAdmin và không đổi cấu hình dịch vụ này |
| Database KT3-B | [Báo cáo trước](KT3_BACKUP_RESTORE_REPORT.md) ghi `smart_warehouse_kt3_restore` tại `127.0.0.1:5432`. Chưa kiểm tra lại catalog vì thiếu credential. Không sử dụng hoặc ghi vào database đó |
| Archive KT3-B cũ | Đường dẫn đã ghi `D:\KT3_Backups\smart_warehouse_public_20261118_233744_047_ICT.backup` không tìm thấy khi kiểm tra bằng phiên có quyền đọc ngoài workspace. Cần người vận hành xác định vị trí hiện tại nếu muốn dùng lại archive cũ |
| Docker | Có `docker.exe`. `com.docker.service` đang Stopped. `docker version` exit 1, không kết nối được Docker Engine. Sandbox cũng không đọc được Docker config. Không khởi động hoặc cài đặt Docker |
| Supabase CLI | Không tìm thấy lệnh `supabase` trong PATH |
| Supabase Cloud QA riêng | Chưa có project QA được cấp và xác minh độc lập. Không xem project production là QA |
| OpenSSL | Bản 3.5.6 đi kèm Git đã có sẵn, dùng tạo chứng chỉ riêng cho QA |
| Cấu hình QA | Không thấy biến `PG*`, `QA_*`, `SUPABASE*`, `DATABASE_URL` trong process environment ban đầu. Các `.env` ứng dụng đang có không cung cấp biến kết nối QA riêng |

Đã đọc [audit D1.5.2](SUPABASE_SECURITY_READINESS.md), [thiết kế D1.5.4](SUPABASE_SECURITY_HARDENING_PLAN.md), sáu tệp trong `security-hardening`, [Deployment Guide](DEPLOYMENT_GUIDE.md), [KT3 QA Runbook](KT3_QA_RUNBOOK.md), [KT3 backup/restore](KT3_BACKUP_RESTORE_REPORT.md), tài liệu KT2 và các test tích hợp hiện có. Security Advisor 0 Errors, 1 Warning và 7 Info là kết quả người dùng cung cấp ở D1.5.3.

## 2. So sánh phương án và lựa chọn

| Tiêu chí | A. PostgreSQL Local | B. Supabase Local | C. Supabase Cloud QA riêng |
| --- | --- | --- | --- |
| PostgreSQL | Đã có 17.11, cùng version được quan sát trên nguồn | Version phụ thuộc stack được chọn, phải kiểm tra | Phải kiểm tra version của project QA |
| Grants, RLS, transaction, trigger | Kiểm thử trực tiếp bằng PostgreSQL thật | Kiểm thử được sau khi stack chạy | Kiểm thử được sau khi xác minh đích QA |
| `auth.users` | Tạo stub tổng hợp tương thích các cột SQL đang dùng | Có Auth schema và dịch vụ trong stack | Có Auth schema và dịch vụ của QA |
| Supabase Auth, JWT và Data API | Không có | Có sau khi cài và cấu hình stack | Có khi đã được cấp project QA riêng |
| `warehouse_app` | Có thể tạo/login trực tiếp ở bước B. Hiện chưa tạo | Có thể kiểm thử sau khi cấp role | Cần kiểm tra custom role qua Supavisor trên project QA |
| Rollback | Đã snapshot và restore thực tế trên cluster riêng | Cần diễn tập cùng stack/version | Cần diễn tập trong project QA |
| Chi phí/độ phức tạp hiện tại | Dùng binaries có sẵn, không phát sinh dịch vụ trả phí | Thiếu CLI và engine hoạt động trên máy này | Chưa có project QA đã xác minh. Chưa xác định chi phí |
| Lựa chọn | **Chọn cho SQL security QA** | Phương án bổ sung khi người dùng chuẩn bị stack | Phương án bổ sung nếu người dùng đã có project phù hợp |

Chọn A với **cluster mới**, tách cả data directory, role toàn cục và cổng khỏi PostgreSQL 5432. Điều này tránh trùng role hoặc thay đổi database KT3-B. PostgreSQL Local chỉ đại diện phần SQL đã đối chiếu. Supabase Local còn có Auth, Storage và các dịch vụ đi kèm, và runtime Docker trên Windows cần được chuẩn bị riêng. [Supabase Local Development](https://supabase.com/docs/guides/local-development), [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started)

## 3. Đích QA và bằng chứng cô lập

| Thuộc tính | Giá trị |
| --- | --- |
| Root ngoài project | `D:\SmartWarehouse-Security-QA-D155A-2026-11-25` |
| Database chính | `warehouse_security_qa` |
| Database restore | `warehouse_security_qa_restore` |
| Server | `127.0.0.1:55433`, PostgreSQL 17.11 |
| Data directory | `D:\SmartWarehouse-Security-QA-D155A-2026-11-25\data` |
| Xác thực | SCRAM-SHA-256, mật khẩu QA ngẫu nhiên mới, passfile ngoài Git |
| TLS | Server chỉ chấp nhận hostssl. Profile psql dùng `verify-full`, CA tự ký riêng, SAN loopback |
| Role quản trị QA | `qa_cluster_admin`, tách biệt khỏi owner mô phỏng `postgres` |
| Profile | `qa-services.conf`, hai service `security-qa-admin`, `security-qa-owner` |
| Bí mật QA | `qa.pgpass`, private key TLS ở root riêng. Không chứa credential production |

Cluster được tạo bằng `initdb` mới, có system identifier riêng và marker UUID trong server config. Guard đối chiếu danh tính từ PostgreSQL sau khi kết nối, bao gồm database, server address/port, major version, data directory, system identifier và marker. Kết nối psql ghim chứng chỉ QA. Thư mục ngoài project tắt kế thừa ACL và chỉ cho tài khoản Windows hiện tại cùng SYSTEM truy cập. [PostgreSQL initdb](https://www.postgresql.org/docs/17/app-initdb.html)

Năm phép thử từ chối đã PASS, gồm sai tên database, cổng, system identifier, marker và chạy fixture trên database khác. Các phép thử chỉ kết nối cluster QA và chứng minh câu lệnh tiếp theo không được chạy. Thử kế thừa cấu hình `PGHOST`/`DATABASE_URL` sai vẫn dùng đúng QA vì helper loại bỏ cấu hình kết nối kế thừa và không đọc `.env` ứng dụng.

Metadata nguồn chỉ được đọc qua TLS. Các SELECT dùng `BEGIN READ ONLY`, và pg_dump schema-only dùng `default_transaction_read_only=on`. So sánh trước/sau cho thấy toàn bộ metadata cấu trúc và snapshot quyền trong phạm vi audit không đổi. Không chạy SQL ghi, Auth Admin hoặc Data API ghi trên production. Không đo hash dữ liệu production và không suy diễn việc theo dõi thay đổi dữ liệu của người dùng khác.

## 4. Schema, role và fixture

Đã chụp `public` bằng pg_dump 17.11 `--schema-only`, không xuất dữ liệu hay schema Auth thật. Định nghĩa được rà soát trước khi dựng QA. Chỉ bỏ câu `CREATE SCHEMA public` do schema có sẵn trong database mới. Owner, CHECK/FK/index, generated column, RLS, function, trigger, ACL và default privileges nghiệp vụ được phục hồi. [PostgreSQL pg_dump](https://www.postgresql.org/docs/17/app-pgdump.html)

| Thành phần | Kết quả |
| --- | --- |
| Bảng public | 7/7, owner `postgres`, RLS bật, FORCE tắt |
| Constraint public | 32, trong đó 7 PK và 10 FK |
| Identity/sequence | `users_user_id_seq`, `product_units_product_unit_id_seq`, GENERATED ALWAYS |
| Generated column | `stock_transactions.quantity_base` |
| Function public | `create_inventory_for_product()`, `set_updated_at()`, body INVOKER và search_path được giữ |
| Trigger nghiệp vụ | 4/4 |
| `record_stock_movement` | Không có trên nguồn và không tự tạo thêm |
| Policy | 0, giữ baseline trước hardening |
| `warehouse_app` và `warehouse_private` | Chưa tồn tại, đúng prerequisite D1.5.4 |
| Role baseline | `postgres` không superuser nhưng có BYPASSRLS/CREATEDB/CREATEROLE/REPLICATION. Có `anon`, `authenticated`, `service_role`, `authenticator` và các role owner stub cần thiết |

Scoped ACL khớp snapshot nguồn, gồm các bảng/sequence/routine, schema public/auth, default ACL của postgres/supabase_admin và ACL trên Auth stub. `user_scan_point_access` vẫn có grant rộng cho ba role Data API để tái hiện baseline High. RLS mặc định từ chối cho `authenticated` đã được thử bằng SELECT và trả 0 hàng. Các thuộc tính của năm role runtime/Data API được snapshot khớp nguồn. Không tuyên bố toàn bộ membership managed hoặc database-level ACL của Supabase đã được mô phỏng.

So sánh cấu trúc phải chuẩn hóa hai khác biệt đã rà soát sau dump/parse. Body hai trigger đổi CRLF thành LF. Hai CHECK liệt kê `role` và `movement_type` đổi cách biểu diễn cast cả ARRAY thành cast từng literal. Helper chỉ chấp nhận đúng hai biểu diễn đã kiểm tra, vẫn so chính xác các trường và định nghĩa còn lại. Định nghĩa gốc và bản QA được giữ trong JSON để review.

| Dữ liệu tổng hợp | Số dòng |
| --- | --- |
| `auth.users` stub | 5 |
| `public.users` | 4 |
| `products` | 2 |
| `product_units` | 3 |
| `inventory` | 2 |
| `stock_transactions` | 1 |
| `scan_points` | 2 |
| `user_scan_point_access` | 1 |

Auth stub chỉ có `id uuid`, `email text`. Tất cả UUID được tạo riêng, email dùng miền `.example.test`. Có ADMIN, STAFF, VIEWER, STAFF inactive và một Auth identity chưa liên kết profile. Không có password, token, session hay dữ liệu cá nhân thật. Fixture có sản phẩm, đơn vị base/box, điểm quét active/inactive và phân công STAFF. Trigger tạo hai dòng inventory. Giao dịch fixture IN 2 hộp × 6 có `inventory_before=0`, `inventory_after=12`, khớp generated quantity và CHECK của database.

## 5. Khả năng kiểm thử bốn truy vấn Auth

| Chỗ đọc trong UsersService hiện tại | Kiểm chứng trên stub | Giới hạn |
| --- | --- | --- |
| Danh sách LEFT JOIN `auth.users` | PASS, bốn profile đều có email tổng hợp tương ứng | Kiểm tra dạng SELECT/join. Chưa gọi toàn bộ API hoặc kiểm thử mọi filter |
| Reconciliation theo `auth_user_id` | PASS, trả đúng email tổng hợp | Không gây mất ACK COMMIT hay chạy luồng bù trừ |
| Tải lại sau PATCH theo `user_id` | PASS, SELECT trả đúng email tổng hợp | Không thực hiện PATCH hoặc sửa UsersService |
| Kiểm tra email trùng bằng `lower(email)` | PASS, email uppercase của identity chưa liên kết vẫn được phát hiện. Email mới trả false | Chưa tạo tài khoản qua Supabase Auth |

Đây là bốn hình dạng SQL hiện tại dưới owner baseline. View `linked_auth_accounts`, function `auth_email_exists` và quyền của `warehouse_app` mục tiêu chưa được tạo hoặc kiểm thử. Bước B phải kiểm tra lại cả bốn nhánh sau khi thay đổi source hẹp được duyệt. Không thể coi SELECT trên stub là nghiệm thu Supabase Auth thật.

## 6. Giới hạn so với Supabase Cloud

- Không có GoTrue/Auth Admin, JWT/JWKS, session, email/password protection, Data API/PostgREST, GraphQL, Storage hoặc Security Advisor.
- Auth stub chỉ mô phỏng cột cần cho bốn SQL và FK. Không tái tạo toàn bộ schema, constraint, trigger hay migration managed của Auth.
- Kết nối trực tiếp PostgreSQL có TLS đã được thử. Chưa kiểm chứng Supavisor username, pooling, limits hoặc TLS trust chain cloud.
- Các role managed là role mô phỏng. Chỉ những thuộc tính/ACL được đối chiếu trong báo cáo mới có bằng chứng tương thích. Superuser quản trị cluster QA không có vai trò tương đương tài khoản runtime production.
- Local dùng Windows và locale C. Không kết luận collation, timezone, extension, cấu hình nền tảng và mọi hành vi quản trị giống Cloud.

Để nghiệm thu Auth/Data API cần người dùng chuẩn bị Supabase Local có CLI và Docker hoạt động, hoặc cấp một project Cloud QA đã có. Khi đó xác nhận project khác production và tạo tài khoản QA tổng hợp. Không yêu cầu nâng cấp gói trả phí trong nhiệm vụ này.

## 7. Snapshot và phục hồi QA

Tất cả bản sao nằm ở root QA ngoài project nêu trên.

| Bằng chứng | Nội dung |
| --- | --- |
| `baseline.backup` | Custom archive 31.245 byte, đủ schema và dữ liệu QA tổng hợp |
| `baseline.toc` | TOC kiểm tra bằng pg_restore |
| `roles-no-secrets.sql` | Role dump bằng `--no-role-passwords` |
| `qa-baseline.json` | Cấu trúc, ACL, hash dữ liệu từng bảng và trạng thái hai sequence |
| `snapshot-manifest.json` | SHA-256 của archive và các bằng chứng baseline |
| `manifest.json` | Danh tính cluster QA và hash schema nguồn |
| `source-structure-before/after.json`, `source-acl-before/after.json` | Metadata nguồn chỉ đọc trước/sau |
| `verification.json`, `isolation-verification.json`, `restore-verification.json` | Kết quả kiểm tra thực tế |

SHA-256 của `baseline.backup` là `05854425FCB614876EB8628A0F1EFA51C6B26FA73A3F9116E2C2834852B7DD83`.

Đã chạy pg_restore `--single-transaction --exit-on-error` vào `warehouse_security_qa_restore`. Exit 0. So sánh cấu trúc, owner/RLS/ACL, hash tám bảng và trạng thái hai sequence đều PASS. Database chính và bản restore vẫn được giữ. Restore không xóa hay ghi đè database KT3-B. Đây là diễn tập khôi phục snapshot baseline, chưa là diễn tập apply/rollback hardening.

Khi cần phục hồi sau QA bước B, dùng archive đã kiểm checksum để tạo một database QA mới có tên được duyệt. Khôi phục role tương ứng khi dùng cluster mới và cấp lại secret QA qua kênh riêng. Giữ database đang lỗi để điều tra, rồi so sánh catalog, hash và sequence với `qa-baseline.json`. Không sử dụng credential `warehouse_app` làm tài khoản restore quản trị. Chi tiết lệnh vận hành ở [security-qa/README.md](security-qa/README.md).

## 8. Khả năng kiểm thử KT1–KT3

| Phần | Khả năng tại môi trường này | Đã làm trong A |
| --- | --- | --- |
| KT1 | Có schema thật, identity, trigger, CHECK/FK, row lock và transaction để thử nhập/xuất bằng role mới ở B | Seed tổng hợp và kiểm tra metadata. Chưa chạy API ghi/stock regression |
| KT2 | Có PK UUID, transaction và primitive advisory lock của PostgreSQL để thử retry/cạnh tranh | Chuẩn bị fixture. Chưa chạy concurrency/replay |
| KT3-A | Có profile ba vai trò nghiệp vụ để dựng test backend cô lập với verifier riêng được duyệt | Chưa thử JWT thật hoặc tuyên bố ADMIN/STAFF/VIEWER đã PASS trong QA này |
| KT3-B | Backup/restore bằng quản trị QA riêng | PASS cho snapshot tổng hợp, hash/ACL/trigger/identity/sequence sau restore |
| Quyền Least Privilege | Có baseline RLS/grants đủ để thử 19 policy, 92 grant cấp cột và rollback ở B | Chưa tạo role/policy hoặc chạy hardening |

Các suite PostgreSQL hiện có dùng `QA_DATABASE_URL`, `QA_HISTORY_DATABASE_URL`, `QA_USERS_DATABASE_URL`, `QA_ACCESS_DATABASE_URL`, yêu cầu cổng 55432 với database riêng `qa_stock`, `qa_history`, `qa_users`, `qa_access`. Một số suite có TRUNCATE/DROP và tự tạo schema đơn giản hóa. Không trỏ chúng vào baseline này. Các suite dùng `QA_USERS_SUPABASE_*`, `QA_ACCESS_SUPABASE_TEST` và các khóa QA cần project Supabase riêng. Suite `kt3-viewer` dùng doubles, chỉ chứng minh lớp HTTP/guard trong phạm vi của suite.

Không chạy lại toàn bộ unit/e2e trong A vì nhiệm vụ là chuẩn bị môi trường, chưa thay đổi ứng dụng hoặc migration. Mốc 131 unit test của nhiệm vụ trước không được tính thành kết quả test security QA mới.

## 9. Kết quả xác minh và vấn đề phát hiện

| Lệnh/thao tác | Exit/kết quả cuối |
| --- | --- |
| `capture-source.cjs before` | 0, metadata READ ONLY và schema-only |
| `provision-local.cjs --create-isolated-cluster` | 0, cluster và fixture đã tạo |
| `qa.cjs verify` | 0, schema/ACL baseline và Auth SELECT đạt |
| `verify-isolation.cjs` | 0, năm ca sai đích bị từ chối và cấu hình kế thừa bị bỏ qua |
| DatabaseService hiện có, TLS require | PASS trên kết nối QA owner, không sửa source hoặc TLS settings ứng dụng |
| `GET /api/health` trong module probe QA | HTTP 200, `database=connected`, đóng HTTP server sau kiểm tra |
| `qa.cjs snapshot` | 0 |
| `qa.cjs restore-check` | 0, khôi phục và đối chiếu đạt |
| `capture-source.cjs after` | 0, metadata nguồn trước/sau giống nhau |

**Lỗi phát hiện ở thiết kế D1.5.4**. `00_snapshot.sql` và `assert_acl.sql` nối text với catalog type `"char"` ở `defaclobjtype` mà chưa cast. Chạy snapshot gốc trong READ ONLY gặp lỗi `operator is not unique` và psql exit 3. Bản derivative chỉ đọc ép `defaclobjtype::text` được lưu ở root QA dưới tên `snapshot-readonly.sql` và `assert-baseline-readonly.sql`. Hai bản đó chạy thành công. Chưa sửa các script D1.5.4, chưa chạy apply/verify-hardened/rollback. Phải sửa và review lỗi này trước B, vì apply/rollback include assertion gốc.

Lần so sánh cấu trúc đầu tiên dừng vì khác biểu diễn ARRAY cast và xuống dòng function sau restore. Đã review và giới hạn chuẩn hóa như mục 4. Lần restore-check đầu dừng ở kiểm tra TOC do full dump không có mục CREATE SCHEMA public. Khi đó chỉ có database restore mới trống, chưa restore dữ liệu. Helper đã xử lý TOC có 0 hoặc 1 mục SCHEMA public, xác minh target trống trước restore và chạy lại thành công. Không có thao tác xóa dữ liệu để khắc phục.

## 10. Tệp thay đổi và bảo toàn workspace

Nhiệm vụ này thêm báo cáo hiện tại và thư mục [security-qa](security-qa/README.md) gồm các helper, fixture và hướng dẫn vận hành. Không sửa UsersService, frontend, backend source, business tests hoặc các tệp hardening D1.5.4. `.env` thật chỉ được đọc trong bộ nhớ để chụp metadata nguồn. Metadata, archive, passfile và key đều ở thư mục bảo vệ ngoài project.

Git diff tracked trước/sau vẫn gồm đúng bảy tệp của D1.3/D1.4, 331 insertions và 73 deletions. Các báo cáo và tệp untracked đã có vẫn được giữ. Không commit, push, deploy hoặc đổi nhánh. Dịch vụ PostgreSQL 5432 và cấu hình backend/frontend đang dùng không bị thay đổi. Các mtime `.env` thật vẫn thuộc những ngày trước nhiệm vụ này.

Kiểm tra cuối xác nhận dữ liệu QA vẫn khớp snapshot, cluster QA chạy PID 35544 tại loopback 55433 và dịch vụ cũ vẫn nghe 5432 với PID 7512. Thư mục backup Git D1.1 `D:\SmartWarehouse-Git-D1.1-2026-11-25-e6ca34b7` và bundle D1.2 trong đó vẫn tồn tại. Sáu helper CJS đều qua `node --check`. `git diff --check` không phát hiện whitespace error, còn các cảnh báo LF/CRLF có sẵn trên bốn tệp frontend vẫn xuất hiện.

## 11. Điều kiện trước D1.5.5-B

1. Duyệt phạm vi B trên SQL QA tại cổng 55433 và ghi rõ phần Supabase thực chưa thể nghiệm thu. Chọn cách bổ sung Supabase Local hoặc Cloud QA cho Auth/Data API/pooler.
2. Sửa và review ép kiểu `defaclobjtype::text` trong snapshot/assertion D1.5.4, sau đó kiểm tra lại derivative và baseline. Không dùng script chưa sửa để apply.
3. Xác minh guard, TLS, manifest và checksum snapshot trước phiên SQL thay đổi. Guard phải chạy trong cùng phiên với migration. Dùng role owner chỉ trong QA đã xác minh.
4. Giữ `warehouse_security_qa_restore` làm bản baseline. Khi được duyệt B mới apply, chụp snapshot sau apply, kiểm tra role runtime thực, thử trigger/identity/locks và diễn tập rollback về quyền ban đầu.
5. Thống nhất thay đổi hẹp cho bốn chỗ đọc Auth trong UsersService ở nhiệm vụ riêng được duyệt. Source hiện tại chưa tương thích với ranh giới Auth mục tiêu nếu chuyển credential ngay.
6. Tách bộ test destructive khỏi baseline, có fixture và guard tương ứng. Không tái sử dụng database KT3-B hoặc credential runtime production. Xác định vị trí archive KT3-B cũ nếu quy trình tiếp theo cần bản đó.

**Kết luận PARTIAL cho D1.5.5-A**. Môi trường SQL QA cô lập đã sẵn sàng và có bằng chứng PASS về kết nối, schema/ACL baseline, truy vấn Auth tổng hợp, health, snapshot và restore. Phần nghiệm thu đầy đủ Supabase cần môi trường dịch vụ tương ứng. Dừng tại bước A, chưa áp dụng gia cố bảo mật.
