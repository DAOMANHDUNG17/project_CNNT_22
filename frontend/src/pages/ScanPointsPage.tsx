import { useCallback, useState } from 'react';
import { App, Button, Card, Descriptions, Form, Input, Modal, Space, Switch } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import { listDatabaseScanPoints } from '../lib/api';
import type { DatabaseScanPoint, Page } from '../lib/api';
import { createDatabaseScanPoint, suggestScanPointId } from '../lib/scan-points-api';
import type { CreateScanPointRequest } from '../lib/scan-points-api';
import { useResource } from '../hooks/useResource';
import { useAuth } from '../auth/AuthProvider';
import { errorMessage, textRules } from '../lib/format';
import { ActiveTag, DataTable, ErrorNotice, PageHeading, RefreshButton } from '../components/Common';

const idPattern = /^[A-Za-z0-9][A-Za-z0-9_.-]*$/u;

export default function ScanPointsPage() {
  const { message } = App.useApp();
  const { user } = useAuth();
  const admin = user?.role === 'ADMIN';
  const [paging, setPaging] = useState({ page: 1, limit: 20 });
  const [selected, setSelected] = useState<DatabaseScanPoint | null>(null);
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm<CreateScanPointRequest>();
  const resource = useResource(useCallback(signal => listDatabaseScanPoints({ signal }), []));
  const total = resource.data?.count ?? 0;
  const page: Page<DatabaseScanPoint> | undefined = resource.data && {
    data: resource.data.data.slice((paging.page - 1) * paging.limit, paging.page * paging.limit),
    count: total,
    pagination: { page: paging.page, limit: paging.limit, total, totalPages: Math.ceil(total / paging.limit) },
  };

  function openCreate() {
    form.resetFields();
    form.setFieldsValue({ scan_point_id: suggestScanPointId(resource.data?.data ?? []), point_name: '', is_active: true });
    setCreating(true);
  }
  async function create(values: CreateScanPointRequest) {
    setSaving(true);
    try {
      const { data } = await createDatabaseScanPoint({ ...values, scan_point_id: values.scan_point_id.toUpperCase() });
      message.success(`Đã thêm điểm quét ${data.scan_point_id} — ${data.point_name}.`);
      setCreating(false);
      resource.reload();
    } catch (error) { message.error(errorMessage(error)); }
    finally { setSaving(false); }
  }

  return <div className="page-enter">
    <PageHeading title="Quản lý điểm quét" action={<Space wrap>
      {admin && <Button type="primary" icon={<PlusOutlined aria-hidden />} onClick={openCreate} disabled={!resource.data}>Thêm điểm quét</Button>}
      <RefreshButton onClick={resource.reload} loading={resource.loading} />
    </Space>} />
    <Card className="content-card">
      <ErrorNotice error={resource.error} retry={resource.reload} />
      <DataTable<DatabaseScanPoint> rowKey="scan_point_id" page={page} loading={resource.loading}
        onPage={(pageNumber, limit) => setPaging({ page: pageNumber, limit })} columns={[
          { title: 'Mã điểm quét', dataIndex: 'scan_point_id', render: (value: string) => <strong className="id-text">{value}</strong> },
          { title: 'Tên điểm quét', dataIndex: 'point_name' },
          { title: 'Trạng thái', dataIndex: 'is_active', render: (value: boolean) => <ActiveTag active={value} /> },
          { title: 'Thao tác', key: 'actions', render: (_, row) =>
            <Button size="small" onClick={() => setSelected(row)}>Xem chi tiết</Button> },
        ]} />
    </Card>
    <Modal title="Chi tiết điểm quét" open={!!selected} onCancel={() => setSelected(null)} footer={null} destroyOnHidden>
      {selected && <Descriptions bordered column={1} items={[
        { key: 'id', label: 'Mã điểm quét', children: selected.scan_point_id },
        { key: 'name', label: 'Tên điểm quét', children: selected.point_name },
        { key: 'active', label: 'Trạng thái', children: <ActiveTag active={selected.is_active} /> },
      ]} />}
    </Modal>
    {admin && <Modal title="Thêm điểm quét" open={creating} onCancel={() => setCreating(false)} footer={null} forceRender>
      <Form form={form} layout="vertical" requiredMark={false} onFinish={values => { void create(values); }}>
        <Form.Item name="scan_point_id" label="Mã điểm quét" extra="Tối đa 20 ký tự: chữ, số, dấu - _ . (tự chuyển sang chữ in hoa)." rules={[
          ...textRules(20),
          { pattern: idPattern, message: 'Mã chỉ gồm chữ, số và dấu - _ . , bắt đầu bằng chữ hoặc số.' },
        ]}><Input maxLength={20} placeholder="VD: SCAN-03" style={{ textTransform: 'uppercase' }} /></Form.Item>
        <Form.Item name="point_name" label="Tên điểm quét" rules={textRules(100)}><Input maxLength={100} placeholder="VD: Quầy quét số 3" /></Form.Item>
        <Form.Item name="is_active" label="Hoạt động ngay" valuePropName="checked"><Switch /></Form.Item>
        <Space style={{ width: '100%', justifyContent: 'flex-end' }}>
          <Button onClick={() => setCreating(false)}>Hủy</Button>
          <Button type="primary" htmlType="submit" loading={saving}>Thêm điểm quét</Button>
        </Space>
      </Form>
    </Modal>}
  </div>;
}
