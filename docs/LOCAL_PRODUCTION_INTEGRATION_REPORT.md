# Smart Warehouse · Local Production Integration

**D1.5 · 25/11/2026 · PARTIAL**

Build, kiểm tra runtime HTTPS, health trên database thật và regression đều đạt. Nghiệm thu còn chờ đăng nhập thật của ba vai trò và kiểm tra quyền Data API với phiên đã xác thực.

## 1. Git baseline và preflight

- `deploy/cloud-readiness` đang ở `992845e8d72600041ff63eb819f1a7d32316e133`. `main`, ref `origin/main` cục bộ và tag `v1.0.0-pre-deploy` trỏ cùng commit. Git diff trước D1.5 gồm các thay đổi đã làm ở D1.3 và D1.4.
- Node.js `v24.15.0`, npm `11.12.1`. Manifest khớp lockfile v3 tại root, backend và frontend. Root quản lý workspace `frontend`. Backend dùng manifest và lockfile riêng.
- Trước khi chạy, không có listener trên các cổng 3000, 4173, 5173, 45443, 45444 và 45445. D1.5 dùng 45443 cho frontend HTTPS, 45444 cho HTTPS reverse proxy và 45445 cho NestJS HTTP loopback.
- Backend có `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `PORT` và `FRONTEND_URL`. `HOST` và `NODE_ENV` chưa đặt trong cấu hình Local. Frontend có `VITE_SUPABASE_URL` và `VITE_SUPABASE_PUBLISHABLE_KEY`. `VITE_API_URL` và khóa legacy `VITE_SUPABASE_ANON_KEY` chưa đặt trong cấu hình Local. D1.5 cấp cấu hình fixture qua môi trường tiến trình.

## 2. Kết quả build

| Lệnh | Exit code | Kết quả |
| --- | --- | --- |
| `npm.cmd run build` tại `backend` | 0 | NestJS/TypeScript build thành công, có `backend/dist/main.js` |
| `npm.cmd run build` tại root | 0 | TypeScript và Vite build thành công, có `frontend/dist/index.html` |

Frontend được build với API HTTPS fixture và cấu hình Supabase tổng hợp. Vite báo một chunk lớn hơn 500 kB. Build vẫn thành công. Bản `dist` của lần nghiệm thu chứa cấu hình thử nghiệm.

## 3. Backend runtime

Chạy `npm.cmd run start:prod` tại backend với `NODE_ENV=production`. Startup log xác nhận `node dist/main` và bind `127.0.0.1:45445`. Phản hồi và log kiểm thử đã được quét tìm dấu hiệu chứa thông tin xác thực. Không phát hiện các giá trị nhạy cảm đã kiểm tra hoặc lỗi kết nối trong log.

| Kiểm tra qua HTTPS reverse proxy | Kết quả |
| --- | --- |
| `GET /api/health` với kết nối database thật | HTTP 200, `database=connected` |
| `/api/auth/me`, `/api/products`, `/api/inventory`, `/api/transactions`, `/api/users` thiếu JWT | 5/5 HTTP 401 |
| `GET /api/docs`, `GET /api/docs-json` | 2/2 HTTP 200, OpenAPI hiện hành có `/api/health` |
| Preflight origin frontend được cấu hình | HTTP 204, origin khớp chính xác và cho phép `Authorization` |
| Preflight origin khác | Vắng header `Access-Control-Allow-Origin` |

## 4. Frontend runtime và HTTPS

Hai server fixture chạy HTTPS trên loopback với CA tạm thời. Node xác thực chuỗi chứng chỉ và hostname bằng CA dành riêng cho bài test. Kết nối thương lượng TLS 1.3. Phép thử CA không tin cậy và hostname sai đều bị từ chối. Không thay đổi trust store Windows.

Playwright/Edge kiểm tra bản `dist`. Các request fixture đi qua HTTPS client của Node có xác minh CA, rồi chuyển status, header và body về trình duyệt bằng Playwright. Việc trình duyệt tự xác thực chứng chỉ fixture trực tiếp chưa được thử.

- Deep link `/products` chuyển khách chưa có phiên về `/login`. Reload giữ trang đăng nhập và ba asset entry đều tải thành công.
- Browser fetch nhận HTTP 200 từ `/api/health` và HTTP 401 từ `/api/auth/me`. Browser ghi nhận secure context, 36 request trong luồng live, 0 lỗi JavaScript và 0 lỗi cấu hình API URL, CORS, mixed content hoặc chứng chỉ được theo dõi.
- `/swagger` chuyển đến Swagger chạy thật qua reverse proxy, còn đường dẫn OpenAPI lịch sử của frontend trả 404. Chỉ dừng tiến trình thuộc D1.5 và xác minh cả ba cổng thử nghiệm đã đóng.

## 5. Supabase thực tế

- `GET /api/health` chứng minh backend chạy thật thực hiện được `SELECT 1` qua Supavisor session mode.
- Endpoint public JWKS trả HTTP 200, có một khóa với thuật toán `ES256` tương thích với verifier. Kết quả này xác nhận loại khóa chữ ký đang được cung cấp. Xác minh JWT phiên người dùng thật vẫn chờ smoke test thủ công.
- Catalog PostgreSQL được đọc trong giao dịch xác nhận `READ ONLY`. Cả **7/7** bảng nghiệp vụ trong `public` bật RLS và đều có 0 policy tại thời điểm kiểm tra. Không thấy view trong phạm vi kiểm tra có quyền đọc cho `anon` hoặc `authenticated`, và không thấy hàm `SECURITY DEFINER` trong `public` có quyền thực thi cho hai vai trò đó.
- Sáu bảng `products`, `inventory`, `stock_transactions`, `product_units`, `scan_points` và `users` từ chối Data API anonymous với HTTP 401 và mã SQLSTATE `42501`. Probe `user_scan_point_access` trả HTTP 200 nhưng không thấy hàng nào trong phản hồi kiểm tra. Catalog ghi nhận grant `SELECT` và ít nhất một quyền ghi cho cả `anon` và `authenticated` trên bảng này. Hiện trạng grants/RLS cần được duyệt cùng kết quả kiểm tra direct API bằng tài khoản đã xác thực trước khi public.
- Các probe Data API dùng HEAD hoặc GET giới hạn 0 hàng khi phân loại lỗi quyền, với khóa public của đúng project. Các phép kiểm tra chỉ đọc và không thay đổi RLS, policy, grants hoặc dữ liệu.

## 6. Smoke test và phân quyền

| Hạng mục | Browser với mock | Môi trường thật |
| --- | --- | --- |
| ADMIN đăng nhập, mở quản lý người dùng, đăng xuất | PASS | Chờ đăng nhập thủ công |
| STAFF đăng nhập, mở chức năng nhập/xuất theo quyền, đăng xuất | PASS | Chờ đăng nhập thủ công |
| VIEWER đăng nhập, mở các danh sách, bị chặn tại quản trị, đăng xuất | PASS | Chờ đăng nhập thủ công |
| Sản phẩm, tồn kho, lịch sử giao dịch | 3/3 API danh sách trả fixture và trang tải | Chờ xác minh đọc với tài khoản demo |
| Auth API và route bảo vệ | Đăng nhập/đăng xuất mock 3/3 vai trò, kiểm tra Bearer và guard PASS | 5/5 phản hồi 401 khi thiếu JWT. Phiên hợp lệ chưa được thử |

Mock chạy trong browser context riêng, chặn mọi request ngoài fixture. Không chạy nghiệp vụ ghi vào Supabase thật.

## 7. Test PASS/FAIL và regression

| Bộ kiểm thử | Kết quả |
| --- | --- |
| Backend `npm.cmd test -- --runInBand` | 7 suite, **44 PASS, 0 FAIL**, exit 0 |
| Frontend `npm.cmd run test` tại root | 17 tệp, **87 PASS, 0 FAIL**, exit 0 |
| Harness tích hợp HTTPS/Backend/Browser | Exit 0. 5/5 xác minh route thiếu JWT, 3/3 asset entry, 3/3 vai trò mock đăng nhập và đăng xuất, 3/3 danh sách mock |
| Quét bảo mật và tính toàn vẹn | PASS |

D1.5 giữ nguyên source backend và frontend đã nghiệm thu. Kiểm thử regression xác nhận các suite hiện có của KT1–KT3 chạy thành công. Kiểm tra catalog, health và anonymous Data API là kiểm tra thật chỉ đọc. Nhập/xuất kho, idempotency và backup/restore thực tế trên hệ thống production chưa được chạy lại trong D1.5.

## 8. Security readiness

- Ba tệp môi trường thật đã được Git ignore và có checksum khớp preflight. Các giá trị credential cấu hình không xuất hiện trong phần diff mới và các tệp source mới từ D1.3/D1.4. Chuỗi test giả dùng để kiểm tra từ chối khóa secret được đối chiếu riêng.
- Quét **47 tệp** trong frontend dist không thấy connection string, private key, JWT nguyên dạng, giá trị secret, canary cấu hình server, tài liệu lịch sử hoặc API fallback host Local. API fixture dùng một prefix `/api`.
- Source runtime dùng `SUPABASE_SERVICE_ROLE_KEY` trong service quản trị backend. Production CORS dùng danh sách một origin HTTPS và không có wildcard. Các route yêu cầu xác thực trong phạm vi smoke test đều từ chối khi thiếu JWT.
- Rà soát live Data API đã phân loại quyền anonymous và phát hiện grant còn tồn tại. Kiểm tra Data API với phiên `authenticated` hợp lệ và duyệt nguyên tắc quyền tối thiểu vẫn là điều kiện trước khi công khai. [Supabase Securing the API](https://supabase.com/docs/guides/api/securing-your-api)

## 9. Kiểm thử chưa thực hiện

- Đăng nhập/đăng xuất Supabase thật, xác minh ba vai trò bằng token người dùng thật và đọc các danh sách sau đăng nhập. Phiên này chưa có tài khoản demo được cấp. Yêu cầu người dùng xác minh thủ công ở mục 10.
- Direct Data API với phiên `authenticated` thực tế. Test ghi, test QA có thể reset hoặc cập nhật dữ liệu và bài diễn tập khôi phục KT3 không được chạy với Supabase chính.
- DNS, trust TLS trực tiếp nguyên bản của trình duyệt trên môi trường triển khai, CORS với origin cloud và deploy trên Render/Vercel.

## 10. Điều kiện còn thiếu trước khi public

1. Người dùng đăng nhập thủ công bằng tài khoản demo đã cấp cho môi trường kiểm thử theo ba vai trò `ADMIN`, `STAFF`, `VIEWER`. Xác minh các route được phép và bị từ chối, đọc danh sách sản phẩm/tồn kho/giao dịch và đăng xuất. Gửi kết quả từng vai trò và mã HTTP nếu có. Giữ mật khẩu, token và session trong môi trường kiểm thử.
2. Rà soát grant trên `user_scan_point_access` theo quyền tối thiểu. Đối chiếu quyền đọc trực tiếp Data API bằng phiên demo hợp lệ và quyết định chính sách trước khi public.
3. Khi có phê duyệt triển khai, dùng origin và biến public thật để build lại. Xác minh health, Swagger, Auth, CORS và deep link tại domain thực tế theo [Deployment Guide](DEPLOYMENT_GUIDE.md).

## 11. Danh sách file thay đổi

- `docs/DEPLOYMENT_GUIDE.md`
- `docs/LOCAL_PRODUCTION_INTEGRATION_REPORT.md`

D1.5 chỉ thêm hai báo cáo. Đã đối chiếu checksum của 19 tệp source/cấu hình/báo cáo đã chọn từ preflight và ba tệp môi trường thật. Các bản build nằm trong thư mục `dist` được ignore. Thư mục backup D1.1 vẫn tồn tại. Các thay đổi D1.3/D1.4 vẫn ở worktree, `main` giữ nguyên và không có commit, push hoặc deploy trong D1.5.

## 12. Kết luận

**PARTIAL.** Hai build, toàn bộ 131 unit test, runtime HTTPS, kết nối PostgreSQL thực tế và browser smoke với mock đều đạt. Phần đăng nhập thật và quyền Data API của người dùng đã xác thực còn thiếu kết quả, nên D1.5 chưa đủ điều kiện PASS.

## D1.5.1 · Xác minh phiên thật và tích hợp · 25/11/2026

**Kết luận PARTIAL.** Dịch vụ và đường truyền Local đã được xác minh trực tiếp. Phiên đăng nhập trong tab của người dùng và quyền của từng vai trò vẫn chờ kiểm tra tương tác. Kết luận tổng thể D1.5 giữ nguyên PARTIAL.

### Trạng thái Frontend và Backend

| Mục | Quan sát thực tế |
| --- | --- |
| Git | `deploy/cloud-readiness` tại `992845e` |
| Frontend | PID 28664, launcher `scripts/dev.mjs`, Vite development trên `127.0.0.1:5173` và hai listener host-only hiện có |
| Backend | PID 21076, tiến trình Node chạy `dist/main` trên `127.0.0.1:3000` |
| Health trực tiếp và qua Vite | `GET /api/health` trả HTTP 200 với `database=connected` trên cổng 3000, `127.0.0.1:5173` và `localhost:5173` |
| Swagger hiện hành | `GET /api/docs-json` qua proxy trả 200 và mô tả đúng `GET /api/health`, `GET /api/dashboard` và `POST /api/stock-movements` |

Kết quả health xác nhận backend hiện tại thực hiện được `SELECT 1` trên kết nối Supabase PostgreSQL đã cấu hình. `ECONNREFUSED` không tái hiện trên đường frontend → proxy → backend lúc kiểm tra. PID và listener còn nguyên sau kiểm tra. Hai tiến trình hiện có tiếp tục phục vụ phiên người dùng.

### Auth, dữ liệu và phân quyền

- Bảy endpoint GET qua Vite trả JSON HTTP 401 khi thiếu JWT, gồm `/api/auth/me`, `/api/dashboard`, `/api/products`, `/api/inventory`, `/api/transactions`, `/api/users` và `/api/scan-points`. Đây là phản hồi từ chối dự kiến. Kết quả này chỉ xác minh guard khi thiếu JWT.
- Các đường dẫn `/login`, `/products`, `/inventory`, `/transactions`, `/users`, `/scan-points` và `/stock-movement` phục vụ HTML của Vite development với HTTP 200. Kết quả này xác minh SPA fallback tại máy chủ. Trạng thái đăng nhập, chuyển trang, trang từ chối và dữ liệu sau khi React khởi tạo cần quan sát trong tab thật.
- Kỹ năng computer-use yêu cầu công cụ điều khiển giao diện chưa được cấp trong phiên này. Tìm kiếm tích hợp cũng không tìm thấy kết nối có sẵn tới tab Chrome/Edge hiện tại. Vai trò đang dùng, `/api/auth/me` với JWT thật, tải danh sách sau đăng nhập và duy trì phiên qua reload chưa được quan sát. Không lấy token, cookie, mật khẩu hoặc dữ liệu Storage.

| Vai trò | Xác thực thật | Nội dung chỉ đọc còn chờ xác minh |
| --- | --- | --- |
| ADMIN | Chưa quan sát | Dashboard, sản phẩm, tồn kho, giao dịch, quản lý người dùng và điểm quét |
| STAFF | Chưa quan sát | Sản phẩm, tồn kho, giao dịch, giao diện nhập/xuất và từ chối ở route quản trị |
| VIEWER | Chưa quan sát | Sản phẩm, tồn kho, giao dịch, từ chối ở route quản trị và không có thao tác ghi trong giao diện |

### Network, Console và phân loại lỗi

- Preflight trực tiếp tới backend trả 204 với `Access-Control-Allow-Origin` khớp hai origin Local được thử và cho phép `Authorization`. Origin khác trả 204 nhưng thiếu header cho phép origin, đúng hành vi từ chối CORS.
- API không tồn tại trả 404 qua proxy. Hai probe ban đầu dùng `GET /api/dashboard/summary` và `GET /api/stock-movements` cũng trả 404. Swagger xác nhận dashboard dùng `GET /api/dashboard` và stock movements dùng POST. Đã thử lại dashboard đúng đường dẫn và nhận 401 dự kiến. Kiểm tra stock movements chỉ đọc Swagger.
- Không quan sát HTTP 500, lỗi kết nối hoặc lỗi proxy trong các probe HTTP thực hiện. Network và Console của tab đã đăng nhập, HTTP 403 của người dùng đã xác thực, lỗi React Router phía client và lỗi tải dữ liệu sau đăng nhập vẫn chờ xác nhận. Phản hồi CLI không thay thế bằng chứng DevTools.

### Phạm vi production HTTPS

Lần này kiểm tra đường đi `HTTP Local Vite development → backend chạy dist`. Ba cổng fixture HTTPS của D1.5 đã đóng. `frontend/dist` vẫn chứa cấu hình Supabase thử nghiệm và URL HTTPS fixture. Kết quả HTTPS cô lập của D1.5 được giữ nguyên. Chưa có bằng chứng phiên đăng nhập thật trên frontend production qua HTTPS.

### Bước xác minh cần người dùng hỗ trợ

Trong tab đã đăng nhập, bật **Preserve log** ở DevTools → **Network**, reload rồi gửi vai trò hiển thị, mã HTTP của `/api/auth/me` và các danh sách đã mở, cùng loại lỗi Console nếu xuất hiện. Chỉ gửi tên endpoint, mã HTTP và loại lỗi. Để kiểm tra vai trò khác, người dùng đăng nhập thủ công bằng tài khoản đã cấp và chỉ mở các màn hình cần xác minh. D1.5.1 không thực hiện giao dịch nhập/xuất, không sửa cấu hình hay dữ liệu và dừng trước D1.5.2.
