import { Injectable, Logger, OnModuleInit, ServiceUnavailableException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import type { BusinessUser } from '../auth/auth.types';
import { requestContext } from './request-context';
import type { AuditLogsQueryDto } from './audit.dto';

export type AuditResult = 'SUCCESS' | 'FAILURE' | 'DENIED';
export type AuditAction =
  | 'LOGIN' | 'LOGIN_FAILED' | 'LOGOUT'
  | 'PASSWORD_CHANGE' | 'PASSWORD_RESET'
  | 'USER_CREATE' | 'USER_RENAME' | 'USER_ROLE_CHANGE' | 'USER_LOCK' | 'USER_UNLOCK' | 'USER_DELETE'
  | 'SCAN_ACCESS_UPDATE' | 'SCAN_POINT_CREATE'
  | 'ACCESS_DENIED';

export interface AuditActor { user_id: string | number; username: string | null; display_name: string | null; role: string | null }
export interface AuditEntry {
  action: AuditAction;
  result?: AuditResult;
  actor?: AuditActor | BusinessUser | null;
  target?: { type: 'USER' | 'SCAN_POINT' | 'ACCOUNT' | 'ROUTE'; id?: string | null; label?: string | null };
  details?: Record<string, unknown>;
}
type Query = (text: string, parameters?: (string | number | boolean | null)[]) => Promise<unknown>;

const AVAILABILITY_TTL_MS = 60_000;

@Injectable()
export class AuditService implements OnModuleInit {
  private readonly logger = new Logger(AuditService.name);
  private available: boolean | undefined;
  private checkedAt = 0;
  private warned = false;

  constructor(private readonly database: DatabaseService) {}

  async onModuleInit() { await this.isAvailable(); }

  /**
   * True once public.audit_logs exists (docs/final/AUDIT_LOG_MIGRATION.sql). Until then the app keeps working
   * and audit writes are skipped with a warning, so deploying code before the migration cannot break logins.
   */
  async isAvailable(): Promise<boolean> {
    if (this.available && Date.now() - this.checkedAt < AVAILABILITY_TTL_MS * 10) return true;
    if (this.available === false && Date.now() - this.checkedAt < AVAILABILITY_TTL_MS) return false;
    try {
      // Test doubles of DatabaseService do not implement this, which simply disables auditing there.
      this.available = typeof this.database.relationExists === 'function' && await this.database.relationExists('public.audit_logs');
    } catch { this.available = false; }
    this.checkedAt = Date.now();
    if (!this.available && !this.warned) {
      this.warned = true;
      this.logger.warn('public.audit_logs is missing; run docs/final/AUDIT_LOG_MIGRATION.sql to enable the audit log');
    }
    return this.available;
  }

  /**
   * Writes one entry. Pass the transaction's query function to make the entry atomic with the change:
   * if the audit insert fails, the administrative change is rolled back too.
   */
  async record(entry: AuditEntry, query?: Query): Promise<void> {
    if (!(await this.isAvailable())) return;
    const context = requestContext.getStore();
    const actor = entry.actor;
    const params = [
      entry.action, entry.result ?? 'SUCCESS',
      actor ? String(actor.user_id) : null, actor?.username?.slice(0, 50) ?? null,
      actor?.display_name?.slice(0, 120) ?? null, actor?.role ?? null,
      entry.target?.type ?? null, entry.target?.id?.slice(0, 64) ?? null, entry.target?.label?.slice(0, 150) ?? null,
      JSON.stringify(entry.details ?? {}), context?.ip ?? null, context?.userAgent ?? null,
    ];
    const sql = `INSERT INTO public.audit_logs (action, result, actor_user_id, actor_username, actor_display_name, actor_role,
      target_type, target_id, target_label, details, ip_address, user_agent)
      VALUES ($1, $2, $3::bigint, $4, $5, $6, $7, $8, $9, $10::text::jsonb, $11, $12)`;
    // ::text first: postgres.js JSON-encodes parameters typed jsonb, which would store the object as a JSON string.
    await (query ? query(sql, params) : this.database.query(sql, params));
  }

  private readonly deniedRecently = new Map<string, number>();

  /** ACCESS_DENIED, at most once per actor + route every 30 s so a looping client cannot flood the log. */
  async recordDenied(actor: AuditActor | null, reason: string, details: Record<string, unknown> = {}): Promise<void> {
    const context = requestContext.getStore();
    const key = `${actor ? String(actor.user_id) : 'anonymous'}|${context?.method}|${context?.path}|${reason}`;
    const now = Date.now();
    for (const [k, at] of this.deniedRecently) if (now - at > 30_000) this.deniedRecently.delete(k);
    if (this.deniedRecently.has(key) || this.deniedRecently.size > 5000) return;
    this.deniedRecently.set(key, now);
    await this.recordSafely({ action: 'ACCESS_DENIED', result: 'DENIED', actor,
      target: { type: 'ROUTE', id: null, label: `${context?.method ?? ''} ${context?.path ?? ''}`.trim() || null },
      details: { reason, ...details } });
  }

  /** Best-effort write for events outside a database transaction (logins, password calls, denials). */
  async recordSafely(entry: AuditEntry): Promise<void> {
    try { await this.record(entry); }
    catch (error) { this.logger.error(`Audit write failed for ${entry.action}: ${(error as Error)?.message ?? 'unknown error'}`); }
  }

  async list(dto: AuditLogsQueryDto) {
    if (!(await this.isAvailable())) throw new ServiceUnavailableException('Chưa tạo bảng nhật ký. Chạy docs/final/AUDIT_LOG_MIGRATION.sql trên database.');
    const params: (string | number)[] = [];
    const where: string[] = [];
    const add = (sql: (n: number) => string, value: string | number) => { params.push(value); where.push(sql(params.length)); };
    if (dto.action) {
      const actions = dto.action.split(',').map(value => value.trim()).filter(Boolean);
      params.push(...actions);
      where.push(`action IN (${actions.map((_, index) => `$${params.length - actions.length + index + 1}`).join(', ')})`);
    }
    if (dto.result) add(n => `result = $${n}`, dto.result);
    if (dto.actorId) add(n => `actor_user_id = $${n}::bigint`, dto.actorId);
    if (dto.targetId) add(n => `target_type = 'USER' AND target_id = $${n}`, dto.targetId);
    if (dto.q) add(n => `(strpos(lower(coalesce(actor_username,'') || ' ' || coalesce(actor_display_name,'') || ' ' || coalesce(target_label,'') || ' ' || coalesce(target_id,'') || ' ' || coalesce(ip_address,'')), lower($${n})) > 0)`, dto.q);
    if (dto.from) add(n => `created_at >= $${n}::timestamptz`, dto.from);
    if (dto.to) add(n => `created_at < $${n}::timestamptz`, dto.to);
    params.push(dto.limit, ((BigInt(dto.page) - 1n) * BigInt(dto.limit)).toString());
    try {
      const rows = await this.database.query(`WITH filtered AS MATERIALIZED (
          SELECT log_id::text, created_at, action, result, actor_user_id::text, actor_username, actor_display_name, actor_role,
            target_type, target_id, target_label,
            -- Tolerate entries stored as a JSON string by an earlier build (rows cannot be fixed: the table is append-only).
            CASE WHEN jsonb_typeof(details) = 'string' THEN (details #>> '{}')::jsonb ELSE details END AS details, ip_address, user_agent
          FROM public.audit_logs ${where.length ? `WHERE ${where.join(' AND ')}` : ''})
        SELECT p.*, totals.total FROM (SELECT count(*)::text AS total FROM filtered) totals
        LEFT JOIN LATERAL (SELECT * FROM filtered ORDER BY created_at DESC, log_id::bigint DESC
          LIMIT $${params.length - 1} OFFSET $${params.length}) p ON true
        ORDER BY p.created_at DESC, p.log_id::bigint DESC`, params) as Array<Record<string, unknown>>;
      const total = Number(rows[0]?.total ?? 0);
      return { data: rows.filter(row => row.log_id != null).map(({ total: _total, ...row }) => row), count: total,
        pagination: { page: dto.page, limit: dto.limit, total, totalPages: Math.ceil(total / dto.limit) } };
    } catch { throw new ServiceUnavailableException('Không tải được nhật ký hệ thống.'); }
  }

  /** Username for a business user ID, for readable audit targets. */
  async userLabel(id: string): Promise<string | null> {
    if (!/^[1-9][0-9]{0,18}$/.test(id) || !(await this.isAvailable())) return null;
    try {
      const rows = await this.database.query('SELECT username FROM public.users WHERE user_id = $1', [id]) as unknown as Array<{ username: string }>;
      return rows[0]?.username ?? null;
    } catch { return null; }
  }

  /** Account linked to an e-mail, used to attribute failed sign-ins. Never reveals the result to the caller. */
  async accountByEmail(email: string): Promise<AuditActor & { user_id: string } | undefined> {
    try {
      const rows = await this.database.query(`SELECT u.user_id::text, u.username, u.display_name, u.role FROM auth.users a
        JOIN public.users u ON u.auth_user_id = a.id WHERE lower(a.email) = lower($1) LIMIT 1`, [email]) as unknown as Array<AuditActor & { user_id: string }>;
      return rows[0];
    } catch { return undefined; }
  }
}
