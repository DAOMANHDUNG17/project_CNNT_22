import type { Page, RequestOptions } from './api-types';
import { apiBaseUrl, authorizedGet, authorizedPost } from './backend-api';

export type AuditResult = 'SUCCESS' | 'FAILURE' | 'DENIED';
export interface AuditLog {
  log_id: string; created_at: string; action: string; result: AuditResult;
  actor_user_id: string | null; actor_username: string | null; actor_display_name: string | null; actor_role: string | null;
  target_type: string | null; target_id: string | null; target_label: string | null;
  details: Record<string, unknown>; ip_address: string | null; user_agent: string | null;
}
export interface AuditLogsQuery { page: number; limit: number; action?: string; result?: AuditResult; q?: string; from?: string; to?: string; targetId?: string }

export function listAuditLogs(query: AuditLogsQuery, options: RequestOptions = {}): Promise<Page<AuditLog>> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) if (value !== undefined && value !== '') params.set(key, String(value));
  return authorizedGet(`/audit-logs?${params}`, options);
}

/** Best effort: a missing audit entry must never block signing in or out. */
export async function reportSession(event: 'LOGIN' | 'LOGOUT'): Promise<void> {
  try { await authorizedPost('/audit-logs/session', { event }); } catch { /* ignored */ }
}

export async function reportLoginFailed(email: string): Promise<void> {
  try {
    await fetch(`${apiBaseUrl()}/audit-logs/login-failed`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email.trim() }),
      signal: AbortSignal.timeout(5000),
    });
  } catch { /* ignored */ }
}
