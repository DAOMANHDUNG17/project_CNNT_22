import { useCallback, useState } from 'react';
import { Alert, Button, Card, DatePicker, Descriptions, Drawer, Input, Select, Space, Tag, Typography } from 'antd';
import { SearchOutlined } from '@ant-design/icons';
import type { Dayjs } from 'dayjs';
import { listAuditLogs } from '../lib/audit-api';
import type { AuditLog, AuditLogsQuery, AuditResult } from '../lib/audit-api';
import { historyDateRange } from '../lib/transactions-api';
import { useDebounced, useResource } from '../hooks/useResource';
import { roleLabels, timestamp } from '../lib/format';
import { ApiError } from '../lib/api-types';
import type { Role } from '../lib/api-types';
import { DataTable, ErrorNotice, PageHeading, RefreshButton } from '../components/Common';

export const actionLabels: Record<string, { label: string; color: string }> = {
  LOGIN: { label: 'Đăng nhập', color: 'green' },
  LOGIN_FAILED: { label: 'Đăng nhập thất bại', color: 'red' },
  LOGOUT: { label: 'Đăng xuất', color: 'default' },
  PASSWORD_CHANGE: { label: 'Đổi mật khẩu', color: 'purple' },
  PASSWORD_RESET: { label: 'Đặt lại mật khẩu', color: 'purple' },
  USER_CREATE: { label: 'Tạo tài khoản', color: 'blue' },
  USER_RENAME: { label: 'Đổi tên tài khoản', color: 'geekblue' },
  USER_ROLE_CHANGE: { label: 'Đổi vai trò', color: 'magenta' },
  USER_LOCK: { label: 'Khóa tài khoản', color: 'volcano' },
  USER_UNLOCK: { label: 'Mở khóa tài khoản', color: 'cyan' },
  USER_DELETE: { label: 'Xóa tài khoản', color: 'red' },
  SCAN_ACCESS_UPDATE: { label: 'Phân quyền điểm quét', color: 'gold' },
  SCAN_POINT_CREATE: { label: 'Thêm điểm quét', color: 'lime' },
  ACCESS_DENIED: { label: 'Truy cập bị từ chối', color: 'red' },
};
const groups = [
  { label: 'Đăng nhập / đăng xuất', value: 'LOGIN,LOGIN_FAILED,LOGOUT' },
  { label: 'Mật khẩu', value: 'PASSWORD_CHANGE,PASSWORD_RESET' },
  { label: 'Quản trị tài khoản', value: 'USER_CREATE,USER_RENAME,USER_ROLE_CHANGE,USER_LOCK,USER_UNLOCK,USER_DELETE' },
  { label: 'Phân quyền & điểm quét', value: 'SCAN_ACCESS_UPDATE,SCAN_POINT_CREATE' },
  { label: 'Truy cập bị từ chối', value: 'ACCESS_DENIED' },
  ...Object.entries(actionLabels).map(([value, { label }]) => ({ label: `· ${label}`, value })),
];
const resultTags: Record<AuditResult, { label: string; color: string }> = {
  SUCCESS: { label: 'Thành công', color: 'success' }, FAILURE: { label: 'Thất bại', color: 'error' }, DENIED: { label: 'Bị từ chối', color: 'warning' },
};
const fieldLabels: Record<string, string> = { username: 'Tên đăng nhập', display_name: 'Tên hiển thị', role: 'Vai trò', is_active: 'Trạng thái' };
const denyReasons: Record<string, string> = {
  ROLE_NOT_ALLOWED: 'Vai trò không đủ quyền', ACCOUNT_LOCKED: 'Tài khoản đang bị khóa', NO_BUSINESS_ACCOUNT: 'Phiên đăng nhập không gắn với tài khoản nào', UNKNOWN_ROLE: 'Vai trò không hợp lệ',
};
const show = (key: string, value: unknown) => key === 'role' && typeof value === 'string' ? roleLabels[value as Role] ?? value
  : key === 'is_active' ? (value ? 'Hoạt động' : 'Đã khóa') : value == null || value === '' ? '(trống)' : String(value);
const list = (value: unknown) => Array.isArray(value) && value.length ? value.join(', ') : 'không có';

/** One human-readable line per entry; the raw JSON stays available in the drawer. */
export function describeAudit(row: Pick<AuditLog, 'action' | 'result' | 'details'>): string {
  const d = row.details ?? {};
  const parts: string[] = [];
  const changes = d.changes as Record<string, { from: unknown; to: unknown }> | undefined;
  if (changes) for (const [key, change] of Object.entries(changes)) parts.push(`${fieldLabels[key] ?? key}: ${show(key, change.from)} → ${show(key, change.to)}`);
  if (row.action === 'SCAN_ACCESS_UPDATE' && row.result === 'SUCCESS') parts.push(`Cấp: ${list(d.granted)} · Thu hồi: ${list(d.revoked)} · Hiện có: ${list(d.after)}`);
  if (row.action === 'USER_CREATE' && row.result === 'SUCCESS') parts.push(`Vai trò ${show('role', d.role)} · ${String(d.email ?? '')}${d.is_active === false ? ' · tạo ở trạng thái khóa' : ''}`);
  if (row.action === 'USER_DELETE' && row.result === 'SUCCESS') parts.push(`${String(d.display_name ?? '')} · ${String(d.email ?? '')} · ${show('role', d.role)}`);
  if (row.action === 'SCAN_POINT_CREATE') parts.push(d.is_active === false ? 'Tạo ở trạng thái ngừng hoạt động' : 'Hoạt động ngay');
  if (row.action === 'LOGIN_FAILED') parts.push(`Email: ${String(d.email ?? '')}${d.known_account ? '' : ' (không khớp tài khoản nào)'} · lần ${String(d.attempt_from_ip_in_window ?? '?')} từ IP này trong 15 phút`);
  if (row.action === 'ACCESS_DENIED') parts.push(denyReasons[String(d.reason)] ?? String(d.reason ?? ''));
  if (row.action === 'PASSWORD_CHANGE' && row.result === 'SUCCESS') parts.push(d.outcome === 'changed_logout_acknowledged' ? 'Đã đăng xuất các phiên khác' : 'Chưa xác nhận đăng xuất các phiên khác');
  if (row.result === 'FAILURE' && typeof d.reason === 'string' && row.action !== 'ACCESS_DENIED') parts.push(`Lý do: ${d.reason}`);
  return parts.join(' · ') || '—';
}

export default function AuditLogsPage() {
  const [query, setQuery] = useState<AuditLogsQuery>({ page: 1, limit: 20 });
  const [search, setSearch] = useState('');
  const q = useDebounced(search.trim());
  const [dates, setDates] = useState<[Dayjs | null, Dayjs | null] | null>(null);
  const [selected, setSelected] = useState<AuditLog>();
  const resource = useResource(useCallback(signal => listAuditLogs({ ...query, q: q || undefined }, { signal }), [query, q]));
  const filter = (values: Partial<AuditLogsQuery>) => setQuery(current => ({ ...current, ...values, page: 1 }));
  const missingTable = resource.error instanceof ApiError && resource.error.status === 503;

  return <div className="page-enter">
    <PageHeading title="Nhật ký hệ thống" action={<RefreshButton onClick={resource.reload} loading={resource.loading} />} />
    <Card className="content-card">
      <p className="muted" style={{ marginTop: 0 }}>Ghi lại ai đăng nhập, đổi mật khẩu, tạo / đổi tên / đổi vai trò / khóa / xóa tài khoản, phân quyền điểm quét và các lần bị từ chối truy cập. Nhật ký chỉ được ghi thêm, không thể sửa hay xóa.</p>
      <div className="table-toolbar"><Space wrap>
        <Input aria-label="Tìm trong nhật ký" prefix={<SearchOutlined />} placeholder="Tìm người thực hiện, tài khoản, IP…" maxLength={100} allowClear value={search}
          onChange={event => { setSearch(event.target.value); setQuery(current => ({ ...current, page: 1 })); }} style={{ width: 280 }} />
        <Select aria-label="Loại hành động" placeholder="Mọi hành động" allowClear showSearch optionFilterProp="label" style={{ minWidth: 240 }}
          value={query.action} options={groups} onChange={value => filter({ action: value })} />
        <Select aria-label="Kết quả" placeholder="Mọi kết quả" allowClear style={{ minWidth: 150 }} value={query.result}
          options={Object.entries(resultTags).map(([value, { label }]) => ({ value, label }))} onChange={value => filter({ result: value })} />
        <DatePicker.RangePicker aria-label="Khoảng ngày UTC+7" format="DD/MM/YYYY" value={dates} placeholder={['Từ ngày', 'Đến hết ngày']} onChange={value => {
          setDates(value);
          filter(value?.[0] && value[1] ? historyDateRange(value[0].format('YYYY-MM-DD'), value[1].add(1, 'day').format('YYYY-MM-DD')) : { from: undefined, to: undefined });
        }} />
        <Button onClick={() => { setQuery({ page: 1, limit: query.limit }); setSearch(''); setDates(null); }}>Xóa bộ lọc</Button>
      </Space></div>
      {missingTable
        ? <Alert type="warning" showIcon title="Chưa bật nhật ký hệ thống" description="Database chưa có bảng nhật ký. Quản trị viên cần chạy docs/final/AUDIT_LOG_MIGRATION.sql một lần, sau đó tải lại trang." />
        : <ErrorNotice error={resource.error} retry={resource.reload} />}
      <DataTable<AuditLog> rowKey="log_id" page={resource.data} loading={resource.loading} onPage={(page, limit) => setQuery(current => ({ ...current, page, limit }))}
        rowClassName={row => row.result !== 'SUCCESS' ? 'audit-row-alert' : ''} columns={[
          { title: 'Thời gian (UTC+7)', dataIndex: 'created_at', render: timestamp, width: 150 },
          { title: 'Người thực hiện', dataIndex: 'actor_display_name', render: (_: unknown, row) => row.actor_user_id
            ? <div className="cell-product"><strong>{row.actor_display_name ?? row.actor_username}</strong><small>{row.actor_username} · {roleLabels[row.actor_role as Role] ?? row.actor_role}</small></div>
            : <span className="muted">Chưa xác thực</span> },
          { title: 'Hành động', dataIndex: 'action', render: (value: string) => <Tag color={actionLabels[value]?.color}>{actionLabels[value]?.label ?? value}</Tag> },
          { title: 'Đối tượng', dataIndex: 'target_label', render: (_: unknown, row) => row.target_type === 'ROUTE'
            ? <Typography.Text code>{row.target_label}</Typography.Text>
            : <div className="cell-product"><span>{row.target_label ?? '—'}</span>{row.target_id && <small>{row.target_type === 'SCAN_POINT' ? 'Điểm quét' : 'ID'} {row.target_id}</small>}</div> },
          { title: 'Chi tiết', key: 'details', render: (_, row) => <span style={{ display: 'inline-block', maxWidth: 380, whiteSpace: 'normal' }}>{describeAudit(row)}</span> },
          { title: 'Kết quả', dataIndex: 'result', render: (value: AuditResult) => <Tag color={resultTags[value]?.color}>{resultTags[value]?.label ?? value}</Tag> },
          { title: 'IP', dataIndex: 'ip_address', render: (value: string | null) => value ?? '—' },
          { title: '', key: 'open', render: (_, row) => <Button size="small" onClick={() => setSelected(row)}>Xem</Button> },
        ]} />
    </Card>
    <Drawer title="Chi tiết nhật ký" open={!!selected} onClose={() => setSelected(undefined)} size={560} destroyOnHidden>{selected && <Descriptions bordered column={1} items={[
      { key: 'id', label: 'Mã nhật ký', children: selected.log_id },
      { key: 'time', label: 'Thời gian (UTC+7)', children: timestamp(selected.created_at) },
      { key: 'action', label: 'Hành động', children: <Tag color={actionLabels[selected.action]?.color}>{actionLabels[selected.action]?.label ?? selected.action}</Tag> },
      { key: 'result', label: 'Kết quả', children: resultTags[selected.result]?.label ?? selected.result },
      { key: 'actor', label: 'Người thực hiện', children: selected.actor_user_id ? `${selected.actor_display_name ?? ''} (${selected.actor_username}, ID ${selected.actor_user_id}, ${roleLabels[selected.actor_role as Role] ?? selected.actor_role})` : 'Chưa xác thực' },
      { key: 'target', label: 'Đối tượng', children: `${selected.target_label ?? '—'}${selected.target_id ? ` (${selected.target_type} ${selected.target_id})` : ''}` },
      { key: 'summary', label: 'Mô tả', children: describeAudit(selected) },
      { key: 'ip', label: 'IP', children: selected.ip_address ?? '—' },
      { key: 'ua', label: 'Trình duyệt', children: <span style={{ wordBreak: 'break-all' }}>{selected.user_agent ?? '—'}</span> },
      { key: 'raw', label: 'Dữ liệu gốc', children: <pre style={{ margin: 0, whiteSpace: 'pre-wrap', wordBreak: 'break-all', fontSize: 12 }}>{JSON.stringify(selected.details, null, 2)}</pre> },
    ]} />}</Drawer>
  </div>;
}
