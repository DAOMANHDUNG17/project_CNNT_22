import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { ConflictException, ForbiddenException, HttpException, InternalServerErrorException, ServiceUnavailableException } from '@nestjs/common';
import type { BusinessUser } from '../auth/auth.types';
import type { CreateScanPointDto } from './create-scan-point.dto';
import { AuditService } from '../audit/audit.service';

export interface ScanPoint {
  scan_point_id: string;
  point_name: string;
  is_active: boolean;
  created_at: Date;
}

@Injectable()
export class ScanPointsService {
  constructor(private readonly databaseService: DatabaseService, private readonly audit: AuditService) {}

  async findMine(user: BusinessUser): Promise<{ data: ScanPoint[]; count: number }> {
    try {
      const rows = await this.databaseService.query(`WITH account AS (
        SELECT user_id, role FROM public.users u WHERE u.user_id = $1 AND u.auth_user_id = $2
          AND u.is_active = true AND u.role IN ('ADMIN', 'STAFF')
        ), grants AS MATERIALIZED (
          SELECT s.scan_point_id, s.point_name, s.is_active, s.created_at FROM public.user_scan_point_access a
          JOIN public.scan_points s ON s.scan_point_id = a.scan_point_id WHERE a.user_id = $1 AND a.is_active = true
        ) SELECT s.*, account.role AS current_role, (SELECT count(*)::text FROM grants) AS active_grant_count
          FROM account LEFT JOIN grants s ON s.is_active = true ORDER BY s.scan_point_id`, [String(user.user_id), user.auth_user_id]);
      if (rows[0]?.current_role === 'STAFF' && BigInt(rows[0].active_grant_count as string) > 1n) throw new ForbiddenException('Tài khoản có nhiều điểm quét active. Liên hệ ADMIN để xử lý phân công.');
      const data = rows.filter(row => row.scan_point_id != null).map(row => ({ scan_point_id: row.scan_point_id as string, point_name: row.point_name as string,
        is_active: row.is_active as boolean, created_at: row.created_at as Date }));
      return { data, count: data.length };
    } catch (error) {
      if (error instanceof HttpException) throw error;
      throw new ServiceUnavailableException('Không tải được điểm quét đã cấp quyền.');
    }
  }

  async create(dto: CreateScanPointDto, actor: BusinessUser): Promise<{ data: ScanPoint }> {
    try {
      return await this.databaseService.transaction(async query => {
      // IDs and names are compared case-insensitively so "scan-03" cannot shadow "SCAN-03".
      const rows = await query(`WITH clash AS (
          SELECT bool_or(lower(scan_point_id) = lower($1)) AS id_exists, bool_or(lower(point_name) = lower($2)) AS name_exists
          FROM public.scan_points
        ), inserted AS (
          INSERT INTO public.scan_points (scan_point_id, point_name, is_active)
          SELECT $1::varchar, $2::varchar, $3::boolean FROM clash WHERE NOT coalesce(clash.id_exists, false) AND NOT coalesce(clash.name_exists, false)
          RETURNING scan_point_id, point_name, is_active, created_at
        ) SELECT inserted.*, clash.id_exists, clash.name_exists FROM clash LEFT JOIN inserted ON true`,
        [dto.scan_point_id, dto.point_name, dto.is_active ?? true]);
      const row = rows[0];
      if (row?.id_exists) throw new ConflictException('Scan point ID already exists');
      if (row?.name_exists) throw new ConflictException('Scan point name already exists');
      if (!row?.scan_point_id) throw new Error('Scan point insert returned no row');
      await this.audit.record({ action: 'SCAN_POINT_CREATE', actor, target: { type: 'SCAN_POINT', id: row.scan_point_id as string, label: row.point_name as string },
        details: { is_active: row.is_active } }, query);
      return { data: { scan_point_id: row.scan_point_id as string, point_name: row.point_name as string,
        is_active: row.is_active as boolean, created_at: row.created_at as Date } };
      });
    } catch (error) {
      if (error instanceof HttpException) throw error;
      if ((error as { code?: string }).code === '23505') throw new ConflictException('Scan point ID already exists');
      throw new InternalServerErrorException('Unable to create scan point');
    }
  }

  async findAll(): Promise<{ data: ScanPoint[]; count: number }> {
    const rows = await this.databaseService.query(
      'SELECT scan_point_id, point_name, is_active, created_at FROM public.scan_points ORDER BY scan_point_id',
    );
    const data = rows.map((row) => ({
      scan_point_id: row.scan_point_id as string,
      point_name: row.point_name as string,
      is_active: row.is_active as boolean,
      created_at: row.created_at as Date,
    }));
    return { data, count: data.length };
  }
}
