# Sơ đồ kỹ thuật Smart Warehouse

Mỗi sơ đồ có nguồn Mermaid, SVG vector và PNG 2× nền trắng. Chèn SVG vào Word khi phiên bản Office render được SVG, dùng PNG cho bản tương thích. Chú thích hình nên giữ phân biệt sơ đồ logic, cấu hình Cloud và tệp mô phỏng mạng.

| Hình | Sơ đồ | Nguồn | Ảnh |
| --- | --- | --- | --- |
| 1 | Kiến trúc hệ thống | [Mermaid](01-system-architecture.mmd) | [SVG](01-system-architecture.svg) · [PNG](01-system-architecture.png) |
| 2 | Triển khai Cloud | [Mermaid](02-cloud-deployment.mmd) | [SVG](02-cloud-deployment.svg) · [PNG](02-cloud-deployment.png) |
| 3 | ERD bảy bảng nghiệp vụ | [Mermaid](03-warehouse-erd.mmd) | [SVG](03-warehouse-erd.svg) · [PNG](03-warehouse-erd.png) |
| 4 | Luồng nhập và xuất kho | [Mermaid](04-stock-movement.mmd) | [SVG](04-stock-movement.svg) · [PNG](04-stock-movement.png) |
| 5 | Xác thực và phân quyền | [Mermaid](05-auth-and-authorization.mmd) | [SVG](05-auth-and-authorization.svg) · [PNG](05-auth-and-authorization.png) |
| 6 | Mất mạng và gửi lại | [Mermaid](06-network-loss-retry.mmd) | [SVG](06-network-loss-retry.svg) · [PNG](06-network-loss-retry.png) |

ERD hiển thị bảy bảng trong `public`. Khóa `users.auth_user_id` tham chiếu `auth.users.id` ở ngoài phạm vi hình. Mô hình IP/VLAN/ACL có trong [tài liệu mạng](../NETWORK_INFRASTRUCTURE_DESIGN.md). Khi cần sửa hình, chỉnh nguồn `.mmd`, render bằng Mermaid 11 và cập nhật cả hai ảnh.
