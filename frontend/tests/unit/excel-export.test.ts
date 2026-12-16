import { afterEach, describe, expect, it, vi } from 'vitest';
import ExcelJS from 'exceljs';
import { excelDate, excelInteger, exportInventoryExcel, exportTransactionsExcel } from '../../src/lib/excel-export';
import type { DatabaseTransaction, Inventory } from '../../src/lib/api-types';

// Capture the generated workbook instead of triggering a browser download.
async function captureDownload(run: () => Promise<void>) {
  let blob: Blob | undefined; let fileName = '';
  vi.stubGlobal('URL', { createObjectURL: (value: Blob) => { blob = value; return 'blob:x'; }, revokeObjectURL: () => undefined });
  vi.stubGlobal('document', {
    createElement: () => ({ click: () => undefined, remove: () => undefined, set download(v: string) { fileName = v; }, set href(_: string) { /* ignored */ } }),
    body: { append: () => undefined },
  });
  await run();
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await blob!.arrayBuffer());
  return { workbook, fileName };
}
afterEach(() => vi.unstubAllGlobals());

const tx = (overrides: Partial<DatabaseTransaction>): DatabaseTransaction => ({
  transaction_id: '00000000-0000-4000-8000-000000000001', product_id: 'SP001', product_unit_id: '1', scan_point_id: 'SCAN-01',
  movement_type: 'IN', quantity_packages: 2, conversion_factor_snapshot: 12, quantity_base: '24', inventory_before: '10', inventory_after: '34',
  created_at: '2026-12-16T02:00:00Z', product_name: 'Bút bi', unit_name: 'Hộp', point_name: 'Quầy quét số 1', scan_code_snapshot: 'SW-1',
  user_id: '1', display_name: 'Admin', ...overrides,
});

describe('excel export', () => {
  it('keeps exact integers and converts time to UTC+7 wall clock', () => {
    expect(excelInteger('123')).toBe(123);
    expect(excelInteger('9223372036854775807')).toBe('9223372036854775807');
    expect((excelDate('2026-12-16T17:30:00Z') as Date).toISOString()).toBe('2026-12-17T00:30:00.000Z');
  });

  it('builds a stock-count sheet with a counted column and difference formula', async () => {
    const rows: Inventory[] = [{ product_id: 'SP001', product_name: 'Bút bi', base_unit: 'Cây', is_active: true, quantity_base: '120', updated_at: '2026-12-16T02:00:00Z' }];
    const { workbook, fileName } = await captureDownload(() => exportInventoryExcel(rows, { scope: 'Toàn bộ tồn kho', fileSuffix: 'toan-bo' }));
    expect(fileName).toMatch(/^kiem-ke-ton-kho-toan-bo-\d{8}-\d{4}\.xlsx$/u);
    const sheet = workbook.worksheets[0]!;
    expect(sheet.getCell('A1').value).toBe('PHIẾU KIỂM KÊ TỒN KHO');
    const header = 5; // title + 2 info lines + blank row
    expect(sheet.getCell(header, 6).value).toBe('Thực tế kiểm đếm');
    expect(sheet.getCell(header + 1, 2).value).toBe('SP001');
    expect(sheet.getCell(header + 1, 5).value).toBe(120);
    expect(sheet.getCell(header + 1, 6).value).toBeNull();
    expect((sheet.getCell(header + 1, 7).value as { formula: string }).formula).toBe('IF(F6="","",F6-E6)');
  });

  it('opens on one row per transaction and adds a per-product summary sheet', async () => {
    const rows = [
      tx({ transaction_id: '00000000-0000-4000-8000-000000000002', movement_type: 'OUT', quantity_base: '4', inventory_before: '34', inventory_after: '30', created_at: '2026-12-16T03:00:00Z' }),
      tx({}),
    ];
    const { workbook } = await captureDownload(() => exportTransactionsExcel(rows, { period: 'Ngày 16/12/2026', filters: [], fileSuffix: '20261216' }));
    const [detail, summary] = workbook.worksheets;
    expect(detail!.name).toBe('Chi tiet giao dich');
    const header = 6; // title + 3 info lines + blank row
    expect(summary!.getRow(header + 1).values).toEqual(expect.arrayContaining(['SP001', 'Bút bi', 2, 24, 4, 10, 30]));
    expect(detail!.getCell(header + 1, 3).value).toBe('Nhập kho');
    expect(detail!.getCell(header + 2, 3).value).toBe('Xuất kho');
    expect(detail!.getCell(header + 2, 9).value).toBe(-4);
    expect(detail!.getCell(header + 1, 13).value).toBe('Quầy quét số 1');
  });
});
