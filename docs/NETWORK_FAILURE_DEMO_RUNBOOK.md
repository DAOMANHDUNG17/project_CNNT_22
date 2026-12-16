# E1.2 · Thực nghiệm mất kết nối và khôi phục giao dịch

**Workspace** `D:\Project_CNNT` · **Ngày chuẩn bị** 26/11/2026 (Asia/Bangkok)

| Thành phần | Địa chỉ hoặc dữ liệu sử dụng |
| --- | --- |
| Giao diện demo | `http://127.0.0.1:4310/stock-movement` trên Chrome |
| Backend | Các module NestJS, guard, DTO và dịch vụ nhập/xuất hiện tại, chạy sau gateway QA trên loopback |
| PostgreSQL | `127.0.0.1:55433`, database riêng `warehouse_network_e12`, PostgreSQL 17, TLS |
| Xác thực | Mock cục bộ cho đăng nhập và xác minh token. Backend tra tài khoản, vai trò và phân công thật trong PostgreSQL QA. |
| STAFF QA | `staff@warehouse-e12.example.test` / `E12-Demo-Staff!`, `user_id = 1`, tài khoản tổng hợp chỉ dùng trên địa chỉ QA ở trên |
| Phân công | `QA-E-SCAN`, điểm quét active duy nhất của STAFF |

Database được tạo trong cluster QA cũ, khôi phục **chỉ schema** từ archive QA đã rà soát và seed dữ liệu tổng hợp. Công cụ SQL xác minh tên database, địa chỉ/cổng loopback, TLS, phiên bản PostgreSQL, định danh cluster, thư mục dữ liệu và marker QA. Gateway gọi Backend loopback và giới hạn kết nối từ trang demo về cùng origin. Frontend build từ source hiện tại với cấu hình QA riêng. Hai ca giữ nguyên cách tạo UUID và nút retry của ứng dụng. [Audit E1.1](NETWORK_FAILURE_READINESS_REPORT.md) · [Guard cluster QA](security-qa/local-qa.cjs) · [Gateway QA](network-failure-demo/server.cjs)

**Mốc sẵn sàng đã đọc lúc 13:31:50 ICT** `QA-E-01` và `QA-E-02` đều có `inventory.quantity_base = 100`, `product_transaction_count = 0`. Snapshot được lưu tại `D:\SmartWarehouse-Security-QA-D155A-2026-11-25\network-e12-baseline.json`. Lượt diễn tập kỹ thuật trên Chrome headless đã kiểm tra E1 với Offline và E2 với cùng handler Playwright dùng khi quay. Cả hai fixture đã được đặt lại sau diễn tập. Đọc lại mốc trước khi quay và điền kết quả của lần thực nghiệm có video vào các ô bên dưới.

## 1. Mở môi trường và xác nhận mốc đầu

Mở PowerShell. Khối này kiểm tra database, đọc hai baseline và kiểm tra gateway đang chạy.

```powershell
Set-Location -LiteralPath 'D:\Project_CNNT'
$qaDemo = 'http://127.0.0.1:4310'
node docs/network-failure-demo/database.cjs verify
node docs/network-failure-demo/database.cjs snapshot E1
node docs/network-failure-demo/database.cjs snapshot E2
Invoke-RestMethod "$qaDemo/qa-control/status" -TimeoutSec 5 | ConvertTo-Json -Depth 8
```

Nếu database local đã dừng, chạy `node docs/security-qa/qa.cjs start` từ workspace. Lệnh khởi động kiểm tra định danh cluster QA. Nếu cần mở lại gateway, dùng một cửa sổ PowerShell riêng và giữ cửa sổ đó mở. Chờ dòng `QA READY` trước khi vào Chrome. Các lệnh dùng Node, PostgreSQL và dependency đã có sẵn.

```powershell
Set-Location -LiteralPath 'D:\Project_CNNT'
node docs/network-failure-demo/database.cjs setup
if ($LASTEXITCODE -ne 0) { throw 'QA database chưa sẵn sàng.' }
node docs/network-failure-demo/server.cjs
```

Mở Chrome ở cửa sổ ẩn danh mới để có phiên sạch. Mở `http://127.0.0.1:4310/stock-movement`, đăng nhập STAFF QA và kiểm tra điểm quét hiển thị `QA-E-SCAN`. Bắt đầu quay sau khi đăng nhập. Quan sát SQL từ PowerShell, độc lập với tab Chrome đang bật Offline.

```powershell
Start-Process -FilePath 'C:\Program Files\Google\Chrome\Application\chrome.exe' -ArgumentList '--incognito','http://127.0.0.1:4310/stock-movement'
```

## 2. E1 · Mất mạng trước khi gửi lượt xuất kho

**Mục tiêu** Xác nhận lần bấm khi Offline chưa tới Backend. Người dùng khôi phục kết nối, thử lại cùng UUID/payload và chỉ ghi một lượt xuất.

**Môi trường và dữ liệu** Chrome DevTools, gateway/NestJS QA và PostgreSQL QA ở mục 1. Vào tab **Xuất kho** với mã `QA-E-BOX24-A`, sản phẩm `QA-E-01`, 2 hộp, hệ số 24, điểm quét `QA-E-SCAN`. Tồn đầu `100`, số dòng lịch sử sản phẩm `0`. UUID được sinh ở nút xác nhận.

### Thao tác và kiểm tra Network

1. Chạy `snapshot E1` và đọc `movementPosts` từ trạng thái gateway để ghi mốc trước. Trong tab **Xuất kho** điền mã quét, số gói `2` rồi chờ xem trước hiện tồn 100 và lượng dự kiến xuất 48. Đợi nút **Xác nhận xuất kho** khả dụng.
2. Trong DevTools > **Network**, bật **Preserve log**, lọc `stock-movements`, chọn **Offline** trước khi bấm **Xác nhận xuất kho**. Bấm một lần ngay sau khi bật Offline. Quay lỗi, cảnh báo **Lượt xuất đang được giữ để thử lại**, các ô bị khóa và việc chưa có **Đã xuất kho**. Nếu UI chưa kịp bấm vì GET phân công bị lỗi, về **No throttling**, làm mới phân công rồi quay lại từ bước 1.
3. Nếu Network có dòng POST lỗi, ghi trạng thái lỗi và **Payload**. Nếu dòng POST không cung cấp body, mở **Application > Session Storage > http://127.0.0.1:4310**, chọn `warehouse:pending-stock-out:1` và ghi đủ năm trường của `payload`, gồm UUID. Tiếp tục giữ tab này. Dùng lệnh dưới để kiểm chứng **trước khi khôi phục hoặc retry**. Kỳ vọng `movementPosts` bằng mốc trước, không có sự kiện cho UUID này, `uuid_count = 0`, số dòng theo sản phẩm `0`, tồn `100` và `updated_at` giữ nguyên.
4. Về **No throttling**. Nếu nút retry bị khóa do lỗi dữ liệu phân công, dùng **Làm mới**. Quan sát chưa có POST mới, rồi bấm **Thử lại lượt xuất** một lần. Network phải hiện `201`, tab **Response** có `is_duplicate: false`, tab **Payload** giữ nguyên UUID, mã, điểm, chiều `OUT` và 2 gói. Giao diện hiện **Đã xuất kho**.
5. Chạy lại lệnh SQL và kiểm `movementPosts` tăng 1 so với trước. `uuid_count = 1`, tổng dòng của sản phẩm `1`, tồn `52`, bản ghi có `inventory_before = 100`, `inventory_after = 52`, `quantity_base = 48`, chiều `OUT`, 2 gói và hệ số 24.

```powershell
Set-Location -LiteralPath 'D:\Project_CNNT'
$qaDemo = 'http://127.0.0.1:4310'
$e1Uuid = Read-Host 'Dan UUID E1 tu Payload hoac Session Storage'
node docs/network-failure-demo/database.cjs snapshot E1 $e1Uuid
Invoke-RestMethod "$qaDemo/qa-control/status" | ConvertTo-Json -Depth 8
# Sau khi bấm Thử lại, chạy lại hai lệnh trên với cùng $e1Uuid.
```

| Mốc E1 | Kỳ vọng | Kết quả thực tế |
| --- | --- | --- |
| Trước xác nhận | Tồn 100, tổng dòng 0, lưu `movementPosts` | |
| Offline, trước retry | Lỗi UI và pending, không báo thành công, gateway không nhận POST, tồn 100, UUID có 0 dòng | |
| Khôi phục, trước khi bấm thử lại | Vẫn chưa có POST mới | |
| Sau retry | Body đúng 5 trường như lượt đầu, `201 / false`, tồn 52, UUID có đúng 1 dòng, tổng dòng 1 | |

**PASS** khi có đủ bằng chứng ở cả bốn mốc và số lượng khớp. **FAIL** nếu UI báo thành công khi Offline, có POST/ghi tồn trước retry, UUID hoặc body bị đổi, hoặc retry không tạo đúng một giao dịch hợp lệ. Ghi **chưa đủ bằng chứng** nếu bỏ sót mốc trước retry hoặc thiếu payload để so.

**Checklist quay E1**

- [ ] Quay baseline 100 và 0 dòng cùng mã sản phẩm/đơn vị.
- [ ] Quay DevTools được bật Offline trước lần xác nhận.
- [ ] Quay lỗi, form khóa, UUID đã giữ, gateway và SQL trước retry.
- [ ] Quay No throttling, nút thử lại, payload so sánh, response `201 / false`.
- [ ] Quay tồn 52, dòng `OUT` đúng UUID và `100 → 52`.

## 3. E2 · Backend commit lượt nhập, Playwright bỏ phản hồi

**Mục tiêu** Xác nhận PostgreSQL đã ghi giao dịch trước khi Frontend có kết quả. Gửi lại đúng nội dung trả `200` với giao dịch gốc và tồn giữ nguyên.

**Môi trường và dữ liệu** Cùng stack QA, dùng cửa sổ Chrome do công cụ E2 mở. Giữ **No throttling** suốt ca. Vào tab **Nhập kho** với mã `QA-E-BOX24-B`, sản phẩm `QA-E-02`, 2 hộp, hệ số 24, điểm quét `QA-E-SCAN`, tồn đầu `100`, tổng dòng `0`. Playwright chặn POST đầu tiên khớp ca E2 trong tab đó, gửi nguyên request qua gateway đến NestJS và đọc phản hồi thật. Khi nhận `201 / false` và đúng UUID, nó làm request gốc trong Chrome lỗi kết nối trước khi code của form nhận phản hồi. Các POST sau đi qua bình thường. Kiểm chứng bằng SQL độc lập trước retry. Chrome Offline chỉ dùng cho E1. [Công cụ E2](network-failure-demo/e2-browser.cjs)

### Thao tác và kiểm tra Network

1. Chạy khối lệnh dưới trong một cửa sổ PowerShell riêng để mở Chrome có công cụ E2. Quay baseline tồn 100, 0 dòng và dòng `E2 ARMED`. Đăng nhập STAFF QA, giữ DevTools > **Network** ở **No throttling**, bật **Preserve log**, lọc `stock-movements`. Điền form nhập, chọn 2 hộp, đợi xem trước. Dùng đúng tab do công cụ mở.

```powershell
Set-Location -LiteralPath 'D:\Project_CNNT'
node docs/network-failure-demo/database.cjs snapshot E2
node docs/network-failure-demo/e2-browser.cjs
```

2. Bấm **Xác nhận nhập kho** đúng một lần. Quay lỗi Network, dự kiến `net::ERR_CONNECTION_RESET`, cùng UI báo lỗi và cảnh báo **Lượt nhập đang được giữ để thử lại**, chưa có **Đã nhập kho**. Cửa sổ PowerShell chạy công cụ phải in `E2_RESPONSE_DROPPED` với `status = 201`, `is_duplicate = false` và UUID. Payload nằm trong sự kiện `post_received` của gateway hoặc key `warehouse:pending-stock-in:1` trên tab form. Dùng một cửa sổ PowerShell khác để đối chiếu.

```powershell
Set-Location -LiteralPath 'D:\Project_CNNT'
$qaDemo = 'http://127.0.0.1:4310'
$e2Uuid = Read-Host 'Dan UUID tu dong E2_RESPONSE_DROPPED'
node docs/network-failure-demo/database.cjs snapshot E2 $e2Uuid
(Invoke-RestMethod "$qaDemo/qa-control/status").events |
    Where-Object { $_.uuid -eq $e2Uuid -or $_.payload.transaction_id -eq $e2Uuid } |
    ConvertTo-Json -Depth 6
```

3. **Trước retry**, SQL phải hiện tồn `148`, `uuid_count = 1`, tổng dòng `1`, bản ghi `IN`, 2 hộp × 24, lượng `48`, `inventory_before = 100`, `inventory_after = 148`. Gateway phải có đúng một `post_received` và một `upstream_response` `201` cho UUID này. Ghi `created_at` và `inventory.updated_at`. Nếu công cụ báo `E2_FAULT_NOT_INJECTED` hoặc `E2_OUTCOME_UNKNOWN`, ghi ca chưa xác lập được giả lập và kiểm tra SQL trước khi thao tác tiếp.
4. Bấm **Thử lại lượt nhập** đúng một lần. Network phải hiện `200`, Response có `is_duplicate: true` và `data.transaction_id` đúng UUID. So hai body nguyên vẹn, từ hai sự kiện `post_received` của cùng UUID. UI báo **Đã nhập kho** và hiển thị UUID gốc.
5. Đọc lại SQL và gateway. Tồn vẫn `148`, đúng 1 dòng theo UUID và theo sản phẩm, `created_at`, `inventory.updated_at` và snapshot đều khớp mốc trước retry.

```powershell
node docs/network-failure-demo/database.cjs snapshot E2 $e2Uuid
(Invoke-RestMethod "$qaDemo/qa-control/status").events |
    Where-Object { $_.uuid -eq $e2Uuid -or $_.payload.transaction_id -eq $e2Uuid } |
    ConvertTo-Json -Depth 6
```

| Mốc E2 | Kỳ vọng | Kết quả thực tế |
| --- | --- | --- |
| Trước xác nhận | Tồn 100, tổng dòng 0, cửa sổ E2 báo `E2 ARMED` | |
| Sau lỗi, trước retry | `E2_RESPONSE_DROPPED` với `201 / false` và đúng UUID, gateway nhận một POST, UI báo lỗi, tồn 148, UUID có 1 dòng | |
| Sau retry | Cùng UUID/payload, `200 / true`, gateway có hai POST cùng UUID, tồn 148, đúng 1 dòng, snapshot và thời gian giữ nguyên | |

**PASS** khi quay được cả HTTP upstream `201`, SQL đã commit trước retry và HTTP `200` với tồn và dòng gốc giữ nguyên. **FAIL** nếu retry đổi UUID/payload, tạo thêm dòng, tăng tồn lần hai hoặc trả kết quả khác giao dịch gốc. Ghi **chưa đủ bằng chứng** nếu không thấy upstream `201` hoặc không đọc SQL trước retry.

**Checklist quay E2**

- [ ] Quay baseline 100 và 0 dòng, Chrome No throttling, công cụ báo `E2 ARMED`.
- [ ] Quay lỗi Network, cảnh báo pending và dòng `E2_RESPONSE_DROPPED` với `201 / false`.
- [ ] Quay SQL trước retry có 1 dòng đúng UUID và tồn 148.
- [ ] Quay thao tác thử lại và hai payload giống nhau, `200 / true`, UI hiện kết quả.
- [ ] Quay SQL sau retry giữ nguyên số dòng, `created_at` và tồn 148.

## 4. Đối chiếu chỉ đọc và đặt lại dữ liệu QA

Lệnh `snapshot` chạy [SQL đối chiếu](network-failure-demo/snapshot.sql) trong transaction `REPEATABLE READ READ ONLY` trên đúng `warehouse_network_e12`. Kết quả gồm tồn hiện tại, tổng giao dịch của sản phẩm, số dòng đúng UUID và các trường của bản ghi thật. Khi gọi không kèm UUID, `uuid_count` là `null` vì chưa có UUID để tra. Dùng tổng dòng theo sản phẩm để phát hiện giao dịch thừa với UUID khác. `updated_at` và `created_at` hỗ trợ đối chiếu E2 trước/sau retry.

Chỉ đặt lại sau khi đã lưu video, lưu UUID và đóng các tab QA có lượt đang giữ. Mỗi lệnh `reset` xác minh cụm local, khóa sản phẩm và tồn, kiểm đúng một giao dịch khớp UUID, sản phẩm, STAFF, điểm quét, loại, 2 hộp, hệ số và tồn trước/sau. Trong một transaction, lệnh xóa đúng bản ghi đã chỉ định và đưa tồn về `100`. Các mốc `updated_at` sẽ phản ánh lần reset. Nếu có giao dịch khác hoặc mốc tồn khác dự kiến, công cụ báo lỗi và giữ dữ liệu để kiểm tra.

```powershell
Set-Location -LiteralPath 'D:\Project_CNNT'
$qaCase = Read-Host 'Nhap E1 hoac E2'
$qaUuid = Read-Host 'Dan UUID da ghi trong video'
node docs/network-failure-demo/database.cjs reset $qaCase $qaUuid
node docs/network-failure-demo/database.cjs snapshot $qaCase
```

Kỳ vọng sau reset `quantity_base = 100`, `product_transaction_count = 0`, và `uuid_count = 0` trong kết quả `reset`. Khi quay lại E2, đóng cửa sổ Chrome do công cụ mở, đọc baseline mới rồi chạy lại `e2-browser.cjs`. Đọc theo UUID và `attempt` của lần quay hiện tại vì gateway có thể còn sự kiện của lần trước.

Trong video chỉ mở Network **Payload/Response** cần thiết, tránh chụp header Authorization, token, cookie, thông tin kết nối database hoặc dữ liệu ngoài QA. Cả E1 và E2 sử dụng dịch vụ local, ghi vào database demo riêng. [Quy trình KT2](KT2_SIMPLE_DEMO_GUIDE.md) · [Đối chiếu và cô lập KT3](KT3_QA_RUNBOOK.md)
