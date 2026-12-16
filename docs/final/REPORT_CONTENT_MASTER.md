# Nội dung thống nhất cho báo cáo Smart Warehouse

**Nhóm 7 · Đề tài 22 · F5 · 29/11/2026**

Dùng tài liệu này làm nguồn viết báo cáo nhóm 12–18 trang nội dung chính. Bảng nghiệm thu lưu kết quả theo môi trường, còn checklist xác định tệp nào có thể trích dẫn và việc nào còn phải hoàn thiện trước khi nộp. [Nghiệm thu](FINAL_ACCEPTANCE_REPORT.md) · [Checklist](SUBMISSION_CHECKLIST.md)

## 1. Tổng quan đề tài

Kho hàng cần ghi và kiểm soát dữ liệu nhập, xuất, tồn từ các điểm quét. Mỗi lượt ghi cần truy được mã giao dịch, thời gian, người thực hiện và điểm quét. Trọng tâm là kiến trúc hạ tầng, kết nối, phân quyền, nhất quán tồn kho và khả năng khôi phục khi gián đoạn. Phạm vi ban đầu gồm hai điểm quét trong một kho và phương án tăng lên bốn điểm.

Nhóm triển khai ứng dụng demo trên Cloud, kiểm thử chức năng trên các môi trường được ghi trong biên bản, và kiểm kết nối nội bộ bằng Packet Tracer. Thiết bị quét USB HID, switch/router tại kho và máy quản lý là phương án triển khai vật lý. [Phiếu giao Đề tài 22](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Phieu giao de tai.docx>) · [Phạm vi nghiệm thu](FINAL_ACCEPTANCE_REPORT.md#căn-cứ-và-phạm-vi-nghiệm-thu)

## 2. Phân tích yêu cầu

| Yêu cầu từ phiếu | Đáp ứng |
| --- | --- |
| Thiết kế mạng, máy chủ, lưu trữ, vai trò và luồng quét | Phân lớp LAN, trình duyệt, Web Hosting, API, Auth và DB. Dùng VLAN, ACL và ma trận quyền theo từng ranh giới. |
| Mô phỏng hai điểm quét, lưu mã, thời gian và người thực hiện | Hai PC tại VLAN riêng trong Packet Tracer. Ứng dụng quản lý hai điểm nghiệp vụ và lưu UUID, thời gian, người và điểm. |
| Ghi/đọc dữ liệu mẫu, phân quyền, sao lưu, phát hiện trùng và thao tác sai | Kiểm tồn và lịch sử, từ chối VIEWER ghi, phân công STAFF, dùng UUID nhận diện replay và phục hồi schema nghiệp vụ. |
| Ước lượng gấp đôi điểm quét và xử lý sau mất mạng | Dự toán máy/cổng, số người, dung lượng và băng thông. Gửi lại thủ công cùng UUID rồi đối chiếu DB. |

Phiếu yêu cầu KT1–KT3, bảng kết quả có mốc, video 5–7 phút và mỗi thành viên có sản phẩm kỹ thuật riêng. Tên, MSSV, vai trò thực tế, tệp do mỗi thành viên tạo và mức hỗ trợ cần chính người đó xác nhận. [Phiếu giao Đề tài 22](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Phieu giao de tai.docx>) · [Bảng nghiệm thu chi tiết](FINAL_ACCEPTANCE_REPORT.md#ma-trận-yêu-cầu-giảng-viên)

## 3. Kiến trúc hạ tầng

Tại kho, đầu quét USB HID đưa mã vào trình duyệt trên máy trạm. Máy trạm và máy quản lý dùng LAN Ethernet qua switch và router Internet theo phương án thiết kế. Trình duyệt tải React SPA từ Vercel và gọi trực tiếp Render qua HTTPS. Supabase Auth cấp phiên/JWT. NestJS xác minh JWT qua JWKS, dùng dịch vụ Auth cho tác vụ tài khoản và mở kết nối TLS đến PostgreSQL để xử lý nghiệp vụ. Vercel cung cấp tệp tĩnh và SPA routing.

Cloud demo đã có mốc smoke ngày 28/11. F1 kiểm mạng LAN nội bộ trong Packet Tracer. Nối hai phần thành một đường đi sản xuất vật lý là phương án kiến trúc ở SD01. Chèn [SD01](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Sơ đồ kiến trúc hệ thống/Sơ đồ mạng.png>) để trình bày tổng thể và [SD02](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Sơ đồ kiến trúc hệ thống/Sơ đồ Triển khai Cloud.png>) để giải thích từng đường kết nối Cloud. [Chú thích và nguồn hình](DIAGRAMS_INDEX.md) · [Cloud smoke](CLOUD_SMOKE_2026-11-28.json) · [Cấu hình Vercel](../../vercel.json) · [Hướng dẫn triển khai](../DEPLOYMENT_GUIDE.md)

## 4. Thiết kế mạng

Mô hình F1 dùng Cisco 2960-24TT và Cisco 2911 theo router-on-a-stick. Trunk IEEE 802.1Q từ SW-Warehouse Gi0/1 đến R-Warehouse Gi0/0 mang VLAN 10, 20, 30, native VLAN 1. Router định tuyến liên VLAN trên ba subinterface. ACL `ISOLATE_SCAN01` inbound ở Gi0/0.10 và `ISOLATE_SCAN02` inbound ở Gi0/0.20 từ chối truy cập trực tiếp giữa hai VLAN quét, trong khi cả hai tới được SERVER-WEB.

| VLAN và ứng dụng mô phỏng | Cổng access | IP máy | Subinterface và gateway |
| --- | --- | --- | --- |
| 10 `SCAN_01`, PC1-SCAN1 | Fa0/1 | 192.168.10.11/24 | Gi0/0.10, 192.168.10.1 |
| 20 `SCAN_02`, PC2-SCAN2 | Fa0/2 | 192.168.20.11/24 | Gi0/0.20, 192.168.20.1 |
| 30 `SERVER`, SERVER-WEB | Fa0/3 | 192.168.30.10/24 | Gi0/0.30, 192.168.30.1 |

SERVER-WEB cung cấp trang HTTP thử nghiệm trong LAN mô phỏng. Hai điểm quét dùng Browser của Packet Tracer để kiểm HTTP. Không suy ra thông lượng, độ trễ Cloud hoặc năng lực WAN thực tế từ Ping/HTTP F1. Chèn [SD03](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Sơ đồ kiến trúc hệ thống/Topology mạng và thiết kế logic.png>) với bảng IP. Đưa MC01–MC08 về topology/cổng/IP và MC09–MC13 về Ping, HTTP, retest và bộ đếm ACL vào phần minh chứng. [Ảnh MC01–MC13](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Minh chứng mạng/Danh_muc_minh_chung.txt>) · [Đối chiếu F1](DIAGRAMS_INDEX.md#đối-chiếu-nghiệm-thu-f1)

## 5. Máy chủ và lưu trữ

Vercel lưu và phân phối bản build Frontend. Render chạy tiến trình Node.js/NestJS đảm nhiệm xác thực Backend, quy đổi và ghi kho. PostgreSQL Supabase lưu dữ liệu bền vững, dùng khóa và transaction bảo vệ tính nhất quán. Supabase Auth lưu danh tính và cấp phiên, liên kết với hồ sơ của ứng dụng qua `auth_user_id`.

Chèn [SD04](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Sơ đồ kiến trúc hệ thống/ERD bảy bảng nghiệp vụ.png>) ở phần dữ liệu. Bảy bảng `public` gồm `products`, `product_units`, `inventory`, `stock_transactions`, `scan_points`, `users`, `user_scan_point_access`. Danh mục và đơn vị quy đổi nhận diện mã quét. Tồn gắn với sản phẩm; lịch sử lưu UUID, mã, hệ số, tồn trước/sau, người và điểm. Bảng phân công nối người với điểm và có trạng thái được cấp. `auth.users` nằm ngoài bảy bảng và là đích của một FK. [DDL từ bản sao nghiệp vụ](WAREHOUSE_SCHEMA.sql) · [Sơ đồ và nguồn](DIAGRAMS_INDEX.md)

## 6. Trách nhiệm Cloud và nhóm

| Bên | Trách nhiệm |
| --- | --- |
| Vercel, Render, Supabase | Lần lượt vận hành phân phối giao diện, nền tảng chạy API và dịch vụ PostgreSQL/Auth theo chính sách của gói. |
| Nhóm phụ trách triển khai | Chốt phiên bản, origin, thiết lập dịch vụ, quyền Dashboard, secret và khả năng quay về phiên bản tương thích. Theo dõi Vercel Usage, Render Metrics/Logs/Health và Supabase Observability. |
| Nhóm phụ trách dữ liệu và ADMIN | Rà tài khoản/quyền, backup, kiểm thử restore QA, đối chiếu dữ liệu, ghi nhận lỗi và xác nhận thời điểm mở lại nghiệp vụ. |

F4 đề xuất kiểm sức khỏe và backup theo ngày, rà quyền và xu hướng tài nguyên theo tuần, diễn tập restore và cập nhật dự toán theo tháng. Các việc này thuộc phương án vận hành của nhóm. [F4](OPERATIONS_SECURITY_AND_RECOVERY.md)

## 7. Tài nguyên và khả năng mở rộng

Mốc dưới đây do người dùng xác nhận ngày 29/11/2026 và được đối chiếu với ảnh có sẵn theo từng chỉ tiêu. [Ảnh và phạm vi đo](SUBMISSION_CHECKLIST.md#minh-chứng-cloud-ngày-29112026)

| Dịch vụ | Gói và tài nguyên đã xác nhận | Giá trị quan sát và phạm vi |
| --- | --- | --- |
| **Vercel Hobby** | **0 USD/tháng**. Fast Data Transfer 100 GB. Fast Origin Transfer 10 GB. | **7 ngày, All Projects**. Fast Data Transfer 9,41 MB, CDN Requests 565, Fast Origin Transfer 0 B, CDN Request CPU Duration 0 giây. |
| **Render Hobby + Free Instance** | **0 USD/tháng** cho instance. 0,15 CPU, 512 MB RAM. Workspace tối đa 25 dịch vụ và 5 GB băng thông. | Backend có Outbound Bandwidth **2 MB trong tháng**. Biểu đồ CPU/RAM trống tại mốc chụp, nên chưa có giá trị sử dụng CPU/RAM thực tế. |
| **Supabase Free** | **0 USD/tháng**. Shared CPU, RAM 500 MB, hạn mức Database 500 MB, ổ đĩa cấp 2 GB. Egress 5 GB, Cached Egress 5 GB, File Storage 1 GB, Auth 50.000 MAU. | Database 0,03 GB (khoảng 30 MB). Disk Usage 307,05 MB. CPU Usage 0,93%, Memory Usage 401,14 MB, Memory Commitment 1,15 GB (`Problematic`). Database Connections 7, mốc biểu đồ 60. Network Throughput 7,2 KB/s. Auth có 8 tài khoản theo xác nhận của người dùng. |

Database size khoảng 30 MB được dùng làm nền tính. Disk Usage 307,05 MB thuộc ổ đĩa, còn 500 MB là hạn mức Database. Memory Commitment `Problematic` là trạng thái quan sát cần theo dõi. CPU/RAM cấp cho Render khác số thực dùng. Dashboard Vercel ở phạm vi All Projects, Render outbound theo tháng của Backend và Supabase observability theo cửa sổ quan sát. 50.000 MAU là hạn mức theo tháng, 8 là tổng tài khoản Auth, 3/5 là số người đồng thời theo kịch bản thiết kế.

Một kho có 2 hoặc 4 điểm quét. Mỗi điểm có 1 nhân viên đồng thời, cộng 1 quản lý, tương ứng **3 và 5 người đồng thời theo thiết kế**. Mỗi điểm xác nhận trung bình 1 giao dịch/phút trong ca 8 giờ/ngày, 26 ngày/tháng, 12 tháng/năm. Mỗi giao dịch đã commit dự trù **2 KiB** cho lịch sử và index liên quan. Mỗi giao dịch dự trù **10 kB tổng gửi và nhận** trên đường máy trạm–Render. Tách lưu lượng quản lý, phân phối SPA, Auth và đường Render–Supabase khỏi ước lượng này.

| Chỉ tiêu | 2 điểm | 4 điểm |
| --- | ---: | ---: |
| Nhân viên và quản lý đồng thời theo thiết kế | 2 + 1 = 3 | 4 + 1 = 5 |
| Giao dịch/ngày | 960 | 1.920 |
| Giao dịch/tháng | 24.960 | 49.920 |
| Giao dịch/năm | 299.520 | 599.040 |
| Tăng mới của lịch sử/index trong năm | 613,4 MB | 1.226,8 MB |
| Tổng Database cuối năm, gồm nền 30 MB và dự phòng 30% cho phần tăng mới | **827,4 MB** | **1.624,9 MB** |
| Gửi và nhận API nghiệp vụ/ngày | 9,6 MB | 19,2 MB |
| Gửi và nhận API nghiệp vụ/tháng | 249,6 MB | 499,2 MB |
| Gửi và nhận API trung bình trong ca | 2,67 kb/s | 5,33 kb/s |

Công thức dùng giao dịch/ngày = số điểm × 60 × 8, giao dịch/tháng = ngày × 26 và giao dịch/năm = tháng × 12. Dung lượng cuối năm = 30 MB + (giao dịch/năm × 2.048 / 1.000.000) × 1,30. Lưu lượng API/tháng = giao dịch/tháng × 10.000 byte. So với mốc 423,7 MB / 822,4 MB cũ dùng 1 KiB, nền 25 MB và dự phòng 30%, kịch bản F5 tăng gấp đôi phần byte/giao dịch rồi cập nhật nền thành 30 MB. Đọc F3 để lấy diễn giải, giả định chi phí và ngưỡng hành động. [Phép tính và thiết bị](RESOURCE_SIZING_AND_SCALABILITY.md)

Hai cấu hình cần 2/4 máy quét và 1 máy quản lý, 4/6 cổng switch sử dụng tính cả uplink. Dự toán còn thiếu số đo giờ cao điểm, dung lượng tăng thực tế và tải Cloud tối đa. Theo mô hình, cả hai kịch bản vượt hạn mức Database 500 MB trong năm đầu. Việc chọn gói và băng thông dự phòng cần dựa trên mức sử dụng theo đúng tuyến và số đo vận hành. [F3](RESOURCE_SIZING_AND_SCALABILITY.md)

## 8. Xác thực và phân quyền

Chèn [SD06](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Sơ đồ kiến trúc hệ thống/Xác thực và phân quyền.png>) để trình bày Supabase Auth cấp JWT, NestJS xác minh chữ ký/issuer/audience/hạn, tra hồ sơ đang hoạt động theo `sub` rồi kiểm quyền của route. Backend lấy vai trò từ PostgreSQL. Sau kiểm quyền route, giao dịch ghi còn kiểm phân công điểm quét và trạng thái điểm. Quyền ứng dụng có căn cứ ở tài khoản và grant. ACL F1 chỉ áp dụng cho mạng mô phỏng. CORS cho phép origin của trình duyệt, còn JWT/guards kiểm quyền truy cập API. [Ma trận F4](OPERATIONS_SECURITY_AND_RECOVERY.md#quyền-nghiệp-vụ) · [E4](../SECURITY_DEFENSE_VERIFICATION_REPORT.md) · [OpenAPI runtime](OPENAPI_RUNTIME.json)

| Vai trò | Quyền vận hành chính theo source |
| --- | --- |
| ADMIN | Đọc dữ liệu, quản lý danh mục/tài khoản/điểm được cấp, ghi IN/OUT nếu có grant hợp lệ, đổi mật khẩu của mình và đặt lại cho tài khoản khác. |
| STAFF | Đọc dữ liệu theo route, ghi IN/OUT ở đúng một điểm active được cấp, được gọi route replay riêng khi còn quyền và khớp giao dịch gốc, tự đổi mật khẩu. |
| VIEWER | Đọc dữ liệu theo route và tự đổi mật khẩu. Route ghi từ chối. |

Role `postgres` có `BYPASSRLS` theo audit gần nhất. Thử nghiệm quyền thấp hơn có kết quả ở SQL QA. Việc áp dụng production và nghiệm thu vòng đời phiên Auth thật cần minh chứng riêng. [Bảo mật Supabase](../SUPABASE_SECURITY_ACCEPTANCE_REPORT.md)

## 9. Luồng dữ liệu quét mã

Chèn [SD05](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Sơ đồ kiến trúc hệ thống/Trình tự nhập và xuất kho.png>). Nhân viên quét hoặc nhập mã, chọn IN/OUT và số đơn vị. Form đọc dữ liệu sản phẩm, quy đổi, tồn và điểm được cấp. Khi xác nhận, form tạo UUID và gửi API bằng Bearer JWT. Backend kiểm người, grant, mã và hệ số quy đổi, rồi khóa và cập nhật số lượng tồn cùng lịch sử trong một transaction PostgreSQL. Bản ghi lưu người thực hiện, thời gian, điểm, mã, hệ số và tồn trước/sau. [Service giao dịch](../../backend/src/stock-movements/stock-movements.service.ts) · [DDL](WAREHOUSE_SCHEMA.sql) · [Video KT1](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/KT1_Smart_Warehouse_Minh_Chung_Noi_Bat.mp4>)

Lượt hợp lệ mới trả `201`. Gửi lại cùng UUID, người, điểm và nội dung hợp lệ trả `200` từ lịch sử, tồn giữ nguyên. Đổi nội dung trên cùng UUID có thể trả `409`. Giao dịch mới và lượt lặp đều qua kiểm tra quyền hiện tại. Tiếng bíp quét mã xác nhận đầu vào tại trạm. Phản hồi API và lịch sử theo UUID xác nhận trạng thái ghi tại máy chủ. [Video KT2](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/KT2_Smart_Warehouse_V4_Ghi_Chu_Chinh_Xac_FINAL (1).mp4>) · [F4](OPERATIONS_SECURITY_AND_RECOVERY.md)

## 10. Sao lưu và phục hồi

Chèn [SD08](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Sơ đồ kiến trúc hệ thống/Sơ đồ Sao lưu và phục hồi PostgreSQL.png>) cho KT3-B. Dùng `pg_dump` định dạng custom của schema `public`, xác minh mục lục và SHA-256, rồi `pg_restore` vào PostgreSQL QA cô lập. `auth.users` tối thiểu phục vụ FK. Biên bản KT3-B đối chiếu **7 bảng, 97 dòng, 7/7 PK, 10/10 FK và 0 bản ghi mồ côi**. Phục hồi toàn bộ Supabase Auth, cấu hình nền tảng và Storage nằm ngoài phạm vi archive. [KT3-B](../KT3_BACKUP_RESTORE_REPORT.md) · [SQL đối chiếu](../kt3-readonly-checks.sql) · [Video KT3](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/KT3_Smart_Warehouse_Tu_Nhien.mp4>)

Chèn [SD07](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Sơ đồ kiến trúc hệ thống/Gián đoạn mạng và gửi lại.png>) cho E1/E2. Giữ lượt đang chờ theo người dùng và chiều trong `sessionStorage`. Cùng tab, origin và tài khoản có thể đọc lại bản chờ khi reload nếu storage còn hoạt động. Người dùng bấm retry thủ công cùng UUID. Nếu lần đầu chưa tới Backend, request hợp lệ ghi một lần và trả `201`. Nếu Backend đã commit và mất phản hồi, replay hợp lệ trả `200` và giữ tồn. Đóng tab có thể mất lượt chờ, nên đối chiếu tồn và lịch sử theo UUID trước khi tạo lượt mới. Offline queue, auto-retry và failover chưa triển khai. [Log E1/E2](NETWORK_RETRY_QA_2026-11-28.json) · [F4](OPERATIONS_SECURITY_AND_RECOVERY.md)

Chính sách đề xuất là backup hằng ngày, lưu **7 bản ngày, 4 bản tuần, 3 bản tháng**, RPO mục tiêu **24 giờ**, RTO mục tiêu **4 giờ** trong diễn tập phục hồi dữ liệu nghiệp vụ. Mục tiêu này cần đo trong các lần diễn tập. [Chính sách F4](OPERATIONS_SECURITY_AND_RECOVERY.md#chính-sách-đề-xuất)

## 11. Kết quả kiểm thử

| Ca | Kết quả sử dụng trong báo cáo | Môi trường và nguồn |
| --- | --- | --- |
| KT1 | Ghi nhập, xuất và đối chiếu tồn/lịch sử. Regression QA ghi `0 → 12 → 6`, xuất vượt tồn `409`. | [Video KT1](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/KT1_Smart_Warehouse_Minh_Chung_Noi_Bat.mp4>) · [Hồi quy QA](../SECURITY_QA_VALIDATION_REPORT.md) |
| KT2 | SP020 `201 → 200 → 409`, tồn `20 → 23` rồi giữ ở 23. Ca Postman kho thật có minh chứng riêng còn thiếu. | [Video Swagger/Supabase](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/KT2_Smart_Warehouse_V4_Ghi_Chu_Chinh_Xac_FINAL (1).mp4>) · [Biên bản KT2](../KT2_TEST_REPORT.md) |
| KT3-A | VIEWER đọc `200`, ghi `403`, dữ liệu giữ nguyên. | [Video KT3](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/KT3_Smart_Warehouse_Tu_Nhien.mp4>) · [Đối chiếu QA](../SECURITY_QA_VALIDATION_REPORT.md) |
| KT3-B | **7 bảng, 97 dòng, 7/7 PK, 10/10 FK, 0 orphan** theo biên bản 19/11. | [Biên bản restore PostgreSQL QA](../KT3_BACKUP_RESTORE_REPORT.md). Clip KT3 minh họa một mốc archive khác. |
| E1 | Request đầu chưa đến API. Retry `201`/false, tồn `100 → 52`, một dòng. | [Local QA với Auth mock](NETWORK_RETRY_QA_2026-11-28.json) |
| E2 | Tồn đã là 148 và có một dòng trước retry. Retry `200`/true, dữ liệu giữ nguyên. | [Local QA với Auth mock](NETWORK_RETRY_QA_2026-11-28.json) |
| E3 | **Không thực hiện.** | Phạm vi nhóm chốt |
| E4 | 3/3 đạt gồm thu hồi điểm quét, quyền mật khẩu và đối chứng CORS/JWT/role. | [Local QA, Auth mock, HTTPS loopback](../SECURITY_DEFENSE_VERIFICATION_REPORT.md) |
| F1 | **Ping 6/6 sau retest, HTTP 2/2, 13 mã minh chứng**. Ping chéo bị chặn cả hai chiều. | [Ảnh MC01–MC13](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Minh chứng mạng/Danh_muc_minh_chung.txt>) · [Đối chiếu](DIAGRAMS_INDEX.md#đối-chiếu-nghiệm-thu-f1) |
| Cloud smoke | Trang/deep link/Swagger và health `200`, thiếu JWT `401`, preflight `204`, OpenAPI khớp 23 method/path. | [Hồ sơ chỉ đọc 28/11](CLOUD_SMOKE_2026-11-28.json) |

Khi dựng bảng nộp, ghi đầu vào, thao tác, kỳ vọng, kết quả, môi trường, thời điểm hoặc timecode và tệp đối chiếu. Bảng chi tiết đã có các mốc clip gốc. [Nghiệm thu](FINAL_ACCEPTANCE_REPORT.md#kết-quả-kiểm-thử) · [Danh mục tệp](SUBMISSION_CHECKLIST.md)

## 12. Đánh giá và kết luận

Bộ minh chứng đủ để viết báo cáo thiết kế hạ tầng, kiến trúc Cloud demo, LAN mô phỏng, mô hình dữ liệu, kiểm quyền và phục hồi. Điểm kỹ thuật chính của đề là truy vết từ một lượt quét qua UUID đến tồn và lịch sử, kể cả khi yêu cầu bị gián đoạn. Kết quả Packet Tracer chứng minh cấu hình và cách ly trong mô hình. Các kết quả Local QA chứng minh hành vi tại môi trường đã chạy. Smoke ghi nhận Cloud ở mốc kiểm tra 28/11.

Các giới hạn còn mở gồm hạ tầng vật lý tại kho, năng lực đồng thời tối đa của Cloud, CPU/RAM Render thực dùng, quyền PostgreSQL `BYPASSRLS`, hardening/thu hồi phiên toàn Cloud, failover, phục hồi toàn bộ Auth và đo RPO/RTO. Báo cáo ghi rõ giai đoạn dùng gói miễn phí và căn cứ mở rộng. [Nghiệm thu](FINAL_ACCEPTANCE_REPORT.md#giới-hạn-còn-mở) · [Công thức F3](RESOURCE_SIZING_AND_SCALABILITY.md) · [Rủi ro F4](OPERATIONS_SECURITY_AND_RECOVERY.md#rủi-ro-và-trạng-thái-còn-mở)

## Bố cục 15 trang và vị trí hình

| Phần | Số trang dự kiến | Hình và minh chứng |
| --- | ---: | --- |
| 1–2 Tổng quan và yêu cầu | 2 | Phiếu Đề tài 22, tóm tắt ma trận nghiệm thu |
| 3 Kiến trúc hạ tầng | 1,5 | [SD01](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Sơ đồ kiến trúc hệ thống/Sơ đồ mạng.png>) tổng thể, [SD02](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Sơ đồ kiến trúc hệ thống/Sơ đồ Triển khai Cloud.png>) đường đi Cloud, smoke |
| 4 Mạng | 1,5 | [SD03](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Sơ đồ kiến trúc hệ thống/Topology mạng và thiết kế logic.png>), bảng VLAN/IP, MC01–MC13 trong phụ lục |
| 5 Máy chủ và lưu trữ | 1,5 | [SD04](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Sơ đồ kiến trúc hệ thống/ERD bảy bảng nghiệp vụ.png>), DDL, bảng khóa và quan hệ |
| 6 Trách nhiệm | 0,5 | F4, phân công theo vai trò vận hành |
| 7 Tài nguyên và mở rộng | 2 | Cloud ngày 29/11, bảng F3 và nguồn ảnh |
| 8 Xác thực và quyền | 1 | [SD06](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Sơ đồ kiến trúc hệ thống/Xác thực và phân quyền.png>), ma trận F4, KT3-A và E4 |
| 9 Luồng quét mã | 1 | [SD05](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Sơ đồ kiến trúc hệ thống/Trình tự nhập và xuất kho.png>), KT1 và KT2 |
| 10 Sao lưu và phục hồi | 1,5 | [SD08](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Sơ đồ kiến trúc hệ thống/Sơ đồ Sao lưu và phục hồi PostgreSQL.png>) và KT3-B. [SD07](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Sơ đồ kiến trúc hệ thống/Gián đoạn mạng và gửi lại.png>) và E1/E2 |
| 11 Kết quả kiểm thử | 1,5 | Bảng nghiệm thu, timeline clip sau khi dựng |
| 12 Đánh giá, kết luận và nguồn | 1 | Rủi ro và giới hạn theo môi trường |
| **Tổng nội dung chính dự kiến** | **15** | Phụ lục để bảng/cấu hình và ảnh dài theo phiếu |

Dùng caption tiếng Việt trong chỉ mục F2. Giữ tỉ lệ hình khi chèn, ưu tiên SVG hoặc PNG đã đối chiếu. Các sơ đồ chi tiết có thể đặt ở phụ lục và dẫn số hình từ phần chính. Đường dẫn dùng trong bản nộp cần trỏ vào tệp đóng gói cùng hồ sơ. [Chú thích SD01–SD08](DIAGRAMS_INDEX.md) · [Checklist nộp](SUBMISSION_CHECKLIST.md)
