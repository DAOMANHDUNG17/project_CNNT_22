import type { Data, DatabaseScanPoint, RequestOptions } from './api-types';
import { authorizedGet, authorizedPost } from './backend-api';

export interface ScanPointsResponse {
  data: DatabaseScanPoint[];
  count: number;
}

export function listDatabaseScanPoints(options: RequestOptions = {}): Promise<ScanPointsResponse> {
  return authorizedGet<ScanPointsResponse>('/scan-points', options);
}

export function listMyScanPoints(options: RequestOptions = {}): Promise<ScanPointsResponse> {
  return authorizedGet<ScanPointsResponse>('/scan-points/my', options);
}

export type CreateScanPointRequest = Pick<DatabaseScanPoint, 'scan_point_id' | 'point_name' | 'is_active'>;

export function createDatabaseScanPoint(body: CreateScanPointRequest): Promise<Data<DatabaseScanPoint>> {
  return authorizedPost<Data<DatabaseScanPoint>>('/scan-points', body);
}

/** Next free SCAN-NN code, so the admin usually only has to type a name. */
export function suggestScanPointId(points: DatabaseScanPoint[]): string {
  const taken = new Set(points.map(point => point.scan_point_id.toUpperCase()));
  const highest = Math.max(0, ...points.map(point => /^SCAN-(\d+)$/iu.exec(point.scan_point_id)?.[1]).filter(Boolean).map(Number));
  for (let n = highest + 1; ; n += 1) {
    const id = `SCAN-${String(n).padStart(2, '0')}`;
    if (!taken.has(id)) return id;
  }
}
