import type { DatabaseTransaction, Page, RequestOptions } from './api-types';
import { authorizedGet } from './backend-api';

export interface TransactionsQuery {
  page?: number;
  limit?: number;
  transactionId?: string;
  productId?: string;
  movementType?: 'IN' | 'OUT';
  scanPointId?: string;
  from?: string;
  to?: string;
}

export function listDatabaseTransactions(query: TransactionsQuery = {}, options: RequestOptions = {}): Promise<Page<DatabaseTransaction>> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') params.set(key, String(value));
  }
  return authorizedGet<Page<DatabaseTransaction>>(`/transactions${params.size ? `?${params}` : ''}`, options);
}

// Calendar dates are selected in Vietnam time regardless of the browser's system timezone.
export function historyDateRange(startDay: string, endDayExclusive: string): Pick<TransactionsQuery, 'from' | 'to'> {
  return {
    from: new Date(`${startDay}T00:00:00+07:00`).toISOString(),
    to: new Date(`${endDayExclusive}T00:00:00+07:00`).toISOString(),
  };
}

export const EXPORT_ROW_LIMIT = 50_000;

/**
 * Loads every transaction matching the filters (100 per request, the backend maximum).
 * An open-ended range is pinned to "now" so rows recorded during the export cannot shift pages.
 */
export async function listAllDatabaseTransactions(query: Omit<TransactionsQuery, 'page' | 'limit'>, options: RequestOptions = {},
  onProgress?: (loaded: number, total: number) => void): Promise<DatabaseTransaction[]> {
  const pinned = { ...query, to: query.to ?? new Date().toISOString() };
  const rows = new Map<string, DatabaseTransaction>();
  for (let page = 1; ; page += 1) {
    const result = await listDatabaseTransactions({ ...pinned, page, limit: 100 }, options);
    if (result.count > EXPORT_ROW_LIMIT) throw new Error(`EXPORT_TOO_LARGE:${result.count}`);
    for (const row of result.data) rows.set(row.transaction_id, row);
    onProgress?.(rows.size, result.count);
    if (page >= result.pagination.totalPages || result.data.length === 0) break;
  }
  return [...rows.values()];
}
