# Vận hành, bảo mật và phục hồi Smart Warehouse

**Nhóm 7 · Đề tài 22 · F4 · 29/11/2026**

Hệ thống tách giao diện React trên Vercel, API NestJS trên Render, định danh Supabase Auth và dữ liệu nghiệp vụ trên PostgreSQL Supabase. Hai điểm quét trong Packet Tracer là mô hình kiểm thử mạng độc lập. Tài liệu này đối chiếu mã nguồn, OpenAPI runtime, DDL, hồ sơ Cloud và các biên bản thực nghiệm để làm căn cứ cho báo cáo nhóm và báo cáo cá nhân. [Kiến trúc SD01–SD08 và nghiệm thu F1](DIAGRAMS_INDEX.md) · [Rà soát kỹ thuật](PROJECT_TECHNICAL_REVIEW.md)

| Phạm vi | Căn cứ và trạng thái |
| --- | --- |
| Cloud demo | Hồ sơ chỉ đọc ngày 28/11/2026 ghi Vercel tải trang, deep link và Swagger với `200`. Render trả `200` với `database=connected`, `401` khi gọi API hồ sơ thiếu JWT, và preflight `204` với origin Vercel được phép. OpenAPI Render khớp 23 method/path của snapshot runtime. Mốc này xác nhận đường đi và kết nối tại thời điểm đo. [Hồ sơ smoke](CLOUD_SMOKE_2026-11-28.json) · [OpenAPI runtime](OPENAPI_RUNTIME.json) |
| Local QA | E1/E2 và E4 dùng trình duyệt và NestJS với PostgreSQL cục bộ cho phần nghiệp vụ, cùng Auth mock. KT3-B phục hồi một bản sao nghiệp vụ vào PostgreSQL QA độc lập. [Log E1/E2](NETWORK_RETRY_QA_2026-11-28.json) · [Biên bản E4](../SECURITY_DEFENSE_VERIFICATION_REPORT.md) · [KT3-B](../KT3_BACKUP_RESTORE_REPORT.md) |
| Packet Tracer | F1 có 13 ảnh minh chứng. Ping đạt 6/6 kỳ vọng sau retest, HTTP đạt 2/2. LAN mô phỏng có Web Server HTTP nội bộ và nằm ngoài đường kết nối Cloud. [Đối chiếu F1](DIAGRAMS_INDEX.md#đối-chiếu-nghiệm-thu-f1) |
| Phương án vận hành | Lịch backup, lưu giữ, mục tiêu RPO/RTO, phân công giám sát và phương án dự phòng trong tài liệu này là đề xuất. Số liệu mở rộng hai lên bốn điểm quét là ước lượng thiết kế. [Dự toán F3](RESOURCE_SIZING_AND_SCALABILITY.md) |

## Mô hình bảo mật nhiều lớp

| Lớp | Cơ chế và ranh giới áp dụng |
| --- | --- |
| Trình duyệt và đường truyền Cloud | Trình duyệt tải ứng dụng tĩnh từ Vercel, đăng nhập với Supabase Auth và gọi trực tiếp Render qua HTTPS. NestJS yêu cầu TLS cho kết nối PostgreSQL. Cấu hình build chỉ nhận origin HTTPS công khai cho API và Auth, cùng khóa Supabase dùng công khai. [Cấu hình Frontend](../../frontend/config/production.ts) · [HTTP client](../../frontend/src/lib/backend-api.ts) · [Kết nối PostgreSQL](../../backend/src/database/database.service.ts) |
| Định danh | Supabase Auth kiểm thông tin đăng nhập và cấp phiên. NestJS xác minh access JWT và tra hồ sơ nghiệp vụ tại mỗi yêu cầu được bảo vệ. [Frontend Auth](../../frontend/src/auth/AuthProvider.tsx) · [AuthGuard](../../backend/src/auth/auth.guard.ts) |
| Quyền truy cập Backend | RolesGuard kiểm vai trò của route. ValidationPipe chuẩn hóa dữ liệu, từ chối trường ngoài DTO. Backend lấy người thực hiện từ hồ sơ đã xác thực và dùng tham số cho dữ liệu đầu vào truy vấn. Service ghi kho kiểm thêm tài khoản và quyền điểm quét trong transaction. [RolesGuard](../../backend/src/auth/roles.guard.ts) · [Bootstrap](../../backend/src/main.ts) · [Service ghi kho](../../backend/src/stock-movements/stock-movements.service.ts) |
| Cơ sở dữ liệu | Bảy bảng nghiệp vụ có RLS trong DDL đã trích. PK, FK, CHECK, transaction và khóa đồng thời bảo vệ tính toàn vẹn. Phạm vi quyền kết nối PostgreSQL còn mở theo audit production. [DDL](WAREHOUSE_SCHEMA.sql) · [Nghiệm thu bảo mật Supabase](../SUPABASE_SECURITY_ACCEPTANCE_REPORT.md) |
| Mạng mô phỏng F1 | Cisco 2960-24TT dùng Fa0/1, Fa0/2, Fa0/3 cho VLAN 10 `SCAN_01`, 20 `SCAN_02`, 30 `SERVER`. Switch Gi0/1 nối router Cisco 2911 Gi0/0 qua trunk 802.1Q. `ISOLATE_SCAN01` inbound trên Gi0/0.10 và `ISOLATE_SCAN02` inbound trên Gi0/0.20 cách ly hai VLAN quét. Hai trạm vẫn tới được SERVER-WEB. ACL định tuyến mô phỏng áp theo subnet, còn quyền ứng dụng Cloud kiểm theo tài khoản và điểm quét. [SD03 và F1](DIAGRAMS_INDEX.md#đối-chiếu-nghiệm-thu-f1) |

CORS ở cấu hình production cho phép một origin HTTPS của Frontend. Trình duyệt dựa vào `Access-Control-Allow-Origin` để quyết định mã JavaScript có đọc được phản hồi hay không. HTTP client ngoài trình duyệt vẫn gửi được yêu cầu, nên Backend luôn thực thi JWT, vai trò và quyền nghiệp vụ. Health và tài liệu Swagger là endpoint công khai theo source. Header `noindex` của Vercel phục vụ chỉ dẫn máy tìm kiếm. Mức bảo vệ truy cập Vercel trong Dashboard cần minh chứng riêng. [Bootstrap](../../backend/src/main.ts) · [Health](../../backend/src/health/health.controller.ts) · [Swagger](../../backend/src/api-docs.ts) · [Vercel](../../vercel.json) · [Kiểm chứng E4](../SECURITY_DEFENSE_VERIFICATION_REPORT.md)

## Quyền nghiệp vụ

### Xác thực Supabase Auth và JWT

1. Người dùng đăng nhập bằng email qua Supabase Auth. React lấy access token từ phiên SDK và gửi dạng Bearer đến NestJS, bắt đầu với `GET /api/auth/me`. [AuthProvider](../../frontend/src/auth/AuthProvider.tsx) · [HTTP client](../../frontend/src/lib/backend-api.ts)
2. NestJS dùng JWKS qua HTTPS để xác minh chữ ký ES256 hoặc RS256, issuer của project, audience `authenticated`, hạn `exp` và `sub` dạng UUID. AuthGuard lấy `sub` để tra `public.users.auth_user_id` và đọc vai trò hiện tại của hồ sơ đang hoạt động. [JWT verifier](../../backend/src/auth/jwt-verifier.service.ts) · [AuthGuard](../../backend/src/auth/auth.guard.ts)
3. Thiếu hoặc sai JWT trả `401`. Hồ sơ thiếu, ngừng hoạt động hoặc thiếu quyền trả `403`. Khi không truy vấn được dữ liệu xác thực, AuthGuard trả `503`. Route được bảo vệ lấy danh tính từ Backend. [AuthGuard](../../backend/src/auth/auth.guard.ts) · [RolesGuard](../../backend/src/auth/roles.guard.ts)

### Ma trận phân quyền API

Các quyền dưới đây áp dụng với JWT hợp lệ và hồ sơ đang hoạt động. Dấu “—” biểu thị vai trò không được route cấp quyền. `{id}` là mã hồ sơ nghiệp vụ. [OpenAPI runtime](OPENAPI_RUNTIME.json) · [Đối chiếu các route hiện hành](PROJECT_TECHNICAL_REVIEW.md)

| Thao tác | ADMIN | STAFF | VIEWER |
| --- | --- | --- | --- |
| `GET /api/auth/me`, `GET /api/account` | Hồ sơ của mình | Hồ sơ của mình | Hồ sơ của mình |
| Đọc dashboard, sản phẩm, đơn vị quy đổi, tồn kho và lịch sử giao dịch | Có | Có | Có |
| `GET /api/scan-points` | Có | Có | Có |
| `GET /api/scan-points/my` | Điểm đang hoạt động được cấp | Điểm đang hoạt động được cấp | Danh sách rỗng |
| Thêm hoặc sửa sản phẩm, đơn vị quy đổi | Có | — | — |
| `POST /api/stock-movements` cho IN và OUT | Cần điểm đang hoạt động thuộc phân công | Cần đúng một phân công active và điểm tương ứng đang hoạt động | — |
| `POST /api/stock-movements/replay` | — | Chỉ đọc lại giao dịch gốc của mình nếu còn quyền và payload khớp | — |
| Quản lý tài khoản, vai trò, trạng thái và cấp/thu hồi điểm quét | Có | — | — |
| `GET /api/auth/admin-check` | Có | — | — |
| `PATCH /api/account/password` | Mật khẩu của mình | Mật khẩu của mình | Mật khẩu của mình |
| `PATCH /api/users/{id}/password` | Đặt lại cho tài khoản khác | — | — |

### Kiểm quyền điểm quét và quản lý tài khoản

- `scan_point_id` là định danh nghiệp vụ. Grant trong `user_scan_point_access` độc lập với IP, MAC và VLAN. Khi ghi hoặc gửi lại, Backend kiểm tài khoản, grant hiện tại và `scan_points.is_active`. STAFF có thể chưa được phân công, nhưng chỉ ghi được khi có đúng một phân công active. ADMIN được cấp nhiều điểm và phải chỉ định điểm khi có nhiều lựa chọn. Giới hạn theo điểm áp dụng cho quyền ghi. Quyền đọc tồn và lịch sử theo ma trận API. [Phân công](../../backend/src/users/users.service.ts) · [Điểm của phiên](../../backend/src/scan-points/scan-points.service.ts) · [Kiểm quyền khi ghi](../../backend/src/stock-movements/stock-movements.service.ts)
- Khi cấp hoặc thu hồi điểm quét, thao tác quản trị và ghi kho khóa cùng hồ sơ tài khoản theo cách tương thích để xác định thứ tự xử lý. Lần ghi hoặc replay sau khi thu hồi sẽ xét quyền mới ngay cả khi STAFF dùng cùng phiên. Thay đổi quyền này có phạm vi nghiệp vụ, còn access JWT tiếp tục theo vòng đời của phiên. [Service quản trị](../../backend/src/users/users.service.ts) · [E4-TC01](../SECURITY_DEFENSE_VERIFICATION_REPORT.md)
- Quy trình vận hành đề xuất dùng tài khoản riêng cho từng người. ADMIN tạo định danh Auth và hồ sơ nghiệp vụ, cấp vai trò và điểm theo nhiệm vụ, rà lại sau đổi ca hoặc bàn giao, thu hồi phân công hoặc ngừng kích hoạt hồ sơ khi nghỉ. Source kiểm chặn vô hiệu hóa hoặc hạ vai trò ADMIN active cuối cùng. Nhóm ghi lại người thực hiện, thời điểm và lý do thay đổi quyền. [Users API](../../backend/src/users/users.controller.ts) · [Users service](../../backend/src/users/users.service.ts)

### Quản lý mật khẩu và phiên

| Luồng | Cơ chế đã có |
| --- | --- |
| Tự đổi mật khẩu | Backend xác minh lại mật khẩu hiện tại qua Supabase Auth và đối chiếu danh tính Auth với hồ sơ. Sau khi cập nhật, Backend yêu cầu Supabase thu hồi refresh session toàn cục và trả trạng thái xác nhận. UI kết thúc phiên cục bộ, yêu cầu đăng nhập lại. [Account service](../../backend/src/account/password-management.service.ts) · [Auth API phía server](../../backend/src/users/supabase-admin.service.ts) · [AuthProvider](../../frontend/src/auth/AuthProvider.tsx) |
| ADMIN đặt lại mật khẩu | Backend kiểm lại ADMIN active, ánh xạ ID nghiệp vụ sang định danh Auth rồi yêu cầu Auth Admin cập nhật. Phản hồi hiện có `refresh_sessions_revoked=false`. Access JWT đã phát hành có thể còn hiệu lực đến `exp` nếu hồ sơ vẫn đáp ứng kiểm tra Backend. [Account controller](../../backend/src/account/account.controller.ts) · [Account service](../../backend/src/account/password-management.service.ts) |
| Giới hạn và nhật ký | Hai luồng dùng chung giới hạn 5 lượt/15 phút mỗi actor đã xác thực và chặn lượt đồng thời. Bộ đếm nằm trong bộ nhớ mỗi tiến trình nên reset khi restart. Nhật ký của dịch vụ mật khẩu ghi actor, đối tượng, thời điểm và kết quả. [Giới hạn](../../backend/src/account/password-attempts.service.ts) · [Audit](../../backend/src/account/password-management.service.ts) |

E4-TC02 kiểm hàm ứng dụng với Auth mock. Hồ sơ demo ghi riêng kết quả thực tế do nhóm cung cấp là 13/14 đạt, với một tiêu chí thủ công còn thiếu thông tin để xác định. TTL và việc vô hiệu hóa access JWT đang lưu hành trên môi trường Cloud cần đối chiếu riêng. [E4-TC02](../SECURITY_DEFENSE_VERIFICATION_REPORT.md) · [Hồ sơ mật khẩu của nhóm](../DEMO_SECURITY_GATE.md)

## Transaction và tính lặp an toàn bằng UUID

Trình duyệt tạo UUID cho mỗi lượt nhập/xuất đã xác nhận. PostgreSQL dùng `stock_transactions.transaction_id` làm PK. Trong một transaction, Backend khóa theo UUID, kiểm lại quyền điểm quét và tra lịch sử. Với lượt mới, Backend tra mã quét, khóa sản phẩm, tồn và đơn vị quy đổi, rồi cập nhật `inventory` và ghi `stock_transactions` cùng commit. DDL lưu hệ số và mã quét tại thời điểm giao dịch, kiểm tồn không âm và kiểm công thức tồn trước/sau theo IN hoặc OUT. [Service ghi kho](../../backend/src/stock-movements/stock-movements.service.ts) · [DDL](WAREHOUSE_SCHEMA.sql)

| Kết quả API | Ý nghĩa vận hành |
| --- | --- |
| `201`, `is_duplicate=false` | Lượt hợp lệ với UUID mới đã được ghi. |
| `200`, `is_duplicate=true` | UUID, nội dung và người thực hiện khớp, quyền điểm quét hiện tại hợp lệ. API trả dữ liệu đã lưu, tồn giữ nguyên. |
| `409` | Có thể là UUID xung đột, tồn không đủ hoặc dữ liệu nghiệp vụ không cho phép. Đọc thông báo rồi so trạng thái theo UUID. |
| `403` | Tài khoản, vai trò hoặc phân công hiện tại không cho phép thực hiện. Gửi lại cũng phải qua kiểm quyền. |

KT1 đạt cho nhập/xuất, quy đổi, tồn và lịch sử. Regression QA ghi `0 → 12 → 6`, lượt xuất vượt tồn trả `409` và dữ liệu giữ nguyên. KT2 đạt qua video Swagger đối chiếu Supabase và qua PostgreSQL QA. Ca SP020 ghi `201 → 200 → 409`, tồn `20 → 23` rồi giữ 23. Lượt Postman trên kho thật trong báo cáo cũ vẫn thiếu minh chứng riêng. KT3-A xác nhận VIEWER đọc tồn `200`, ghi kho `403` và dữ liệu giữ nguyên trong ca đối chiếu. [Nghiệm thu KT1–KT3-A](FINAL_ACCEPTANCE_REPORT.md) · [Báo cáo KT2](../KT2_TEST_REPORT.md) · [Runbook KT3-A](../KT3_QA_RUNBOOK.md)

## Sao lưu PostgreSQL

### Quy trình KT3-B đã kiểm chứng

1. Dùng PostgreSQL tools 17.x để tạo archive logic định dạng custom của schema `public`, kiểm kích thước, SHA-256 và danh mục bằng `pg_restore --list`. Archive giữ cấu trúc, dữ liệu bảy bảng và các đối tượng phụ thuộc trong phạm vi nghiệp vụ, gồm hai sequence, hai function và bốn trigger. [Báo cáo KT3-B](../KT3_BACKUP_RESTORE_REPORT.md)
2. Chuẩn bị PostgreSQL 17.11 local cô lập. Danh tính trong bảng `auth.users` tối thiểu trên QA phục vụ FK của hồ sơ nghiệp vụ. Đã đối chiếu năm UUID với archive. Phạm vi backup là dữ liệu nghiệp vụ `public`. Thông tin xác thực, phiên, Supabase Storage, cấu hình project và secret nằm ngoài phạm vi. [Runbook](../KT3_QA_RUNBOOK.md) · [KT3-B](../KT3_BACKUP_RESTORE_REPORT.md)
3. Kiểm host, port và tên database QA trước khi phục hồi. Lượt đầu vướng mục tạo schema `public` đã tồn tại. Lượt thành công dùng danh mục restore đã bỏ riêng mục tạo schema, chạy `pg_restore` với một transaction, dừng khi lỗi và bỏ khôi phục owner/ACL nguồn. Xác nhận mã thoát `0`. Script PowerShell trong repo là công cụ riêng đã diễn tập trên dữ liệu tổng hợp, có chế độ kiểm đích QA. [KT3-B](../KT3_BACKUP_RESTORE_REPORT.md) · [Script backup/restore](backup-restore.ps1) · [Nghiệm thu script](FINAL_ACCEPTANCE_REPORT.md)
4. So từng dòng và số lượng của bảy bảng. Đối chiếu ràng buộc, trạng thái sequence, trigger, tồn và lịch sử theo UUID. Kết quả KT3-B đối chiếu 97 dòng trên 7 bảng, có 7/7 PK, 10/10 FK và 0 bản ghi mồ côi, không có giao dịch sai công thức/số dư. Tại mốc archive, SP017 còn 17 cái và UUID mẫu KT2 xuất hiện đúng một lần. [Kết quả KT3-B](../KT3_BACKUP_RESTORE_REPORT.md) · [SQL đối chiếu](../kt3-readonly-checks.sql) · [Kiểm tra cấu trúc](DATABASE_ACCEPTANCE_CHECKS.sql)

| Bảng | Số dòng trong archive | Số dòng sau restore |
| --- | ---: | ---: |
| `products` | 17 | 17 |
| `product_units` | 34 | 34 |
| `inventory` | 17 | 17 |
| `stock_transactions` | 17 | 17 |
| `scan_points` | 2 | 2 |
| `users` | 5 | 5 |
| `user_scan_point_access` | 5 | 5 |

### Chính sách đề xuất

| Hạng mục | Đề xuất |
| --- | --- |
| Lịch và kiểm tra | Sao lưu mỗi ngày sau ca, ở một giờ ICT cố định, và trước thay đổi phiên bản có ảnh hưởng dữ liệu. Ghi thời điểm, môi trường nguồn, người phụ trách, phiên bản công cụ, mã thoát, SHA-256 và kết quả đọc mục lục. Khi lịch lỗi, thông báo người phụ trách và tạo lại bản sao trong ngày. |
| Lưu giữ | Giữ 7 bản ngày, 4 bản tuần và 3 bản tháng. Mã hóa khi lưu, giới hạn quyền truy cập và giữ ít nhất một bản sao ngoài môi trường chạy. Backup chứa dữ liệu nghiệp vụ và hồ sơ người dùng nên lưu ngoài Git và gói nộp BTL. |
| RPO mục tiêu | Tối đa **24 giờ dữ liệu nghiệp vụ** tính lùi từ sự cố đến bản sao hợp lệ gần nhất, với điều kiện lịch sao lưu hằng ngày thành công. Ghi số giờ thực tế khi phải phục hồi. |
| RTO mục tiêu | Tối đa **4 giờ cho dữ liệu nghiệp vụ** từ lúc ghi nhận yêu cầu phục hồi đến khi phục hồi và đối chiếu đạt trên đích QA đã chuẩn bị. Đây là mục tiêu diễn tập. Thời gian mở lại toàn bộ dịch vụ Cloud và phục hồi Auth thuộc một phạm vi riêng. |
| Diễn tập | Hằng tháng phục hồi một bản sao vào đích cô lập, ghi thời gian từng bước và so số hàng, PK/FK, orphan, tồn và UUID mẫu trước khi đánh giá RPO/RTO. Việc đưa hệ thống thật trở lại hoạt động cần quyết định riêng về đích, quyền và dữ liệu phát sinh sau mốc backup. |

Tài liệu Supabase công bố backup định kỳ của nền tảng cho các gói trả phí tương ứng. Với gói Free tham chiếu, nhóm chủ động xuất và giữ bản sao độc lập. Phương án vận hành ở trên chưa được đo như cam kết dịch vụ. [Supabase Database Backups](https://supabase.com/docs/guides/platform/backups)

## Gián đoạn mạng và sự cố bảo mật

| Ca | Môi trường | Kết quả ghi nhận |
| --- | --- | --- |
| **E1 · Yêu cầu chưa đến Backend** | Local QA, lỗi được tạo ở trình duyệt, PostgreSQL thật, Auth mock | Trước retry, gateway nhận 0 POST, tồn mẫu 100 và 0 dòng cho UUID. Sau khi khôi phục và gửi lại thủ công, OUT 2 × 24 trả `201`, tồn 52 và một dòng UUID. [Log E1](NETWORK_RETRY_QA_2026-11-28.json) |
| **E2 · Backend commit, mất phản hồi** | Local QA, bỏ phản hồi đầu tại trình duyệt sau khi upstream trả `201`, PostgreSQL thật, Auth mock | IN 2 × 24 đã ghi tồn 148 và một dòng UUID trước retry. Gửi cùng UUID và payload nhận `200`, `is_duplicate=true`. Tồn, số dòng và `updated_at` giữ nguyên. [Log E2](NETWORK_RETRY_QA_2026-11-28.json) |
| **E3** | — | **Không thực hiện** theo phạm vi nhóm đã chốt. [Nghiệm thu](FINAL_ACCEPTANCE_REPORT.md) |
| **E4-TC01 · Thu hồi quyền điểm quét** | Local QA, NestJS và PostgreSQL, Auth mock | STAFF ghi `201` trước thu hồi. Sau khi ADMIN thu hồi, cùng phiên STAFF nhận `403` và tồn/lịch sử giữ nguyên. Cấp lại quyền thành công trong QA. [Biên bản E4](../SECURITY_DEFENSE_VERIFICATION_REPORT.md) |
| **E4-TC02 · Quyền mật khẩu** | Local QA, Auth mock | Cả ba vai trò tự đổi hợp lệ `200`, sai mật khẩu hiện tại `400`. STAFF/VIEWER đặt lại cho người khác bị chặn `403`. ADMIN đặt lại cho STAFF `200` và dữ liệu nghiệp vụ giữ nguyên. [Biên bản E4](../SECURITY_DEFENSE_VERIFICATION_REPORT.md) |
| **E4-TC03 · CORS và guards** | Bootstrap production trên HTTPS loopback, Local QA | Cả hai preflight trả `204`, chỉ origin được cấp đọc được phản hồi trong Chrome. Đối chứng ngoài trình duyệt với xác thực hợp lệ trả `200`. Thiếu JWT trả `401` và VIEWER gọi route ADMIN trả `403`. [Biên bản E4](../SECURITY_DEFENSE_VERIFICATION_REPORT.md) |

Kết quả E4 xác nhận phạm vi Local QA. Mốc Cloud riêng có phép thử origin thật và thiếu JWT. Đăng nhập đủ ba vai trò và ghi nghiệp vụ Cloud cần minh chứng riêng. [Rà soát E1/E2](../NETWORK_FAILURE_READINESS_REPORT.md) · [Runbook E1/E2](../NETWORK_FAILURE_DEMO_RUNBOOK.md) · [Rà soát phòng thủ](../SECURITY_DEFENSE_READINESS_REPORT.md) · [Runbook E4](../SECURITY_DEFENSE_DEMO_RUNBOOK.md) · [Hồ sơ Cloud](CLOUD_SMOKE_2026-11-28.json)

### Xử lý khi vận hành

1. Khi lượt quét chưa được xác nhận, ghi UUID nếu có, thời điểm ICT, chiều IN/OUT, điểm quét và thông báo lỗi. Giữ tab đang có lượt chờ. Form hiện giữ một payload cho mỗi người dùng và mỗi chiều trong `sessionStorage`. Có thể khôi phục qua reload cùng tab, origin và tài khoản nếu storage còn hoạt động. Đóng tab có thể làm mất dữ liệu chờ. Khi đổi tài khoản, form chỉ tra bản chờ của tài khoản hiện tại. [Rà soát E1](../NETWORK_FAILURE_READINESS_REPORT.md)
2. Sau khi kết nối và quyền điểm quét sẵn sàng, bấm **Thử lại** để gửi cùng UUID và nội dung. Nếu `409` hoặc kết quả chưa rõ, tra lịch sử theo UUID và đối chiếu tồn, số dòng, thời điểm, lượng quy đổi và các giá trị tồn trước/sau đã lưu. Nếu `403`, kiểm vai trò và grant hiện tại. Chỉ tạo lượt mới sau khi xác định trạng thái lượt cũ. [Runbook E1/E2](../NETWORK_FAILURE_DEMO_RUNBOOK.md) · [Lịch sử](../../backend/src/transactions/transactions.service.ts)
3. Nếu `503` hoặc timeout diện rộng, kiểm thời điểm triển khai, log Render, health, tình trạng dịch vụ Supabase và kết nối PostgreSQL. Nếu lỗi tập trung ở đăng nhập, kiểm trạng thái Auth, hồ sơ, hạn phiên và origin. Khi có dấu hiệu lộ thông tin xác thực, báo người giữ quyền quản trị để xử lý credential và đối chiếu log đã lọc. [Health](../../backend/src/health/health.controller.ts) · [Rà soát phòng thủ](../SECURITY_DEFENSE_READINESS_REPORT.md)
4. Nếu nghi mất hoặc sai dữ liệu, tạm dừng thao tác ghi bị ảnh hưởng, xác định mốc backup hợp lệ rồi phục hồi và đối chiếu ở đích cô lập. Nhóm xác nhận các giao dịch phát sinh sau mốc backup và quyết định bước mở lại. Source hiện hỗ trợ retry thủ công cùng UUID. Offline queue, auto-retry, failover và phục hồi tự động chưa được triển khai. [KT3-B](../KT3_BACKUP_RESTORE_REPORT.md) · [Rà soát E1](../NETWORK_FAILURE_READINESS_REPORT.md)

## Giám sát và vận hành

### Vị trí theo dõi theo dịch vụ

| Dịch vụ | Mục cần xem | Cách sử dụng |
| --- | --- | --- |
| Vercel | Dashboard → **Usage** theo dự án và kỳ sử dụng. Theo dõi Edge Requests, Fast Data Transfer và phần dùng cho build. Xem trạng thái Deployments và lỗi build. | Đối chiếu lỗi tải SPA, deep link hoặc asset với thời điểm triển khai, cùng mức dùng theo hạn mức. Lưu lượng REST nghiệp vụ đi trực tiếp đến Render. [Vercel Usage](https://vercel.com/docs/pricing/manage-and-optimize-usage) |
| Render | **Metrics** cho CPU, RAM, lượt HTTP và outbound khi có. **Logs** cho build, khởi động, lỗi ứng dụng và restart. **Health Check** cho tình trạng phục vụ. Các biểu đồ latency chi tiết phụ thuộc gói. | Ưu tiên kiểm `GET /api/health`, vốn gọi `SELECT 1` và trả `200` khi DB kết nối hoặc `503` khi lỗi. Hướng dẫn triển khai chọn path này. Cấu hình probe đang dùng thật trong Dashboard còn cần xác nhận. So log với Supabase khi health mất kết nối. [Metrics](https://render.com/docs/service-metrics) · [Logs](https://render.com/docs/logging) · [Health Checks](https://render.com/docs/health-checks) · [Source Health](../../backend/src/health/health.controller.ts) |
| Supabase | **Observability → Reports** cho Database/Auth, CPU, RAM, I/O và kết nối pooler. Xem **Logs** của Auth và PostgreSQL theo thời điểm. Đối chiếu dung lượng Database và egress với gói. | Tách lỗi Auth, hết kết nối và truy vấn chậm khỏi cold start API. Ghi mốc dung lượng, số kết nối và tốc độ tăng theo tháng. Dữ liệu BTL lấy từ hồ sơ đã lọc hoặc số liệu tổng hợp. [Reports](https://supabase.com/docs/guides/observability/reports) · [Logs](https://supabase.com/docs/guides/observability/logs) · [Hạn mức](https://supabase.com/pricing) |

### Lịch vận hành đề xuất

| Chu kỳ | Việc của nhóm | Kết quả lưu |
| --- | --- | --- |
| Hằng ngày | Trước ca hoặc demo xem Frontend và health, rà lỗi gần nhất, đối chiếu lượt quét chưa xác nhận. Cuối ca kiểm backup hợp lệ theo lịch. | Mốc ICT, trạng thái, mã sự cố hoặc UUID khi có và metadata bản sao. |
| Hằng tuần | Rà tài khoản, ADMIN, vai trò và phân công điểm quét. Đối chiếu Usage, restart, lỗi `5xx`, dung lượng DB và số kết nối. Kiểm bản sao độc lập và quyền truy cập. | Danh sách thay đổi quyền, xu hướng tài nguyên, lỗi tồn đọng và người phụ trách. |
| Hằng tháng | Diễn tập restore QA và đo RPO/RTO. So tăng dung lượng với F3, rà hạn mức, kiểm quyền Dashboard, thời hạn bảo trì và tình trạng credential. | Biên bản diễn tập, thời gian khôi phục, thay đổi dung lượng và quyết định vận hành. |

### Quy trình phát hành phiên bản đề xuất

1. Ghi mốc commit và các phiên bản Frontend/Backend sẽ chuyển, kiểm tương thích API và schema. Chốt môi trường, origin HTTPS, cấu hình server và bản phát hành sẽ quay về. Nếu thay đổi dữ liệu, chuẩn bị bản sao và đánh giá rollback dữ liệu riêng.
2. Đối chiếu bản phát hành trên môi trường được duyệt. Hồ sơ hướng dẫn dùng Render root `backend`, Node 24 và `npm run start:prod`. Vercel build từ root và phục vụ `frontend/dist`. Biến bí mật của Database và Auth Admin thuộc thiết lập server. Phần build/start hiện tại để migration ngoài pipeline.
3. Sau phát hành được duyệt, đối chiếu tải SPA/deep link, health, hợp đồng API, origin và hành vi `401`/`403`. Dùng tài khoản kiểm thử đã được cấp khi cần xác nhận quyền. Theo dõi lỗi và ghi ID deployment, thời điểm cùng kết quả. Nếu lỗi nghiêm trọng, quay lại bản ứng dụng đã xác nhận tương thích với dữ liệu, rồi kiểm lại. Phục hồi database là một quyết định vận hành riêng. [Hướng dẫn Cloud](../DEPLOYMENT_GUIDE.md) · [Cloud readiness](../FINAL_CLOUD_READINESS_REPORT.md) · [Cấu hình Vercel](../../vercel.json)

### Trách nhiệm

| Bên | Trách nhiệm |
| --- | --- |
| Vercel | Vận hành nền tảng build, phân phối Frontend và HTTPS theo dịch vụ/gói. |
| Render | Vận hành nền tảng chạy Backend, TLS ở đầu vào và probe theo cấu hình dịch vụ. |
| Supabase | Vận hành PostgreSQL, Auth và các tính năng nền tảng theo gói. |
| Nhóm phụ trách Cloud và ứng dụng | Kiểm cấu hình môi trường, origin, quyền Dashboard, phát hành, rollback, bí mật và kết quả smoke. |
| Nhóm phụ trách dữ liệu | Chọn và kiểm đích backup/restore, giữ bản sao, rà quyền PostgreSQL, đối chiếu dữ liệu và báo cáo khôi phục. |
| ADMIN ứng dụng và người vận hành kho | Quản lý tài khoản/phân công, ghi nhận gián đoạn, xác minh UUID và xác nhận trạng thái nghiệp vụ. |

Các vai trò vận hành trong bảng là phân công đề xuất. Nhóm vẫn chịu trách nhiệm cấu hình và kiểm quyền trên dịch vụ thuê ngoài. [Mô hình trách nhiệm Supabase](https://supabase.com/docs/guides/deployment/shared-responsibility-model) · [Hướng dẫn triển khai](../DEPLOYMENT_GUIDE.md)

## Rủi ro và trạng thái còn mở

Thông số gói dưới đây là tham chiếu từ tài liệu công khai. Gói và số liệu quan sát ngày 29/11 đã được ghi trong F5. Các thiết lập bảo vệ và probe của project cần minh chứng riêng. [Bảng Cloud F5](RESOURCE_SIZING_AND_SCALABILITY.md#mốc-tài-nguyên-cloud-ngày-29112026)

| Rủi ro | Trạng thái và hướng xử lý đề xuất |
| --- | --- |
| Vercel Hobby và Render Free | Vercel Hobby có hạn mức sử dụng và phạm vi phi thương mại. Render Free cấp 750 giờ instance/tháng theo workspace, kèm hạn mức build/băng thông. Theo dõi mức tiêu thụ trên Dashboard, xem xét gói phù hợp khi yêu cầu thời gian phục vụ tăng. [Vercel Hobby](https://vercel.com/docs/plans/hobby) · [Render Free](https://render.com/docs/free) |
| Cold start | Render Free có thể ngủ sau 15 phút không có lưu lượng đến. Thời gian khởi động lại khoảng một phút là thông số nền tảng, chưa phải số đo ứng dụng. Tách thống kê lượt đầu và lượt đã nóng. [Render Free](https://render.com/docs/free) |
| Dung lượng và kết nối PostgreSQL | Supabase Free công bố 500 MB database và có thể tạm dừng sau một tuần không hoạt động. Dự toán đã thống nhất tại F5 là 827,4 MB cho hai điểm và 1.624,9 MB cho bốn điểm sau một năm, theo giả định 2 KiB/giao dịch. Số đo tăng trưởng thực tế còn thiếu. Theo dõi từ ngưỡng đề xuất 350 MB và rà thời gian chờ pool, truy vấn và lock. [Supabase Free](https://supabase.com/pricing) · [Dự toán F3](RESOURCE_SIZING_AND_SCALABILITY.md) |
| Quyền kết nối PostgreSQL | Audit production ghi runtime dùng `postgres` có `BYPASSRLS`. Hồ sơ nhóm xác nhận Data API đã tắt tại mốc demo, còn kết nối SQL trực tiếp vẫn mang quyền của role runtime. Phương án `warehouse_app` đã qua SQL QA cục bộ. Compatibility gate với Supabase Auth, Auth Admin, Data API và Supavisor còn mở. Source quản trị hiện còn đọc dữ liệu định danh từ `auth.users`. [Nghiệm thu Supabase](../SUPABASE_SECURITY_ACCEPTANCE_REPORT.md) · [SQL QA](../SECURITY_QA_VALIDATION_REPORT.md) · [Demo gate](../DEMO_SECURITY_GATE.md) · [Users service](../../backend/src/users/users.service.ts) |
| JWT và thu hồi phiên | JWT đã phát hành có thể tiếp tục hợp lệ tới `exp`. Việc ngừng hồ sơ hoặc thu hồi grant ảnh hưởng các yêu cầu được Backend kiểm lại. TTL và hành vi thu hồi toàn Cloud chưa có đủ bằng chứng. Giới hạn mật khẩu trong bộ nhớ từng tiến trình chưa phải cơ chế dùng chung cho nhiều instance. [AuthGuard](../../backend/src/auth/auth.guard.ts) · [Giới hạn mật khẩu](../../backend/src/account/password-attempts.service.ts) |
| Secret và nhật ký | Frontend dùng khóa Supabase công khai. Kết nối DB và quyền Auth Admin ở server. Đề xuất giới hạn người đọc thiết lập Cloud, luân chuyển khi thay người phụ trách hoặc nghi lộ, và lọc thông tin xác thực khỏi tài liệu, video và log. Trạng thái luân chuyển hoặc cài đặt ghi log trên Cloud chưa có hồ sơ xác nhận. [Cấu hình Frontend](../../frontend/config/production.ts) · [Hướng dẫn Cloud](../DEPLOYMENT_GUIDE.md) |
| Dự phòng và phục hồi | Hồ sơ có retry cùng UUID và restore thủ công dữ liệu nghiệp vụ trên QA. Hạ tầng dự phòng, failover và diễn tập phục hồi toàn bộ Auth chưa được xác nhận triển khai. Mục tiêu RPO/RTO của F4 chờ đo qua các lượt diễn tập. [E1/E2](NETWORK_RETRY_QA_2026-11-28.json) · [KT3-B](../KT3_BACKUP_RESTORE_REPORT.md) |
| Năng lực tối đa trên Cloud | Smoke một thời điểm xác nhận đường truy cập và kết nối DB. Điểm bão hòa, độ trễ giờ cao điểm và tương quan CPU/RAM/pool khi nhiều máy quét cùng ghi chưa được đo. Ước lượng F3 phục vụ thiết kế và lập kế hoạch đo. [Smoke Cloud](CLOUD_SMOKE_2026-11-28.json) · [F3](RESOURCE_SIZING_AND_SCALABILITY.md) |
