# PostgreSQL QA cô lập cho D1.5.5-A

> **Đã hoãn theo phạm vi demo mới.** Source backend hiện tại là bản Auth ổn định trước MASTER. Các helper master/regression/production-probe dưới đây gắn với candidate hardening đã lưu riêng và không được dùng để nghiệm thu source demo. Không chạy lại apply/rollback hoặc hạ tầng QA cho demo. Thông tin mới ở [Demo Readiness](../DEMO_READINESS_REPORT.md).

## Cập nhật MASTER TASK ngày 25/11/2026

Các mô tả baseline A bên dưới là lịch sử. Database chính hiện đã apply/reapply hardening, warehouse_app đã LOGIN và facade/policy tồn tại. Dùng `node docs/security-qa/master-qa.cjs verify` để kiểm tra trạng thái mới. Lệnh `qa.cjs verify` chỉ dành cho baseline A và sẽ từ chối ACL đã hardening.

Đọc [Security QA Validation](../SECURITY_QA_VALIDATION_REPORT.md) để xem kết quả và các giới hạn. MASTER có backup mới tại `D:\SmartWarehouse-Security-QA-D155A-2026-11-25\master-20261125T074233Z`. Các script `regression.cjs`, `rollback-smoke.cjs`, `production-probe.cjs`, `final-audit.cjs`, `audit-production-readonly.cjs` tách rõ SQL QA, doubles và audit production chỉ đọc.

Không chạy lại `init`, `auth-boundary-check`, `apply`, `rollback` hoặc `backup-restore-hardened` tùy tiện trên trạng thái hiện tại. Script từ chối ghi đè snapshot. Bản restore hardened giữ grants tham chiếu role toàn cluster, nên DROP ROLE trong một lần rollback tiếp sẽ có dependency từ database bản sao. Diễn tập đã PASS trước khi tạo bản restore đó. Không dùng CASCADE để vượt qua lỗi.

Đây là môi trường SQL QA tổng hợp trên PostgreSQL 17.11 đã cài sẵn. Báo cáo nghiệm thu nằm tại [SECURITY_QA_ENVIRONMENT_REPORT.md](../SECURITY_QA_ENVIRONMENT_REPORT.md). Supabase Auth, Data API và Supavisor nằm ngoài cluster này.

## Đích cố định

| Thuộc tính | Giá trị |
| --- | --- |
| Thư mục riêng, ngoài Git | `D:\SmartWarehouse-Security-QA-D155A-2026-11-25` |
| Kết nối | `127.0.0.1`, cổng `55433`, TLS |
| Database chính | `warehouse_security_qa` |
| Database kiểm chứng restore | `warehouse_security_qa_restore` |
| Owner baseline | `postgres`, mật khẩu chỉ dành cho QA |
| Quản trị cluster riêng | `qa_cluster_admin`, chỉ dùng chuẩn bị/backup QA |

`local-qa.cjs` bỏ các biến kết nối `PG*` kế thừa, ghim đích loopback và chứng chỉ QA. Trước SQL, guard kiểm tra database, địa chỉ/cổng server, PostgreSQL 17, `system_identifier`, `data_directory` và marker của cluster. Không lấy cấu hình từ `.env` của ứng dụng. Thư mục ngoài project chỉ cho tài khoản Windows hiện tại và SYSTEM truy cập.

## Lệnh vận hành đã chuẩn bị

Chạy từ root project bằng Node.js hiện có.

```powershell
node docs/security-qa/qa.cjs verify
node docs/security-qa/verify-isolation.cjs
```

Hai lệnh xác minh trên đọc QA. Probe health dựng module nhỏ từ `DatabaseService` và `HealthController` đã build, mở cổng HTTP loopback tạm thời và đóng sau kiểm tra. Không nạp AppModule hoặc Supabase Auth. Thông tin kết nối QA chỉ được truyền trong bộ nhớ.

```powershell
node docs/security-qa/qa.cjs stop
node docs/security-qa/qa.cjs start
```

Các lệnh lifecycle chỉ điều khiển data directory có system identifier trong manifest QA. Cluster không được đăng ký thành Windows Service và không tự chạy sau reboot. Chứng chỉ QA tự ký có SAN loopback, hạn 90 ngày kể từ lúc tạo. Cần cấp lại chứng chỉ QA khi hết hạn.

Hai bước sau đã thực hiện thành công trong D1.5.5-A. Chương trình từ chối ghi đè archive hiện có và từ chối restore lên database có đối tượng.

```powershell
node docs/security-qa/qa.cjs snapshot
node docs/security-qa/qa.cjs restore-check
```

Để mở phiên psql QA thủ công, dùng profile riêng được lưu ngoài project.

```powershell
$env:PGSERVICEFILE = 'D:/SmartWarehouse-Security-QA-D155A-2026-11-25/qa-services.conf'
& 'C:/Program Files/PostgreSQL/17/bin/psql.exe' -X -w 'service=security-qa-owner'
```

Profile ghim host/cổng/database, `sslmode=verify-full`, CA và passfile QA riêng. Không chép profile/passfile/key/archive vào repository. Khi kiểm thử migration ở bước B, bắt buộc giữ guard và migration trong cùng phiên psql đã ghim đích, rồi mới `SET ROLE postgres`. Các script hardening cũ chỉ kiểm tra tên database nên riêng kiểm tra đó chưa đủ.

## Snapshot và phục hồi

`baseline.backup` là custom archive của database QA, gồm schema, dữ liệu tổng hợp, ACL, RLS, trigger và sequence. `roles-no-secrets.sql` ghi role không có password. `qa-baseline.json` ghi catalog và hash dữ liệu từng bảng. `snapshot-manifest.json` ghi SHA-256 của bộ bằng chứng.

Đã phục hồi vào `warehouse_security_qa_restore` và đối chiếu chính xác cấu trúc, owner/RLS/ACL, hash toàn bộ tám bảng gồm Auth stub và trạng thái hai sequence. Bản restore giữ nguyên để làm mốc đối chiếu. Nếu cần phục hồi tiếp sau bước B, tạo database QA mới với tên được duyệt và mở rộng allowlist có kiểm soát. Giữ nguyên cả bản đang kiểm thử lẫn bản restore đã nghiệm thu. Không sử dụng script này cho database KT3-B cũ.

## Các tệp chuẩn bị

| Tệp | Phạm vi |
| --- | --- |
| `capture-source.cjs` | Đọc `.env` chỉ để lấy kết nối nguồn trong bộ nhớ. Chỉ SELECT catalog trong READ ONLY và pg_dump `--schema-only`. Lưu bằng chứng ngoài project. Chế độ `before` từ chối ghi đè bản schema đã chụp |
| `structure.cjs` | SELECT metadata bảng, cột, CHECK/FK/index/trigger và function, không đọc hàng nghiệp vụ |
| `provision-local.cjs` | Tạo cluster mới từ binaries có sẵn, xác thực SCRAM và TLS, khôi phục baseline rồi seed tổng hợp. Từ chối data directory/manifest đã có |
| `synthetic-fixture.sql` | Fixture chỉ chạy trên đích QA cố định, có transaction và guard trước INSERT |
| `local-qa.cjs` | Thư viện ghim đích và xác minh danh tính cluster |
| `qa.cjs` | Verify, snapshot, restore-check, start, stop. Không có lệnh apply hardening |
| `verify-isolation.cjs` | Năm ca từ chối sai đích, bỏ qua cấu hình kết nối kế thừa, TLS DatabaseService và health HTTP |

`provision-local.cjs --create-isolated-cluster` đã chạy. Không chạy lại trên môi trường hiện có. Không tự động dùng các test PostgreSQL cũ có TRUNCATE/DROP vì chúng yêu cầu database riêng tại cổng 55432 và dùng schema đơn giản hóa.

## Điều kiện bước B

Sửa và review lỗi ép kiểu `pg_default_acl.defaclobjtype` ở snapshot và assertion D1.5.4. Hai bản chỉ đọc đã sửa được lưu riêng trong QA để kiểm tra baseline. Chưa thay đổi hay chạy apply/rollback D1.5.4. `warehouse_app`, `warehouse_private` và policy hardening vẫn chưa tồn tại.

Trước B cần thống nhất phạm vi SQL QA và các phần phải chạy bổ sung trên Supabase QA. Việc kiểm thử view/function Auth mục tiêu và chuyển bốn chỗ đọc Auth trong UsersService thuộc bước được duyệt sau. Các truy vấn Auth hiện tại đã được kiểm tra SELECT trên stub tổng hợp. Chưa chứng minh khả năng đăng nhập, JWT, Auth Admin, Data API hoặc custom login qua pooler.
