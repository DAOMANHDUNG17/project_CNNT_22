# Thiết kế hạ tầng mạng Smart Warehouse

**Đề tài 22 · 28/11/2026.** Mô hình Packet Tracer mô tả hai máy quét ở hai VLAN và máy chủ Web nội bộ ở VLAN thứ ba. Khi dùng hệ thống đã triển khai, các máy trạm truy cập dịch vụ Cloud qua Internet. Nhóm có thể dùng mô hình để kiểm tra mạng LAN và dùng ứng dụng QA để kiểm tra giao dịch quét.

## Hồ sơ mô phỏng

| Tệp | Nguồn và tình trạng |
| --- | --- |
| `Smart_Warehouse_Network_Final.pkt` | Bản gốc tại `D:/Tài liệu PTIT/Nhập Môn Công Nghệ nền tảng/`. Metadata lưu Packet Tracer **9.0.1.0858**, SHA-256 `15446cf109e52d06ccf3301274df086f00e23cccc68b4cc717c44c516e9a256f` |
| `mạng.pkt` | Mô hình cũ cùng thư mục, cùng định dạng 9.0.1.0858, bốn PC nối switch và không có router/server trong topology. Bảng dưới dùng cấu hình của bản Final |
| `Smart_Warehouse_Network_Submission.pkt` | [Bản gửi kèm](network/Smart_Warehouse_Network_Submission.pkt) tạo từ bản Final, xóa giá trị của 5 trường mật khẩu trong cấu hình công cụ mô phỏng. Giải mã kiểm tra lại cho thấy phần cấu hình còn lại khớp bản gốc. SHA-256 `7ae4d3e06ee51fcba8cec85efb2405e468eaa20cd8a9481737a9860350518f7d` |

Bảng dưới ghi cấu hình đọc offline tại mốc trích xuất ban đầu. F1 sau đó nghiệm thu bằng 13 ảnh, với Ping 6/6 ca đạt sau retest và HTTP 2/2. Mã hash trong bảng là của mốc trích xuất. Bản Final hiện có và bản nộp kèm được kiểm kê riêng tại F5. Định danh scan_point_id thuộc hệ thống ứng dụng. [Kết quả F1](DIAGRAMS_INDEX.md#đối-chiếu-nghiệm-thu-f1) · [Kiểm kê F5](SUBMISSION_CHECKLIST.md#hồ-sơ-chung)

## Topology và địa chỉ IP đã lưu

| Thiết bị | Model đã lưu | Cổng/cáp | IPv4 / gateway | VLAN |
| --- | --- | --- | --- | --- |
| `PC1-SCAN1` | PC-PT | `Fa0` → `SW-Warehouse Fa0/1` | `192.168.10.11/24` / `192.168.10.1` | 10 `SCAN_01` |
| `PC2-SCAN2` | PC-PT | `Fa0` → `SW-Warehouse Fa0/2` | `192.168.20.11/24` / `192.168.20.1` | 20 `SCAN_02` |
| `SERVER-WEB` | Server-PT | `Fa0` → `SW-Warehouse Fa0/3` | `192.168.30.10/24` / `192.168.30.1` | 30 `SERVER` |
| `SW-Warehouse` | Catalyst 2960-24TT, IOS 15 | `Gi0/1` → `R-Warehouse Gi0/0` | Switch Layer 2, SVI VLAN 1 shutdown | Access 10/20/30, trunk cho phép 10, 20, 30 |
| `R-Warehouse` | Cisco 2911 | `Gi0/0` mang ba subinterface 802.1Q. `Gi0/1` và `Gi0/2` shutdown | `Gi0/0.10` `192.168.10.1/24`, `.20` `192.168.20.1/24`, `.30` `192.168.30.1/24` | Định tuyến liên VLAN |
| `Power Distribution Device0` | Power Distribution Device | Có trong tệp, không có liên kết Ethernet trong topology | – | – |

Bốn liên kết Ethernet trong bản lưu dùng cáp đồng thẳng. Ba cổng máy khách/máy chủ dùng mask `255.255.255.0`. Máy chủ mô phỏng có cờ HTTP và HTTPS bật, cung cấp đích kiểm tra kết nối. Topology lưu một switch, một router, hai máy quét, một Web server và một thiết bị nguồn. Máy quản lý của dự toán triển khai thực tế là máy bổ sung.

```mermaid
flowchart LR
    P1["PC1-SCAN1 · VLAN 10"] ---|Fa0 tới Fa0/1| S["SW-Warehouse<br/>2960-24TT"]
    P2["PC2-SCAN2 · VLAN 20"] ---|Fa0 tới Fa0/2| S
    W["SERVER-WEB · VLAN 30"] ---|Fa0 tới Fa0/3| S
    S ---|Gi0/1 tới Gi0/0 · trunk 10 20 30| R["R-Warehouse<br/>Cisco 2911"]
```

Sơ đồ được vẽ từ bốn liên kết Ethernet đã đọc trong tệp. Ảnh MC01 ghi topology trực tiếp từ Packet Tracer. [Danh mục F1](DIAGRAMS_INDEX.md#đối-chiếu-nghiệm-thu-f1)

## VLAN và ACL

| Vị trí | Cấu hình inbound đã lưu | Kết quả kỳ vọng khi chạy mô phỏng |
| --- | --- | --- |
| `Gi0/0.10` | `ISOLATE_SCAN01` từ chối IPv4 từ `192.168.10.0/24` đến `192.168.20.0/24`, sau đó cho phép nguồn `192.168.10.0/24` đến các đích khác | PC1 tới gateway và `SERVER-WEB`, không tới PC2 |
| `Gi0/0.20` | `ISOLATE_SCAN02` từ chối IPv4 từ `192.168.20.0/24` đến `192.168.10.0/24`, sau đó cho phép nguồn `192.168.20.0/24` đến các đích khác | PC2 tới gateway và `SERVER-WEB`, không tới PC1 |
| `Gi0/0.30` | Subinterface VLAN máy chủ có địa chỉ và đóng gói 802.1Q. Không thấy `ip access-group` trên subinterface trong running-config | Lưu lượng giữa mỗi máy quét và máy chủ đi qua router |

ACL áp theo subnet nguồn và hướng vào router. Quy tắc cho các đích khác có phạm vi rộng hơn dịch vụ Web. Khi trình bày, ghi rõ đây là chính sách cách ly giữa hai VLAN quét trong mô hình. [Cisco ACL](https://www.cisco.com/c/en/us/td/docs/switches/lan/catalyst2960/software/release/15-2_2_e/configuration/guide/b_1522e_2960_2960c_2960s_2960sf_2960p_cg/b_1522e_2960_2960c_2960s_2960sf_2960p_cg_chapter_0101011.pdf)

## Mạng thực tế và kết nối Cloud

Máy điểm quét và máy quản lý dùng trình duyệt, một đường LAN/WAN Internet, DNS và HTTPS outbound. Browser tải ứng dụng từ Vercel, xác thực với Supabase Auth và gọi API Render. Backend kết nối PostgreSQL Supabase qua TLS. Các subnet Packet Tracer là địa chỉ riêng trong mô hình. Router mô phỏng chỉ có uplink trunk đã nối, không có đường nối sang Vercel/Render/Supabase. Địa chỉ LAN production, router ISP và VLAN thực tế cần hồ sơ lắp đặt riêng nếu triển khai vật lý. [Sơ đồ Cloud](diagrams/02-cloud-deployment.png) · [Ước lượng hai và bốn điểm](RESOURCE_SIZING_AND_SCALABILITY.md)

## Nghiệm thu Packet Tracer F1

| Mã ảnh | Thao tác trên bản sao | Kỳ vọng cần đối chiếu | Kết quả chạy |
| --- | --- | --- | --- |
| NET-01 | Mở `.pkt` trong Packet Tracer 9.0.1, chụp tab Logical, tên và đầu cổng | Đủ hai máy quét, server, switch, router và 4 link | Đạt. MC01 |
| NET-02 | Đọc ipconfig tại Command Prompt trên 2 PC và server. Chụp `show vlan brief`, `show interfaces trunk` trên switch | Đúng IP, mask, gateway, access port và trunk 10/20/30 như bảng | Đạt. MC02, MC03, MC06–MC08 |
| NET-03 | Trên router xem `show ip interface brief`, `show access-lists` và `show ip interface` cho `.10`, `.20` | Ba subinterface, hai ACL đúng hướng inbound | Đạt. MC04, MC05, MC13 |
| NET-04 | Từ từng PC ping gateway của mình rồi `192.168.30.10`. Mở `http://192.168.30.10` và chụp trang Web | Gateway, ping server và Web hoạt động từ cả hai PC | Đạt. MC09–MC12, gồm lần retest SCAN-01 |
| NET-05 | Từ PC1 ping `192.168.20.11`, từ PC2 ping `192.168.10.11`. Đối chiếu ACL hoặc Simulation mode | Hai chiều bị từ chối, trong khi NET-04 vẫn đạt | Đạt. MC09, MC10, MC13 |

Bộ minh chứng ghi sáu ca Ping gồm hai gateway, hai lượt đến SERVER-WEB và hai lượt bị chặn giữa các VLAN quét. Ping từ SCAN-01 đến server đạt 4/4 gói sau retest. Hai máy tải trang HTTP nội bộ thành công. Độ trễ, băng thông và năng lực dịch vụ Cloud cần bằng chứng riêng. [13 ảnh F1 và kết quả](DIAGRAMS_INDEX.md#đối-chiếu-nghiệm-thu-f1)
