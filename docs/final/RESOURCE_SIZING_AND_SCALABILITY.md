# Ước lượng hạ tầng cho hai và bốn điểm quét

**Nhóm 7 · Đề tài 22 · F3 thống nhất tại F5 · 29/11/2026**

Giữ một kho và kiến trúc Vercel, Render, Supabase khi tăng số điểm quét. Tài nguyên Cloud tại mốc quan sát và dự toán tăng trưởng được trình bày theo phạm vi từng chỉ tiêu. [Kiến trúc SD01 và SD02](DIAGRAMS_INDEX.md)

## Máy trạm và thiết bị mạng

| Tài nguyên dự kiến | Hai điểm quét | Bốn điểm quét | Căn cứ chọn |
| --- | ---: | ---: | --- |
| Máy tại điểm quét | 2 | 4 | 1 máy/điểm, CPU 4 nhân, RAM 8 GB, SSD 128 GB, Ethernet, trình duyệt và USB |
| Thiết bị quét mã USB HID | 2 | 4 | 1 đầu đọc/điểm, nhập ký tự như bàn phím |
| Máy quản lý | 1 | 1 | CPU 4 nhân, RAM 8 GB, SSD 256 GB, trình duyệt và Ethernet |
| Switch Gigabit | 1 × 8 cổng | 1 × 16 cổng | Dùng 4 hoặc 6 cổng gồm máy trạm, máy quản lý và uplink. Switch 8 cổng cũng đủ cho 6 cổng sử dụng nếu chấp nhận 2 cổng dự phòng |
| Router Internet | 1 | 1 | Một cổng WAN và một cổng LAN nối switch |
| Cáp Ethernet | 4 | 6 | Mỗi máy 1 dây, cộng 1 dây switch–router |
| Máy chủ nghiệp vụ tại kho | 0 | 0 | Phương án dùng Cloud. SERVER-WEB trong Packet Tracer phục vụ thử HTTP nội bộ |

## Mốc tài nguyên Cloud ngày 29/11/2026

| Dịch vụ | Gói và tài nguyên đã xác nhận | Giá trị quan sát và phạm vi |
| --- | --- | --- |
| **Vercel Hobby** | **0 USD/tháng**. Fast Data Transfer 100 GB. Fast Origin Transfer 10 GB. | **7 ngày, All Projects**. Fast Data Transfer 9,41 MB, CDN Requests 565, Fast Origin Transfer 0 B, CDN Request CPU Duration 0 giây. |
| **Render Hobby + Free Instance** | **0 USD/tháng** cho instance. 0,15 CPU, 512 MB RAM. Workspace tối đa 25 dịch vụ và 5 GB băng thông. | Backend có Outbound Bandwidth **2 MB trong tháng**. Biểu đồ CPU/RAM trống tại mốc chụp, nên chưa có giá trị sử dụng CPU/RAM thực tế. |
| **Supabase Free** | **0 USD/tháng**. Shared CPU, RAM 500 MB, hạn mức Database 500 MB, ổ đĩa cấp 2 GB. Egress 5 GB, Cached Egress 5 GB, File Storage 1 GB, Auth 50.000 MAU. | Database 0,03 GB (khoảng 30 MB). Disk Usage 307,05 MB. CPU Usage 0,93%, Memory Usage 401,14 MB, Memory Commitment 1,15 GB (`Problematic`). Database Connections 7, mốc biểu đồ 60. Network Throughput 7,2 KB/s. Auth có 8 tài khoản theo xác nhận của người dùng. |

Nguồn là các giá trị người dùng xác nhận ngày 29/11/2026 và các ảnh Dashboard đối chiếu ở [danh mục minh chứng Cloud](SUBMISSION_CHECKLIST.md#minh-chứng-cloud-ngày-29112026). Phạm vi đo khác nhau giữa 7 ngày trên Vercel, tháng trên Render và cửa sổ quan sát của Supabase. CPU/RAM của Render trong bảng là cấu hình cấp cho instance. Database size là phần dung lượng database, còn Disk Usage trên ổ cấp 2 GB là chỉ số riêng. Memory Commitment khác Memory Usage. 50.000 MAU là hạn mức người dùng hoạt động theo tháng, 8 là số tài khoản Auth hiện tại, còn 3/5 là số người đồng thời giả định. Mốc 60 trên biểu đồ kết nối PostgreSQL cũng độc lập với số người dùng.

## Giả định và phép tính chính thức

Một kho có 2 hoặc 4 điểm quét. Mỗi điểm có 1 nhân viên đồng thời, cộng 1 quản lý, tương ứng **3 và 5 người đồng thời theo thiết kế**. Mỗi điểm xác nhận trung bình 1 giao dịch/phút trong ca 8 giờ/ngày, 26 ngày/tháng, 12 tháng/năm. Mỗi giao dịch đã commit dự trù **2 KiB** cho lịch sử và index liên quan. Mỗi giao dịch dự trù **10 kB tổng gửi và nhận** trên đường máy trạm–Render. Tách lưu lượng quản lý, phân phối SPA, Auth và đường Render–Supabase khỏi ước lượng này.

- **Giao dịch** tính theo số điểm × 1 × 60 × 8 cho mỗi ngày. Nhân 26 ra tháng và nhân tiếp 12 ra năm.
- **Lưu trữ** dùng 2 KiB = 2.048 byte. Dung lượng tăng mới tính theo giao dịch/năm × 2.048. Đổi sang MB thập phân bằng chia 1.000.000. Tổng cuối năm cộng nền Database khoảng 30 MB và hệ số dự phòng 1,30 cho phần tăng mới. Mỗi replay trùng UUID làm tăng lưu lượng nhưng tạo 0 dòng lịch sử mới. Dung lượng backup, WAL và log được lập dự toán riêng.
- **Truyền dữ liệu** dùng 10 kB = 10.000 byte cho cả hai chiều cộng lại. Tổng theo ngày hoặc tháng bằng số giao dịch cùng kỳ × 10.000. Tốc độ trong ca bằng số điểm × 10.000 × 8 / 60 bit/s. Chia cho 1.000 để ra kb/s. Đây là lưu lượng nghiệp vụ trung bình trước dự phòng cho tải đỉnh, retry và lưu lượng khác.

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

Mốc cũ **423,7 MB / 822,4 MB** dùng 1 KiB/giao dịch, nền giả định 25 MB và cộng 30% cho phần tăng mới. Nâng lên 2 KiB làm phần tăng mới gấp đôi. Nếu giữ nền 25 MB, kết quả đối chiếu là 822,4 MB / 1.619,9 MB. Bộ F5 dùng nền xấp xỉ 30 MB theo snapshot Database ngày 29/11, nên số chính thức là **827,4 MB / 1.624,9 MB**. Dự phòng 30% áp cho dữ liệu và index tăng thêm, tách khỏi số đo hiện có.

Theo tăng trưởng tuyến tính, cộng dự phòng, kịch bản 2 điểm vượt ngưỡng theo dõi 350 MB vào tháng 5 và hạn mức 500 MB vào tháng 8. Kịch bản 4 điểm vượt lần lượt vào tháng 3 và tháng 4. Đây là mốc kế hoạch tính từ nền 30 MB và giả định ghi đủ 26 ngày mỗi tháng. Khi có số đo tăng trưởng thật, cập nhật mốc. Tổng lưu lượng 10 kB/giao dịch là ước lượng toàn tuyến máy trạm–API theo hai chiều, khác cách từng dịch vụ ghi outbound, egress hoặc Fast Data Transfer.

## Năng lực và điều kiện mở rộng

| Thành phần | Cách đánh giá trong vận hành |
| --- | --- |
| Vercel | Giữ phân phối SPA tĩnh. Theo dõi Fast Data Transfer, Fast Origin Transfer, CDN Requests và build theo đúng dự án hoặc phạm vi All Projects. |
| Render | Bắt đầu từ cấu hình demo đã ghi nhận. Đối chiếu CPU, RAM, độ trễ, lỗi và restart khi có đủ dữ liệu. Tách cold start khỏi điều kiện đã ấm. Mức 0,15 CPU/512 MB là cấu hình cấp, chưa đo được dư địa vận hành. |
| Supabase | Theo dõi dung lượng khi tiến gần 350 MB, đường tăng trưởng, kết nối và thời gian chờ/khóa. Cảnh báo Memory Commitment `Problematic` cần theo dõi theo thời gian. 0,93% CPU ở cửa sổ quan sát chưa đủ xác định tải cao điểm. |
| LAN và điểm quét | Kiểm số cổng, WAN, độ trễ và mất gói tại kho nếu triển khai vật lý. Kết quả Ping/HTTP F1 xác nhận cấu hình mô phỏng. |
| Số máy và pool | Backend dùng client PostgreSQL theo tiến trình. Chỉ số pool/kết nối DB không tương ứng một-một với số người dùng. 3/5 người là kịch bản thiết kế. Năng lực đồng thời tối đa, p95 và ngưỡng bão hòa trên Cloud chưa được đo. |

## Dự toán chi phí minh họa

Đơn giá thiết bị, điện và Internet dưới đây là giả định đã dùng trong thiết kế. Cả ba gói dịch vụ Cloud đã xác nhận có phí gói/instance 0 USD/tháng tại mốc 29/11. Chi phí khi nâng cấp, thuế, mức sử dụng vượt hạn mức và chi phí phát sinh cần tính theo gói được chọn khi có nhu cầu.

| Hạng mục giả định | Hai điểm | Bốn điểm |
| --- | ---: | ---: |
| Máy điểm quét, 5,50 triệu VND/máy | 11,00 triệu VND | 22,00 triệu VND |
| Máy quét USB, 0,90 triệu VND/chiếc | 1,80 triệu VND | 3,60 triệu VND |
| Máy quản lý | 7,00 triệu VND | 7,00 triệu VND |
| Switch | 0,65 triệu VND | 1,30 triệu VND |
| Router | 0,95 triệu VND | 0,95 triệu VND |
| Cáp, 0,15 triệu VND/đường | 0,60 triệu VND | 0,90 triệu VND |
| **Tổng đầu tư minh họa** | **22,00 triệu VND** | **35,75 triệu VND** |
| Điện/tháng, 45 W/máy × 208 h và thiết bị mạng 18 W hoặc 25 W × 720 h, đơn giá 3.000 VND/kWh | 123.120 VND | 194.400 VND |
| Internet và dự phòng phương tiện sao lưu/tháng | 350.000 VND | 350.000 VND |
| **Vận hành tại kho/tháng, ngoài Cloud** | **473.120 VND** | **544.400 VND** |

[Mốc nghiệm thu](FINAL_ACCEPTANCE_REPORT.md) · [Giám sát và phục hồi F4](OPERATIONS_SECURITY_AND_RECOVERY.md)
