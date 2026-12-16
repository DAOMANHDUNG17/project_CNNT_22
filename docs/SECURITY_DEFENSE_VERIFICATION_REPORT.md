# E4.2 · Kết quả kiểm chứng phòng thủ Smart Warehouse

**Ngày thực nghiệm** 26/11/2026 (ICT) · **Source ứng dụng** `4bb347a` · **Kết quả cuối** 3/3 ca PASS trên Local QA.

| Ca | Kết quả quan sát | Kết luận |
| --- | --- | --- |
| E4-TC01 · Phân quyền điểm quét | STAFF được ghi trước thu hồi (`201`), bị từ chối sau thu hồi (`403`) trong cùng phiên. Tồn và lịch sử không đổi ở mốc bị từ chối. Cấp lại quyền thành công. | PASS |
| E4-TC02 · Quyền quản lý mật khẩu | Cả ba vai trò tự đổi được sau xác thực lại (`200`), mật khẩu hiện tại sai trả `400`. STAFF/VIEWER bị chặn reset (`403`). ADMIN reset đúng STAFF (`200`). | PASS |
| E4-TC03 · CORS production | Hai origin đều nhận preflight `204`. Chrome chỉ đọc được `200` từ origin được cấu hình. Đối chứng HTTP client và Auth guard trả đúng `200`, `401`, `403`. | PASS |

Chạy từ Playwright với Chrome headless và HTTP thật đến NestJS/QA. Video có thể được quay lại theo [DEMO RUNBOOK](SECURITY_DEFENSE_DEMO_RUNBOOK.md). Các kết quả này thuộc stack loopback, với dữ liệu tổng hợp và phạm vi mock được mô tả bên dưới. Source ứng dụng và `.env` thật giữ nguyên. Việc thử nghiệm chỉ tác động database E4.2 và Auth mock cục bộ.

## 1. Môi trường và phạm vi

| Thành phần | Cấu hình đã dùng |
| --- | --- |
| Backend | `http://127.0.0.1:4320`, build riêng từ source hiện tại. Chạy `main.ts` đã biên dịch qua bootstrap thực, `NODE_ENV=production`, `FRONTEND_URL=https://127.0.0.1:4321`. |
| Frontend | Artifact Vite build riêng, `envFile: false`, API và Auth trỏ loopback. Origin ứng dụng `https://127.0.0.1:4321`, origin thử thứ hai `https://127.0.0.1:4322`. Chrome chỉ truy cập ba origin QA trong harness. |
| Database | PostgreSQL 17 Local QA, `127.0.0.1:55433/warehouse_security_e42` qua TLS. Dùng schema từ archive QA đã rà soát và seed riêng. Snapshot xác minh TLS, định danh cluster và marker, địa chỉ, cổng và tên database. |
| Auth và JWT | Auth mock HTTPS trên `4321` giữ mật khẩu/phiên tổng hợp trong bộ nhớ, phát JWT ký ES256 bằng khóa tạm và công bố public JWKS. Backend sử dụng `JwtVerifierService`, `AuthGuard`, `RolesGuard` và `SupabaseAdminService` thật, gọi Auth mock qua HTTP. PostgreSQL thật quyết định role, active và grant. |
| Công cụ | [Launcher](security-defense-demo/server.cjs), [Auth mock](security-defense-demo/auth.cjs), [Bộ kiểm thử tích hợp Chrome–Backend–PostgreSQL](security-defense-demo/verify.cjs). Credential QA nằm trong tệp cục bộ được bảo vệ và được điền tự động khi quay. |

KT1 đã cung cấp đối chứng nghiệp vụ kho, KT2 cung cấp đối chiếu UUID và KT3 cung cấp ranh giới VIEWER cùng backup/restore. E4.2 dùng lại cách đọc tồn/lịch sử và mở rộng sang thay đổi grant giữa phiên, quyền mật khẩu và CORS. [KT1](../backend/test/stock-movements.e2e-spec.ts#L180) · [KT2](KT2_SIMPLE_DEMO_GUIDE.md) · [KT3](KT3_QA_RUNBOOK.md) · [KT3 backup](KT3_BACKUP_RESTORE_REPORT.md)

## 2. E4-TC01 · Thu hồi quyền trong cùng phiên STAFF

**Dữ liệu** `e42_admin` ID `1`, `e42_staff` ID `2`, grant `QA-E4-A` active. `QA-E4-01`, mã `QA-E4-BOX12`, hệ số `12`, nhập `1` hộp. UUID lượt đối chứng `e4200000-0000-4000-8000-000000000101`. UUID lượt bị từ chối `e4200000-0000-4000-8000-000000000102`.

| Mốc | Kỳ vọng | Thực tế |
| --- | --- | --- |
| Baseline | Tồn `100`, lịch sử `0`, STAFF có grant | Đúng cả ba điều kiện |
| Đối chứng trước thu hồi | **my** có điểm A, nhập `201`, tồn `112`, một dòng lịch sử | `GET /api/scan-points/my → 200`, `POST /api/stock-movements → 201`, **Giao dịch được tạo thành công.** Dòng `0101` ghi `IN`, `1 × 12`, tồn `100 → 112`. |
| ADMIN thu hồi | Route quản trị hợp lệ cập nhật grant, **my** rỗng | ADMIN chọn **Chưa phân công** trong modal sửa STAFF. `PUT /api/users/2/scan-points → 200`. `is_active=false`, STAFF **my** trả `200` với `[]`. |
| STAFF thử lượt tiếp theo | Cùng phiên bị từ chối, không ghi kho | `403` **Chưa được phân công điểm quét. Liên hệ ADMIN.** `sameSession=true`, `newLoginRequests=0`, form khóa nút sau làm mới. Tồn, `updated_at` và toàn bộ dòng `0101` khớp mốc đối chứng. UUID `0102` có `0` dòng. |
| Khôi phục | Grant A active trở lại. Dọn dữ liệu đối chứng về `100/0`. | Route ADMIN cấp lại trả `200`, STAFF **my** trả `200` với `QA-E4-A`. Dọn đúng dòng đối chứng, snapshot cuối `100`, `0` dòng, grant active. |

Backend nhận lượt bị từ chối từ chính phiên Chrome STAFF. Công cụ so sánh header xác thực trong bộ nhớ và chỉ ghi kết quả boolean. Việc từ chối được kiểm ở Backend bằng HTTP và ở PostgreSQL bằng bản ghi tồn/lịch sử.

## 3. E4-TC02 · Xác minh lại và quyền đặt lại mật khẩu

**Dữ liệu** ADMIN, STAFF, VIEWER tổng hợp. Mỗi vai trò dùng một phiên Chrome sạch, một giá trị mật khẩu hiện tại không khớp và một giá trị mới do công cụ sinh. ADMIN đặt lại cho STAFF sau khi hoàn tất các ca cá nhân.

| Hành vi | Kỳ vọng | Thực tế |
| --- | --- | --- |
| Sai mật khẩu hiện tại · ADMIN/STAFF/VIEWER | `400`, không cập nhật | Cả ba `400` với **Mật khẩu hiện tại không đúng hoặc tài khoản chưa thể xác thực lại.** UI hiện lỗi và Auth mock ghi `current_password_rejected`. |
| Đúng mật khẩu hiện tại · ADMIN/STAFF/VIEWER | Tự đổi `200`, yêu cầu đăng nhập lại | Cả ba `200`, `changed=true`, `requires_relogin=true`. UI về `/login`, đăng nhập QA với giá trị mới thành công. Audit mỗi vai trò có một `current_password_verified`, một `self_password_updated` và một `mock_global_logout`. |
| STAFF và VIEWER đặt lại tài khoản khác | UI từ chối, API `403`, Auth mock không nhận request reset | Cả hai thấy **Bạn chưa có quyền truy cập**, không có nút reset, API trả `403 Forbidden`, không có sự kiện request reset tại Auth mock. |
| ADMIN đặt lại cho STAFF | UI yêu cầu xác nhận, rồi đúng một PATCH `200` | Chưa đánh dấu xác nhận, UI hiện lời nhắc và gửi `0` request. Sau xác nhận, một `PATCH /api/users/2/password → 200`. Audit chỉ ghi reset cho STAFF. Phiên ADMIN tiếp tục trả `200` ở `/api/auth/me`. |
| Sau reset | Chỉ thông tin đăng nhập QA của STAFF đổi, database nghiệp vụ giữ nguyên | Đăng nhập Auth mock với giá trị cũ trả `400`, với giá trị mới trả `200`. Snapshot PostgreSQL trước/sau toàn ca trùng nhau. Route reset trả `refresh_sessions_revoked=false`. |

Mỗi thao tác qua UI đi đến route NestJS và service production hiện có. Harness thử `PATCH` trực tiếp từ phiên STAFF/VIEWER để chứng minh guard vẫn chặn khi route UI đã từ chối. Password grant, thay đổi mật khẩu, session và logout chỉ được xác nhận trong Auth mock. ACK logout của mock mô tả hành vi đã giả lập.

## 4. E4-TC03 · CORS production và đối chứng Auth

**Dữ liệu** Preflight `OPTIONS /api/auth/me` yêu cầu phương thức `GET` và header `authorization`. Chrome dùng cùng loại JWT VIEWER QA hợp lệ từ hai origin HTTPS loopback khác cổng. Hoạt động HTTP đi trực tiếp vào Backend có bootstrap production, qua URL loopback `4320`.

| Header hoặc hành vi | Origin được phép `https://127.0.0.1:4321` | Origin ngoài danh sách `https://127.0.0.1:4322` |
| --- | --- | --- |
| HTTP preflight | `204` | `204` |
| `Access-Control-Allow-Origin` | `https://127.0.0.1:4321` | Vắng mặt |
| `Access-Control-Allow-Methods` | `GET,HEAD,PUT,PATCH,POST,DELETE` | `GET,HEAD,PUT,PATCH,POST,DELETE` |
| `Access-Control-Allow-Headers` | `authorization` | `authorization` |
| `Vary` | `Origin, Access-Control-Request-Headers` | `Origin, Access-Control-Request-Headers` |
| Kết quả Chrome | Đọc được `200` và vai trò `VIEWER` | Fetch bị từ chối với `TypeError`, trang không đọc được response |

| Đối chứng | Kỳ vọng và thực tế |
| --- | --- |
| Origin trong allowlist, thiếu Bearer | `401` từ AuthGuard |
| Origin trong allowlist, VIEWER gọi `/api/auth/admin-check` | `403` từ RolesGuard |
| HTTP client Node, Bearer hợp lệ, gửi Origin ngoài allowlist | `200`, vắng `Access-Control-Allow-Origin`, `Vary: Origin` |

Hai status preflight giống nhau trong thực tế. Sự khác biệt quyết định việc Chrome đọc phản hồi là header cho phép origin. HTTP client ngoài trình duyệt nhận response khi đủ quyền, vì ranh giới xác thực và phân quyền vẫn do Backend xử lý.

## 5. Log, lượt thất bại và truy vấn QA

Lượt hoàn tất lúc **16:50:11 ICT**, exit `0`, kết quả `TC01=PASS`, `TC02=PASS`, `TC03=PASS`. Log JSON giữ status, UUID kho tổng hợp, trạng thái DB, CORS header cần thiết và audit đã lọc. [Log cuối](D:/SmartWarehouse-Security-QA-D155A-2026-11-25/security-e42/verification-2026-11-26T09-50-11-735Z.json)

| Lượt trước | Tình trạng và xử lý |
| --- | --- |
| `16:45:14` ICT | TC01 dừng sau `201` vì harness tìm checkbox cho UI STAFF dùng radio. TC02 dừng ở form cá nhân vì selector tên chính xác không khớp tên truy cập của nút có icon. TC03 PASS. Đã dọn riêng dòng đối chứng TC01 và chỉnh selector ở harness. [Log](D:/SmartWarehouse-Security-QA-D155A-2026-11-25/security-e42/verification-2026-11-26T09-45-14-212Z.json) |
| `16:46:10` ICT | TC01/TC03 PASS. TC02 tiếp tục timeout ở chờ response, xác định nút submit khớp khi dùng tên nút theo test UI hiện có. [Log](D:/SmartWarehouse-Security-QA-D155A-2026-11-25/security-e42/verification-2026-11-26T09-46-10-696Z.json) |
| `16:47:47` và `16:49:24` ICT | TC01/TC03 PASS. TC02 đạt các bước tự đổi và chặn STAFF/VIEWER, nhưng actor ADMIN chưa đánh dấu xác nhận nên UI không phát PATCH. Lượt cuối giữ phép thử chưa xác nhận (`0` request), rồi đánh dấu và kiểm PATCH thành công. Auth mock được khởi động lại giữa các lượt có đổi mật khẩu. [Log 16:47](D:/SmartWarehouse-Security-QA-D155A-2026-11-25/security-e42/verification-2026-11-26T09-47-47-034Z.json) · [Log 16:49](D:/SmartWarehouse-Security-QA-D155A-2026-11-25/security-e42/verification-2026-11-26T09-49-24-432Z.json) |

Các lượt dừng được giữ trạng thái FAIL trong log. Việc khôi phục fixture, chỉnh selector và trình tự thao tác, bổ sung audit mock đều giới hạn trong E4.2. Lượt cuối thực hiện lại đủ ba ca.

Truy vấn thực tế nằm trong [snapshot.sql](security-defense-demo/snapshot.sql). Nó đọc `public.user_scan_point_access` cho STAFF, `public.inventory` theo mã sản phẩm, `public.stock_transactions` theo sản phẩm và ba hồ sơ tổng hợp. Chạy qua lệnh dưới để thực hiện cùng guard và cùng snapshot SQL chỉ đọc. Log kiểm UUID `0102` trực tiếp trên tập bản ghi đã đọc và so toàn bộ snapshot nghiệp vụ ở TC02.

```powershell
Set-Location -LiteralPath 'D:\Project_CNNT'
node docs/security-defense-demo/database.cjs snapshot
```

## 6. Hạn chế và bàn giao

- Kiểm chứng JWT dùng issuer và khóa QA. Kết quả chưa bao phủ cấu hình Supabase Auth thật, password policy của project, MFA, SSO, rotation hoặc thu hồi tức thời access JWT. NestJS vẫn có thể chấp nhận JWT đã ký đến hết hạn nếu profile và quyền còn hợp lệ. [Rà soát phiên và rủi ro](SECURITY_DEFENSE_READINESS_REPORT.md#L50)
- TC01 chứng minh quyền ghi kho phụ thuộc phân công hiện tại. Phạm vi đọc lịch sử và các quyền khác vẫn theo hợp đồng ứng dụng. Cấu hình RLS/ACL, quyền kết nối production, Data API, headers ở edge và chống lạm dụng toàn API chưa được nghiệm thu trong E4.2.
- Backend QA đã khởi động lại sau diễn tập để đưa Auth mock và limiter về mốc đầu. Database bàn giao có grant `QA-E4-A` active cho STAFF, tồn `100` và `0` dòng. Chế độ `--record` của runbook mở Chrome có giao diện, dừng theo từng mốc để người dùng quay.
