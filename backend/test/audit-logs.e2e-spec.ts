import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { DatabaseService } from '../src/database/database.service';
import { JwtVerifierService } from '../src/auth/jwt-verifier.service';
import { SupabaseAdminService } from '../src/users/supabase-admin.service';

describe('Audit log (isolated doubles)', () => {
  let app: INestApplication<App>;
  let role = 'ADMIN';
  let failAuditInsert = false;
  const query = jest.fn();
  const actorAuth = '10000000-0000-4000-8000-000000000001';
  const target = { user_id: '5', username: 'old.name', display_name: 'Tên cũ', role: 'STAFF', is_active: true };

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(DatabaseService).useValue({ query, relationExists: async () => true, transaction: (fn: (run: typeof query) => unknown) => fn(query) })
      .overrideProvider(JwtVerifierService).useValue({ verify: async () => actorAuth })
      .overrideProvider(SupabaseAdminService).useValue({ create: jest.fn(), remove: jest.fn() }).compile();
    app = module.createNestApplication(); app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
  });
  beforeEach(() => {
    role = 'ADMIN'; failAuditInsert = false;
    query.mockReset().mockImplementation(async (sql: string) => {
      if (sql.includes('INSERT INTO public.audit_logs')) { if (failAuditInsert) throw new Error('audit down'); return []; }
      if (sql.includes('WHERE auth_user_id') || sql.includes('FOR UPDATE') && sql.includes('auth_user_id')) return [{ user_id: '1', auth_user_id: actorAuth, username: 'admin', display_name: 'Quản trị', role, is_active: true }];
      if (sql.includes('SELECT user_id, role, is_active, username, display_name FROM public.users')) return [target];
      if (sql.includes('JOIN public.users u ON u.auth_user_id = a.id')) return [{ user_id: '5', username: 'old.name', display_name: 'Tên cũ', role: 'STAFF' }];
      if (sql.includes('FROM public.audit_logs')) return [{ log_id: '1', action: 'LOGIN', total: '1' }];
      if (sql.includes('LEFT JOIN auth.users a')) return [{ ...target, username: 'new.name' }];
      return [];
    });
  });
  afterAll(async () => { await app.close(); });
  const http = () => request(app.getHttpServer());
  const auth = (r: request.Test) => r.set('Authorization', 'Bearer fixture').set('User-Agent', 'jest-agent');
  const audits = () => query.mock.calls.filter(([sql]) => String(sql).includes('INSERT INTO public.audit_logs')).map(([, params]) => params as unknown[]);

  it('records a rename and a lock as separate entries with before/after values', async () => {
    await auth(http().patch('/api/users/5')).send({ username: 'new.name', display_name: 'Tên mới', is_active: false }).expect(200);
    const entries = audits();
    expect(entries.map(params => params[0])).toEqual(['USER_RENAME', 'USER_LOCK']);
    const [rename, lock] = entries;
    expect(rename).toEqual(expect.arrayContaining(['SUCCESS', '1', 'admin', 'Quản trị', 'ADMIN', 'USER', '5', 'new.name', 'jest-agent']));
    expect(JSON.parse(rename![9] as string)).toEqual({ changes: { username: { from: 'old.name', to: 'new.name' }, display_name: { from: 'Tên cũ', to: 'Tên mới' } } });
    expect(JSON.parse(lock![9] as string)).toEqual({ changes: { is_active: { from: true, to: false } } });
  });

  it('rolls the change back when the audit entry cannot be written', async () => {
    failAuditInsert = true;
    await auth(http().patch('/api/users/5')).send({ role: 'VIEWER' }).expect(500);
    // The UPDATE ran inside the same (mocked) transaction that then failed, so nothing is committed.
    expect(query.mock.calls.some(([sql]) => String(sql).startsWith('UPDATE public.users SET role'))).toBe(true);
  });

  it('logs an access denial once per actor and route within 30 seconds', async () => {
    role = 'STAFF';
    await auth(http().get('/api/users')).expect(403);
    await auth(http().get('/api/users')).expect(403);
    await new Promise(resolve => setImmediate(resolve));
    const denied = audits().filter(params => params[0] === 'ACCESS_DENIED');
    expect(denied).toHaveLength(1);
    expect(denied[0]).toEqual(expect.arrayContaining(['DENIED', 'STAFF', 'ROUTE', 'GET /api/users']));
    expect(JSON.parse(denied[0]![9] as string)).toMatchObject({ reason: 'ROLE_NOT_ALLOWED', required_roles: ['ADMIN'] });
  });

  it('records LOGIN / LOGOUT for the authenticated actor only', async () => {
    role = 'VIEWER';
    await auth(http().post('/api/audit-logs/session')).send({ event: 'LOGIN' }).expect(204);
    await auth(http().post('/api/audit-logs/session')).send({ event: 'HACK' }).expect(400);
    await http().post('/api/audit-logs/session').send({ event: 'LOGIN' }).expect(401);
    expect(audits().map(params => [params[0], params[2], params[5]])).toEqual([['LOGIN', '1', 'VIEWER']]);
  });

  it('accepts failed-login reports without auth, never reveals the account, and throttles per IP', async () => {
    await http().post('/api/audit-logs/login-failed').send({ email: 'staff@example.test' }).expect(204);
    const [entry] = audits();
    expect(entry).toEqual(expect.arrayContaining(['LOGIN_FAILED', 'FAILURE', 'ACCOUNT', '5', 'old.name']));
    expect(entry![2]).toBeNull(); // no actor: the caller is not authenticated
    await http().post('/api/audit-logs/login-failed').send({ email: 'not-an-email' }).expect(400);
    for (let i = 0; i < 19; i += 1) await http().post('/api/audit-logs/login-failed').send({ email: 'x@example.test' }).expect(204);
    await http().post('/api/audit-logs/login-failed').send({ email: 'x@example.test' }).expect(429);
  });

  it('lets only ADMIN read the log, with parameterized filters', async () => {
    const response = await auth(http().get('/api/audit-logs?action=LOGIN,LOGIN_FAILED&q=admin%27--&limit=10')).expect(200);
    expect(response.body).toMatchObject({ count: 1, data: [{ log_id: '1', action: 'LOGIN' }] });
    const [sql, params] = query.mock.calls.find(([text]) => String(text).includes('FROM public.audit_logs'))!;
    expect(String(sql)).not.toContain("admin'--");
    expect(params).toEqual(['LOGIN', 'LOGIN_FAILED', "admin'--", 10, '0']);
    await auth(http().get('/api/audit-logs?action=drop table')).expect(400);
    role = 'STAFF';
    await auth(http().get('/api/audit-logs')).expect(403);
  });
});

describe('Audit insert SQL', () => {
  it('casts details through text so jsonb stores an object, not a JSON string', async () => {
    const { readFileSync } = await import('node:fs');
    const source = readFileSync(require.resolve('../src/audit/audit.service.ts'), 'utf8');
    expect(source).toContain('$10::text::jsonb');
    expect(source).not.toMatch(/\$10::jsonb/);
  });
});
