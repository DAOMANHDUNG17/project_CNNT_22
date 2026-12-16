# Danh mục sơ đồ kỹ thuật — Smart Warehouse

**Nhóm 7 · Đề tài 22 · F2 · 29/11/2026**

Bộ hình dùng nền trắng, chữ Times New Roman và thang xám. Chèn SVG vào Word để giữ đường nét vector hoặc PNG độ phân giải cao để tăng khả năng tương thích. Giữ tỷ lệ gốc của hình khi đổi kích thước. Với ERD SD04, có thể dùng một trang A4 ngang để các khóa và lực lượng quan hệ dễ đọc khi in. Các mục dưới đây bám theo [khung báo cáo hiện có](REPORT_CONTENT_MASTER.md).

Nguồn Mermaid của SD01–SD03 và SD05–SD08 có cấu hình trình bày trong tệp và được render bằng Mermaid 11.12.3. Nguồn SD04 dùng Python 3.9 trở lên với thư viện chuẩn. Chạy `python SD04.py [đường_dẫn.svg]` để xuất lại SVG của ERD. [Thư mục bộ sơ đồ](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Sơ đồ kiến trúc hệ thống>)

## SD01 — Kiến trúc hạ tầng CNTT tổng thể

- **Tệp** · [SD01.mmd](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Sơ đồ kiến trúc hệ thống/SD01.mmd>) · [SD01.svg](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Sơ đồ kiến trúc hệ thống/SD01.svg>) · [SD01.png](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Sơ đồ kiến trúc hệ thống/Sơ đồ mạng.png>)
- **Mục đích** · Đi từ thiết bị tại kho đến các dịch vụ phục vụ ứng dụng và chỉ rõ vai trò của mô hình thử nghiệm LAN.
- **Chú thích đưa vào báo cáo** · Hình SD01. Kiến trúc tổng thể Smart Warehouse gồm hạ tầng tại kho đề xuất, Cloud demo đã triển khai và mô hình mạng Packet Tracer độc lập.
- **Phạm vi và trạng thái** · Cloud demo gồm Vercel, Render, Supabase Auth và PostgreSQL. Packet Tracer mô phỏng LAN độc lập. Hai đầu đọc USB HID, máy trạm quản lý, thiết bị LAN và uplink Internet là phương án cho kho thực tế.
- **Căn cứ kỹ thuật** · [Tổng quan mã nguồn](../../README.md) · [Hồ sơ Cloud](CLOUD_SMOKE_2026-11-28.json) · [Dự toán thiết bị](RESOURCE_SIZING_AND_SCALABILITY.md) · [MC01](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Minh chứng mạng/MC01_Topology.png>)
- **Vị trí trong báo cáo** · 3. Kiến trúc hạ tầng.

## SD02 — Triển khai Cloud

- **Tệp** · [SD02.mmd](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Sơ đồ kiến trúc hệ thống/SD02.mmd>) · [SD02.svg](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Sơ đồ kiến trúc hệ thống/SD02.svg>) · [SD02.png](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Sơ đồ kiến trúc hệ thống/Sơ đồ Triển khai Cloud.png>)
- **Mục đích** · Theo dõi các kết nối từ trình duyệt và tách ứng dụng tĩnh khỏi API, Auth và cơ sở dữ liệu.
- **Chú thích đưa vào báo cáo** · Hình SD02. Trình duyệt tải React SPA từ Vercel, gọi Render và Supabase Auth qua HTTPS. Render dùng PostgreSQL qua TLS và gọi dịch vụ Auth khi cần.
- **Phạm vi và trạng thái** · Cloud demo đã triển khai theo hồ sơ smoke ngày 28/11/2026. Trình duyệt gọi REST API trực tiếp trên Render. Backend dùng JWKS để xác minh JWT và dùng API Auth cho thao tác tài khoản.
- **Căn cứ kỹ thuật** · [Vercel](../../vercel.json) · [Cấu hình Frontend](../../frontend/config/production.ts) · [HTTP client](../../frontend/src/lib/backend-api.ts) · [PostgreSQL](../../backend/src/database/database.service.ts) · [JWKS](../../backend/src/auth/jwt-verifier.service.ts) · [Dịch vụ Auth phía Backend](../../backend/src/users/supabase-admin.service.ts) · [Smoke Cloud](CLOUD_SMOKE_2026-11-28.json)
- **Vị trí trong báo cáo** · 3. Kiến trúc hạ tầng.

## SD03 — Topology mạng và thiết kế logic

- **Tệp** · [SD03.mmd](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Sơ đồ kiến trúc hệ thống/SD03.mmd>) · [SD03.svg](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Sơ đồ kiến trúc hệ thống/SD03.svg>) · [SD03.png](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Sơ đồ kiến trúc hệ thống/Topology mạng và thiết kế logic.png>)
- **Mục đích** · Trình bày cổng access/trunk, địa chỉ IP, router-on-a-stick và cách ly giữa hai VLAN quét.
- **Chú thích đưa vào báo cáo** · Hình SD03. Mạng LAN Smart Warehouse trong Packet Tracer gồm ba VLAN và hai ACL inbound. Hai trạm vào được SERVER-WEB, còn truy cập trực tiếp giữa hai trạm bị chặn.
- **Phạm vi và trạng thái** · Mô phỏng đã nghiệm thu F1. Ping 6/6 ca đạt sau retest và HTTP 2/2 ca đạt. SERVER-WEB là đích HTTP mô phỏng trong LAN độc lập.
- **Căn cứ kỹ thuật** · [Danh mục ảnh F1](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Minh chứng mạng/Danh_muc_minh_chung.txt>) · [Cấu hình nền trong hồ sơ mạng](NETWORK_INFRASTRUCTURE_DESIGN.md) · [Đối chiếu F1](#đối-chiếu-nghiệm-thu-f1)
- **Vị trí trong báo cáo** · 4. Thiết kế mạng.

## SD04 — ERD bảy bảng nghiệp vụ

- **Tệp** · [SD04.py](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Sơ đồ kiến trúc hệ thống/SD04.py>) · [SD04.svg](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Sơ đồ kiến trúc hệ thống/SD04.svg>) · [SD04.png](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Sơ đồ kiến trúc hệ thống/ERD bảy bảng nghiệp vụ.png>)
- **Mục đích** · Giải thích quan hệ và các ràng buộc quyết định tính nhất quán của tồn, lịch sử và phân quyền điểm quét.
- **Chú thích đưa vào báo cáo** · Hình SD04. ERD bảy bảng nghiệp vụ trong schema public. Khóa `users.auth_user_id` tham chiếu định danh bên ngoài schema tại Supabase Auth.
- **Phạm vi và trạng thái** · Mô hình dữ liệu theo DDL đã trích từ bản sao lưu nghiệp vụ ngày 25/11/2026. Hình chọn các cột cần cho khóa, quan hệ và nghiệp vụ. Quan hệ `products`–`inventory` là 1 đến 0..1 theo ràng buộc PK/FK. Trigger tạo dòng tồn khi thêm sản phẩm.
- **Căn cứ kỹ thuật** · [DDL đã đối chiếu](WAREHOUSE_SCHEMA.sql) · [Kiểm tra cấu trúc](DATABASE_ACCEPTANCE_CHECKS.sql) · [Kiểm chứng PostgreSQL](../KT3_BACKUP_RESTORE_REPORT.md)
- **Vị trí trong báo cáo** · 5. Máy chủ và lưu trữ.

## SD05 — Trình tự nhập và xuất kho

- **Tệp** · [SD05.mmd](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Sơ đồ kiến trúc hệ thống/SD05.mmd>) · [SD05.svg](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Sơ đồ kiến trúc hệ thống/SD05.svg>) · [SD05.png](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Sơ đồ kiến trúc hệ thống/Trình tự nhập và xuất kho.png>)
- **Mục đích** · Theo vết mã quét, đơn vị đóng gói, UUID, kiểm quyền, cập nhật tồn và lưu lịch sử.
- **Chú thích đưa vào báo cáo** · Hình SD05. Trình tự nhập và xuất kho từ xác nhận trên máy trạm đến commit ở PostgreSQL. Hệ số quy đổi dùng để ghi kho được tra lại ở Backend.
- **Phạm vi và trạng thái** · Luồng hiện có trong cả form IN và OUT. Backend ghi tồn và lịch sử cùng transaction. KT1 kiểm nghiệp vụ ghi, còn KT2 kiểm UUID mới, replay và xung đột.
- **Căn cứ kỹ thuật** · [Form nhập](../../frontend/src/pages/MovementPage.tsx) · [Form xuất](../../frontend/src/pages/StockOutPanel.tsx) · [API ghi kho](../../backend/src/stock-movements/stock-movements.controller.ts) · [Transaction](../../backend/src/stock-movements/stock-movements.service.ts) · [OpenAPI runtime](OPENAPI_RUNTIME.json) · [Nghiệm thu KT1/KT2](FINAL_ACCEPTANCE_REPORT.md) · [Báo cáo KT2](../KT2_TEST_REPORT.md)
- **Vị trí trong báo cáo** · 9. Luồng dữ liệu quét mã.

## SD06 — Xác thực và phân quyền

- **Tệp** · [SD06.mmd](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Sơ đồ kiến trúc hệ thống/SD06.mmd>) · [SD06.svg](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Sơ đồ kiến trúc hệ thống/SD06.svg>) · [SD06.png](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Sơ đồ kiến trúc hệ thống/Xác thực và phân quyền.png>)
- **Mục đích** · Giải thích nguồn phát JWT, ranh giới định danh và phân công điểm quét tại thời điểm gửi yêu cầu.
- **Chú thích đưa vào báo cáo** · Hình SD06. Supabase Auth cấp JWT. NestJS xác minh token, tra hồ sơ và vai trò, rồi kiểm lại phân công điểm quét trước khi ghi kho.
- **Phạm vi và trạng thái** · Xác thực và phân quyền trong mã nguồn Cloud demo. KT3-A kiểm VIEWER bị chặn ghi. E4 kiểm thu hồi quyền trong cùng phiên STAFF trên Local QA. Quyền điểm quét lấy từ hồ sơ nghiệp vụ, độc lập với VLAN hoặc địa chỉ IP.
- **Căn cứ kỹ thuật** · [Đăng nhập](../../frontend/src/auth/AuthProvider.tsx) · [JWT verifier](../../backend/src/auth/jwt-verifier.service.ts) · [AuthGuard](../../backend/src/auth/auth.guard.ts) · [RolesGuard](../../backend/src/auth/roles.guard.ts) · [Kiểm quyền ghi](../../backend/src/stock-movements/stock-movements.service.ts) · [KT3-A](FINAL_ACCEPTANCE_REPORT.md) · [E4](../SECURITY_DEFENSE_VERIFICATION_REPORT.md)
- **Vị trí trong báo cáo** · 8. Xác thực và phân quyền.

## SD07 — Gián đoạn mạng và gửi lại

- **Tệp** · [SD07.mmd](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Sơ đồ kiến trúc hệ thống/SD07.mmd>) · [SD07.svg](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Sơ đồ kiến trúc hệ thống/SD07.svg>) · [SD07.png](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Sơ đồ kiến trúc hệ thống/Gián đoạn mạng và gửi lại.png>)
- **Mục đích** · So sánh kết quả khi yêu cầu chưa đến API với khi Backend đã commit và phía trình duyệt mất phản hồi.
- **Chú thích đưa vào báo cáo** · Hình SD07. Sau khi mạng phục hồi, người dùng gửi lại cùng UUID và payload. Ca E1 ghi mới, trả HTTP 201. Ca E2 trả HTTP 200 từ lịch sử, giữ nguyên tồn.
- **Phạm vi và trạng thái** · Gửi lại thủ công là luồng hiện có. `sessionStorage` hỗ trợ khôi phục lượt chờ khi tải lại cùng tab và cùng người dùng nếu dữ liệu phiên còn. E1/E2 được kiểm chứng bằng lỗi chủ động trên Local QA với NestJS, PostgreSQL và Auth mock.
- **Căn cứ kỹ thuật** · [Lượt chờ IN](../../frontend/src/lib/pendingStockIn.ts) · [Lượt chờ OUT](../../frontend/src/lib/pendingStockOut.ts) · [Form IN](../../frontend/src/pages/MovementPage.tsx) · [Form OUT](../../frontend/src/pages/StockOutPanel.tsx) · [Rà soát E1](../NETWORK_FAILURE_READINESS_REPORT.md) · [Kịch bản E1/E2](../NETWORK_FAILURE_DEMO_RUNBOOK.md) · [Kết quả E1/E2](NETWORK_RETRY_QA_2026-11-28.json)
- **Vị trí trong báo cáo** · 10. Sao lưu và phục hồi, liên hệ mục 11.

## SD08 — Sao lưu và phục hồi PostgreSQL

- **Tệp** · [SD08.mmd](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Sơ đồ kiến trúc hệ thống/SD08.mmd>) · [SD08.svg](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Sơ đồ kiến trúc hệ thống/SD08.svg>) · [SD08.png](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Sơ đồ kiến trúc hệ thống/Sơ đồ Sao lưu và phục hồi PostgreSQL.png>)
- **Mục đích** · Mô tả đường đi của archive và cách kiểm chứng tính toàn vẹn sau restore.
- **Chú thích đưa vào báo cáo** · Hình SD08. KT3-B sao lưu schema public của kho từ Supabase, phục hồi sang PostgreSQL QA cô lập và đối chiếu dữ liệu cùng các ràng buộc.
- **Phạm vi và trạng thái** · Quy trình đã kiểm chứng trên PostgreSQL QA local. `auth.users` tối thiểu được chuẩn bị để kiểm FK. Phạm vi archive là cấu trúc và dữ liệu nghiệp vụ trong `public`. Khôi phục đầy đủ Supabase Auth, Storage hoặc cấu hình project nằm ngoài phạm vi KT3-B.
- **Căn cứ kỹ thuật** · [Báo cáo KT3-B](../KT3_BACKUP_RESTORE_REPORT.md) · [Runbook QA](../KT3_QA_RUNBOOK.md) · [SQL đối chiếu](../kt3-readonly-checks.sql) · [Nghiệm thu](FINAL_ACCEPTANCE_REPORT.md)
- **Vị trí trong báo cáo** · 10. Sao lưu và phục hồi, liên hệ mục 11.

## Đối chiếu nghiệm thu F1

| Hạng mục | Kết quả xác nhận | Căn cứ |
| --- | --- | --- |
| Topology, VLAN, trunk | Cisco 2911 nối Cisco 2960-24TT qua Gi0/0 ↔ Gi0/1. Trunk IEEE 802.1Q cho VLAN 10, 20, 30. Fa0/1, Fa0/2 và Fa0/3 lần lượt là cổng access của ba VLAN | MC01–MC03 |
| Định tuyến và IP | Gi0/0.10, .20, .30 up/up, gateway .1 tại từng mạng /24. Hai máy quét có IP .11 và máy chủ có IP .10 trong VLAN tương ứng | MC04, MC06–MC08 |
| ACL | ISOLATE_SCAN01 inbound trên Gi0/0.10, ISOLATE_SCAN02 inbound trên Gi0/0.20. Bộ đếm deny/permit lần lượt là 4/17 và 4/13 tại thời điểm chụp | MC05, MC13 |
| Ping | 6/6 ca đạt kỳ vọng. Hai gateway và hai lượt ping server thành công 4/4 sau retest. Hai lượt liên VLAN quét bị chặn đúng thiết kế. SCAN-01 đến server đạt 3/4 ở lượt đầu và 4/4 khi thử lại | MC09, MC10, MC12 |
| HTTP | 2/2 ca đạt. Cả hai máy quét tải trang tại `http://192.168.30.10` | MC11 |

Hồ sơ mạng ghi mốc trích cấu hình. Bảng trên đối chiếu kết quả theo bộ ảnh F1 đã nghiệm thu. [Danh mục minh chứng F1](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Minh chứng mạng/Danh_muc_minh_chung.txt>) · [Hồ sơ cấu hình lưu](NETWORK_INFRASTRUCTURE_DESIGN.md)

## Phạm vi đối chiếu và giới hạn

- Hợp đồng API dùng `OPENAPI_RUNTIME.json` và controller hiện tại. Bản `docs/openapi.json` ghi hợp đồng của phiên bản cũ. [Đối chiếu API](PROJECT_TECHNICAL_REVIEW.md)
- Kho mã nguồn hiện tại thiếu chuỗi migration đang áp dụng để truy vết lần lượt từng thay đổi. Căn cứ ERD là DDL được trích từ backup cùng các phép kiểm cấu trúc trong hồ sơ. Cấu hình schema trực tiếp sau mốc backup nằm ngoài phạm vi F2. [DDL](WAREHOUSE_SCHEMA.sql) · [SQL kiểm tra](DATABASE_ACCEPTANCE_CHECKS.sql)
- Trạng thái Cloud dựa trên báo cáo smoke ngày 28/11/2026. Hạ tầng vật lý tại kho là đề xuất. E1/E2 và E4 có kết quả trong phạm vi Local QA, còn KT3-B giới hạn ở bản sao nghiệp vụ `public`. [Smoke Cloud](CLOUD_SMOKE_2026-11-28.json) · [Nghiệm thu dự án](FINAL_ACCEPTANCE_REPORT.md)
