import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Fresh module state per test: the monitor keeps module-level status.
async function load() {
  vi.resetModules();
  return import('../../src/lib/connection');
}

describe('connection monitor', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it('marks network failures as unstable, then recovers when /health answers', async () => {
    const fetchMock = vi.fn().mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValue(new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const c = await load();
    c.startConnectionMonitor('http://api.test/api');
    const seen: string[] = [];
    c.subscribeConnection(state => seen.push(state.status));

    await expect(c.monitoredFetch('http://api.test/api/products')).rejects.toThrow('Failed to fetch');
    expect(c.getConnectionState().status).toBe('unstable');

    await vi.advanceTimersByTimeAsync(5000); // first probe still fails
    expect(c.getConnectionState().status).toBe('unstable');
    await vi.advanceTimersByTimeAsync(5000); // second probe answers
    expect(fetchMock).toHaveBeenLastCalledWith('http://api.test/api/health', expect.objectContaining({ cache: 'no-store' }));
    expect(c.getConnectionState()).toMatchObject({ status: 'online', recoveredAt: expect.any(Number) });
    expect(seen).toEqual(['unstable', 'online']);
  });

  it('treats any HTTP response as connected, even an error status', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 403 })));
    const c = await load();
    const response = await c.monitoredFetch('http://api.test/api/users');
    expect(response.status).toBe(403);
    expect(c.getConnectionState().status).toBe('online');
  });

  it('flags slow responses as unstable', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { await new Promise(r => setTimeout(r, 6000)); return new Response('{}'); }));
    const c = await load();
    const pending = c.monitoredFetch('http://api.test/api/products');
    await vi.advanceTimersByTimeAsync(6000);
    await pending;
    expect(c.getConnectionState().status).toBe('unstable');
  });

  it('aborts writes after the write timeout but leaves caller cancellations alone', async () => {
    // AbortSignal.timeout runs on Node's internal clock; route it through the faked setTimeout.
    vi.spyOn(AbortSignal, 'timeout').mockImplementation(ms => {
      const controller = new AbortController();
      setTimeout(() => controller.abort(new DOMException('timed out', 'TimeoutError')), ms);
      return controller.signal;
    });
    vi.stubGlobal('fetch', vi.fn((_url: string, init: RequestInit) => new Promise((_, reject) => {
      init.signal?.addEventListener('abort', () => reject(init.signal!.reason));
    })));
    const c = await load();
    const write = c.monitoredFetch('http://api.test/api/stock-movements', { method: 'POST', write: true });
    const assertion = expect(write).rejects.toMatchObject({ name: 'TimeoutError' });
    await vi.advanceTimersByTimeAsync(c.WRITE_TIMEOUT_MS);
    await assertion;
    expect(c.getConnectionState().status).toBe('unstable');

    const c2 = await load();
    const controller = new AbortController();
    const read = c2.monitoredFetch('http://api.test/api/products', { signal: controller.signal });
    controller.abort();
    await expect(read).rejects.toMatchObject({ name: 'AbortError' });
    expect(c2.getConnectionState().status).toBe('online');
  });

  it('lists pending stock-in and stock-out entries for the signed-in user only', async () => {
    const store = new Map<string, string>([
      ['warehouse:pending-stock-in:7', JSON.stringify({ payload: { transaction_id: 'a', scan_code: 'SW-1', quantity_packages: 2 } })],
      ['warehouse:pending-stock-out:7', JSON.stringify({ payload: { transaction_id: 'b', scan_code: 'SW-2', quantity_packages: 1 } })],
      ['warehouse:pending-stock-in:8', JSON.stringify({ payload: { transaction_id: 'c', scan_code: 'X', quantity_packages: 9 } })],
    ]);
    vi.stubGlobal('sessionStorage', { getItem: (key: string) => store.get(key) ?? null });
    const c = await load();
    expect(c.readPendingMovements('7')).toEqual([
      { direction: 'IN', scan_code: 'SW-1', quantity_packages: 2, transaction_id: 'a' },
      { direction: 'OUT', scan_code: 'SW-2', quantity_packages: 1, transaction_id: 'b' },
    ]);
    expect(c.readPendingMovements('9')).toEqual([]);
  });
});
