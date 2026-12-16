# E4.2 · Hướng dẫn thực nghiệm và quay video phòng thủ

Chạy ba ca trên Windows bằng Chrome, PowerShell và PostgreSQL Local QA. Công cụ quay mở cửa sổ Chrome thật, đăng nhập bằng tài khoản tổng hợp và dừng tại các mốc cần quay. Bạn bấm **Enter** trong PowerShell khi đã ghi hình xong từng mốc. Các giá trị đăng nhập được công cụ điền trong ô che ký tự.

## 1. Môi trường và lệnh mở demo

| Thành phần | Đích E4.2 |
| --- | --- |
| Frontend và Auth QA | `https://127.0.0.1:4321` |
| Backend NestJS, chế độ `production` | `http://127.0.0.1:4320` |
| Origin QA ngoài allowlist | `https://127.0.0.1:4322/qa-cors` |
| PostgreSQL local qua TLS | `127.0.0.1:55433`, database `warehouse_security_e42` |
| Vai trò tổng hợp | `e42_admin` (ID 1), `e42_staff` (ID 2), `e42_viewer` (ID 3) |

Auth QA phát JWT có chữ ký từ khóa tạm và xuất public JWKS qua HTTPS loopback. Backend dùng verifier, guards, DTO và services từ source hiện tại. Trạng thái mật khẩu, đăng nhập lại và logout nằm ở Auth mock. Các phiên browser QA chấp nhận chứng chỉ thử nghiệm trong context Playwright và chỉ gửi request tới ba origin E4.2.

Từ PowerShell, kiểm dữ liệu trước và chạy chế độ quay. Đặt Chrome và PowerShell cạnh nhau để quay UI cùng status. Nếu chạy cả ba ca theo lệnh dưới, công cụ giữ đúng thứ tự và tự quản lý dữ liệu đăng nhập giữa các ca.

```powershell
Set-Location -LiteralPath 'D:\Project_CNNT'
node docs/security-defense-demo/database.cjs verify
Invoke-RestMethod 'http://127.0.0.1:4320/api/health'
node docs/security-defense-demo/verify.cjs --record
```

Khi muốn quay từng ca, dùng một lệnh tương ứng. Mỗi lệnh mở browser sạch. Sau khi chạy TC02, khởi động lại services E4.2 trước một lượt quay mới để Auth mock trở về trạng thái ban đầu.

```powershell
node docs/security-defense-demo/verify.cjs TC01 --record
node docs/security-defense-demo/verify.cjs TC02 --record
node docs/security-defense-demo/verify.cjs TC03 --record
```

Khi các dịch vụ E4.2 chưa chạy, dùng PowerShell riêng, chờ dòng `E4 QA READY` và giữ cửa sổ đó mở. Nếu cluster local QA hiện có đang tắt, khởi động bằng `node docs/security-qa/qa.cjs start` trước. `build` chỉ cần khi chưa có artifact QA hoặc source tham chiếu thay đổi.

```powershell
Set-Location -LiteralPath 'D:\Project_CNNT'
node docs/security-defense-demo/database.cjs setup
if ($LASTEXITCODE -ne 0) { throw 'Chua xac minh duoc PostgreSQL QA.' }
# Chạy dòng build dưới đây nếu chưa có artifact QA hoặc source vừa đổi.
# node docs/security-defense-demo/server.cjs build
node docs/security-defense-demo/server.cjs serve
```

## 2. E4-TC01 · Thu hồi phân công trong phiên đang mở

**Dữ liệu** STAFF ID `2`, `QA-E4-A`, sản phẩm `QA-E4-01`, mã `QA-E4-BOX12`, 1 hộp hệ số 12, tồn `100` đơn vị cơ sở, chưa có lịch sử. UUID đối chứng kết thúc `0101`, UUID bị từ chối kết thúc `0102`. Các UUID đầy đủ nằm trong log.

1. Quay màn hình STAFF ở **Nhập kho**, form sẵn sàng và điểm `QA-E4-A`. Bấm Enter. Công cụ gửi lượt đối chứng từ phiên STAFF đang mở, `GET /scan-points/my` trả `200`, `POST /stock-movements` trả `201`. Ghi lại tồn `112` và một dòng cho UUID `0101`.
2. Chrome chuyển qua cửa sổ ADMIN với hộp thoại **Sửa người dùng**. Quay phân công hiện tại. Bấm Enter. Công cụ chọn **Chưa phân công**, bấm **Lưu người dùng** và ghi `PUT /api/users/2/scan-points → 200`. Cửa sổ STAFF giữ cùng phiên. Danh sách **my** trả `200` với `[]`.
3. Bấm Enter từ mốc quyền đã thu hồi. Công cụ gửi một lượt mới từ chính phiên STAFF, rồi làm mới UI. Quay `403`, thông báo **Chưa được phân công điểm quét. Liên hệ ADMIN.**, nút nhập bị khóa, `sameSession: true`, `newLoginRequests: 0` và `deniedUuidCount: 0`. Tồn vẫn `112`. Lịch sử vẫn chỉ có dòng đối chứng.
4. Bấm Enter sau khi quay mốc DB. Công cụ dùng phiên ADMIN gọi route chính thức để cấp lại `QA-E4-A`, kiểm STAFF nhìn thấy lại điểm, rồi dọn đúng dòng đối chứng về tồn `100`, `0` dòng. Quay `grant_restored` và `fixture_ready`.

**PASS** khi đủ `201` trước thu hồi, `403` sau thu hồi với cùng phiên, tồn và lịch sử giữ nguyên tại mốc bị từ chối, cấp lại quyền thành công. **FAIL** nếu quyền cũ vẫn cho phép ghi, có dòng theo UUID bị từ chối, hoặc trạng thái dữ liệu/quyền lệch kỳ vọng.

## 3. E4-TC02 · Quyền đổi và đặt lại mật khẩu

**Dữ liệu** Ba vai trò QA. Công cụ sinh riêng giá trị không khớp, giá trị mới và giá trị để ADMIN đặt lại cho STAFF. Mọi thao tác đổi mật khẩu đi vào Auth mock cục bộ.

1. Với mỗi `ADMIN`, `STAFF`, `VIEWER`, quay trang **Cài đặt tài khoản**. Bấm Enter để công cụ gửi form với mật khẩu hiện tại sai. Quay `400` cùng thông báo tiếng Việt. Thêm một lần Enter để công cụ dùng đúng giá trị hiện tại, kiểm `200`, rồi quay browser về trang đăng nhập. Công cụ sẽ đăng nhập lại với giá trị mới để tiếp tục.
2. Với `STAFF` và `VIEWER`, quay trang **Bạn chưa có quyền truy cập** khi mở `/users` và log `PATCH .../password → 403`. Hai ca không hiển thị nút đặt lại và không ghi nhận request reset đến Auth mock.
3. Ở cửa sổ ADMIN, quay hộp thoại **Đặt lại mật khẩu** của STAFF. Công cụ thử gửi với ô xác nhận chưa chọn. Quay lời nhắc và `requests: 0`. Bấm Enter để đánh dấu xác nhận và gửi một `PATCH`. Quay `200`, ADMIN vẫn có phiên, Auth mock chỉ reset STAFF. Đăng nhập QA của STAFF với giá trị cũ nhận `400`, giá trị thay thế nhận `200`.
4. Quay `businessDbUnchanged: true` và các sự kiện audit đã lọc. Không mở trường mật khẩu hiện rõ, tab **Payload**, header Authorization, cookie, file cấu hình hoặc dữ liệu phiên trong ca này.

**PASS** khi cả ba vai trò chỉ đổi được mật khẩu cá nhân sau xác thực lại, STAFF/VIEWER bị chặn reset ở UI và API, ADMIN reset đúng đối tượng và dữ liệu nghiệp vụ giữ nguyên. **FAIL** nếu mật khẩu sai vẫn tới thao tác cập nhật, quyền reset lọt qua, thay đổi sai đối tượng/hồ sơ, hoặc response/log làm lộ thông tin xác thực.

## 4. E4-TC03 · CORS production và ranh giới Auth

1. Quay `NODE_ENV=production` và origin cho phép `https://127.0.0.1:4321` trong [cấu hình launcher](security-defense-demo/server.cjs). Browser mở trang `/qa-cors` ở origin này. Quay `OPTIONS 204` kèm `Access-Control-Allow-Origin` đúng origin và trang hiển thị đọc được `200` với vai trò VIEWER.
2. Bấm Enter. Quay preflight từ `https://127.0.0.1:4322` cũng có thể trả `204`, nhưng thiếu `Access-Control-Allow-Origin`. Trang Chrome báo `TypeError` và không đọc được phản hồi.
3. Bấm Enter. Quay ba đối chứng ở PowerShell. Origin đúng thiếu Bearer nhận `401`. VIEWER có Bearer gọi route ADMIN nhận `403`. HTTP client Node có Bearer hợp lệ gửi từ origin ngoài allowlist vẫn nhận `200`, response thiếu header cho phép origin.

**PASS** khi hai origin có hành vi trình duyệt khác nhau như trên và các đối chứng Auth đúng. **FAIL** nếu origin ngoài allowlist được browser đọc, origin cho phép thiếu header cần thiết, hoặc Auth/role guard cho phép request không đủ quyền. Khi thuyết minh, nêu rõ CORS kiểm việc trình duyệt đọc phản hồi, quyền vào API vẫn do authentication và authorization quyết định.

## 5. SQL đối chiếu, log và phục hồi QA

Trước khi chạy và tại mốc dừng TC01 có thể mở PowerShell thứ hai để lấy snapshot. Script xác minh loopback, port, marker/định danh cluster và TLS, rồi chạy [SQL chỉ đọc](security-defense-demo/snapshot.sql) trong `REPEATABLE READ READ ONLY`.

```powershell
Set-Location -LiteralPath 'D:\Project_CNNT'
node docs/security-defense-demo/database.cjs snapshot
```

So `assignment.active`, `inventory.quantity_base`, `inventory.updated_at` và các phần tử trong `transactions`. Đối chiếu snapshot sau lượt đối chứng với snapshot sau `403`. Các trường UUID, số gói, hệ số, lượng quy đổi, tồn trước/sau và `created_at` phải giống nhau. TC02 so snapshot trước/sau cả ca, gồm vai trò, grant, tồn và lịch sử.

Sau lượt quay, `verify.cjs` in bảng `results` và tên file JSON an toàn trong thư mục `D:\SmartWarehouse-Security-QA-D155A-2026-11-25\security-e42`. Nếu kết quả `FAIL`, giữ file để xác định mốc dừng. Lệnh dưới chỉ đặt lại dòng đối chứng khi grant đã active, còn đúng một giao dịch khớp fixture và tồn đang `112`. Dùng nếu TC01 bị dừng sau khi ghi lượt đối chứng nhưng trước bước dọn. Nếu grant vẫn inactive hoặc dữ liệu lệch, xem bằng chứng trước khi thực hiện thêm thao tác.

```powershell
node docs/security-defense-demo/database.cjs snapshot
# Chỉ dùng khi còn duy nhất dòng đối chứng TC01 và grant đã active.
# node docs/security-defense-demo/database.cjs reset-movement
```

Để đặt lại Auth mock và bộ đếm mật khẩu khi quay lại, dừng đúng dịch vụ E4.2 rồi mở lại `serve`. Lệnh `stop` chỉ gửi yêu cầu tới dịch vụ loopback E4.2. PostgreSQL QA và môi trường E1/E2 tiếp tục hoạt động.

```powershell
Set-Location -LiteralPath 'D:\Project_CNNT'
node docs/security-defense-demo/server.cjs stop
node docs/security-defense-demo/server.cjs serve
```

### Checklist trước khi kết thúc video

- [ ] Có địa chỉ loopback và tên database QA ở đầu video.
- [ ] TC01 có `201`, `403`, cùng phiên STAFF, mốc tồn/lịch sử trước và sau `403`, cùng quyền đã khôi phục.
- [ ] TC02 có vai trò, form, status `400/200/403`, hộp thoại ADMIN và audit đã lọc.
- [ ] TC03 có cả hai origin, header preflight, hành vi Chrome và đối chứng HTTP client.
- [ ] Lưu kết quả mỗi ca và nêu rõ Auth mock. Giữ video không chứa thông tin xác thực.

Xem [kết quả diễn tập E4.2](SECURITY_DEFENSE_VERIFICATION_REPORT.md) và [phạm vi audit E4.1](SECURITY_DEFENSE_READINESS_REPORT.md).
