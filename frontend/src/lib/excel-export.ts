import type { Workbook, Worksheet } from 'exceljs';
import type { DatabaseTransaction, Inventory } from './api-types';

const zone = 'Asia/Bangkok'; // UTC+7, same as the rest of the UI.
const headerFill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFB91C1C' } } as const;
const countFill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF7E6' } } as const;
const thin = { style: 'thin', color: { argb: 'FFBFBFBF' } } as const;
const border = { top: thin, left: thin, bottom: thin, right: thin };

/** Exact integers stay numbers when Excel can hold them; larger values are kept as text. */
export function excelInteger(value: string): number | string {
  return /^-?[0-9]+$/u.test(value) && Math.abs(Number(value)) <= Number.MAX_SAFE_INTEGER ? Number(value) : value;
}

/** Wall-clock UTC+7 time as an Excel date (Excel dates carry no timezone). */
export function excelDate(value: string): Date | string {
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) return value;
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(date).map(part => [part.type, Number(part.value)])) as Record<string, number | undefined>;
  const at = (key: string) => parts[key] ?? 0;
  return new Date(Date.UTC(at('year'), at('month') - 1, at('day'), at('hour'), at('minute'), at('second')));
}

export function vnDateTime(date = new Date()): string {
  return new Intl.DateTimeFormat('vi-VN', { timeZone: zone, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(date);
}

/** yyyymmdd-hhmm in UTC+7, for file names. */
export function fileStamp(date = new Date()): string {
  const d = excelDate(date.toISOString()) as Date;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}-${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}`;
}

async function newWorkbook(): Promise<Workbook> {
  const ExcelJS = await import('exceljs');
  const workbook = new (ExcelJS.default?.Workbook ?? ExcelJS.Workbook)();
  workbook.creator = 'Smart Warehouse';
  workbook.created = new Date();
  return workbook;
}

function titleBlock(sheet: Worksheet, width: number, title: string, lines: string[]): number {
  sheet.mergeCells(1, 1, 1, width);
  Object.assign(sheet.getCell(1, 1), { value: title });
  sheet.getCell(1, 1).font = { bold: true, size: 15 };
  sheet.getCell(1, 1).alignment = { horizontal: 'center' };
  lines.forEach((line, index) => {
    sheet.mergeCells(index + 2, 1, index + 2, width);
    sheet.getCell(index + 2, 1).value = line;
    sheet.getCell(index + 2, 1).font = { italic: true, color: { argb: 'FF595959' } };
  });
  return lines.length + 3; // header row, after one blank row
}

function headerRow(sheet: Worksheet, rowNumber: number, headers: Array<{ title: string; width: number }>) {
  const row = sheet.getRow(rowNumber);
  headers.forEach((header, index) => {
    const cell = row.getCell(index + 1);
    cell.value = header.title;
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = headerFill;
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = border;
    sheet.getColumn(index + 1).width = header.width;
  });
  row.height = 32;
  sheet.views = [{ state: 'frozen', ySplit: rowNumber }];
  sheet.autoFilter = { from: { row: rowNumber, column: 1 }, to: { row: rowNumber, column: headers.length } };
}

function borderRows(sheet: Worksheet, from: number, to: number, width: number) {
  for (let r = from; r <= to; r += 1) for (let c = 1; c <= width; c += 1) sheet.getCell(r, c).border = border;
}

async function download(workbook: Workbook, fileName: string) {
  const buffer = await workbook.xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const link = Object.assign(document.createElement('a'), { href: url, download: fileName });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface InventoryExportOptions { exportedBy?: string; scope: string; fileSuffix: string }

/** Physical stock-count sheet: system quantity, blank counted column, live difference formula. */
export async function exportInventoryExcel(rows: Inventory[], options: InventoryExportOptions) {
  const workbook = await newWorkbook();
  const sheet = workbook.addWorksheet('Kiem ke ton kho', { pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 } });
  const headers = [
    { title: 'STT', width: 6 }, { title: 'Mã sản phẩm', width: 14 }, { title: 'Tên sản phẩm', width: 36 }, { title: 'Đơn vị cơ sở', width: 13 },
    { title: 'Tồn hệ thống', width: 14 }, { title: 'Thực tế kiểm đếm', width: 16 }, { title: 'Chênh lệch\n(thực tế − hệ thống)', width: 18 },
    { title: 'Trạng thái SP', width: 15 }, { title: 'Cập nhật tồn (UTC+7)', width: 19 }, { title: 'Ghi chú', width: 28 },
  ];
  const first = titleBlock(sheet, headers.length, 'PHIẾU KIỂM KÊ TỒN KHO', [
    `Thời điểm xuất (UTC+7): ${vnDateTime()}${options.exportedBy ? ` · Người xuất: ${options.exportedBy}` : ''}`,
    `Phạm vi: ${options.scope} · ${rows.length.toLocaleString('vi-VN')} sản phẩm · Số lượng tính theo đơn vị cơ sở`,
  ]);
  headerRow(sheet, first, headers);
  rows.forEach((item, index) => {
    const r = first + 1 + index;
    sheet.getRow(r).values = [index + 1, item.product_id, item.product_name, item.base_unit, excelInteger(item.quantity_base), null,
      { formula: `IF(F${r}="","",F${r}-E${r})` }, item.is_active ? 'Hoạt động' : 'Ngừng hoạt động', excelDate(item.updated_at), null];
    sheet.getCell(r, 6).fill = countFill;
  });
  const last = first + rows.length;
  borderRows(sheet, first + 1, last, headers.length);
  for (const column of [5, 6, 7]) sheet.getColumn(column).numFmt = '#,##0;[Red]-#,##0';
  sheet.getColumn(9).numFmt = 'dd/mm/yyyy hh:mm';
  if (rows.length) sheet.addConditionalFormatting({ ref: `G${first + 1}:G${last}`, rules: [
    { type: 'expression', priority: 1, formulae: [`AND(G${first + 1}<>"",G${first + 1}<>0)`], style: { font: { bold: true, color: { argb: 'FFC00000' } } } },
  ] });
  const sign = last + 3;
  sheet.getCell(sign, 2).value = 'Người kiểm kê';
  sheet.getCell(sign, 5).value = 'Thủ kho';
  sheet.getCell(sign, 8).value = 'Người duyệt';
  for (const c of [2, 5, 8]) { sheet.getCell(sign, c).font = { bold: true }; sheet.getCell(sign + 1, c).value = '(Ký, ghi rõ họ tên)'; sheet.getCell(sign + 1, c).font = { italic: true, size: 9 }; }
  await download(workbook, `kiem-ke-ton-kho-${options.fileSuffix}-${fileStamp()}.xlsx`);
}

export interface TransactionsExportOptions { exportedBy?: string; period: string; filters: string[]; fileSuffix: string }

export async function exportTransactionsExcel(rows: DatabaseTransaction[], options: TransactionsExportOptions) {
  const workbook = await newWorkbook();
  const info = [
    `Khoảng thời gian (UTC+7): ${options.period}`,
    `Bộ lọc: ${options.filters.length ? options.filters.join(' · ') : 'Không'} · ${rows.length.toLocaleString('vi-VN')} giao dịch`,
    `Thời điểm xuất (UTC+7): ${vnDateTime()}${options.exportedBy ? ` · Người xuất: ${options.exportedBy}` : ''}`,
  ];

  // Sheet 1 (opens first): one row per transaction, oldest first.
  const chronological = [...rows].sort((a, b) => a.created_at.localeCompare(b.created_at) || a.transaction_id.localeCompare(b.transaction_id));

  const detail = workbook.addWorksheet('Chi tiet giao dich');
  const headers = [
    { title: 'STT', width: 6 }, { title: 'Thời gian (UTC+7)', width: 18 }, { title: 'Loại', width: 10 }, { title: 'Mã sản phẩm', width: 14 },
    { title: 'Tên sản phẩm', width: 32 }, { title: 'Đơn vị đóng gói', width: 15 }, { title: 'Số gói', width: 9 }, { title: 'Hệ số quy đổi', width: 11 },
    { title: 'SL cơ sở\n(+nhập / −xuất)', width: 14 }, { title: 'Tồn trước GD', width: 13 }, { title: 'Tồn sau GD', width: 13 },
    { title: 'Mã điểm quét', width: 12 }, { title: 'Tên điểm quét', width: 18 }, { title: 'Người thực hiện', width: 20 },
    { title: 'Mã quét', width: 20 }, { title: 'Mã giao dịch (UUID)', width: 38 },
  ];
  const first = titleBlock(detail, headers.length, 'LỊCH SỬ GIAO DỊCH NHẬP/XUẤT KHO', info);
  headerRow(detail, first, headers);
  chronological.forEach((row, index) => {
    const r = first + 1 + index;
    const qty = excelInteger(row.quantity_base);
    detail.getRow(r).values = [index + 1, excelDate(row.created_at), row.movement_type === 'IN' ? 'Nhập kho' : 'Xuất kho', row.product_id,
      row.product_name ?? '', row.unit_name ?? '', row.quantity_packages, row.conversion_factor_snapshot,
      typeof qty === 'number' && row.movement_type === 'OUT' ? -qty : qty, excelInteger(row.inventory_before), excelInteger(row.inventory_after),
      row.scan_point_id, row.point_name ?? '', row.display_name ?? row.user_id, row.scan_code_snapshot, row.transaction_id];
    detail.getCell(r, 3).font = { color: { argb: row.movement_type === 'IN' ? 'FF15803D' : 'FFB45309' }, bold: true };
  });
  borderRows(detail, first + 1, first + rows.length, headers.length);
  detail.getColumn(2).numFmt = 'dd/mm/yyyy hh:mm:ss';
  for (const column of [7, 8, 9, 10, 11]) detail.getColumn(column).numFmt = '#,##0;[Red]-#,##0';


  // Sheet 2: per-product totals, used to reconcile with a physical count.
  const summary = workbook.addWorksheet('Tong hop theo san pham');
  const sumHeaders = [
    { title: 'STT', width: 6 }, { title: 'Mã sản phẩm', width: 14 }, { title: 'Tên sản phẩm', width: 36 }, { title: 'Số giao dịch', width: 12 },
    { title: 'Tổng nhập\n(đơn vị cơ sở)', width: 15 }, { title: 'Tổng xuất\n(đơn vị cơ sở)', width: 15 }, { title: 'Chênh lệch\n(nhập − xuất)', width: 15 },
    { title: 'Tồn đầu kỳ\n(trước GD đầu tiên)', width: 18 }, { title: 'Tồn cuối kỳ\n(sau GD cuối cùng)', width: 18 },
  ];
  const sumFirst = titleBlock(summary, sumHeaders.length, 'TỔNG HỢP NHẬP/XUẤT THEO SẢN PHẨM', info);
  headerRow(summary, sumFirst, sumHeaders);
  const byProduct = new Map<string, { name: string; count: number; inQty: bigint; outQty: bigint; first: DatabaseTransaction; last: DatabaseTransaction }>();
  for (const row of chronological) {
    const qty = /^[0-9]+$/u.test(row.quantity_base) ? BigInt(row.quantity_base) : 0n;
    const entry = byProduct.get(row.product_id) ?? { name: row.product_name ?? '', count: 0, inQty: 0n, outQty: 0n, first: row, last: row };
    entry.count += 1;
    if (row.movement_type === 'IN') entry.inQty += qty; else entry.outQty += qty;
    entry.last = row;
    byProduct.set(row.product_id, entry);
  }
  [...byProduct.entries()].sort(([a], [b]) => a.localeCompare(b)).forEach(([productId, entry], index) => {
    const r = sumFirst + 1 + index;
    summary.getRow(r).values = [index + 1, productId, entry.name || 'Thiếu thông tin liên kết', entry.count,
      excelInteger(entry.inQty.toString()), excelInteger(entry.outQty.toString()), { formula: `E${r}-F${r}` },
      excelInteger(entry.first.inventory_before), excelInteger(entry.last.inventory_after)];
  });
  borderRows(summary, sumFirst + 1, sumFirst + byProduct.size, sumHeaders.length);
  for (const column of [4, 5, 6, 7, 8, 9]) summary.getColumn(column).numFmt = '#,##0;[Red]-#,##0';

  await download(workbook, `lich-su-giao-dich-${options.fileSuffix}-${fileStamp()}.xlsx`);
}
