import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { DatabaseService } from '../src/database/database.service';
import { JwtVerifierService } from '../src/auth/jwt-verifier.service';
import { SupabaseAdminService } from '../src/users/supabase-admin.service';

describe('DELETE /api/users/:id (isolated doubles)', () => {
  let app: INestApplication<App>;
  let role = 'ADMIN';
  let target: Record<string, unknown> | undefined;
  let hasTransactions = false;
  let activeAdmins = '2';
  const query = jest.fn();
  const remove = jest.fn();
  const actorAuth = '10000000-0000-4000-8000-000000000001';
  const targetAuth = '10000000-0000-4000-8000-000000000002';

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(DatabaseService).useValue({ query, transaction: (fn: (execute: typeof query) => unknown) => fn(query) })
      .overrideProvider(JwtVerifierService).useValue({ verify: async () => actorAuth })
      .overrideProvider(SupabaseAdminService).useValue({ create: jest.fn(), remove }).compile();
    app = module.createNestApplication(); app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
  });
  beforeEach(() => {
    role = 'ADMIN'; hasTransactions = false; activeAdmins = '2';
    target = { user_id: '5', auth_user_id: targetAuth, username: 'viewer.a', display_name: 'Viewer A', email: 'a@example.test', role: 'VIEWER', is_active: true };
    remove.mockReset().mockResolvedValue(undefined);
    query.mockReset().mockImplementation(async (sql: string) => {
      if (sql.includes('FOR UPDATE OF u')) return target ? [target] : [];
      if (sql.includes('WHERE auth_user_id') || sql.includes('FOR UPDATE') && sql.includes('auth_user_id')) return [{ user_id: '1', auth_user_id: actorAuth, role, is_active: true }];
      if (sql.includes("role = 'ADMIN' AND is_active = true")) return [{ count: activeAdmins }];
      if (sql.includes('has_transactions')) return [{ has_transactions: hasTransactions }];
      return [];
    });
  });
  afterAll(async () => { await app.close(); });
  const del = (id = '5') => request(app.getHttpServer()).delete(`/api/users/${id}`).set('Authorization', 'Bearer fixture-token');
  const writes = () => query.mock.calls.map(([sql]) => String(sql)).filter(sql => /^\s*(UPDATE|DELETE)\b/i.test(sql));

  it('ADMIN deletes a user without transactions, then removes the Auth identity', async () => {
    const response = await del().expect(200);
    expect(response.body).toEqual({ data: expect.objectContaining({ user_id: '5', username: 'viewer.a' }), meta: { auth_removed: true } });
    expect(response.body.data.auth_user_id).toBeUndefined();
    expect(writes()).toEqual([
      expect.stringContaining('SET assigned_by = NULL WHERE assigned_by = $1'),
      expect.stringContaining('DELETE FROM public.user_scan_point_access WHERE user_id = $1'),
      expect.stringContaining('DELETE FROM public.users WHERE user_id = $1'),
    ]);
    expect(query.mock.calls.filter(([sql]) => /^\s*DELETE/i.test(String(sql))).every(([, params]) => JSON.stringify(params) === '["5"]')).toBe(true);
    expect(remove).toHaveBeenCalledWith(targetAuth);
  });

  it('reports auth_removed=false when only the Auth cleanup fails', async () => {
    remove.mockRejectedValue(new Error('down'));
    expect((await del().expect(200)).body.meta).toEqual({ auth_removed: false });
  });

  it.each(['STAFF', 'VIEWER', 'KEEPER'])('%s cannot delete users', async (value) => {
    role = value;
    await del().expect(403);
    expect(writes()).toHaveLength(0);
    expect(remove).not.toHaveBeenCalled();
  });

  it('refuses to delete the signed-in account', async () => {
    expect((await del('1').expect(400)).body.message).toBe('Không thể tự xóa tài khoản đang đăng nhập.');
    expect(writes()).toHaveLength(0);
  });

  it('refuses users with stock transactions so history keeps its actor', async () => {
    hasTransactions = true;
    expect((await del().expect(409)).body.message).toContain('đã có giao dịch nhập/xuất');
    expect(writes()).toHaveLength(0);
    expect(remove).not.toHaveBeenCalled();
  });

  it('keeps the last active ADMIN', async () => {
    target = { ...target, role: 'ADMIN' }; activeAdmins = '1';
    expect((await del().expect(409)).body.message).toBe('Phải giữ ít nhất một ADMIN hoạt động.');
    expect(writes()).toHaveLength(0);
  });

  it('returns 404 for an unknown user and 400 for an invalid id', async () => {
    target = undefined;
    await del('77').expect(404);
    await del('abc').expect(400);
    await del('0').expect(400);
    expect(remove).not.toHaveBeenCalled();
  });
});
