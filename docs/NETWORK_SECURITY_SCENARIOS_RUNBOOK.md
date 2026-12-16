# Kịch bản thực nghiệm · Mất kết nối và Bảo mật

**Hệ thống** Smart Warehouse · **Ngày soạn** 16/12/2026 · **Phạm vi** 6 kịch bản mạng (N1–N6) và 11 kịch bản bảo mật (S1–S11)

Mỗi kịch bản gồm mục tiêu, chuẩn bị, các bước, kết quả kỳ vọng, bằng chứng cần thu và tiêu chí PASS/FAIL. Các kịch bản chạy được trên môi trường local: frontend `http://localhost:5173`, backend `http://localhost:3000/api`, trình duyệt Chrome.

> **Cảnh báo dữ liệu.** Backend local hiện dùng **chung database Supabase với bản deploy**. Các kịch bản đánh dấu **[GHI DỮ LIỆU]** sẽ tạo giao dịch thật và thay đổi tồn kho thật. Chỉ dùng một **sản phẩm thử nghiệm riêng** (ví dụ mã `TEST-DEMO`, có một đơn vị đóng gói và mã quét riêng) hoặc dùng môi trường QA tách biệt như trong [NETWORK_FAILURE_DEMO_RUNBOOK.md](NETWORK_FAILURE_DEMO_RUNBOOK.md). Ghi lại tồn trước và sau mỗi kịch bản.

## 0. Chuẩn bị chung

### 0.1 Tài khoản

| Vai trò | Dùng cho | Yêu cầu |
| --- | --- | --- |
| ADMIN | S1, S5, S8, quản lý chung | Có quyền ở ít nhất một điểm quét |
| STAFF | N1–N6, S1–S4, S5 | Được cấp **đúng một** điểm quét, ví dụ `SCAN-01` |
| VIEWER | S1 | Không cần điểm quét |

Mở mỗi tài khoản trong **một cửa sổ Chrome ẩn danh riêng** để các phiên không lẫn vào nhau.

### 0.1b Dữ liệu thử (làm một lần, bằng tài khoản ADMIN)

1. **Sản phẩm & đơn vị** → **Thêm sản phẩm**: mã `TEST-DEMO`, tên `Sản phẩm thử nghiệm`, đơn vị cơ sở `cái`.
2. Thêm 2 đơn vị đóng gói cho `TEST-DEMO`:
   - Đơn vị cơ sở `cái`, hệ số `1`, mã quét `TEST-DEMO-1`.
   - Đơn vị `hộp`, hệ số `10`, mã quét `TEST-DEMO-H10`.
3. Nhập kho `TEST-DEMO-H10` × 10 gói để có tồn ban đầu **100 cái** (cần cho các kịch bản xuất kho).
4. Kiểm tra STAFF dùng để thử đang được cấp **đúng một** điểm quét, ghi lại điểm đó (gọi là `<ĐIỂM_CỦA_STAFF>`) và một điểm **khác** (`<ĐIỂM_KHÁC>`).

Sau khi demo xong: ngừng hoạt động `TEST-DEMO` (đưa tồn về 0 bằng một lượt xuất trước) để không lẫn vào báo cáo tồn kho thật.

### 0.2 Công cụ gọi API từ trình duyệt (dùng cho S1–S7, S9)

Đăng nhập tài khoản cần thử, mở DevTools (F12), chọn tab **Console** rồi dán đoạn sau. Đoạn này lấy token của **chính phiên đang đăng nhập**, không cần biết mật khẩu hay khóa bí mật nào.

```js
const k = Object.keys(localStorage).find(k => /^sb-.*-auth-token$/.test(k));
const token = JSON.parse(localStorage.getItem(k)).access_token;
const api = 'http://localhost:3000/api';
const call = (method, path, body, t = token) => fetch(api + path, {
  method, headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' },
  body: body && JSON.stringify(body),
}).then(async r => { const res = { status: r.status, body: await r.json().catch(() => null) }; console.table([{ method, path, status: r.status }]); return res; });
```

### 0.3 Câu SQL đối chiếu (chỉ đọc)

Chạy trong **Supabase Dashboard → SQL Editor**:

```sql
-- Tồn hiện tại và số giao dịch của sản phẩm thử nghiệm
SELECT i.product_id, i.quantity_base, i.updated_at,
       (SELECT count(*) FROM stock_transactions t WHERE t.product_id = i.product_id) AS so_giao_dich
FROM inventory i WHERE i.product_id = 'TEST-DEMO';

-- Số dòng của một UUID giao dịch (kỳ vọng 0 hoặc 1, không bao giờ 2)
SELECT count(*) AS so_dong, min(created_at) AS luc_ghi FROM stock_transactions
WHERE transaction_id = '<dán UUID>';
```

### 0.4 Cách lấy UUID của lượt đang chờ

DevTools → **Application** → **Session Storage** → `http://localhost:5173` → khóa `warehouse:pending-stock-in:<user_id>` (hoặc `pending-stock-out`) → trường `payload.transaction_id`.

---

## Phần A · Kịch bản mất kết nối

Cơ chế được kiểm chứng:

1. **Mạng ổn định thì không hiện gì.** Khi có sự cố, **một thông báo trượt xuống từ phía trên và tự tắt sau khoảng 5 giây**, mỗi sự cố chỉ báo một lần: đỏ "Mất kết nối mạng" khi trình duyệt offline, vàng "Kết nối hiện tại đang không ổn định" khi request lỗi mạng, quá thời gian chờ hoặc chậm hơn 5 giây.
2. **Xác nhận phục hồi bằng máy chủ:** khi có sự cố, trình duyệt gọi `GET /api/health` mỗi 5 giây. Chỉ khi máy chủ trả lời mới coi là đã kết nối lại.
3. **Lượt nhập/xuất chờ:** nội dung và UUID được lưu **trước** khi gửi. Gặp lỗi thì giữ nguyên, khóa form và đổi nút thành **Thử lại**.
4. **Thông báo yêu cầu thực hiện lại:** khi kết nối trở lại mà **còn lượt chờ**, hiện thông báo "Đã kết nối lại — hãy thực hiện lại lượt đang chờ" (khoảng 5 giây), liệt kê từng lượt và có nút **Mở trang nhập/xuất**. Không còn lượt chờ thì không thông báo gì.
5. **Giới hạn chờ khi ghi:** request ghi bị hủy sau 15 giây để nút không quay mãi.
6. **Chống ghi hai lần:** thử lại dùng đúng UUID cũ. Nếu lần đầu thực ra đã ghi, máy chủ trả `200` kèm `is_duplicate: true` và không cộng tồn lần nữa.

### N1 · Mất mạng khi đang thao tác (chưa gửi gì)

**Mục tiêu:** người dùng được báo ngay khi mất mạng và khi có mạng lại.
**Chuẩn bị:** STAFF ở trang **Quản lý nhập/xuất kho**, DevTools mở tab **Network**.

| Bước | Thao tác | Kỳ vọng |
| --- | --- | --- |
| 1 | Ô throttling chọn **Offline** | Trong khoảng 1 giây, **một thông báo đỏ "Mất kết nối mạng" trượt xuống** từ phía trên |
| 2 | Chờ khoảng 5 giây | Thông báo tự tắt, **không hiện lại** dù vẫn đang offline |
| 3 | Chọn lại **No throttling** | **Không có thông báo nào** vì không còn lượt chờ. Tab Network có request `health` trả `200` |

**Bằng chứng:** ảnh chụp ở bước 1, video ngắn bước 2, dòng `health` trong tab Network ở bước 3.
**PASS** khi đủ 3 kỳ vọng. **FAIL** nếu không có thông báo khi mất mạng, thông báo lặp lại liên tục, hoặc có thông báo khi mạng ổn định.

### N2 · Mất mạng ngay lúc bấm "Xác nhận nhập kho" [GHI DỮ LIỆU]

**Mục tiêu:** lượt nhập không bị mất và không bị ghi hai lần. Người dùng được nhắc thực hiện lại khi có mạng.

| Bước | Thao tác | Kỳ vọng |
| --- | --- | --- |
| 1 | Chạy SQL 0.3, ghi **tồn trước = T** và số giao dịch = G | |
| 2 | Tab **Nhập kho**: chọn điểm quét, nhập mã quét `TEST-DEMO`, số gói `2`. Chờ phần xem trước | Nút **Xác nhận nhập kho** bật |
| 3 | Bật **Offline**, rồi bấm **Xác nhận nhập kho** đúng một lần | Thông báo đỏ "Mất kết nối mạng" (5 giây). Khung vàng **"Lượt nhập đang được giữ để thử lại"**. Thông báo lỗi "Không nhận được phản hồi từ máy chủ…". Form bị khóa, nút đổi thành **Thử lại lượt nhập**. **Không** hiện "Đã nhập kho" |
| 4 | Lấy UUID theo mục 0.4. Chạy SQL 0.3 với UUID đó | `so_dong = 0`, tồn vẫn = T |
| 5 | Chọn **No throttling** | Thông báo vàng **"Đã kết nối lại — hãy thực hiện lại lượt đang chờ"**, liệt kê "Nhập kho · mã TEST-DEMO · 2 gói" và nút **Mở trang nhập/xuất**. **Chưa** có POST mới trong tab Network |
| 6 | Bấm **Mở trang nhập/xuất**, rồi **Thử lại lượt nhập** | POST `201`, Payload giữ **đúng UUID** ở bước 4. Hiện **"Đã nhập kho"** |
| 7 | Chạy SQL 0.3 | `so_dong = 1`, tồn = T + (2 × hệ số), số giao dịch = G + 1 |

**PASS** khi đủ 7 mốc. **FAIL** nếu báo thành công khi offline, có ghi trước khi bấm thử lại, UUID bị đổi, hoặc `so_dong` khác 1.

### N3 · Mất mạng khi xuất kho rồi tải lại trang [GHI DỮ LIỆU]

**Mục tiêu:** lượt chờ không mất khi người dùng lỡ tải lại trang (F5).

1. Tab **Xuất kho**, mã `TEST-DEMO`, `1` gói. Bật **Offline** rồi bấm **Xác nhận xuất kho**. Kỳ vọng giống N2 bước 3.
2. Vẫn Offline, bấm **F5**. Trang không tải được vì đang offline. Đây là hành vi bình thường của trình duyệt.
3. Chọn **No throttling** rồi bấm F5 lần nữa. Trang tải lại, form xuất kho **vẫn giữ lượt chờ** (cùng mã và số gói), nút hiện **Thử lại lượt xuất**.
4. Bấm **Thử lại**, kiểm SQL: `so_dong = 1`, tồn giảm đúng 1 lần.

**Lưu ý:** lượt chờ nằm trong `sessionStorage`, nên **đóng hẳn tab** sẽ mất lượt chờ. Đây là giới hạn có chủ đích để lượt chờ không lan sang phiên hay tab khác. Cần ghi điều này vào báo cáo.

### N4 · Mạng chập chờn: chậm và quá thời gian chờ [GHI DỮ LIỆU]

**Mục tiêu:** hệ thống phát hiện kết nối "không ổn định" khi mạng vẫn còn nhưng rất chậm. Với trường hợp nguy hiểm nhất (máy chủ **đã ghi** nhưng phản hồi không về kịp), thử lại cũng không ghi hai lần.

**Chuẩn bị:** DevTools → Network → throttling → **Add…** để tạo 2 profile:
- `Cham-6s`: Latency **6000** ms
- `Treo-16s`: Latency **16000** ms

| Bước | Thao tác | Kỳ vọng |
| --- | --- | --- |
| 1 | Chọn `Cham-6s`, bấm **Làm mới** trên trang | Dữ liệu tải chậm. Sau đó **thông báo vàng "Kết nối hiện tại đang không ổn định"** trượt xuống, tự tắt sau khoảng 5 giây |
| 2 | Chọn **No throttling**, bấm **Làm mới** | Không có thông báo mới |
| 3 | Chọn `Treo-16s`, nhập kho `TEST-DEMO` 1 gói, bấm **Xác nhận** | Sau khoảng 15 giây: lỗi **"Yêu cầu quá thời gian chờ"**, lượt được giữ, có thông báo vàng |
| 4 | Chạy SQL với UUID (mục 0.4) | `so_dong` có thể là **0 hoặc 1**, vì request có thể đã tới máy chủ và được ghi. Đây chính là tình huống "không rõ kết quả" |
| 5 | Chọn **No throttling** → có thông báo yêu cầu thực hiện lại → bấm **Thử lại** | Nếu bước 4 = 1: phản hồi **`200`, `is_duplicate: true`**, tồn **không đổi thêm**. Nếu bước 4 = 0: phản hồi **`201`** |
| 6 | Chạy SQL | `so_dong = 1` trong mọi trường hợp |

**PASS** khi bước 6 luôn bằng 1 và tồn chỉ thay đổi đúng một lần.

### N5 · Mất mạng thật (tắt Wi-Fi hoặc rút cáp)

Lặp lại N2 nhưng **tắt Wi-Fi của máy** thay vì dùng DevTools. Mục đích là chứng minh cơ chế hoạt động với sự kiện mạng thật của hệ điều hành chứ không chỉ với giả lập. Lưu ý backend local chạy trên cùng máy nên `localhost` vẫn gọi được. Kịch bản này **chỉ có ý nghĩa khi dùng bản deploy** (frontend Vercel và backend cloud), hoặc khi backend chạy trên một máy khác trong mạng LAN.

### N6 · Máy chủ ngừng hoạt động nhưng mạng vẫn còn

**Mục tiêu:** phân biệt "mất mạng" với "máy chủ không phản hồi".

1. Đang ở trang Tồn kho, **dừng backend** (Ctrl+C ở cửa sổ chạy `npm run start:dev`).
2. Bấm **Làm mới**. Kỳ vọng: **thông báo vàng "không ổn định"** chứ không phải đỏ, vì trình duyệt vẫn có mạng. Tab Network có request `health` lặp lại mỗi 5 giây và đều lỗi.
3. Chạy lại backend. Trong tối đa 5 giây, request `health` trả `200` và trang tải dữ liệu bình thường. Nếu đang có lượt chờ thì hiện thông báo yêu cầu thực hiện lại.

---

## Phần B · Kịch bản bảo mật

### S1 · Leo thang đặc quyền qua API

**Mục tiêu:** STAFF và VIEWER không thực hiện được thao tác của ADMIN, kể cả khi bỏ qua giao diện và gọi thẳng API.

Đăng nhập **STAFF**, dán công cụ 0.2, chạy:

```js
// ID 999999 không tồn tại: nếu lỡ chạy bằng ADMIN cũng chỉ nhận 404, không làm hỏng dữ liệu thật.
await call('POST', '/scan-points', { scan_point_id: 'HACK-01', point_name: 'Điểm giả' });
await call('DELETE', '/users/999999');
await call('POST', '/products', { product_id: 'HACK', product_name: 'x', base_unit: 'cái' });
await call('PUT', '/users/999999/scan-points', { scan_point_ids: ['SCAN-01', 'SCAN-02'] });
```

**Kỳ vọng:** cả 4 lệnh đều trả **`403`**. Lặp lại với **VIEWER**, cũng đều `403`. Kiểm tra lại bằng tài khoản ADMIN: không có điểm quét `HACK-01`, không có sản phẩm `HACK`.
**Bằng chứng:** ảnh `console.table` và danh sách điểm quét sau khi thử.

### S2 · Truy cập trực tiếp đường dẫn trang quản trị

STAFF gõ vào thanh địa chỉ `http://localhost:5173/users`, rồi `/scan-points`.
**Kỳ vọng:** đường dẫn giữ nguyên nhưng nội dung là trang **403 · Không có quyền truy cập**, không tải dữ liệu người dùng hay điểm quét. Menu bên trái không có hai mục này. Kịch bản này kết hợp với S1 để chứng minh: dù giao diện có bị vượt qua thì API vẫn chặn.

### S3 · Giả mạo điểm quét [GHI DỮ LIỆU khi PASS sai]

**Mục tiêu:** STAFF chỉ được cấp `<ĐIỂM_CỦA_STAFF>` không thể ghi giao dịch dưới danh nghĩa `<ĐIỂM_KHÁC>`.

```js
const mine = '<ĐIỂM_CỦA_STAFF>', other = '<ĐIỂM_KHÁC>';   // ví dụ 'SCAN-01' và 'SCAN-02'
const body = { transaction_id: crypto.randomUUID(), scan_code: 'TEST-DEMO-1', movement_type: 'IN', quantity_packages: 1 };
await call('POST', '/stock-movements', { ...body, scan_point_id: other });   // khai sai điểm
await fetch(api + '/stock-movements?station=' + other, { method: 'POST',        // giả gợi ý điểm qua query/header
  headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', 'X-VLAN': '20' },
  body: JSON.stringify({ ...body, transaction_id: crypto.randomUUID() }) }).then(r => r.json());
```

**Kỳ vọng:** lệnh 1 trả **`403`** và không ghi gì. Lệnh 2 được ghi (1 cái) nhưng giao dịch mang **`scan_point_id = <ĐIỂM_CỦA_STAFF>`** (điểm thật trong database). Máy chủ bỏ qua `station` và `X-VLAN` do client gửi.

### S4 · Phát lại và sửa nội dung giao dịch [GHI DỮ LIỆU]

**Mục tiêu:** gửi lại một giao dịch không làm tồn thay đổi lần nữa. Giữ UUID cũ nhưng sửa nội dung thì bị từ chối.

```js
const tx = { transaction_id: crypto.randomUUID(), scan_code: 'TEST-DEMO-1', scan_point_id: '<ĐIỂM_CỦA_STAFF>', movement_type: 'IN', quantity_packages: 1 };
await call('POST', '/stock-movements', tx);                              // 201, is_duplicate false
await call('POST', '/stock-movements', tx);                              // 200, is_duplicate true
await call('POST', '/stock-movements', { ...tx, quantity_packages: 50 }); // 409
await call('POST', '/stock-movements', { ...tx, movement_type: 'OUT' });  // 409
```

**Kỳ vọng:** đúng các mã trạng thái ghi ở cuối mỗi dòng. SQL với UUID này cho `so_dong = 1`, tồn chỉ tăng **1 gói**.

### S5 · Khóa tài khoản giữa phiên làm việc

1. STAFF đang ở trang nhập/xuất (cửa sổ A).
2. ADMIN (cửa sổ B) vào **Quản lý người dùng** và bấm **Khóa** tài khoản STAFF.
3. Ở cửa sổ A, STAFF bấm **Làm mới** hoặc thử xác nhận nhập kho.

**Kỳ vọng:** bị chặn **ngay ở request kế tiếp** (`403`), không phải chờ token hết hạn. ADMIN **Mở khóa** thì STAFF dùng lại được. Biến thể: ADMIN thu hồi điểm quét thay vì khóa tài khoản → STAFF không xác nhận được nữa và có thông báo về điểm quét.

### S6 · Token giả mạo hoặc thiếu token

```js
await call('GET', '/users', null, '');                         // thiếu token → 401
await call('GET', '/products', null, token.slice(0, -2) + 'xx'); // sửa chữ ký → 401
await call('GET', '/products', null, 'eyJhbGciOiJub25lIn0.eyJzdWIiOiJ4In0.'); // alg=none → 401
```

**Kỳ vọng:** cả 3 đều **`401`**. Backend kiểm chữ ký bằng khóa công khai của Supabase và chỉ chấp nhận thuật toán ES256/RS256.

### S7 · Chèn mã độc vào dữ liệu nhập (SQL Injection, XSS, Excel Injection) [GHI DỮ LIỆU]

| Thử | Cách làm | Kỳ vọng |
| --- | --- | --- |
| SQL Injection | Ô tìm kiếm **Quản lý người dùng** nhập `' OR 1=1 --`. Ô lọc mã sản phẩm ở **Lịch sử giao dịch** nhập `x' OR '1'='1` | Không trả về toàn bộ dữ liệu, không có lỗi SQL. Chuỗi được tìm như văn bản thường |
| XSS lưu trữ | ADMIN tạo sản phẩm thử `TEST-XSS` tên `<img src=x onerror=alert(1)>` | Trang Sản phẩm, Tồn kho và Lịch sử hiển thị **nguyên chuỗi**, **không** bật hộp `alert` |
| Excel/CSV Injection | Đổi tên sản phẩm thử thành `=HYPERLINK("http://example.com","Bam vao day")`, rồi **Xuất** ở trang Tồn kho và mở file | Ô tên sản phẩm là **văn bản**, không thành công thức hay liên kết |

Sau khi thử: chuyển `TEST-XSS` sang ngừng hoạt động.

### S8 · Bảo toàn lịch sử khi xóa người dùng

1. ADMIN bấm **Xóa** một STAFF **đã có giao dịch**. Kỳ vọng: từ chối với thông báo "…đã có giao dịch nhập/xuất nên không thể xóa…".
2. Chứng minh lớp bảo vệ ở database, trong SQL Editor:

```sql
BEGIN;
DELETE FROM public.users WHERE user_id = <id STAFF có giao dịch>;  -- kỳ vọng lỗi 23503 (foreign key)
ROLLBACK;
```

3. ADMIN thử xóa **chính mình**: nút Xóa không hiện ở dòng của mình. Gọi API `call('DELETE', '/users/<id của mình>')` → `400`.

### S9 · Gửi request dồn dập (kiểm tra chống lạm dụng)

```js
const results = await Promise.all(Array.from({ length: 100 }, () => fetch(api + '/products', { headers: { Authorization: 'Bearer ' + token } }).then(r => r.status)));
console.log(results.reduce((m, s) => (m[s] = (m[s] ?? 0) + 1, m), {}));
```

**Hiện trạng dự kiến: FAIL.** Cả 100 request đều trả `200`, vì hệ thống **chưa có giới hạn tần suất cho toàn bộ API**. Hiện chỉ có giới hạn đổi mật khẩu: 5 lần / 15 phút. Kịch bản này dùng để **ghi nhận lỗ hổng**. Sau khi bổ sung `@nestjs/throttler`, chạy lại phải thấy một phần request trả **`429`**.

Kiểm tra giới hạn hiện có: thử đổi mật khẩu sai 6 lần liên tiếp ở trang **Cài đặt**. Từ lần thứ 6 phải bị chặn và báo thử lại sau.

### S10 · Nhật ký ghi lại hành vi đáng ngờ

**Mục tiêu:** mọi lần vượt quyền và đăng nhập sai đều để lại dấu vết, Admin tra được.

1. Chạy **S1** bằng tài khoản STAFF. Giao diện chặn đường dẫn **không** tạo nhật ký vì không có request nào tới máy chủ. Chỉ lời gọi API trực tiếp mới bị ghi.
2. Ở màn hình đăng nhập, nhập **sai mật khẩu 3 lần** cho một tài khoản có thật và 1 lần cho email không tồn tại.
3. ADMIN khóa một STAFF (S5). STAFF đó bấm **Làm mới**.
4. ADMIN mở **Nhật ký hệ thống**, chọn bộ lọc **Truy cập bị từ chối** rồi **Đăng nhập / đăng xuất**.

**Kỳ vọng:**
- Các dòng **Truy cập bị từ chối** ghi đúng nhân viên, đúng API (`POST /api/scan-points`, `DELETE /api/users/999999`…), lý do "Vai trò không đủ quyền", có IP.
- Lần thử của tài khoản bị khóa ghi lý do "Tài khoản đang bị khóa".
- Mỗi lần sai mật khẩu là một dòng **Đăng nhập thất bại** ghi email và "lần N từ IP này". Email không tồn tại có ghi chú "(không khớp tài khoản nào)", nhưng màn hình đăng nhập **không** tiết lộ điều này cho người thử.
- Cùng một API bị gọi liên tục chỉ ghi **1 dòng mỗi 30 giây** (chống làm ngập nhật ký).

### S11 · Nhật ký không thể sửa hay xóa

**Mục tiêu:** kể cả người có quyền database cũng không xóa được dấu vết qua câu lệnh thông thường.

Trong **Supabase → SQL Editor** chạy từng lệnh:

```sql
UPDATE public.audit_logs SET result = 'SUCCESS' WHERE action = 'ACCESS_DENIED';  -- phải lỗi
DELETE FROM public.audit_logs WHERE action = 'LOGIN_FAILED';                     -- phải lỗi
TRUNCATE public.audit_logs;                                                     -- phải lỗi
```

**Kỳ vọng:** cả 3 báo lỗi **"audit_logs chỉ cho phép ghi thêm (append-only)"**, số dòng không đổi.
**Lưu ý khi trình bày:** `log_id` có thể có khoảng trống, ví dụ bắt đầu từ 6. Đó là số thứ tự bị tiêu hao bởi các lần ghi thử rồi rollback, PostgreSQL không cấp lại số đã dùng. Khoảng trống **không** có nghĩa là dòng bị xóa. Giới hạn còn lại: chủ database vẫn có thể tắt trigger (`ALTER TABLE … DISABLE TRIGGER`). Muốn chống cả trường hợp này cần sao lưu nhật ký ra nơi khác hoặc dùng chuỗi băm.

---

## Phụ lục · Bảng ghi kết quả

| Mã | Kịch bản | Ngày giờ | Người chạy | Kết quả (PASS/FAIL) | Bằng chứng (ảnh/video/SQL) | Ghi chú |
| --- | --- | --- | --- | --- | --- | --- |
| N1 | Mất mạng khi đang thao tác | | | | | |
| N2 | Mất mạng lúc xác nhận nhập | | | | | |
| N3 | Mất mạng khi xuất + tải lại trang | | | | | |
| N4 | Mạng chậm, quá thời gian chờ | | | | | |
| N5 | Mất mạng thật | | | | | |
| N6 | Máy chủ ngừng | | | | | |
| S1 | Leo thang đặc quyền qua API | | | | | |
| S2 | Truy cập trực tiếp trang quản trị | | | | | |
| S3 | Giả mạo điểm quét | | | | | |
| S4 | Phát lại / sửa giao dịch | | | | | |
| S5 | Khóa tài khoản giữa phiên | | | | | |
| S6 | Token giả mạo | | | | | |
| S7 | SQLi / XSS / Excel Injection | | | | | |
| S8 | Bảo toàn lịch sử khi xóa người dùng | | | | | |
| S9 | Request dồn dập | | | | | Dự kiến FAIL đến khi có rate limit |
| S10 | Nhật ký ghi hành vi đáng ngờ | | | | | |
| S11 | Nhật ký không sửa/xóa được | | | | | |
