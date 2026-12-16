import { useEffect, useRef, useSyncExternalStore } from 'react';
import { App, Button } from 'antd';
import { DisconnectOutlined, WifiOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { getConnectionState, readPendingMovements, subscribeConnection } from '../lib/connection';
import { useAuth } from '../auth/AuthProvider';

const TOAST_SECONDS = 5;

export function useConnectionState() {
  return useSyncExternalStore(subscribeConnection, getConnectionState, getConnectionState);
}

/**
 * Silent while the connection is fine. When a problem starts, one toast drops from the top for ~5 s
 * (once per incident; it only updates if the problem gets worse, e.g. unstable → offline).
 * On recovery it speaks up only if a stock movement is still pending, asking the user to retry it
 * (same UUID, so the backend applies it at most once).
 */
export function ConnectionBanner() {
  const connection = useConnectionState();
  const { notification } = App.useApp();
  const { user } = useAuth();
  const navigate = useNavigate();
  const previous = useRef(connection.status);

  useEffect(() => {
    const before = previous.current;
    previous.current = connection.status;
    if (before === connection.status) return;

    if (connection.status === 'offline') {
      notification.error({ key: 'connection', placement: 'top', duration: TOAST_SECONDS, icon: <DisconnectOutlined style={{ color: '#cf1322' }} />,
        title: 'Mất kết nối mạng',
        description: 'Kết nối của bạn đang bị gián đoạn. Lượt nhập/xuất chưa gửi được sẽ được giữ lại để thử lại.' });
      return;
    }
    if (connection.status === 'unstable') {
      // Going from offline to "link back, confirming with server" is not a new problem.
      if (before === 'offline') return;
      notification.warning({ key: 'connection', placement: 'top', duration: TOAST_SECONDS, icon: <WifiOutlined style={{ color: '#d48806' }} />,
        title: 'Kết nối hiện tại đang không ổn định',
        description: 'Yêu cầu tới máy chủ đang chậm hoặc bị lỗi. Nếu lượt nhập/xuất báo lỗi, hệ thống giữ nguyên để bạn thử lại an toàn.' });
      return;
    }

    // Back online: only worth interrupting if something still needs the user's action.
    notification.destroy('connection');
    const pending = user ? readPendingMovements(user.user_id) : [];
    if (!pending.length) return;
    const lines = pending.map(item => `${item.direction === 'IN' ? 'Nhập' : 'Xuất'} kho · mã ${item.scan_code} · ${item.quantity_packages} gói`);
    const tab = pending[0]!.direction === 'OUT' ? 'out' : 'in';
    notification.warning({
      key: 'connection', placement: 'top', duration: TOAST_SECONDS,
      title: 'Đã kết nối lại — hãy thực hiện lại lượt đang chờ',
      description: <div>
        <ul style={{ margin: '0 0 6px', paddingLeft: 18 }}>{lines.map(line => <li key={line}>{line}</li>)}</ul>
        <span>Bấm <strong>Thử lại</strong> trên trang nhập/xuất. Mã giao dịch được giữ nguyên nên <strong>không bị ghi hai lần</strong>.</span>
      </div>,
      actions: <Button type="primary" size="small" onClick={() => { notification.destroy('connection'); navigate(`/stock-movement?tab=${tab}`); }}>Mở trang nhập/xuất</Button>,
    });
  }, [connection.status, notification, navigate, user]);

  return null;
}
