# Nghiệm thu kỹ thuật Smart Warehouse

**Nhóm 7 · Đề tài 22 · F5 · 29/11/2026**

Hồ sơ kỹ thuật đủ để viết báo cáo nhóm 12–18 trang và đối chiếu bốn báo cáo cá nhân. Các kết luận áp dụng theo môi trường của từng ca. Nhóm còn cần hoàn thiện bản báo cáo định dạng, video demo 5–7 phút và xác nhận sản phẩm kỹ thuật của từng thành viên. [Nội dung báo cáo nhóm](REPORT_CONTENT_MASTER.md) · [Checklist](SUBMISSION_CHECKLIST.md)

## Căn cứ và phạm vi nghiệm thu

| Trạng thái | Phạm vi và bằng chứng |
| --- | --- |
| **Đã triển khai thực tế** | Cloud demo gồm SPA trên Vercel, API NestJS trên Render, Auth và PostgreSQL trên Supabase. Mốc smoke chỉ đọc 28/11 ghi trang chính, deep link và Swagger `200`, Render health `200`/DB connected, thiếu JWT `401`, preflight đúng origin `204`, OpenAPI khớp 23 method/path với Local. [Smoke](CLOUD_SMOKE_2026-11-28.json) · [OpenAPI runtime](OPENAPI_RUNTIME.json) |
| **Đã kiểm thử Local QA** | E1/E2 và E4 dùng Backend và PostgreSQL cục bộ, Auth mock, kịch bản gián đoạn hoặc HTTPS loopback. KT3-B phục hồi dữ liệu nghiệp vụ trên PostgreSQL QA cô lập. [E1/E2](NETWORK_RETRY_QA_2026-11-28.json) · [E4](../SECURITY_DEFENSE_VERIFICATION_REPORT.md) · [KT3-B](../KT3_BACKUP_RESTORE_REPORT.md) |
| **Đã mô phỏng Packet Tracer** | Hai PC và SERVER-WEB thuộc LAN nội bộ. F1 có 13 ảnh xác nhận IP, VLAN, trunk, router, ACL và kết nối. [13 ảnh F1](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Minh chứng mạng/Danh_muc_minh_chung.txt>) · [Đối chiếu F1](DIAGRAMS_INDEX.md#đối-chiếu-nghiệm-thu-f1) |
| **Phương án thiết kế đề xuất** | Thiết bị vật lý tại kho, 3/5 người đồng thời theo kịch bản, dự toán gấp đôi điểm quét, lịch backup và RPO/RTO. [F3](RESOURCE_SIZING_AND_SCALABILITY.md) · [F4](OPERATIONS_SECURITY_AND_RECOVERY.md) |
| **Chưa thực hiện hoặc chưa xác minh** | E3 không thực hiện. Chưa có đo năng lực đồng thời tối đa, nghiệm thu đăng nhập và ghi trên Cloud đủ ba vai trò, SHA chính xác tại runtime, cấu hình bảo vệ Dashboard hoặc hardening quyền SQL trên Cloud. [Rà soát kỹ thuật](PROJECT_TECHNICAL_REVIEW.md) · [Nghiệm thu bảo mật](../SUPABASE_SECURITY_ACCEPTANCE_REPORT.md) |

Source cục bộ ở mốc `4bb347a`. Rà README và hướng dẫn Cloud để dựng lại môi trường. DDL hiện có trích từ backup nghiệp vụ ngày 25/11/2026. Dùng contract sinh từ runtime và controller hiện tại trong báo cáo. Đặc tả `docs/openapi.json` thuộc phiên bản lịch sử. [README](../../README.md) · [Hướng dẫn Cloud](../DEPLOYMENT_GUIDE.md) · [OpenAPI runtime](OPENAPI_RUNTIME.json) · [DDL](WAREHOUSE_SCHEMA.sql) · [Đối chiếu kỹ thuật](PROJECT_TECHNICAL_REVIEW.md)

## Ma trận yêu cầu giảng viên

Phiếu Đề tài 22 quy định bốn yêu cầu bắt buộc, KT1–KT3 và sản phẩm chung. Phần mở rộng tự chọn và rubric đề xuất có ghi phạm vi riêng trên phiếu. [Phiếu giao Đề tài 22](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Phieu giao de tai.docx>)

| Yêu cầu giảng viên | Giải pháp của nhóm | Kết quả thực tế | Minh chứng | Trạng thái |
| --- | --- | --- | --- | --- |
| 1. Thiết kế mạng, máy chủ, lưu trữ, vai trò và luồng quét | Hạ tầng tách SPA, API, Auth và PostgreSQL. Vai trò ADMIN, STAFF, VIEWER. Thiết kế hai VLAN quét và một VLAN server. | Cloud demo có smoke chỉ đọc. Hạ tầng vật lý và WAN tại kho thuộc thiết kế đề xuất. | [SD01–SD06](DIAGRAMS_INDEX.md) · [Cloud smoke](CLOUD_SMOKE_2026-11-28.json) · [F4](OPERATIONS_SECURITY_AND_RECOVERY.md) | **Đạt thiết kế**, Cloud demo đã triển khai |
| 2. Mô phỏng hai điểm quét và lưu mã giao dịch, thời gian, người thực hiện | PC1/PC2 ở VLAN riêng. Ứng dụng theo điểm nghiệp vụ, lưu UUID, `created_at`, `user_id`, `scan_point_id`. | F1 Ping 6/6 sau retest và HTTP 2/2. KT1/KT2 đối chiếu tồn và lịch sử ứng dụng. | [13 ảnh F1](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Minh chứng mạng/Danh_muc_minh_chung.txt>) · [Video KT1](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/KT1_Smart_Warehouse_Minh_Chung_Noi_Bat.mp4>) · [DDL](WAREHOUSE_SCHEMA.sql) | **Đạt mô phỏng và có minh chứng nghiệp vụ** |
| 3. Ghi/đọc dữ liệu mẫu, phân quyền, sao lưu, phát hiện trùng và thao tác sai | Xác thực JWT, role, grant điểm quét. Cập nhật tồn và lịch sử cùng transaction. Sao lưu logic `public`. | KT1, KT2, KT3-A/B đạt theo từng phạm vi. KT3-B đối chiếu 97 dòng trên 7 bảng. | [Bảng kiểm thử](#kết-quả-kiểm-thử) · [KT3-B](../KT3_BACKUP_RESTORE_REPORT.md) | **Đạt nghiệp vụ và phục hồi public trên QA** |
| 4. Ước lượng khi số điểm gấp đôi, xử lý mất mạng và đối chiếu | Kịch bản 2→4 điểm. Retry thủ công cùng UUID, tra tồn và lịch sử. | F3 có công thức và dự toán. E1/E2 đạt kỹ thuật trên Local QA. | [F3](RESOURCE_SIZING_AND_SCALABILITY.md) · [E1/E2](NETWORK_RETRY_QA_2026-11-28.json) · [SD07](DIAGRAMS_INDEX.md) | **Đạt dự toán và thực nghiệm QA** |
| Báo cáo 12–18 trang, sơ đồ, bảng IP/quyền/tài nguyên, tệp dựng lại và README | Sơ đồ F2, tệp Packet Tracer, README, bảng tài nguyên F3, vận hành F4 và tổng hợp F5. | Đủ dữ liệu và hình cho khâu soạn báo cáo. Cần trình bày bản Word và đóng gói hồ sơ. | [Nội dung báo cáo](REPORT_CONTENT_MASTER.md) · [Checklist](SUBMISSION_CHECKLIST.md) | **Sẵn sàng biên soạn** |
| Bảng kiểm thử có đầu vào, thao tác, kỳ vọng, kết quả và dấu thời gian | Truy vết ca kiểm thử theo clip, ảnh, log, biên bản. | Ca đã chạy có mốc và tệp liên quan. E3 không thực hiện. | [Kết quả kiểm thử](#kết-quả-kiểm-thử) · [Danh mục tệp](SUBMISSION_CHECKLIST.md) | **Đủ cho phạm vi đã thực hiện** |
| Video 5–7 phút và minh chứng kỹ thuật cá nhân | Kiểm kê clip nguồn, phiếu và mẫu cá nhân. | Chưa xác minh video tổng hợp hoàn chỉnh và bộ bốn báo cáo đã xác nhận. | [Checklist nộp](SUBMISSION_CHECKLIST.md) | **Chờ hoàn thiện hồ sơ nộp** |

## Kết quả kiểm thử

| Ca | Đầu vào, thao tác và kỳ vọng | Kết quả thực tế | Minh chứng và mốc | Trạng thái |
| --- | --- | --- | --- | --- |
| KT1 | Ghi IN/OUT hợp lệ bằng mã quét và đơn vị. Đối chiếu tồn và một dòng lịch sử cho từng lượt. | Clip thể hiện nhập, xuất và đối chiếu tồn. PostgreSQL QA ghi `0 → 12 → 6`. Xuất vượt tồn trả `409`, dữ liệu giữ nguyên. | [Video KT1](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/KT1_Smart_Warehouse_Minh_Chung_Noi_Bat.mp4>) khoảng 00:40–02:35 · [Hồi quy SQL QA](../SECURITY_QA_VALIDATION_REPORT.md#regression-thực-tế) | **PASS** |
| KT2 | SP020, tạo mới rồi lặp cùng UUID và đổi nội dung ở lần sau. Kỳ vọng `201 → 200 → 409`. | Swagger đối chiếu Supabase ghi tồn `20 → 23`, replay và xung đột giữ 23. PostgreSQL QA có ca đồng thời. Bảng Postman trên kho thật còn thiếu minh chứng riêng. | [Video KT2](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/KT2_Smart_Warehouse_V4_Ghi_Chu_Chinh_Xac_FINAL (1).mp4>) khoảng 01:25, 01:45, 02:50, 02:55–03:10 · [Biên bản KT2](../KT2_TEST_REPORT.md) | **PASS** trong ca Swagger và SQL QA |
| KT3-A | VIEWER đọc tồn rồi thử ghi, kỳ vọng ghi bị từ chối. | GET tồn SP017 `200`, POST ghi `403`. Hash đối chiếu trước/sau khớp trong PostgreSQL QA. | [Video KT3](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/KT3_Smart_Warehouse_Tu_Nhien.mp4>) khoảng 00:25–01:00 · [KT3 QA](../KT3_QA_RUNBOOK.md) · [Hồi quy QA](../SECURITY_QA_VALIDATION_REPORT.md) | **PASS** |
| KT3-B | Restore archive custom `public` lên PostgreSQL QA. Kiểm số dòng, khóa và dữ liệu. | Restore exit 0. **7 bảng, 97 dòng, 7/7 PK, 10/10 FK, 0 bản ghi mồ côi**. 97 = 17 + 34 + 17 + 17 + 2 + 5 + 5. `auth.users` tối thiểu dùng kiểm FK. | [Biên bản phục hồi 19/11](../KT3_BACKUP_RESTORE_REPORT.md) · [Video KT3](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/KT3_Smart_Warehouse_Tu_Nhien.mp4>) 01:00–05:21, minh họa mốc archive 23/11 · [SQL đối chiếu](../kt3-readonly-checks.sql) | **PASS trên QA cho public** |
| E1 | Mất mạng trước POST. Gửi lại OUT 2 × 24 cùng UUID. | Trước retry gateway nhận 0 POST, tồn 100, 0 dòng. Retry `201`/false, tồn 52, một dòng UUID. | [Log E1/E2](NETWORK_RETRY_QA_2026-11-28.json), 13:32:18 ICT ngày 28/11 · [Runbook](../NETWORK_FAILURE_DEMO_RUNBOOK.md) | **PASS Local QA, Auth mock** |
| E2 | Làm mất phản hồi sau commit IN 2 × 24 rồi retry cùng UUID và payload. | Upstream `201`, trước retry đã có tồn 148 và một dòng. Retry `200`/true, tồn, số dòng và `updated_at` giữ nguyên. | [Log E1/E2](NETWORK_RETRY_QA_2026-11-28.json), 13:32:18 ICT ngày 28/11 · [Runbook](../NETWORK_FAILURE_DEMO_RUNBOOK.md) | **PASS Local QA, Auth mock** |
| E3 | Ca nằm ngoài phạm vi nhóm chốt. | Không thực hiện. | Quyết định phạm vi của nhóm | **Không thực hiện** |
| E4 | Kiểm thu hồi grant cùng phiên STAFF, quyền mật khẩu, CORS và guards. | STAFF `201 → 403` sau thu hồi, dữ liệu giữ nguyên sau khi bị từ chối. Đổi/reset đúng quyền. Hai preflight `204`, Chrome chỉ đọc ở origin đã cho phép. Thiếu JWT `401`, sai role `403`. | [Biên bản E4](../SECURITY_DEFENSE_VERIFICATION_REPORT.md), 16:50:11 ICT 26/11 · [Runbook E4](../SECURITY_DEFENSE_DEMO_RUNBOOK.md) | **3/3 PASS Local QA**, Auth mock và HTTPS loopback |
| F1 | Hai máy Ping gateway và SERVER-WEB, kiểm chặn Ping chéo hai chiều, tải Web. | **Ping 6/6 sau retest, HTTP 2/2, 13 mã minh chứng**. SCAN-01 tới server từ 3/4 gói lên 4/4 khi thử lại. Ping chéo bị chặn đúng kỳ vọng. | [13 ảnh F1](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Minh chứng mạng/Danh_muc_minh_chung.txt>) · [Đối chiếu F1](DIAGRAMS_INDEX.md#đối-chiếu-nghiệm-thu-f1), đêm 28–29/11 | **PASS mô phỏng Packet Tracer** |

Số liệu 97 dòng thuộc biên bản KT3-B ngày 19/11. Archive hiện còn tên `smart_warehouse.backup` tạo ngày 23/11 và có mục lục bảy bảng đọc được offline. Giữ hai mốc riêng khi dẫn chứng. [Kiểm kê tệp](SUBMISSION_CHECKLIST.md)

### Hồi quy kỹ thuật đã lưu

Mốc Local 28/11 ghi build Backend và Frontend PASS, 61 Backend unit PASS, 405 Backend E2E PASS với 2 test Supabase opt-in SKIP, 107 Frontend unit PASS và Playwright 89 PASS/1 SKIP. Có import DDL lên QA độc lập và diễn tập script backup/restore bằng dữ liệu tổng hợp. Các ca đó có phạm vi riêng với ca KT3-B 97 dòng và smoke Cloud. [Hồ sơ Cloud readiness](../FINAL_CLOUD_READINESS_REPORT.md) · [Rà soát kỹ thuật](PROJECT_TECHNICAL_REVIEW.md)

## Số liệu tài nguyên và vận hành đã chốt

| Dịch vụ | Gói và tài nguyên đã xác nhận | Giá trị quan sát và phạm vi |
| --- | --- | --- |
| **Vercel Hobby** | **0 USD/tháng**. Fast Data Transfer 100 GB. Fast Origin Transfer 10 GB. | **7 ngày, All Projects**. Fast Data Transfer 9,41 MB, CDN Requests 565, Fast Origin Transfer 0 B, CDN Request CPU Duration 0 giây. |
| **Render Hobby + Free Instance** | **0 USD/tháng** cho instance. 0,15 CPU, 512 MB RAM. Workspace tối đa 25 dịch vụ và 5 GB băng thông. | Backend có Outbound Bandwidth **2 MB trong tháng**. Biểu đồ CPU/RAM trống tại mốc chụp, nên chưa có giá trị sử dụng CPU/RAM thực tế. |
| **Supabase Free** | **0 USD/tháng**. Shared CPU, RAM 500 MB, hạn mức Database 500 MB, ổ đĩa cấp 2 GB. Egress 5 GB, Cached Egress 5 GB, File Storage 1 GB, Auth 50.000 MAU. | Database 0,03 GB (khoảng 30 MB). Disk Usage 307,05 MB. CPU Usage 0,93%, Memory Usage 401,14 MB, Memory Commitment 1,15 GB (`Problematic`). Database Connections 7, mốc biểu đồ 60. Network Throughput 7,2 KB/s. Auth có 8 tài khoản theo xác nhận của người dùng. |

Mốc ngày 29/11 theo xác nhận người dùng và ảnh đối chiếu. Fast Origin Transfer 10 GB, giá instance Render 0 USD và tổng 8 tài khoản Auth dẫn theo xác nhận người dùng. 50.000 MAU là hạn mức hoạt động theo tháng. 8 là tổng tài khoản. 3/5 là số người đồng thời theo thiết kế. [Danh mục ảnh và nguồn Cloud](SUBMISSION_CHECKLIST.md#minh-chứng-cloud-ngày-29112026)

Phép tính chính dùng 2 KiB/giao dịch, 10 kB tổng gửi nhận/giao dịch, nền DB khoảng 30 MB và dự phòng 30% phần tăng mới. Dự toán cuối năm **827,4 MB / 1.624,9 MB**, lưu lượng nghiệp vụ **249,6 MB / 499,2 MB mỗi tháng** cho 2/4 điểm. F3 giải thích chênh lệch với mốc 423,7 MB / 822,4 MB trước đó. [F3](RESOURCE_SIZING_AND_SCALABILITY.md)

F4 đề xuất backup hằng ngày, giữ 7 bản ngày, 4 bản tuần, 3 bản tháng. RPO mục tiêu 24 giờ. RTO mục tiêu 4 giờ cho diễn tập dữ liệu nghiệp vụ. Retry thủ công cùng UUID và payload trong phạm vi `sessionStorage` theo tab, origin và tài khoản. Offline queue và failover chưa triển khai. [F4](OPERATIONS_SECURITY_AND_RECOVERY.md)

## Giới hạn còn mở

- Audit production gần nhất ghi `postgres` có `BYPASSRLS`. Phương án quyền thấp hơn đã qua SQL QA. Compatibility gate và việc áp dụng production còn mở. [Nghiệm thu Supabase](../SUPABASE_SECURITY_ACCEPTANCE_REPORT.md)
- Thiếu kết quả đo CPU/RAM thực dùng trên Render và năng lực phục vụ đồng thời tối đa trên Cloud. Theo dõi cold start, mức đầy DB, cảnh báo Memory Commitment, vòng đời JWT và quản lý secret. [F3](RESOURCE_SIZING_AND_SCALABILITY.md) · [F4](OPERATIONS_SECURITY_AND_RECOVERY.md)
- Phục hồi toàn bộ Supabase Auth, các dữ liệu ngoài schema `public` và failover Cloud còn thiếu minh chứng. [KT3-B](../KT3_BACKUP_RESTORE_REPORT.md)
- Bản Packet Tracer nộp kèm có hash khớp hồ sơ. Tệp Final hiện tại có hash khác mốc gốc từng ghi. F1 dùng kết quả trên bộ ảnh đã nghiệm thu. Khi đóng gói, ghi rõ phiên bản mô hình nhóm chọn nộp. [Hồ sơ mạng](NETWORK_INFRASTRUCTURE_DESIGN.md) · [Checklist](SUBMISSION_CHECKLIST.md)
