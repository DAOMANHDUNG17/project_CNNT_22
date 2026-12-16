import { describe, expect, it } from 'vitest';
import { describeAudit } from '../../src/pages/AuditLogsPage';

describe('audit log descriptions', () => {
  it('shows renames, role changes and locks as before → after', () => {
    expect(describeAudit({ action: 'USER_RENAME', result: 'SUCCESS', details: { changes: { username: { from: 'an.nv', to: 'an.nguyen' }, display_name: { from: 'An', to: 'Nguyễn An' } } } }))
      .toBe('Tên đăng nhập: an.nv → an.nguyen · Tên hiển thị: An → Nguyễn An');
    expect(describeAudit({ action: 'USER_ROLE_CHANGE', result: 'SUCCESS', details: { changes: { role: { from: 'STAFF', to: 'ADMIN' } } } }))
      .toBe('Vai trò: Nhân viên → Quản trị viên');
    expect(describeAudit({ action: 'USER_LOCK', result: 'SUCCESS', details: { changes: { is_active: { from: true, to: false } } } }))
      .toBe('Trạng thái: Hoạt động → Đã khóa');
  });

  it('explains scan point grants, failed logins, denials and rejected actions', () => {
    expect(describeAudit({ action: 'SCAN_ACCESS_UPDATE', result: 'SUCCESS', details: { granted: ['SCAN-02'], revoked: ['SCAN-01'], after: ['SCAN-02'] } }))
      .toBe('Cấp: SCAN-02 · Thu hồi: SCAN-01 · Hiện có: SCAN-02');
    expect(describeAudit({ action: 'LOGIN_FAILED', result: 'FAILURE', details: { email: 'x@y.vn', known_account: false, attempt_from_ip_in_window: 3 } }))
      .toBe('Email: x@y.vn (không khớp tài khoản nào) · lần 3 từ IP này trong 15 phút');
    expect(describeAudit({ action: 'ACCESS_DENIED', result: 'DENIED', details: { reason: 'ACCOUNT_LOCKED' } })).toBe('Tài khoản đang bị khóa');
    expect(describeAudit({ action: 'USER_DELETE', result: 'FAILURE', details: { status: 409, reason: 'Người dùng đã có giao dịch nhập/xuất' } }))
      .toBe('Lý do: Người dùng đã có giao dịch nhập/xuất');
  });
});
