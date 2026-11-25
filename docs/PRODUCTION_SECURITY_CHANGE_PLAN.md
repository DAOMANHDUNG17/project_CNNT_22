# Kế hoạch thay đổi production để duyệt một lần

Ngày 25/11/2026. **CHƯA ĐƯỢC THỰC THI. Chờ Supabase compatibility PASS rồi mới xin phê duyệt production.**

## Phạm vi cụ thể

Tạo runtime role warehouse_app, facade Auth private, 19 policy/92 grants cấp cột và thu hẹp ACL/default privileges trong phạm vi thiết kế. Chuyển sang backend build có Auth refactor sau khi database đã có đối tượng tương ứng. Không thay schema/dữ liệu nghiệp vụ, quyền ADMIN/STAFF/VIEWER, managed Auth hoặc mật khẩu postgres. Không commit, push hay deploy Render/Vercel theo kế hoạch này.

Các tệp áp dụng gồm `assert_reviewed_target.sql`, `assert_acl.sql`, `05_auth_read_boundary.sql`, `10_apply_design.sql`, `20_verify_design.sql`. Snapshot dùng `00_snapshot.sql`, rollback dùng `90_rollback_design.sql`. Bộ logic này đã chạy trên SQL QA. Checksum chính xác phải được ghi lại cùng artifact phát hành sau compatibility gate, và kiểm lại ngay trước phiên production để phát hiện drift.

## Điều kiện mở cổng

- Supabase QA riêng được xác minh khác production, dùng tài khoản/dữ liệu tổng hợp.
- Auth JWT ba vai trò, Auth Admin create/reconcile/compensate, Data API và warehouse_app qua Supavisor đã PASS. Test connection từ target cloud vẫn được thực hiện khi có dịch vụ cloud, trước public.
- Regression và rollback đạt, version/source/schema/ACL hiện tại còn khớp baseline. Phải dừng nếu assertion phát hiện drift.
- Có backup production mới, checksum và restore-check được duyệt. Chưa tạo backup này trong MASTER TASK do gate chưa mở.
- Người dùng duyệt cùng lúc target, các script/checksum, maintenance window, candidate build, cơ chế secret, read-only smoke và rollback dưới đây.

## Thứ tự áp dụng

1. Xác minh host/project ref bằng kênh quản trị, profile TLS, current_database/current_user và version. Không chỉ dựa vào tên database vì nhiều project dùng cùng tên postgres. Ghim profile production riêng, không dùng helper Local QA.
2. Tạm dừng ghi có kiểm soát. Ghi phiên bản ứng dụng đang chạy và tham chiếu secret quản trị hiện tại. Chụp `00_snapshot.sql` và bằng chứng cấu hình Auth/Data API. Bảo quản ngoài Git với ACL hạn chế.
3. `pg_dump` nghiệp vụ schema public vào archive mới không ghi đè, lưu SHA-256/TOC. Kiểm chứng restore trong môi trường được duyệt với Auth FK tương thích. Public dump không phải backup đầy đủ Supabase Auth/Storage. Không clone auth.users thật vào QA tổng hợp.
4. Chạy **toàn bộ 10_apply_design.sql** trong transaction bằng owner sau baseline assertion. Script include 05 và 20. Không tạo 05 riêng trước bước này. Build cũ dùng postgres vẫn tương thích trong thời gian chuẩn bị.
5. Tạo secret riêng cho warehouse_app bằng kênh secret an toàn, sau đó LOGIN. Không đưa password vào argument dòng lệnh, SQL log, Git hoặc báo cáo. Giữ postgres riêng cho DDL/backup. Không đổi `.env` thật trong quy trình tự động hiện tại.
6. Khởi động candidate backend bằng tham chiếu secret runtime mới trên cổng kiểm tra riêng. Xác nhận current_user thực tế là warehouse_app, health 200, startup gate đạt. Chỉ chuyển traffic sau smoke read-only `/auth/me`, users, products, inventory, transactions, scan-points bằng các phiên được cấp. Không tạo giao dịch kho thật để test.
7. Xác minh lại quyền hiệu lực, private schema không nằm trong Exposed Schemas/extra search path, CORS đúng origin và Auth Admin không regression. Thu hẹp ACL đã nằm trong transaction bước 4. Không thực hiện revoke ad hoc ngoài script đã duyệt.
8. Khi candidate đạt, chuyển traffic và drain process cũ. Ghi lại artifact/secret references, snapshot sau thay đổi và kết quả Advisor. Không in token hay credential trong bằng chứng.

## Rollback đã có diễn tập SQL Local

Chuyển traffic về build trước và secret quản trị trước, rồi drain warehouse_app. Sau khi không còn session runtime, chạy 90 bằng đúng owner/profile đã duyệt. Dừng nếu có drift hoặc dependency ngoài dự kiến. Script khôi phục ACL/default ACL, bỏ policy/facade và role trong transaction, dùng RESTRICT. So snapshot chuẩn hóa với bản trước thay đổi và kiểm tra lại read-only smoke trên build cũ.

Không chạy build mới sau khi facade đã bị rollback. Startup gate của candidate sẽ chặn cấu hình sai đó. Không tự restore dữ liệu production khi lỗi chỉ thuộc grants/config. Nếu có sự cố dữ liệu cần một quy trình phục hồi riêng, với target và backup được duyệt. Giữ toàn bộ backup cũ và logs để điều tra.

## Chưa được cung cấp

Supabase QA, target service cloud, domain thật và phê duyệt production chưa có. Vì vậy không có URL, credential, thời gian bảo trì hoặc lệnh kết nối production hoàn chỉnh trong tài liệu. Đây là kế hoạch review được, chưa phải lệnh cho phép áp dụng ngay.
