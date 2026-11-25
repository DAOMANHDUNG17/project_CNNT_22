# Hoãn áp dụng cho bản demo BTL

Theo điều chỉnh phạm vi ngày 25/11/2026, các SQL trong thư mục này chỉ được giữ để review và tiếp tục hardening sau. Chúng đã được thử trong SQL QA Local, chưa được nghiệm thu đầy đủ trên Supabase QA và chưa áp dụng Supabase chính.

Không gọi các tệp này trong Render Build/Pre-Deploy/Start hoặc workflow demo. Source demo hiện dùng Auth ổn định trước refactor, không dùng schema private hoặc warehouse_app. Lệnh npm build/start không tự chạy migration.

Toàn bộ SQL/helper và Auth candidate đã được lưu ngoài project tại `D:\SmartWarehouse-Demo-Readiness-2026-11-25`. Các kết quả MASTER vẫn là bằng chứng lịch sử, không mô tả source deploy hiện tại. Xem [Demo Readiness](../DEMO_READINESS_REPORT.md).
