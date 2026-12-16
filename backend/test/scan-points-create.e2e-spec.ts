import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { DatabaseService } from '../src/database/database.service';
import { JwtVerifierService } from '../src/auth/jwt-verifier.service';

describe('POST /api/scan-points', () => {
  let app: INestApplication<App>;
  let role = 'ADMIN';
  let insertResult: Record<string, unknown> = {};
  const query = jest.fn();
  const actor = { user_id: '1', auth_user_id: '10000000-0000-4000-8000-000000000001', username: 'admin', display_name: 'Admin' };
  const created = { scan_point_id: 'SCAN-03', point_name: 'Quầy quét số 3', is_active: true, created_at: new Date('2026-12-16T00:00:00Z') };

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(DatabaseService).useValue({ query, transaction: (fn: (run: typeof query) => unknown) => fn(query) })
      .overrideProvider(JwtVerifierService).useValue({ verify: async () => actor.auth_user_id }).compile();
    app = module.createNestApplication(); app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })); await app.init();
  });
  beforeEach(() => {
    role = 'ADMIN';
    insertResult = { ...created, id_exists: false, name_exists: false };
    query.mockReset().mockImplementation(async (sql: string) => {
      if (sql.includes('WHERE auth_user_id') || sql.includes('FOR UPDATE') && sql.includes('auth_user_id')) return [{ ...actor, role, is_active: true }];
      if (sql.includes('INSERT INTO public.scan_points')) return [insertResult];
      return [];
    });
  });
  afterAll(async () => { await app.close(); });
  const post = (body: object) => request(app.getHttpServer()).post('/api/scan-points').set('Authorization', 'Bearer fixture').send(body);
  const inserts = () => query.mock.calls.filter(([sql]) => String(sql).includes('INSERT INTO public.scan_points'));

  it('ADMIN creates a scan point with trimmed, parameterized values', async () => {
    const response = await post({ scan_point_id: ' SCAN-03 ', point_name: ' Quầy quét số 3 ' }).expect(201);
    expect(response.body.data).toMatchObject({ scan_point_id: 'SCAN-03', point_name: 'Quầy quét số 3', is_active: true });
    expect(inserts()[0]?.[1]).toEqual(['SCAN-03', 'Quầy quét số 3', true]);
  });

  it.each(['STAFF', 'VIEWER', 'KEEPER'])('%s cannot create scan points', async (value) => {
    role = value;
    await post({ scan_point_id: 'SCAN-03', point_name: 'Quầy quét số 3' }).expect(403);
    expect(inserts()).toHaveLength(0);
  });

  it.each([
    {}, { scan_point_id: 'SCAN-03' }, { point_name: 'Quầy' }, { scan_point_id: 'BAD ID', point_name: 'Quầy' },
    { scan_point_id: '-SCAN', point_name: 'Quầy' }, { scan_point_id: 'X'.repeat(21), point_name: 'Quầy' },
    { scan_point_id: 'SCAN-03', point_name: 'Q'.repeat(101) }, { scan_point_id: 'SCAN-03', point_name: '   ' },
    { scan_point_id: 'SCAN-03', point_name: 'Quầy', is_active: 'yes' }, { scan_point_id: 'SCAN-03', point_name: 'Quầy', extra: 1 },
  ])('rejects invalid body %j', async (body) => {
    await post(body).expect(400);
    expect(inserts()).toHaveLength(0);
  });

  it('returns 409 with a distinct message for a duplicate ID or name', async () => {
    insertResult = { scan_point_id: null, id_exists: true, name_exists: false };
    expect((await post({ scan_point_id: 'scan-01', point_name: 'Khác' }).expect(409)).body.message).toBe('Scan point ID already exists');
    insertResult = { scan_point_id: null, id_exists: false, name_exists: true };
    expect((await post({ scan_point_id: 'SCAN-09', point_name: 'quầy quét số 1' }).expect(409)).body.message).toBe('Scan point name already exists');
  });
});
