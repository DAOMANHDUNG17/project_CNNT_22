# Smart Warehouse · Final Cloud Readiness

> **Cập nhật 28/11/2026.** Vercel trả `200` cho trang chính, deep link và Swagger. Render Health trả `200 / connected`; API thiếu JWT trả `401` và preflight từ Vercel trả `204`. Swagger Render có 23 operations khớp source Local. Đây là kết quả smoke của deployment demo. Compatibility gate Supabase QA và phạm vi hardening production còn mở. [Đối chiếu Cloud](final/PROJECT_TECHNICAL_REVIEW.md#xác-minh-cloud-ngày-28112026)

> **Báo cáo lịch sử MASTER TASK, đã được thay phạm vi ngày 25/11/2026.** Candidate Auth/private schema mô tả bên dưới đã được lưu riêng và loại khỏi source demo. Trạng thái hiện tại nằm ở [Demo Readiness](DEMO_READINESS_REPORT.md), không còn bắt buộc xây Supabase QA đầy đủ để xét demo riêng tư có kiểm soát. Kết luận BLOCKED dưới đây vẫn áp dụng cho kế hoạch vận hành công khai/hardening đầy đủ trước đó.

**MASTER TASK · 25/11/2026 · BLOCKED**

SQL QA đã hoàn tất Auth refactor, Least Privilege, regression KT1–KT3, backup/restore và rollback/reapply. Production build, unit tests và probe runtime HTTPS Local đạt. Chưa có Supabase QA để chứng minh Auth/Admin/Data API/Supavisor và chưa được phê duyệt gia cố production. Production vẫn dùng postgres có BYPASSRLS. Vì vậy chưa đạt READY FOR CLOUD DEPLOYMENT.

## 1. Baseline và kết quả từng phase

Nhánh `deploy/cloud-readiness`, HEAD/main/ref origin-main cục bộ và commit đích tag `v1.0.0-pre-deploy` đều là `992845e8d72600041ff63eb819f1a7d32316e133`. Không fetch/push/commit hay đổi main. Working tree có các thay đổi D1.3/D1.4 và tài liệu trước MASTER, đã backup và giữ nguyên ngoài những tệp được sửa có chủ đích.

| Phase | Kết quả | Bằng chứng/phần còn thiếu |
| --- | --- | --- |
| 1 Preflight | PASS | Branch/tag, workspace, Git bundle, QA guard/snapshot xác minh thực tế |
| 2 D1.5.5-B | PASS trong SQL QA | Bốn chỗ đọc Auth qua facade, sửa SQL cast, contract tương đương và startup gate |
| 3 D1.5.5-C | PASS trong SQL QA | warehouse_app LOGIN không đặc quyền thừa, 19 policy/92 grant cấp cột, catalog verifier exit 0 |
| 4 Regression | PASS trong phạm vi Local | SQL/HTTP thật, Auth transports được mô phỏng có ghi rõ. Unit và HTTP doubles đạt |
| 5 Rollback | PASS trong SQL QA | Snapshot ACL khôi phục chính xác, dữ liệu không đổi, build cũ hoạt động, reapply đạt |
| 6 Supabase compatibility | **BLOCKED** | Người dùng xác nhận chưa có Supabase QA. Không cài CLI/khởi tạo dịch vụ trả phí để thay thế |
| 7 D1.5.5-D production | **CHƯA THỰC HIỆN** | Chờ gate 6, backup production mới được kiểm chứng và phê duyệt riêng |
| 8 D1.5.6 acceptance | **BLOCKED** | High trên production chưa được xử lý, Auth/Data API/Advisor chưa audit lại |
| 9 D1.6 readiness | Local checks PASS, release **BLOCKED** | Build/config/HTTPS/secrets/lockfiles đã kiểm tra. Chưa kiểm kết nối từ cloud và chưa có domain/secret triển khai thật |
| 10 Final report | Hoàn thành | Tài liệu này cùng các báo cáo chi tiết và kế hoạch production |

## 2. File thay đổi

Phần ứng dụng chỉ sửa `backend/src/users/users.service.ts` cho Auth facade và kiểm tra tương thích, `backend/src/main.ts` gọi kiểm tra đó trước listen. Bổ sung `backend/src/users/users-startup.spec.ts`, mở rộng `backend/src/main.spec.ts`, cập nhật tham chiếu SQL trong `backend/test/users.e2e-spec.ts` và facade fixture trong `backend/test/users.postgres.e2e-spec.ts`.

SQL sửa `docs/security-hardening/00_snapshot.sql`, `assert_acl.sql`, `10_apply_design.sql`, thêm `05_auth_read_boundary.sql`. Không sửa logic stock movements, inventory, idempotency, AuthGuard/RolesGuard hoặc quyền ADMIN/STAFF/VIEWER. Không nâng dependency hoặc sửa frontend trong MASTER.

Các helper mới nằm trong `docs/security-qa`, gồm master orchestration, regression, rollback smoke, production HTTPS probe, final audit và audit production read-only. Mở rộng allowlist Local cho database restore hardened, cập nhật README. Không có helper nào nhận URL production để chạy migration.

Tài liệu tạo mới gồm [Auth Refactor](AUTH_ACCESS_REFACTOR_REPORT.md), [QA Validation](SECURITY_QA_VALIDATION_REPORT.md), [Production Change Plan](PRODUCTION_SECURITY_CHANGE_PLAN.md), [Security Acceptance](SUPABASE_SECURITY_ACCEPTANCE_REPORT.md) và báo cáo này. [Deployment Guide](DEPLOYMENT_GUIDE.md) được cập nhật theo trạng thái thật. Các báo cáo D1.1–D1.5.5-A được giữ như bằng chứng lịch sử.

## 3. Kiểm thử cuối thực tế

| Kiểm tra | Kết quả cuối |
| --- | --- |
| Backend `npm.cmd run build` | Exit 0, có `dist/main.js` |
| Backend unit `npm.cmd test -- --runInBand` | **49 PASS, 0 FAIL**, 8 suite, exit 0 |
| Frontend unit `npm.cmd test` | **87 PASS, 0 FAIL**, 17 tệp, exit 0 |
| Tổng unit backend/frontend | **136 PASS, 0 FAIL** |
| Backend HTTP e2e dùng doubles, 7 suite đã rà soát | **301 PASS, 0 FAIL**, exit 0 |
| Regression candidate cuối với Nest HTTP và PostgreSQL QA thật | **22 nhóm PASS, 0 FAIL**, runtime warehouse_app. JWT/Auth Admin transport dùng doubles |
| Regression trước startup gate | 21 nhóm PASS. Giữ JSON lịch sử, không cộng trùng vào số cuối |
| Frontend production build | Typecheck + Vite build exit 0 với biến HTTPS fixture, output mới ngoài project |
| SQL apply/verify/rollback/reapply | Các lệnh cuối đều exit 0 |
| Backup/restore hardened QA | PASS, đối chiếu ACL/data/sequence và catalog verifier trên database restore |
| Secret, env, lockfile và preservation audit | PASS, kết quả cuối trong `final-audit.json` |

Không chạy suite PostgreSQL cũ có TRUNCATE/DROP tại cổng 55432 vào baseline security QA. Các test Supabase có tác động Auth/Data API không chạy vì không có project QA riêng. Chưa chạy browser login thật với candidate hardened hoặc kiểm kết nối từ Render. Không dùng kết quả doubles để tuyên bố các phần đó PASS.

Audit cuối quét 234 tệp source/docs và 47 tệp frontend artifact, không thấy secret đã cấu hình hoặc private key. Hash ba `.env` thật và ba lockfile root/backend/frontend không đổi, manifest khớp lockfile v3. Các file trước MASTER vẫn tồn tại. `git diff --check` exit 0. Diff tracked cuối gồm 10 tệp, 369 insertions và 79 deletions, bao gồm các thay đổi D1.3/D1.4 có sẵn và chưa tính các tệp mới untracked.

## 4. Production runtime qua HTTPS Local

Probe chạy candidate compiled backend với NODE_ENV production, TLS database và warehouse_app trên QA. Backend loopback sau reverse proxy HTTPS, frontend từ production build với rewrite rules đọc từ vercel.json. Các origin `.example.test` và public key tổng hợp chỉ là fixture, không phải dịch vụ cloud được cấp. Không sửa trust store Windows hay nới lỏng CORS/TLS.

| Hạng mục | Kết quả |
| --- | --- |
| `/api/health` | 200, connection runtime QA được xác nhận |
| `/api/docs`, `/api/docs-json` | 200, OpenAPI có health |
| `/api/auth/me`, `/api/products` thiếu JWT | 401 hợp lệ |
| `/health` không có prefix | 404 hợp lệ |
| Preflight đúng FRONTEND_URL | 204, origin khớp và Authorization được cho phép |
| Origin ngoài cấu hình | Không có Access-Control-Allow-Origin |
| CA không tin cậy / hostname sai | Kết nối bị từ chối |
| Deep links login/inventory/transactions/users | 200 |
| Swagger redirect và hai entry assets | Đạt |
| Frontend `/api/unmatched` | 404, không bị rewrite thành SPA |

Unit bootstrap còn kiểm HOST Local 127.0.0.1, HOST Cloud 0.0.0.0, PORT dạng number hợp lệ, CORS HTTPS chặt, prefix/ValidationPipe và đóng app trước listen nếu thiếu Auth facade.

## 5. Regression KT1–KT3 và bảo mật

KT1 đã kiểm nhập/xuất, quy đổi 2×6, từ chối vượt tồn, đồng bộ history/inventory, trigger và identity. KT2 đã kiểm UUID mới/replay/case normalization/mismatch và năm request cạnh tranh chỉ commit một lần. KT3-A đã kiểm ba role đọc, chặn quản trị/ghi theo contract và hash không đổi sau request bị từ chối. VIEWER vẫn được các GET scan-points theo source đã nghiệm thu, không đổi nghiệp vụ để làm test PASS.

Users/scan-points được kiểm list/filter/page tương đương build trước, identity/profile/patch, duplicate email chưa liên kết, last ADMIN, mất ACK COMMIT, upsert/revoke/regrant và FOR SHARE. Auth Admin double chỉ tạo row stub tổng hợp và theo dõi invocation compensation, không xác nhận GoTrue hoạt động.

Quyền âm gồm direct auth.users, DELETE/TRUNCATE, sequence nextval, CREATE TABLE, sửa auth_user_id và UPDATE scan_points. Tất cả bị từ chối SQLSTATE 42501, thử trong transaction để không làm mất dữ liệu nếu quyền sai.

| Ranh giới | Trước | Sau trên QA | Production hiện tại |
| --- | --- | --- | --- |
| Database runtime | postgres owner/BYPASSRLS | warehouse_app không owner/BYPASSRLS/admin | Vẫn postgres/BYPASSRLS |
| Đọc Auth | Direct auth.users | Linked-only view và boolean function, không grant Auth trực tiếp | Chưa tạo facade |
| user_scan_point_access | Ba role API có đủ quyền | Không còn quyền client hiệu lực | Chưa apply revoke |
| RLS | Bật, 0 policy app | 19 policy chỉ cho backend runtime | Chưa apply policy |
| Default privileges | Broad creator defaults | Thu hẹp postgres public, giữ managed defaults, quy trình DDL revoke PUBLIC EXECUTE | Chưa apply |

Audit production cuối chỉ SELECT catalog trong READ ONLY. Xác nhận chưa có warehouse_app/private schema. Không viết production hoặc thay dữ liệu/schema/Auth thật. [Security Acceptance](SUPABASE_SECURITY_ACCEPTANCE_REPORT.md)

## 6. Backup và rollback

Root bảo vệ ngoài project là `D:\SmartWarehouse-Security-QA-D155A-2026-11-25\master-20261125T074233Z`. Có working files và build cũ, `pre-hardening.backup`, snapshot ACL trước/sau, JSON regression, logs probe và `hardened.backup` 51.391 byte kèm checksum. Các archive mới không ghi đè backup A hay bundle Git cũ.

Rollback 90 đã trả role/grants/default ACL/policies/facade đúng snapshot ban đầu. Build cũ cùng secret QA owner đã đạt sáu route HTTP 200. Dữ liệu trước/sau rollback và reapply có hash giống nhau. Reapply trả đúng ACL sau hardening lần đầu. Restore hardened vào `warehouse_security_qa_hardened_restore` đạt và giữ bản baseline A riêng.

Role toàn cluster có dependency từ bản restore hardened được tạo sau diễn tập. Không chạy DROP ROLE tùy tiện với bản sao đó còn grants. Xem quy trình và giới hạn tại [QA Validation](SECURITY_QA_VALIDATION_REPORT.md). Chưa tạo backup production mới hoặc diễn tập restore dữ liệu production trong MASTER vì compatibility gate chưa mở.

## 7. Lỗi đã xử lý và giới hạn artifact

- Script SQL ban đầu lỗi nối text với catalog char. Đã cast tường minh và chạy lại apply/assert/rollback thành công.
- Frontend unit ban đầu 86 PASS/1 FAIL do dev server chiếm 5173. Đã xác minh đúng tiến trình dev, tạm dừng, chạy đủ 87 PASS rồi khôi phục. Không sửa test để tránh lỗi.
- Build frontend với `.env` Local thiếu HTTPS API URL bị validator từ chối đúng thiết kế. Sau cấp biến fixture, output dist cũ gặp EPERM do khác tài khoản sở hữu Windows. Build vào thư mục mới ngoài project thành công. Không thay ACL source hoặc xóa dist cũ để vượt qua lỗi.
- Probe HTTPS lần đầu chờ backend quá sớm, chưa đủ thời gian startup. Lần cuối xác minh đủ route, CORS, TLS và build. Logs từng lần được giữ.
- Rollback smoke đầu thiếu ValidationPipe nên DTO defaults chưa được tạo. Đã sửa harness theo bootstrap và chạy lại thành công.
- Đặt startup gate trong module lifecycle làm hai suite fake SQL thất bại. Đã chuyển kiểm tra vào bootstrap trước listen, bổ sung test đúng phạm vi và chạy lại đủ 49 unit, 301 HTTP e2e và regression thật. Giữ nguyên assertion nghiệp vụ.

`frontend/dist` hiện hữu không được coi là release. Artifact production đã kiểm chứng nằm ngoài project và chứa cấu hình fixture. Vercel phải build lại từ source bằng origin/key thật sau khi gate đạt. Cảnh báo chunk lớn hơn 500 kB là cảnh báo build còn lại, không phải lỗi bảo mật đã được xử lý bằng cách bỏ test.

## 8. Cấu hình deploy đã chuẩn bị

| Thông số | Render | Vercel |
| --- | --- | --- |
| Root Directory | `backend` | `.` |
| Framework | Node Web Service, NestJS/Express | `vite` |
| Node | `24.15.0` qua NODE_VERSION | `24.x` |
| Install | Trong Build Command, `npm ci --include=dev` | `npm ci --include=dev` |
| Build | `npm ci --include=dev && npm run build` | `npm run build` |
| Start | `npm run start:prod` | Static hosting |
| Output | `dist/main.js` | `frontend/dist` |
| Health | `/api/health` | Deep link/static smoke |

Render cần tên biến `NODE_VERSION`, `NODE_ENV`, `HOST`, `PORT`, `FRONTEND_URL`, `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`. NODE_ENV production, HOST 0.0.0.0, PORT do Render cấp. DATABASE_URL phải dùng runtime role đã nghiệm thu. Secret quản trị không vào frontend.

Vercel cần `VITE_API_URL`, `VITE_SUPABASE_URL` và một trong `VITE_SUPABASE_PUBLISHABLE_KEY`/`VITE_SUPABASE_ANON_KEY`. Chưa có origin Render/Vercel hoặc credential runtime production mới để điền. Không sử dụng origin fixture như thông số đã được cấp. [Deployment Guide](DEPLOYMENT_GUIDE.md)

## 9. Blocker và thao tác người dùng

**Blocker hiện tại là chưa có Supabase QA độc lập**, đã được người dùng xác nhận. Local PostgreSQL không chứng minh Auth/JWT thật, Auth Admin API, Data API hoặc Supavisor custom role. Không áp dụng production khi còn thiếu các phần này.

Thao tác tối thiểu để tiếp tục là chuẩn bị một Supabase project QA riêng hoặc Supabase Local đầy đủ, xác minh khác production và cấp cấu hình qua kênh secret an toàn. Không gửi credential vào chat. Dùng dữ liệu/account tổng hợp, không clone auth.users thật. Local hiện có Docker executable nhưng engine chưa chạy và chưa có Supabase CLI. Không yêu cầu dịch vụ trả phí.

Khi môi trường sẵn sàng, hoàn thành compatibility tests và xử lý sai khác. Sau đó người dùng duyệt một lần [kế hoạch production cụ thể](PRODUCTION_SECURITY_CHANGE_PLAN.md). Lúc đó mới tạo backup production mới, apply/cutover và audit lại Advisor/High. Kết nối từ cloud, domain và cấu hình secret trên Render/Vercel phải được xác minh ở bước triển khai được phép sau readiness. Chưa có phê duyệt production, commit, push hoặc deploy trong nhiệm vụ này.

Rủi ro còn lại gồm High chưa xử lý trên production, managed creator defaults, Warning Leaked Password Protection Disabled chưa kiểm tra lại và test dịch vụ Supabase chưa thực hiện. Không tạo policy mở rộng để xóa Info của Advisor.

## 10. Đề xuất commit và kết luận

Đề xuất nội dung commit sau review là `feat: prepare cloud runtime and QA-validated least-privilege security`. Nội dung gồm cấu hình runtime đã nghiệm thu, Auth facade/refactor, startup compatibility gate, SQL/QA scripts và tài liệu bằng chứng. Loại toàn bộ `.env` thật, passfile, keys, logs riêng, database archives và build fixture. Chưa stage hoặc tạo commit.

**BLOCKED.** Các phần Local độc lập đã thực hiện và có bằng chứng. Dừng tại Supabase compatibility gate. Không tuyên bố READY khi production vẫn dùng owner runtime và chưa kiểm chứng các dịch vụ bắt buộc.
