/**
 * Connection monitor shared by every backend request.
 *
 * - offline:  the browser reports no network (navigator.onLine / 'offline' event).
 * - unstable: the browser says online, but requests to the backend fail at network level, time out or are very slow.
 * - online:   the last backend request (or health probe) got an HTTP response in reasonable time.
 *
 * While offline/unstable the monitor probes /health so recovery is detected even if the user does nothing,
 * and only declares recovery once the backend itself answers (Wi-Fi back is not enough).
 */
export type ConnectionStatus = 'online' | 'unstable' | 'offline';
export interface ConnectionState { status: ConnectionStatus; since: number; recoveredAt?: number }

export const SLOW_REQUEST_MS = 5000;
export const WRITE_TIMEOUT_MS = 15000;
const PROBE_INTERVAL_MS = 5000;
const PROBE_TIMEOUT_MS = 4000;

type Listener = (state: ConnectionState) => void;
const listeners = new Set<Listener>();
let state: ConnectionState = { status: typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'online', since: Date.now() };
let probeTimer: ReturnType<typeof setTimeout> | undefined;
let healthUrl: string | undefined;

function set(status: ConnectionStatus) {
  if (state.status === status) return;
  const recovered = status === 'online' && state.status !== 'online';
  state = { status, since: Date.now(), recoveredAt: recovered ? Date.now() : state.recoveredAt };
  for (const listener of listeners) listener(state);
  if (status === 'online') stopProbe(); else scheduleProbe();
}

function stopProbe() { if (probeTimer) clearTimeout(probeTimer); probeTimer = undefined; }
function scheduleProbe() {
  if (probeTimer || !healthUrl) return;
  probeTimer = setTimeout(() => { probeTimer = undefined; void probe(); }, PROBE_INTERVAL_MS);
}
async function probe() {
  if (!healthUrl || state.status === 'online') return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) { scheduleProbe(); return; }
  try {
    const response = await fetch(healthUrl, { cache: 'no-store', signal: AbortSignal.timeout(PROBE_TIMEOUT_MS) });
    // Any HTTP answer proves the network path to the backend works again.
    if (response.status > 0) { set('online'); return; }
  } catch { /* still down */ }
  scheduleProbe();
}

export function getConnectionState(): ConnectionState { return state; }
export function subscribeConnection(listener: Listener): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Called once by the app with the backend base URL; wires browser events. */
export function startConnectionMonitor(apiBaseUrl: string) {
  healthUrl = `${apiBaseUrl}/health`;
  if (typeof window === 'undefined') return;
  window.addEventListener('offline', () => set('offline'));
  window.addEventListener('online', () => {
    // The OS says the link is back; confirm with the backend before announcing recovery.
    if (state.status === 'offline') { state = { ...state, status: 'unstable' }; for (const l of listeners) l(state); }
    stopProbe(); void probe();
  });
  if (state.status !== 'online') scheduleProbe();
}

/** fetch wrapper: classifies failures and slowness, never changes the request or response. */
export async function monitoredFetch(input: string, init: RequestInit & { write?: boolean } = {}): Promise<Response> {
  const { write, ...request } = init;
  // Writes get a hard timeout so a flaky link cannot leave the confirm button spinning forever.
  // The stock-movement flow keeps the same UUID/payload, so retrying after a timeout cannot double-apply.
  const signals = [request.signal, write ? AbortSignal.timeout(WRITE_TIMEOUT_MS) : undefined].filter((s): s is AbortSignal => !!s);
  const started = Date.now();
  try {
    const response = await fetch(input, { ...request, signal: signals.length > 1 ? AbortSignal.any(signals) : signals[0] });
    set(Date.now() - started > SLOW_REQUEST_MS ? 'unstable' : 'online');
    return response;
  } catch (error) {
    const aborted = error instanceof DOMException && error.name === 'AbortError' && request.signal?.aborted;
    if (!aborted) set(typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'unstable');
    throw error;
  }
}

/** Pending stock movements kept in sessionStorage by the stock-in / stock-out flows. */
export interface PendingSummary { direction: 'IN' | 'OUT'; scan_code: string; quantity_packages: number; transaction_id: string }
export function readPendingMovements(userId: string): PendingSummary[] {
  const result: PendingSummary[] = [];
  for (const [direction, key] of [['IN', `warehouse:pending-stock-in:${userId}`], ['OUT', `warehouse:pending-stock-out:${userId}`]] as const) {
    try {
      const raw = JSON.parse(sessionStorage.getItem(key) ?? 'null') as { payload?: Record<string, unknown> } | null;
      const p = raw?.payload;
      if (p && typeof p.transaction_id === 'string' && typeof p.scan_code === 'string' && typeof p.quantity_packages === 'number') {
        result.push({ direction, scan_code: p.scan_code, quantity_packages: p.quantity_packages, transaction_id: p.transaction_id });
      }
    } catch { /* ignore unreadable entries */ }
  }
  return result;
}
