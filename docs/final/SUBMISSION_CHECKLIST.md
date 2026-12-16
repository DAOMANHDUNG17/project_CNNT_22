# Danh mục nghiệm thu và checklist nộp Smart Warehouse

**Nhóm 7 · Đề tài 22 · F5 · 29/11/2026**

Hồ sơ kỹ thuật sẵn sàng cho khâu viết báo cáo BTL. Dấu chọn xác nhận đã tìm thấy tệp hoặc kết quả trong phạm vi ghi ở dòng đó. Mục chưa chọn cần hoàn thiện ở khâu soạn hoặc đóng gói. [Phiếu giao Đề tài 22](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Phieu giao de tai.docx>) · [Nghiệm thu](FINAL_ACCEPTANCE_REPORT.md) · [Bản nội dung](REPORT_CONTENT_MASTER.md)

## Hồ sơ chung

| Hạng mục | Hiện trạng và vị trí |
| --- | --- |
| Phiếu giao đề | Có hồ sơ Word chứa mục Đề tài 22 và yêu cầu chung. Báo cáo chính 12–18 trang, video 5–7 phút, bảng kiểm thử có dấu thời gian, mỗi thành viên có sản phẩm kỹ thuật riêng. [Phiếu](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Phieu giao de tai.docx>) |
| Source và hướng dẫn | Local `4bb347a`, có Backend, Frontend, package/lockfile, Vercel config và README. Có ba file mẫu cấu hình. Deployment SHA chính xác trên Cloud chưa có minh chứng. [README](../../README.md) · [Backend](../../backend/README.md) · [Frontend](../../frontend/README.md) · [Cloud](../DEPLOYMENT_GUIDE.md) · [Mẫu Backend](../../backend/.env.example) · [Mẫu Frontend](../../frontend/.env.example) · [Mẫu LAN](../../frontend/.env.lan.example) |
| Swagger và schema | Snapshot runtime có 23 method/path khớp log smoke Render. DDL hiện có gồm bảy bảng nghiệp vụ, lấy từ backup. [OpenAPI](OPENAPI_RUNTIME.json) · [DDL](WAREHOUSE_SCHEMA.sql) · [SD04](DIAGRAMS_INDEX.md) |
| Mạng F1 | Có đủ 13 PNG và danh mục. Ping 6/6 sau retest, HTTP 2/2. Có cả bản Final và bản nộp kèm. [Danh mục F1](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Minh chứng mạng/Danh_muc_minh_chung.txt>) · [ZIP F1](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Minh chứng mạng.zip>) · [Final Packet Tracer](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Smart_Warehouse_Network_Final.pkt>) · [Bản nộp kèm](network/Smart_Warehouse_Network_Submission.pkt) |
| Sơ đồ F2 | Đã mở 8 PNG rộng ít nhất 2.160 px và đối chiếu với bộ xuất F2. Các PNG hiện mang tên tiếng Việt. Có 8 tệp nguồn và 8 SVG theo mã SD01–SD08. [Danh mục đã cập nhật đường dẫn](DIAGRAMS_INDEX.md) · [ZIP F2](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Sơ đồ kiến trúc hệ thống.zip>) |
| Tài nguyên F3 | Có mốc Cloud người dùng xác nhận và bảng dự toán 2→4 điểm. Dùng Render 0,15 CPU và mô hình 2 KiB/10 kB. [F3](RESOURCE_SIZING_AND_SCALABILITY.md) |
| Vận hành F4 và KT3-B | Có policy đề xuất, script backup/restore, DDL và truy vấn đối chiếu. Lịch backup, RPO/RTO là mục tiêu. [F4](OPERATIONS_SECURITY_AND_RECOVERY.md) · [Script](backup-restore.ps1) · [SQL kiểm tra](DATABASE_ACCEPTANCE_CHECKS.sql) · [KT3-B](../KT3_BACKUP_RESTORE_REPORT.md) |

Hash SHA-256 bản `Smart_Warehouse_Network_Submission.pkt` khớp hồ sơ mô phỏng, bắt đầu `7AE4D3E0`. Bản Final hiện có bắt đầu `D3A0853F`, khác mốc Final `15446CF1` đã lưu trong hồ sơ cũ. Khi ghép gói nộp, ghi đúng bản đã chọn và phiên bản của mô hình dùng để trình bày. Các kết quả Ping/HTTP lấy từ ảnh F1. [Hồ sơ cấu hình và hash gốc](NETWORK_INFRASTRUCTURE_DESIGN.md) · [Kết quả F1](DIAGRAMS_INDEX.md#đối-chiếu-nghiệm-thu-f1)

## Video, ảnh và log kiểm thử

Bốn video nguồn dưới đây đã mở được và tua tới một mốc kiểm tra. Timecode nội dung dựa trên hồ sơ nghiệm thu, dùng để tìm đoạn khi dựng video nộp.

| Mã | Tệp hiện có | Nội dung và phạm vi |
| --- | --- | --- |
| KT1 | [Video KT1 · 2:40](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/KT1_Smart_Warehouse_Minh_Chung_Noi_Bat.mp4>) | Khoảng 00:40–02:35, ghi nhập, xuất, tồn và lịch sử. |
| KT2 | [Video KT2 · 3:44](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/KT2_Smart_Warehouse_V4_Ghi_Chu_Chinh_Xac_FINAL (1).mp4>) · [Báo cáo](../KT2_TEST_REPORT.md) | Khoảng 01:25, 01:45 và 02:50 cho `201`, `200`, `409`. Khoảng 02:55–03:10 đối chiếu SP020 giữ 23. Bảng ca Postman kho thật còn thiếu minh chứng riêng. |
| KT3-A | [Video KT3 · 5:21](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/KT3_Smart_Warehouse_Tu_Nhien.mp4>) | Khoảng 00:25–01:00, VIEWER đọc và bị chặn ghi `403`. |
| KT3-B | [Biên bản 19/11](../KT3_BACKUP_RESTORE_REPORT.md) · [Video KT3](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/KT3_Smart_Warehouse_Tu_Nhien.mp4>) · [Archive hiện có, lưu nội bộ](<D:/KT3_Backups/smart_warehouse.backup>) | Biên bản 19/11 có 7 bảng, 97 dòng, 7/7 PK, 10/10 FK, 0 orphan. Archive định danh trong biên bản 19/11 vắng ở đường dẫn được ghi. Tệp `smart_warehouse.backup` hiện có được tạo 23/11, đọc được mục lục bảy bảng offline. Phần video khoảng 01:00–05:21 minh họa mốc 23/11. Tài liệu truy vấn KT3 có nêu 135 dòng cho một mốc backup khác. Số 97 của F5 lấy từ biên bản 19/11. [Tài liệu đối chiếu mốc khác](<D:/Downloads/KT3_B_SQL_Doi_Chieu_Du_Lieu_Sau_Restore.docx>) |
| E1/E2 | [Log Local QA 28/11](NETWORK_RETRY_QA_2026-11-28.json) · [Clip mất mạng · 1:08](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Kiểm thử mật máng khi nhập xuất.mp4>) | Log có HTTP, UUID và snapshot tồn/lịch sử cho cả hai ca. Clip có trạng thái mất mạng và lượt đang chờ. Kết quả E2 đã xác nhận qua log, chưa tìm thấy clip E2 trọn vẹn trong nguồn đã rà. |
| E3 | Không có lượt chạy | **Không thực hiện**. |
| E4 | [Biên bản E4](../SECURITY_DEFENSE_VERIFICATION_REPORT.md) · [Log 16:50:11 ICT 26/11, lưu nội bộ](<D:/SmartWarehouse-Security-QA-D155A-2026-11-25/security-e42/verification-2026-11-26T09-50-11-735Z.json>) | Có log Local QA cho ba ca. Chưa thấy video E4 riêng trong các thư mục đã rà. |
| F1 | [13 ảnh và danh mục tên tệp](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Minh chứng mạng/Danh_muc_minh_chung.txt>) | MC01–MC08 cho cấu hình và IP. MC09–MC13 cho Ping, HTTP, retest và ACL. |
| Cloud smoke | [JSON 28/11](CLOUD_SMOKE_2026-11-28.json) | Kiểm tra HTTPS, SPA route, health, CORS, thiếu JWT, OpenAPI. Số tài nguyên ngày 29/11 ghi riêng bên dưới. |

## Minh chứng Cloud ngày 29/11/2026

Ảnh gốc nằm trong `C:/Users/Admin/Pictures/Screenshots`. Mỗi liên kết dùng phần giờ trong tên ảnh `Ảnh chụp màn hình 2026-11-29 HHMMSS.png`. Dùng bản đã che thông tin riêng khi đưa ảnh vào file nộp. Bảng số chính thức ghi các giá trị người dùng xác nhận ở F5. [Bảng chỉ số](RESOURCE_SIZING_AND_SCALABILITY.md#mốc-tài-nguyên-cloud-ngày-29112026)

| Nội dung | Tệp đã đối chiếu | Giá trị dẫn theo xác nhận người dùng |
| --- | --- | --- |
| Vercel Hobby | [011843](<C:/Users/Admin/Pictures/Screenshots/Ảnh chụp màn hình 2026-11-29 011843.png>) trang giá 0 USD/tháng. [011936](<C:/Users/Admin/Pictures/Screenshots/Ảnh chụp màn hình 2026-11-29 011936.png>) Usage 7 ngày, All Projects với 9,41 MB, 565 yêu cầu CDN, Origin Transfer 0 B, CPU Duration 0 giây. [011948](<C:/Users/Admin/Pictures/Screenshots/Ảnh chụp màn hình 2026-11-29 011948.png>) đối chiếu Fast Data Transfer 100 GB. | Fast Origin Transfer hạn mức 10 GB chưa hiển thị trong ảnh Usage đã đối chiếu. |
| Render Hobby + Free Instance | [011447](<C:/Users/Admin/Pictures/Screenshots/Ảnh chụp màn hình 2026-11-29 011447.png>) trang gói Hobby cho giới hạn 25 dịch vụ và 5 GB của workspace. [011717](<C:/Users/Admin/Pictures/Screenshots/Ảnh chụp màn hình 2026-11-29 011717.png>) ghi limit 0,15 CPU, 512 MB và biểu đồ trống. [011628](<C:/Users/Admin/Pictures/Screenshots/Ảnh chụp màn hình 2026-11-29 011628.png>) ghi Backend outbound tháng 2 MB. | Giá instance 0 USD/tháng. Chưa có số thực dùng CPU/RAM ở mốc chụp. |
| Supabase Free và dung lượng | [011356](<C:/Users/Admin/Pictures/Screenshots/Ảnh chụp màn hình 2026-11-29 011356.png>) gói Free, Shared CPU, 500 MB RAM, 500 MB database, egress/cached egress mỗi loại 5 GB, Storage 1 GB, 50.000 MAU. [010616](<C:/Users/Admin/Pictures/Screenshots/Ảnh chụp màn hình 2026-11-29 010616.png>) Database 0,03 GB và ổ đĩa 2 GB. | 8 tài khoản Auth hiện tại. Chưa thấy ảnh danh sách Auth đã đối chiếu cho số 8. |
| Supabase Observability | [010452](<C:/Users/Admin/Pictures/Screenshots/Ảnh chụp màn hình 2026-11-29 010452.png>) CPU 0,93%, Memory Usage 401,14 MB, Memory Commitment 1,15 GB `Problematic`, Network Throughput 7,2 KB/s. [010607](<C:/Users/Admin/Pictures/Screenshots/Ảnh chụp màn hình 2026-11-29 010607.png>) Disk Usage 307,05 MB, 7 kết nối với mốc biểu đồ 60. | Các số observability khớp xác nhận người dùng. Phạm vi trên ảnh là 60 phút, khoảng 00:04–01:04 ngày 29/11. |

## Bản nhóm và bốn báo cáo cá nhân

- [x] Đã có nội dung và phân bổ 15 trang, cùng vị trí chèn SD01–SD08. [Bản nội dung](REPORT_CONTENT_MASTER.md)
- [x] Đã thấy mẫu báo cáo cá nhân, kế hoạch phân công và hai tệp dự thảo được tìm thấy theo tên trong các thư mục đã rà. Đây là tệp để đối chiếu khi hoàn thiện. [Mẫu cá nhân](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Mau bao cao ca nhan.docx>) · [Dự thảo An](<../../../Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/Bao_cao_ca_nhan_An_De_tai_22.docx>) · [Dự thảo Nam](<D:/Downloads/minh chứng và báo cáo/gửi dũng/Bao_cao_ca_nhan_Do_Hoang_Nam_De_tai_22.docx>) · [Kế hoạch phân công](<D:/Downloads/Ke_hoach_phan_cong_Smart_Warehouse_De_tai_22.docx>) · [Phiếu phân công](<D:/Downloads/phan_cong_de_tai_22.docx>)
- [ ] Hoàn thiện báo cáo nhóm 12–18 trang nội dung chính, chèn hình và chuyển bảng kỹ thuật dài vào phụ lục. Điền thông tin lớp, nhóm, thành viên và tài liệu tham khảo theo yêu cầu môn học.
- [ ] Dựng hoặc xác nhận video chính 5–7 phút, cập nhật timecode theo bản nộp. Có bốn clip nguồn. Video KT3 riêng dài 5:21 nhưng chỉ bao phủ KT3.
- [ ] Thu đủ bốn báo cáo cá nhân đã xác nhận. Hai bản còn lại chưa tìm thấy theo tên trong các thư mục đã rà. Mỗi thành viên ghi công việc thực tế, đường dẫn sản phẩm kỹ thuật, minh chứng trực tiếp và lỗi đã xử lý. Xác nhận riêng trước khi gán công việc hoặc ký.
- [ ] Ghi nguồn mã/cấu hình tham khảo, cách dùng công cụ AI theo phiếu, phần tự kiểm tra và giải thích khi bảo vệ. [Phiếu và yêu cầu chung](FINAL_ACCEPTANCE_REPORT.md#ma-trận-yêu-cầu-giảng-viên)

## Kiểm tra bản đóng gói

- [ ] Chọn đúng file mô phỏng dùng để trình bày. Kèm source, lockfile, schema, tài liệu dựng lại và file cấu hình mẫu, bảng IP/VLAN/quyền, sơ đồ, ảnh và bảng kiểm thử trong phạm vi đã xác nhận.
- [ ] Chuyển link trỏ ổ C/D sang đường dẫn tương đối trong gói nộp. Mở lại PNG, SVG, video, tài liệu và kiểm tra các mốc timecode trên bản chia sẻ. Chọn ảnh chụp đã che thông tin tài khoản và chi tiết riêng của dashboard.
- [ ] Xem toàn khung video, ảnh và log trước khi chia sẻ. Lưu nội bộ backup chứa dữ liệu, log thô, file môi trường thật và thông tin xác thực. Gói nộp dùng DDL, dữ liệu mẫu và minh chứng đã lọc.
- [ ] Xác nhận vị trí nộp do giảng viên cung cấp, thời hạn, tên tệp và bản cuối đã được nhóm duyệt. [Phiếu chung](FINAL_ACCEPTANCE_REPORT.md#ma-trận-yêu-cầu-giảng-viên)
