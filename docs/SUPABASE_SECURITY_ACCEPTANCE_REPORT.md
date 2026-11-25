# Supabase Security Acceptance · D1.5.6

Ngày 25/11/2026. **BLOCKED cho nghiệm thu production.**

## Ma trận trước/sau

| Phát hiện | Production được kiểm toán | SQL QA sau gia cố | Trạng thái nghiệm thu production |
| --- | --- | --- | --- |
| Runtime postgres/BYPASSRLS | Audit READ ONLY hiện tại vẫn là postgres, BYPASSRLS=true | warehouse_app LOGIN, không owner/BYPASSRLS/đặc quyền quản trị hoặc membership nâng quyền | Chưa xử lý production |
| user_scan_point_access grants rộng | Baseline D1.5.2 có đủ quyền cho ba role API. Chưa chạy revoke trên production | Quyền client hiệu lực trên bảy bảng/sequence/facade đã bị loại và verify | Chưa xử lý production |
| Default privileges | Baseline D1.5.2 rộng cho postgres/supabase_admin | Defaults public của postgres đã thu hẹp. Managed defaults giữ nguyên, DDL dự án phải dùng owner đã duyệt và REVOKE PUBLIC EXECUTE cùng transaction | Cần xác minh trên Supabase QA và production |
| Auth trực tiếp | Build cũ production còn đọc trực tiếp với owner. Chưa có private schema | Candidate chỉ dùng facade. Direct auth.users bị từ chối dưới runtime, list/filter và duplicate behavior đạt | Chờ Supabase compatibility và chuyển đổi production |
| RLS | Bảy bảng bật RLS, production chưa có policy app | 19 policy cho riêng runtime, không mở policy cho role API | Chưa xử lý production |
| Auth Admin/JWT/Data API | Chưa nghiệm thu trên QA dịch vụ tương ứng | Chỉ có verifier/transport doubles và SQL role simulation | BLOCKED vì chưa có Supabase QA |
| KT1–KT3 | Không chạy request ghi trên production | SQL/HTTP Local regression, backup/restore và rollback/reapply đạt | Cần hoàn thành gate bắt buộc trước production |

`production-readonly-audit.json` xác nhận current_user=postgres, runtime_bypass=true, warehouse_app_exists=false, private_schema_exists=false và transaction_read_only=on. Không tuyên bố các High đã đóng trên Supabase chính chỉ từ kết quả Local.

## Advisor và password protection

Kết quả gần nhất do người dùng cung cấp ở D1.5.3 là **0 Errors, 1 Warning Leaked Password Protection Disabled và 7 Info RLS Enabled No Policy**. Chưa có phiên Dashboard/Management API được cấp để chạy lại. Production chưa có hardening nên không có kết quả Advisor sau thay đổi để báo cáo.

Không tạo policy rộng để làm biến mất Info. Warning về mật khẩu vẫn là rủi ro chưa đóng. Cần kiểm tra khả năng bật password protection của project và quy trình cấp account trước public. Biện pháp hiện có là password tối thiểu 12 ký tự trong API, quản lý cấp tài khoản tập trung, không tái sử dụng password và hạn chế redirect/signup theo chính sách đã được duyệt. Chưa chứng minh cần nâng cấp gói trả phí và không yêu cầu nâng cấp trong nhiệm vụ này.

## Điều kiện chốt

Người dùng cung cấp Supabase QA độc lập qua kênh secret an toàn. Sau kiểm chứng Auth/Admin/Data API/Supavisor, mới xin phê duyệt [kế hoạch production](PRODUCTION_SECURITY_CHANGE_PLAN.md), tạo và kiểm backup production mới, áp dụng, chuyển credential rồi audit lại. Security acceptance chưa PASS và chưa cho phép deploy/public.
