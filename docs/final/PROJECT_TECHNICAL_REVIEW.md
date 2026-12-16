# Rà soát kỹ thuật Smart Warehouse

**Đề tài 22 · 28/11/2026.** Mốc source cục bộ `4bb347a` trên `deploy/cloud-readiness`. Mã Backend/Frontend, cấu hình và lockfile hiện có làm căn cứ mô tả triển khai. Kết quả cũ được đối chiếu với source, Swagger sinh từ runtime, schema từ bản sao lưu, phiếu giao đề, tệp Packet Tracer và minh chứng sẵn có.

## Kiến trúc và phiên bản

| Lớp | Thành phần thực tế | Phiên bản khóa hoặc đã quan sát |
| --- | --- | --- |
| Công cụ chạy | Node.js, npm | Local Node 24.15.0, npm 11.12.1. Root/Frontend khai báo Node 24.x |
| Trạm và giao diện | Trình duyệt, nhập hoặc quét mã vào form, React SPA trên Vercel | React/React DOM 19.3.1, React Router 7.18.5, Ant Design 6.7.0, Vite 7.3.7, TypeScript 5.9.3 |
| Xác thực trình duyệt | Supabase SDK | `@supabase/supabase-js` 2.119.0 |
| API | NestJS trên Render, adapter Express, validate DTO | NestJS core/platform-express 12.4.0, Express 5.3.0, TypeScript 6.0.3, `class-validator` 0.15.1 |
| Xác minh và truy cập DB | `jose`, Postgres.js, TLS | `jose` 6.2.15, `postgres` 4.1.0 |
| Dữ liệu | PostgreSQL Supabase, schema `public` + định danh Auth | PostgreSQL 17.11 theo metadata archive nghiệp vụ. Health công khai chỉ xác nhận trạng thái kết nối tại thời điểm kiểm |
| Hợp đồng và test | Swagger, Jest/Supertest, Vitest, Playwright | NestJS Swagger 12.1.1, Swagger UI 5.34.1, Jest 30.5.2, Vitest 5.1.0, Playwright 1.65.0 |
| Lab mạng | Cisco Packet Tracer | File lưu phiên bản 9.0.1.0858 |

Browser tải SPA từ Vercel, lấy phiên từ Supabase Auth và gọi Render bằng JWT. Ranh giới xác thực và quyền nghiệp vụ nằm ở Backend. Các truy vấn nghiệp vụ đi từ Backend qua kết nối PostgreSQL TLS. Supabase Auth giữ danh tính, trình duyệt lưu phiên bằng SDK và Backend liên kết `sub` đến hồ sơ nghiệp vụ. Render dùng runtime Node và biến môi trường server. Vercel phục vụ `frontend/dist`, có SPA rewrites và trang Swagger. Các phiên bản package lấy từ lockfile, phiên bản exact của OS hoặc Node instance Cloud cần Dashboard. [Kiến trúc hệ thống](diagrams/01-system-architecture.png) · [Sơ đồ Cloud](diagrams/02-cloud-deployment.png) · [Vercel config](../../vercel.json) · [Hướng dẫn triển khai](../DEPLOYMENT_GUIDE.md)

## Modules Backend và hợp đồng API

Các đường dẫn trong bảng có prefix `/api`. `OPENAPI_RUNTIME.json` được sinh từ build Local ngày 28/11/2026, chuẩn OpenAPI 3.0.0, chứa **23 operations** và khớp danh sách method/path ở Render. `docs/openapi.json` là đặc tả lịch sử 3.1.0 từng có các route cookie login/CSRF, tạo giao dịch `/transactions` và dashboard cũ. Chọn snapshot runtime hoặc `/api/docs-json` khi trích hợp đồng hiện hành.

| Module | Endpoint và vai trò kỹ thuật |
| --- | --- |
| Health | `GET /health` kiểm `SELECT 1`. `GET /health/database` là helper ẩn khỏi Swagger |
| Auth | `GET /auth/me` đọc hồ sơ. `GET /auth/admin-check` là probe ADMIN ẩn khỏi Swagger |
| Dashboard | `GET /dashboard` tổng hợp số liệu, xu hướng và hoạt động theo thông số truy vấn |
| Products | `GET, POST /products`, `PATCH /products/{id}` |
| Product Units | `GET, POST /product-units`, `PATCH /product-units/{id}` |
| Inventory | `GET /inventory` |
| Scan Points | `GET /scan-points`, `GET /scan-points/my` |
| Stock Movements | `POST /stock-movements`, `POST /stock-movements/replay` |
| Transactions | `GET /transactions`, hỗ trợ lọc và tra đúng `transactionId` |
| Users | `GET, POST /users`, `PATCH /users/{id}`, `GET, PUT /users/{id}/scan-points` |
| Account | `GET /account`, `PATCH /account/password`, `PATCH /users/{id}/password` |
| Database và Config | Tạo client SQL dùng chung, transaction và biến môi trường. Swagger ở `/api/docs` và `/api/docs-json` |

Nguồn khai báo module, decorators, mô tả quyền và tài liệu sinh theo runtime. [AppModule](../../backend/src/app.module.ts) · [Swagger setup](../../backend/src/api-docs.ts) · [Snapshot OpenAPI](OPENAPI_RUNTIME.json) · [Ma trận quyền](OPERATIONS_SECURITY_AND_RECOVERY.md)

## Modules Frontend

| Lớp chức năng | Thành phần |
| --- | --- |
| Đăng nhập và điều hướng | `LoginPage`, `AuthProvider`, `App`, `AppLayout`, trạng thái 403/404 và ranh giới lỗi |
| Hiển thị theo vai trò | Dashboard `/`, sản phẩm/quy đổi `/products`, tồn `/inventory`, lịch sử `/transactions`, hồ sơ cá nhân `/settings` |
| Vận hành kho | `/stock-movement` với nhập, xuất, preview quy đổi, điểm được cấp và khối kiểm KT2. ADMIN/STAFF có tuyến UI và vẫn cần grant ghi |
| Quản trị | `/scan-points`, `/users`, phân công điểm và modal đặt lại mật khẩu. UI quản trị giới hạn ADMIN |
| Tích hợp | Client API theo module, Supabase SDK, hook tải tài nguyên, state phân công, `sessionStorage` cho pending, trang Swagger độc lập |

Nguồn route và các file đầu vào. [App](../../frontend/src/App.tsx) · [AuthProvider](../../frontend/src/auth/AuthProvider.tsx) · [MovementPage](../../frontend/src/pages/MovementPage.tsx) · [Frontend README](../../frontend/README.md)

## Bảy bảng nghiệp vụ

| Bảng | Khóa và quan hệ |
| --- | --- |
| `products` | `product_id` PK, tên, đơn vị cơ sở, trạng thái. Trigger tạo dòng tồn khi thêm sản phẩm |
| `product_units` | PK identity `product_unit_id`, FK sản phẩm, `scan_code` unique, hệ số dương và một đơn vị cơ sở tối đa/sản phẩm |
| `inventory` | `product_id` vừa PK vừa FK, một dòng tồn theo sản phẩm, lượng cơ sở không âm, `updated_at` |
| `scan_points` | `scan_point_id` PK, tên và trạng thái điểm |
| `users` | PK identity `user_id`. `auth_user_id` FK unique đến `auth.users.id`. Role ADMIN/STAFF/VIEWER và trạng thái |
| `user_scan_point_access` | PK kép `(user_id, scan_point_id)`, FK đến hồ sơ và điểm, `assigned_by` là FK nullable về `users` |
| `stock_transactions` | `transaction_id` UUID PK toàn bảng. FK sản phẩm, điểm, người thao tác và FK kép `(product_unit_id, product_id)` đến đơn vị cùng sản phẩm. Lưu snapshot mã và hệ số, tồn trước/sau, `created_at` |

`quantity_base` của lịch sử là generated column từ số gói × hệ số. CHECK buộc nhất quán tồn trước/sau theo chiều IN/OUT. `auth.users` do Supabase quản lý ngoài bảy bảng. Archive schema ghi 7 PK, 10 FK tính cả Auth và các trigger cập nhật thời gian. [Schema](WAREHOUSE_SCHEMA.sql) · [ERD](diagrams/03-warehouse-erd.svg) · [KT3-B](../KT3_BACKUP_RESTORE_REPORT.md)

## Tính nhất quán giao dịch

Request ghi có UUID, mã quét, chiều, số gói và điểm nếu được chỉ định. Sau xác thực/DTO, service chuẩn hóa UUID, khóa advisory theo UUID và kiểm lại quyền trong transaction. Với UUID mới, Backend tra mã, khóa thứ tự sản phẩm → tồn → đơn vị, kiểm số lượng và tính lượng quy đổi. Cập nhật `inventory` và insert `stock_transactions` cùng transaction. Thành công trả `201`. Với cùng UUID, nội dung và actor phù hợp cùng quyền hiện tại, phản hồi `200` trả hàng lịch sử. Payload khác trả `409` khi đã qua kiểm quyền, còn điểm bị thu hồi hoặc không được cấp trả `403`. UUID PK và đường xử lý vi phạm unique bảo vệ bổ sung. `POST /stock-movements/replay` của STAFF chỉ tra bản đã có, UUID chưa tồn tại nhận `404`. [Service](../../backend/src/stock-movements/stock-movements.service.ts) · [Sơ đồ ghi kho](diagrams/04-stock-movement.png) · [Sơ đồ retry](diagrams/06-network-loss-retry.png)

## Xác minh Cloud ngày 28/11/2026

| Đích HTTPS | Kết quả chỉ đọc |
| --- | --- |
| Vercel `/`, `/settings` và `/swagger/` | `200` HTML cả ba, xác nhận các đường dẫn phục vụ được. Có `X-Robots-Tag: noindex, nofollow, noarchive` |
| Render `GET /api/health` | `200`, `status=ok`, `database=connected` |
| Render `GET /api/docs-json` | `200`, OpenAPI 3.0.0, 23 method/path khớp build Local |
| Render `GET /api/auth/me` thiếu Bearer | `401` |
| Render preflight từ origin Vercel | `204`, trả đúng origin Vercel và cho phép header `authorization` |

Smoke này xác nhận HTTPS công khai, routing, đường API và kết nối PostgreSQL tại mốc đo. Hai URL do nhóm cung cấp. Đăng nhập ba role trên Cloud, tác vụ ghi thật, cấu hình gói/bảo vệ trong Dashboard và commit cụ thể đang chạy cần minh chứng tương ứng. `noindex` chỉ hướng dẫn máy tìm kiếm. [Log smoke đã lọc](CLOUD_SMOKE_2026-11-28.json) · [Vercel](https://project-cnnt-22.vercel.app/) · [Render Health](https://project-cnnt-22.onrender.com/api/health) · [Render OpenAPI](https://project-cnnt-22.onrender.com/api/docs-json)

## Tình trạng hồ sơ

Đã có nguồn cho bốn yêu cầu bắt buộc của phiếu Đề 22 ở mức thiết kế và ứng dụng, cùng minh chứng KT1–KT3 và QA cho sự cố mạng/phòng thủ. Bảng mạng dựa trên cấu hình `.pkt` đã lưu, còn ping/Web và cách ly cần chạy mô phỏng. Các số liệu 2→4 điểm là tính toán dự trù. Phạm vi được kiểm và việc còn thiếu nằm trong [báo cáo nghiệm thu](FINAL_ACCEPTANCE_REPORT.md) và [checklist nộp](SUBMISSION_CHECKLIST.md).
