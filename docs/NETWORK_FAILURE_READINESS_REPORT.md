# E1.1 · Rà soát khả năng xử lý mất mạng khi nhập/xuất kho

**Ngày rà soát** 26/11/2026 (Asia/Bangkok) · **Source** `4bb347a` · **Phương pháp** đọc source, mã kiểm thử và tài liệu.

**Kết luận** Cả form nhập và form xuất giữ UUID cùng nội dung đã xác nhận để người dùng gửi lại thủ công. Nếu Backend chưa ghi giao dịch, lần gửi lại hợp lệ sẽ tạo giao dịch (`201`). Nếu Backend đã commit, gửi lại đúng UUID và nội dung sẽ trả kết quả đã ghi (`200`) và giữ nguyên tồn. Hai luồng này có căn cứ trong source. Hiện chưa có timeout do ứng dụng đặt cho POST nhập/xuất, hàng đợi offline, tự động gửi lại khi có mạng hoặc chỉ báo trạng thái offline.

E1.1 chỉ tạo báo cáo này. Không chạy test, không gửi request tới hệ thống Cloud, không ghi database, không thay đổi source, nghiệp vụ KT1–KT3 hoặc `.env`, và không commit, push hay deploy. Các kết quả E1/E2 bên dưới là **kỳ vọng để kiểm chứng về sau**. Phiên bản đang phục vụ trên Cloud và hành vi thực tế trên trình duyệt nằm ngoài phạm vi xác minh của bước này.

## 1. Frontend tạo và giữ giao dịch như thế nào

| Điểm kiểm tra | Hành vi theo source |
| --- | --- |
| Luồng đang dùng | Route `/stock-movement` yêu cầu `ADMIN` hoặc `STAFF`. Tab nhập dùng `StockInPanel` trong `MovementPage`, tab xuất dùng `StockOutPanel`. Tab kiểm tra KT2 dành cho `ADMIN` có luồng riêng. [Route](../frontend/src/App.tsx#L30) · [Các tab](../frontend/src/pages/MovementPage.tsx#L158) |
| Thời điểm sinh UUID | `newTransactionId()` được gọi trong `confirm()` ở lần xác nhận hợp lệ đầu tiên, sau kiểm tra vai trò, điểm quét, dữ liệu xem trước và số lượng. UUID v4 sinh ở trình duyệt bằng `crypto.getRandomValues`, trước khi gọi API và trước bước lấy phiên Supabase của API client. Quét hoặc nhập mã, xem trước và nhấn Enter trong ô mã quét không tạo giao dịch. [Nhập](../frontend/src/pages/MovementPage.tsx#L65) · [Xuất](../frontend/src/pages/StockOutPanel.tsx#L63) · [UUID](../frontend/src/lib/transaction-id.ts#L3) |
| Dữ liệu được giữ | Payload gồm `transaction_id`, `scan_code` đã trim, `scan_point_id`, `movement_type`, `quantity_packages`. Frontend đặt `pending` và ghi `{ payload, createdAt }` vào `sessionStorage` trước POST. Key tách theo người dùng và chiều giao dịch, `warehouse:pending-stock-in:<userId>` và `warehouse:pending-stock-out:<userId>`. Mỗi key giữ một lượt. [Nhập](../frontend/src/pages/MovementPage.tsx#L71) · [Xuất](../frontend/src/pages/StockOutPanel.tsx#L69) · [Storage nhập](../frontend/src/lib/pendingStockIn.ts#L27) · [Storage xuất](../frontend/src/lib/pendingStockOut.ts#L27) |
| Form khi gửi lỗi | Khối lỗi giữ `pending`. Mã quét, số gói và lựa chọn điểm quét bị khóa trong lúc gửi hoặc khi có lượt đang chờ. Nhãn nút chuyển sang **Thử lại lượt nhập** hoặc **Thử lại lượt xuất**. Sau reload, cùng tab, origin và tài khoản có thể khôi phục lượt đã lưu nếu trình duyệt còn `sessionStorage` và trang được tải lại thành công. Bản nháp trước lần xác nhận chỉ ở state của form và có thể mất khi reload. [Nhập](../frontend/src/pages/MovementPage.tsx#L23) · [Xuất](../frontend/src/pages/StockOutPanel.tsx#L21) · [Điểm quét](../frontend/src/components/AssignedScanPointField.tsx#L10) |
| Gửi lại sau khi có mạng | `pending ?? { … }` dùng nguyên payload, kể cả UUID. Thử lại vẫn cần phiên hợp lệ và phân công điểm quét hiện tại đã tải thành công, khớp điểm gốc. Form bỏ qua kiểm tra dữ liệu xem trước và tồn khi gửi lại lượt đã đóng băng. Các kiểm tra nghiệp vụ cho giao dịch mới vẫn chạy ở Backend. [Nhập](../frontend/src/pages/MovementPage.tsx#L55) · [Xuất](../frontend/src/pages/StockOutPanel.tsx#L54) |
| Ngăn gửi nhiều lần | `submitGate.current` chặn gọi chồng trong cùng instance của form, `busy` làm nút chờ/vô hiệu và `completed` chặn xác nhận lại sau thành công. Khi nhận kết quả thành công, form xóa pending, tải lại dữ liệu và hiện UUID trong kết quả. Lượt tiếp theo sinh UUID mới khi xác nhận. Khóa UI có phạm vi một form. Hai lượt độc lập với UUID khác nhau có thể cùng được ghi nếu hợp lệ. [Nhập](../frontend/src/pages/MovementPage.tsx#L65) · [Xuất](../frontend/src/pages/StockOutPanel.tsx#L63) · [Test UUID khác nhau](../backend/test/stock-movements.e2e-spec.ts#L232) |

## 2. Mất mạng, timeout và thông báo trên UI

- API client gọi `supabase.auth.getSession()` rồi gửi một `fetch` có Bearer tới `POST /api/stock-movements`. Lỗi đọc phiên hoặc thiếu phiên có thể dừng luồng trước khi `fetch` POST chạy. Nếu `fetch` hoặc đọc JSON của phản hồi thành công bị reject, lỗi đi về `catch` của form và `finally` giải phóng trạng thái đang gửi. POST này không truyền `AbortSignal`, không đặt deadline và không có vòng lặp gửi lại. Nếu promise vẫn chờ, nút có thể tiếp tục ở trạng thái đang gửi. [API nhập/xuất](../frontend/src/lib/stock-movements-api.ts#L33) · [POST client](../frontend/src/lib/backend-api.ts#L53)
- `useResource` tạo `AbortSignal.timeout(20000)` cho các GET tải dữ liệu xem trước và phân công. Signal đi vào `fetch` GET sau khi lấy phiên. Hủy do đổi lần tải/unmount có cơ chế riêng. Helper `movementDeadline` mặc định 15 giây có trong repo nhưng không được gọi bởi form nhập/xuất hoặc `Kt2Panel`. `connect_timeout: 5` của Backend áp dụng khi kết nối PostgreSQL. Các giới hạn này có phạm vi khác với thời gian chờ POST nhập/xuất trên UI. [Hook tải dữ liệu](../frontend/src/hooks/useResource.ts#L5) · [GET client](../frontend/src/lib/backend-api.ts#L30) · [Helper 15 giây](../frontend/src/lib/api.ts#L22) · [Kết nối database](../backend/src/database/database.service.ts#L9)
- Màn hình đã tải có thể vẫn hiển thị dữ liệu xem trước và cho bấm xác nhận ngay sau khi mất mạng. UI không lắng nghe `online`/`offline` trong luồng này. Khi GET tải lại, `useResource` xóa dữ liệu cũ và báo lỗi nếu thất bại. Phân công được tải lại khi focus, khi tab trở lại visible và mỗi 30 giây nếu visible. Khi phân công đang tải hoặc lỗi, nút giao dịch có thể bị khóa, kể cả với pending. Sau khi có mạng, dùng **Làm mới** ở trang hoặc **Thử lại** ở lỗi phân công để nạp lại dữ liệu nếu cần. Đây là các lần tải GET. [Hook phân công](../frontend/src/hooks/useAssignedScanPoints.ts#L14) · [Thông báo phân công](../frontend/src/components/AssignedScanPointField.tsx#L11) · [Form nhập](../frontend/src/pages/MovementPage.tsx#L116) · [Form xuất](../frontend/src/pages/StockOutPanel.tsx#L116)
- Nếu reload khi offline, trang có thể không tải hoặc không qua được bước `/api/auth/me`. Khi ứng dụng tải được nhưng lỗi xác minh phiên, route bảo vệ có thể hiện **Chưa kết nối được phiên đăng nhập**. Nên khôi phục mạng và dùng lại cùng tab/tài khoản để kiểm tra pending. [AuthProvider](../frontend/src/auth/AuthProvider.tsx#L20) · [Route bảo vệ](../frontend/src/App.tsx#L20)

| Lỗi hoặc trạng thái | Thông báo hiện tại hoặc hành vi |
| --- | --- |
| `fetch` reject do lỗi mạng điển hình, hoặc lỗi đọc JSON thành công | **Không nhận được phản hồi từ máy chủ. Kiểm tra kết nối và thử lại.** Kèm cảnh báo **Lượt nhập đang được giữ để thử lại** hoặc **Lượt xuất đang được giữ để thử lại**, hướng dẫn giữ nguyên giao dịch. |
| Lỗi có tên `TimeoutError` | **Yêu cầu quá thời gian chờ. Vui lòng thử lại.** Formatter hỗ trợ tên lỗi này, ví dụ GET bị timeout từ `useResource`. Lỗi `route.abort('timedout')` trong Playwright là mô phỏng lỗi transport, không kiểm chứng deadline của ứng dụng. |
| Đọc phiên lỗi hoặc thiếu phiên | **Không thể làm mới phiên đăng nhập. Vui lòng thử lại.** hoặc **Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.** |
| HTTP từ Backend | Client hiện chi tiết nghiệp vụ với `404`, `409` và một số `403`, ví dụ **Không đủ tồn kho để xuất.** Các lỗi khác được ánh xạ theo mã, ví dụ lỗi không có chi tiết phù hợp có thể hiện **Không thể hoàn tất yêu cầu. Vui lòng kiểm tra lại.** `403` tải lại phân công, `409` ở form xuất tải lại dữ liệu xem trước. |
| Bỏ lượt | Nút **Bỏ lượt bị từ chối** xuất hiện với `ApiError` có status `400`, `401`, `403`, `404`, `409`. Nút này xóa pending và đặt lại mã quét/số gói. Với lỗi mạng thông thường, nút không xuất hiện. Một `401`/`403` từ lần thử lại chỉ mô tả lần thử đó, nên cần đối chiếu lịch sử trước khi bỏ lượt có kết quả ban đầu chưa rõ. |

[Formatter lỗi](../frontend/src/lib/format.ts#L18) · [Ánh xạ POST](../frontend/src/lib/backend-api.ts#L57) · [UI nhập](../frontend/src/pages/MovementPage.tsx#L107) · [UI xuất](../frontend/src/pages/StockOutPanel.tsx#L88)

## 3. Backend phân biệt hai thời điểm mất kết nối

Backend xác thực người dùng, kiểm DTO và chuẩn hóa UUID về chữ thường. Trong transaction PostgreSQL, service lấy `pg_advisory_xact_lock` theo UUID, kiểm tra quyền và điểm quét hiện hành rồi tìm bản ghi trong `public.stock_transactions`. Với UUID mới hợp lệ, service khóa sản phẩm, tồn và đơn vị, tính số lượng từ hệ số trong database, rồi `UPDATE public.inventory` và `INSERT public.stock_transactions` cùng transaction. Lỗi ghi làm transaction thất bại. Tài liệu KT2 ghi nhận khóa chính `stock_transactions_pkey (transaction_id)` và test PostgreSQL có kiểm tra khóa này. Khi gặp mã trùng `23505`, service kiểm quyền và đọc lại lịch sử trong transaction mới. [DTO](../backend/src/stock-movements/create-stock-movement.dto.ts#L8) · [Service](../backend/src/stock-movements/stock-movements.service.ts#L32) · [Transaction](../backend/src/database/database.service.ts#L22) · [Bằng chứng khóa chính trong tài liệu](KT2_UUID_INCIDENT.md#L20)

| Tình huống | Trước khi thử lại | Gửi lại đúng UUID và payload khi đã có mạng |
| --- | --- | --- |
| **E1 · Mất mạng trước khi request tới Backend** | Nếu đã bấm xác nhận hợp lệ, Frontend giữ UUID/payload. Lần này không tạo dòng `stock_transactions`, tồn giữ nguyên. | `201 Created`, `is_duplicate: false` nếu dữ liệu và quyền còn hợp lệ. Một dòng lịch sử mới, tồn thay đổi đúng một lần. |
| **E2 · Backend đã commit, Frontend mất phản hồi** | Frontend vẫn giữ pending và có thể báo cùng lỗi mạng như E1. Dòng lịch sử đã tồn tại, tồn đã thay đổi một lần trước retry. | `200 OK`, `is_duplicate: true`, trả dữ liệu giao dịch gốc, giữ nguyên tồn và số dòng. Backend so mã quét, loại, số gói, người thực hiện và điểm quét. Payload/người dùng không khớp có thể nhận `409` sau khi qua kiểm tra quyền. Mất quyền tại điểm gốc có thể nhận `403`. |

Một lỗi mạng phía Frontend không cho biết request đã đến Backend, đã rollback hay đã commit. Nếu hai lần gửi cùng UUID đến đồng thời, khóa theo UUID tuần tự hóa quá trình kiểm tra và ghi. Kết quả thành công trên form nhập/xuất có cùng cách hiển thị cho `201` và `200`, vì form chỉ lấy `response.data`. Khi đối chiếu, đọc HTTP status và `is_duplicate` qua Network hoặc harness. Hai form gửi lại bằng endpoint tạo hoặc trả bản ghi cũ. Backend có thêm `POST /api/stock-movements/replay` chỉ tra bản ghi hiện có và trả `404` khi chưa có UUID. Nút thử lại trên form không dùng endpoint này. [Kiểm quyền và replay](../backend/src/stock-movements/stock-movements.service.ts#L123) · [Hai endpoint](../backend/src/stock-movements/stock-movements.controller.ts#L90) · [Client](../frontend/src/lib/stock-movements-api.ts#L33)

## 4. Bằng chứng trong các test hiện có

| Test đã đọc | Bằng chứng có trong mã kiểm thử và giới hạn |
| --- | --- |
| Unit Frontend · UUID, API, storage | Kiểm tra UUID v4 mới, UUID giữ nguyên qua parser pending IN/OUT, payload gửi có trường hợp lệ, có phiên và xử lý lỗi nghiệp vụ. Test LAN kiểm tra giữ nguyên payload retry và API cùng origin. [UUID](../frontend/tests/unit/transaction-id.test.ts#L8) · [Stock movements API](../frontend/tests/unit/stock-movements-api.test.ts#L13) · [LAN client](../frontend/tests/unit/lan-api.test.ts#L6) |
| Unit Frontend · timeout và KT2 | `invariants.test.ts` chạy fake timers trên `movementDeadline` và parser `pendingMovement` riêng. Hai helper này không nằm trên đường chạy của form hiện tại. Test KT2 dùng phản hồi mock để kiểm payload, status replay và truy vấn đối chiếu. [Invariants](../frontend/tests/unit/invariants.test.ts#L19) · [KT2 unit](../frontend/tests/unit/kt2.test.ts#L16) |
| E2E Frontend · nhập | Route giả lập abort lần đầu, giữ form và gửi lại cùng body sau reload. Một test khác cập nhật tồn và `Map` trong server giả trước khi abort phản hồi rồi kiểm hai payload giống nhau, một bản ghi giả và tồn 124. Test nhấp đúp kiểm một POST trong luồng thành công. Server giả và status được khai báo trong test, nên kết quả này chứng minh hành vi UI trong mô phỏng. [Nhấp đúp](../frontend/tests/e2e/stock-in.spec.ts#L38) · [Mất phản hồi sau commit giả lập](../frontend/tests/e2e/stock-in.spec.ts#L150) · [Abort trước phản hồi](../frontend/tests/e2e/stock-in.spec.ts#L184) |
| E2E Frontend · xuất và kiểm tra KT2 | OUT có test nhấp đúp, UUID mới cho lượt kế tiếp, abort rồi reload giữ nguyên payload hai gói, tách pending IN/OUT. Test OUT trả `200` từ route giả mà không chứng minh commit lần đầu. Tab KT2 có abort `timedout`, kiểm thiếu bằng chứng sau lỗi đọc và giữ UUID khi đổi tab. [OUT](../frontend/tests/e2e/stock-out.spec.ts#L37) · [OUT reload](../frontend/tests/e2e/stock-out.spec.ts#L98) · [KT2 E2E](../frontend/tests/e2e/kt2.spec.ts#L149) |
| E2E Backend · fake và PostgreSQL | Suite fake kiểm replay không ghi lại, từ chối xung đột, rollback và kiểm quyền. Suite PostgreSQL có ca kiểm tạo đúng một dòng, replay/conflict, hai request song song cùng UUID, rollback và UUID PK. Suite có điều kiện `QA_DATABASE_URL` tới PostgreSQL local riêng và có `TRUNCATE`/thay đổi schema khi chạy. [Fake](../backend/test/stock-movements.e2e-spec.ts#L215) · [PostgreSQL replay](../backend/test/stock-movements.postgres.e2e-spec.ts#L199) · [Đồng thời và rollback](../backend/test/stock-movements.postgres.e2e-spec.ts#L518) · [Khóa chính](../backend/test/stock-movements.postgres.e2e-spec.ts#L590) · [Điều kiện môi trường](../backend/test/stock-movements.postgres.e2e-spec.ts#L10) |

Trong các test đã rà soát, chưa thấy ca chạy xuyên suốt từ Chrome ở chế độ Offline qua Backend và PostgreSQL thật, hoặc ca chủ động bỏ phản hồi của POST đã commit trên Backend thật rồi thử lại từ form. Các test hiện có kiểm riêng từng phần. E1.1 không chạy các suite để ghi nhận PASS/FAIL mới.

## 5. Khoảng trống và ưu tiên cải thiện

1. **Giới hạn thời gian chờ của POST.** Nếu bổ sung timeout, cần hiển thị rõ **Chưa xác định kết quả** và giữ UUID/payload để tra lịch sử hoặc thử lại. Hết thời gian chờ chỉ kết thúc việc chờ trên UI, nên việc ghi nhận vẫn phải được đối chiếu theo UUID.
2. **Hướng dẫn khôi phục.** Hiện không có chỉ báo offline/online cho form, hàng đợi offline, đồng bộ nền hay tự động retry POST. Có thể thêm trạng thái mạng, hướng dẫn làm mới phân công khi nút thử lại bị khóa, hiển thị UUID đang chờ và phân biệt giao dịch mới với phản hồi từ lịch sử. Khi kết quả chưa rõ, ưu tiên tra lịch sử trước khi bỏ pending hoặc tạo lượt mới.
3. **Xử lý lỗi lưu pending.** Dữ liệu pending nằm trong `sessionStorage`, nên khả năng phục hồi phụ thuộc tab, origin và storage. `setItem` chạy trước `try` ở cả hai form. Nếu ghi storage ném lỗi sau khi đặt `busy` và khóa gửi, `finally` của POST không chạy. Nên đưa lỗi lưu vào luồng xử lý để nút thoát trạng thái chờ và giao diện báo rõ kết quả. [Nhập](../frontend/src/pages/MovementPage.tsx#L76) · [Xuất](../frontend/src/pages/StockOutPanel.tsx#L74)
4. **Bổ sung kiểm thử tích hợp có chủ đích.** Ghép kiểm chứng từ trình duyệt và database bằng E1/E2 dưới đây. Nếu cần bao phủ cả hai chiều ở mỗi thời điểm, chạy thêm E1 cho OUT và E2 cho IN với dữ liệu QA riêng.

## 6. Chuẩn bị demo và dữ liệu đầu vào

- Phương án ít thao tác nhất có dữ liệu thật là chạy Frontend và Backend Local trên cùng máy với PostgreSQL QA cô lập, dữ liệu tổng hợp và phiên xác thực QA hợp lệ. Dùng Chrome hiện đại và DevTools để quay, cùng một Playwright harness chạy Chrome có giao diện cho E2. Có thể chạy toàn bộ trong một VM nếu cần cách ly. Kiểm tra đích Backend, database và xác thực thực sự là QA trước khi mở form. URL giao diện localhost tự nó chưa xác nhận Backend hoặc database đang tách khỏi Cloud. [Lưu ý môi trường QA](KT3_QA_RUNBOOK.md#L15)
- E1.1 chưa xác nhận có môi trường QA đầy đủ để chạy demo. Nếu chưa có, dùng fixture/route giả lập của test cho một bản demo UI, ghi nhãn **mô phỏng**. Để nghiệm thu đối chiếu `inventory` và `stock_transactions` thật, cần chạy lại trên QA cô lập. Cả hai demo đề xuất giữ nguyên môi trường Cloud và `.env` của repo.
- Dùng `STAFF` QA có đúng một điểm quét active, hoặc `ADMIN` QA đã được cấp điểm quét đó. Dùng sản phẩm active, có bản ghi tồn và đơn vị đóng gói hợp lệ. Không có giao dịch song song trên cùng sản phẩm. Chuẩn bị thêm một tab online hoặc một phiên SQL chỉ đọc để quan sát và tránh phụ thuộc tab đang Offline. Nếu quay hai ca trên cùng sản phẩm, lấy mốc tồn mới trước E2 và điều chỉnh kết quả kỳ vọng.

| Dữ liệu tổng hợp đề xuất | E1 · Nhập kho | E2 · Xuất kho |
| --- | --- | --- |
| `product_id` / `scan_code` | `QA-E-01` / `QA-E-BOX24-A` | `QA-E-02` / `QA-E-BOX24-B` |
| Điểm quét / loại / số gói | `QA-E-SCAN` / `IN` / 2 | `QA-E-SCAN` / `OUT` / 2 |
| Hệ số quy đổi / tồn ban đầu | 24 / 100 đơn vị cơ sở | 24 / 100 đơn vị cơ sở |
| Biến động / tồn cuối dự kiến | `+48` / 148 | `−48` / 52 |
| UUID | UUID v4 mới từ UI lúc xác nhận, dùng lại ở retry | UUID v4 mới khác E1, dùng lại ở retry |

Các mã trong bảng là ví dụ để chuẩn bị trên QA. Ghi lại mã và tồn thực tế nếu fixture khác. Mốc so sánh là `tồn ban đầu ± quantity_packages × conversion_factor_snapshot`.

### E1 · Chặn kết nối trước khi gửi bằng Chrome DevTools

1. Đăng nhập QA khi online. Mở form **Nhập kho**, điền dữ liệu E1, đợi tải xong phân công và xem trước. Ghi tồn `100` từ phiên quan sát. Trong DevTools > **Network**, bật **Preserve log** và lọc `stock-movements`.
2. Chọn **Offline** trong menu throttling của Network **trước** khi bấm **Xác nhận nhập kho**, rồi bấm khi nút còn khả dụng. Chờ UI hiện lỗi và cảnh báo giữ lượt. Ghi UUID/payload từ **Payload** nếu có request hiển thị, hoặc từ đúng key pending nhập ở **Application > Session Storage**. Nếu GET phân công đã lỗi và nút khóa trước khi bấm, khôi phục online, nạp phân công rồi làm lại. Điểm bắt đầu hợp lệ là đã bấm xác nhận và đã tạo pending.
3. Tra đúng UUID từ phiên quan sát hoặc SQL trên QA khi chưa bấm retry. Kỳ vọng `count = 0`, tồn vẫn `100`. Chuyển DevTools về **No throttling**. Chờ phân công sẵn sàng hoặc dùng nút tải lại nếu cần. Quan sát chưa có POST tự động, rồi bấm **Thử lại lượt nhập** đúng một lần.
4. So body ban đầu với body retry. Kỳ vọng `201`, `is_duplicate: false`, UI báo **Đã nhập kho**, `count = 1` và tồn `148`. Nếu muốn quay khả năng khôi phục qua reload, reload cùng tab sau khi có mạng và trước retry.

[Chrome DevTools Network · mô phỏng Offline](https://developer.chrome.com/docs/devtools/network/reference#offline)

### E2 · Cho Backend xử lý rồi bỏ phản hồi trước khi tới form

1. Mở Chrome có giao diện bằng Playwright, đăng nhập QA với cấu hình hiện có của môi trường đó. Bật DevTools **Network** và **Preserve log**. Trên tab form, dùng `page.route` khớp URL **QA** của `/api/stock-movements`. Chỉ can thiệp POST đầu tiên của ca E2, cho các request khác đi qua. Lấy mốc tồn `100` từ phiên quan sát và chuẩn bị form **Xuất kho**.
2. Bấm **Xác nhận xuất kho**. Handler ghi lại body an toàn, chuyển đúng request gốc tới Backend QA một lần qua `route.fetch({ maxRetries: 0, maxRedirects: 0 })`, chờ upstream trả `201`, `is_duplicate: false` và `data.transaction_id` đúng UUID. Ghi lại các trường bằng chứng đó, rồi `route.abort('connectionreset')` để browser nhận lỗi transport thay cho phản hồi đã nhận ở harness. Nếu upstream không đạt điều kiện, ghi ca chưa xác lập được E2. Sau lượt đầu, để POST retry đi qua bình thường. [Playwright Route API](https://playwright.dev/docs/api/class-route)
3. Khi form hiện lỗi và giữ lượt xuất, dùng phiên quan sát xác nhận **trước retry** đã có `count = 1`, tồn `52`, snapshot `100 → 52` đúng UUID. Bấm **Thử lại lượt xuất** bằng cùng tài khoản, điểm quét và payload đã giữ. Mạng bình thường cho POST retry, vì lỗi chỉ được tiêm vào việc phân phối phản hồi đầu tiên.
4. Kỳ vọng `200`, `is_duplicate: true`, UUID và snapshot gốc, UI báo **Đã xuất kho**, tồn vẫn `52`, `count` vẫn `1` và `created_at` của dòng gốc không đổi. Giữ cả kết quả trước lẫn sau retry trong video. Bật Offline thủ công sau khi bấm gửi có thể rơi vào nhiều thời điểm. Cặp quan sát upstream `201` và dữ liệu đã ghi trước retry xác lập đúng tình huống E2.

## 7. Đối chiếu `inventory` và `stock_transactions`

- **Qua UI hoặc API QA.** Kiểm tồn theo `product_id` từ trang tồn kho hoặc `GET /api/inventory`. Tra chính xác UUID trên trang lịch sử hoặc `GET /api/transactions?transactionId=<UUID>&page=1&limit=1`. Ghi `count`, UUID, sản phẩm, loại, số gói, hệ số, `quantity_base`, điểm quét, `inventory_before`, `inventory_after` và `created_at`. `quantity_base` trong snapshot là lượng quy đổi, còn hiệu tồn sau trừ tồn trước mang dấu `+` hoặc `−`. Bỏ các bộ lọc lịch sử khác khi tra UUID. Có thể ghi thêm tổng giao dịch theo `productId` ở mỗi mốc để phát hiện phát sinh dư với UUID khác. [API tồn](../backend/src/inventory/inventory.service.ts#L17) · [API lịch sử](../backend/src/transactions/transactions.service.ts#L33) · [Bộ lọc UI](../frontend/src/pages/TransactionsPage.tsx#L38)
- **Qua SQL chỉ đọc trên QA.** Dùng một role có quyền SELECT. Chạy các truy vấn trong cùng snapshot ở từng mốc. Ví dụ dưới dùng biến `psql`. Đặt `audit_product` theo mẫu và `audit_uuid` theo UUID thực tế lấy từ payload hoặc pending. Ở baseline, có thể chỉ đọc tồn và tổng dòng theo sản phẩm vì form chưa sinh UUID.

```sql
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;

SELECT product_id, quantity_base, updated_at
FROM public.inventory
WHERE product_id = :'audit_product';

SELECT count(*) AS uuid_count
FROM public.stock_transactions
WHERE transaction_id = :'audit_uuid'::uuid;

SELECT transaction_id, product_id, movement_type, scan_code_snapshot,
       scan_point_id, quantity_packages, conversion_factor_snapshot,
       quantity_base, inventory_before, inventory_after, created_at
FROM public.stock_transactions
WHERE transaction_id = :'audit_uuid'::uuid;

COMMIT;
```

| Mốc | E1 · Tồn / dòng theo UUID | E2 · Tồn / dòng theo UUID |
| --- | --- | --- |
| Trước khi xác nhận | `100` / UUID chưa sinh | `100` / UUID chưa sinh |
| UI đã báo lỗi, trước retry | `100` / `0` | `52` / `1`, snapshot `100 → 52` |
| Sau retry | `148` / `1`, snapshot `100 → 148` | `52` / `1`, cùng snapshot và `created_at` |

Nếu thiếu quan sát trước retry hoặc có giao dịch khác trên cùng sản phẩm trong lúc quay, ghi nhận **chưa đủ bằng chứng** về thời điểm commit hoặc về việc tồn chỉ đổi một lần. Một ảnh UI báo thành công hoặc cùng UUID trong payload chỉ chứng minh một phần của kịch bản.

## 8. Checklist quay video minh chứng

- [ ] Nêu mã ca E1/E2, đích QA, dữ liệu mẫu, hệ số và tồn ban đầu. Bắt đầu quay sau đăng nhập.
- [ ] Quay form sẵn sàng trước khi gây lỗi. E1 quay thao tác bật Offline trước khi xác nhận. E2 quay dấu vết upstream `201`, đúng UUID và việc bỏ phản hồi đầu tiên.
- [ ] Quay lỗi thực tế, cảnh báo giữ lượt và trường bị khóa. Chụp body hoặc pending với đúng UUID, loại, mã quét, điểm quét và số gói.
- [ ] Quay đối chiếu tồn và số bản ghi theo UUID **trước khi bấm thử lại**.
- [ ] Quay khôi phục kết nối ở E1 và thao tác thử lại thủ công ở cả hai ca. So payload và UUID. Quay Network hoặc harness cho `201/false` ở E1 và `200/true` ở E2.
- [ ] Quay thông báo thành công và đối chiếu cuối cùng giữa UI hoặc API đọc với tồn và lịch sử. Giữ mốc trước retry cùng khung hình hoặc cùng đoạn quay để thấy E2 không trừ tồn lần hai.
- [ ] Chỉ mở phần Payload/Response cần thiết và hiển thị dữ liệu QA. Ẩn header Authorization, token, cookie, chuỗi kết nối database, mật khẩu và `.env`. Tránh HAR hoặc trace nguyên bản nếu chúng chứa dữ liệu phiên.
