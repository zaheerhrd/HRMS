import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from './excelAdapter.ts';

describe('excelAdapter (ExcelJS replacement for xlsx)', () => {
  it('encodes and decodes cell addresses, columns, and ranges', () => {
    assert.equal(XLSX.utils.encode_col(0), 'A');
    assert.equal(XLSX.utils.encode_col(25), 'Z');
    assert.equal(XLSX.utils.encode_col(26), 'AA');
    assert.equal(XLSX.utils.encode_cell({ r: 0, c: 0 }), 'A1');
    assert.equal(XLSX.utils.encode_cell({ r: 9, c: 2 }), 'C10');
    assert.deepEqual(XLSX.utils.decode_range('A1:D12'), {
      s: { r: 0, c: 0 },
      e: { r: 11, c: 3 },
    });
  });

  it('detects Excel date formats without misclassifying numeric or text formats', () => {
    assert.equal(XLSX.SSF.is_date('dd-mm-yyyy'), true);
    assert.equal(XLSX.SSF.is_date('hh:mm'), true);
    assert.equal(XLSX.SSF.is_date('General'), false);
    assert.equal(XLSX.SSF.is_date('@'), false);
    assert.equal(XLSX.SSF.is_date('#,##0.00'), false);
    assert.equal(XLSX.SSF.is_date('0.00%'), false);
  });

  it('round-trips aoa workbook through ExcelJS buffer preserving leading zeros, numbers, merges, and widths', async () => {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([
      ['ZIHRMS Test Report', ''],
      ['Employee ID', 'Gross Salary'],
      ['00123', 60500],
      ['L-301', 55000.5],
    ]);
    ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 1 } }];
    ws['!cols'] = [{ wch: 20 }, { wch: 16 }];
    XLSX.utils.book_append_sheet(wb, ws, 'Summary: Q1/2026*');

    assert.equal(wb.SheetNames[0], 'Summary  Q1 2026');

    const buf = await XLSX.writeBuffer(wb);
    assert.ok(buf.length > 0);

    const parsed = await XLSX.readWorkbook(buf);
    const parsedWs = parsed.Sheets[parsed.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json<any[]>(parsedWs, { header: 1, raw: true });
    assert.equal(rows[0][0], 'ZIHRMS Test Report');
    assert.equal(rows[2][0], '00123');
    assert.equal(rows[2][1], 60500);
    assert.equal(rows[3][1], 55000.5);
  });

  it('parses CSV preserving DD-MM-YYYY date strings and handles json_to_sheet + sheet_to_csv', async () => {
    const csv = 'Employee ID,Joining Date,Notes\n0042,12-08-2026,"Line 1, OK"\n';
    const wb = await XLSX.readWorkbook(csv, { isCsv: true });
    const rows = XLSX.utils.sheet_to_json<any>(wb.Sheets[wb.SheetNames[0]], { defval: '', raw: false });
    assert.equal(rows.length, 1);
    assert.equal(rows[0]['Employee ID'], '0042');
    assert.equal(rows[0]['Joining Date'], '12-08-2026');
    assert.equal(rows[0]['Notes'], 'Line 1, OK');

    const outWs = XLSX.utils.json_to_sheet(rows);
    const exportedCsv = XLSX.utils.sheet_to_csv(outWs);
    assert.ok(exportedCsv.includes('0042,12-08-2026,"Line 1, OK"'));
  });

  it('distinguishes time-only formats from date formats', () => {
    assert.equal(XLSX.isTimeOnlyFormat('hh:mm'), true);
    assert.equal(XLSX.isTimeOnlyFormat('h:mm AM/PM'), true);
    assert.equal(XLSX.isTimeOnlyFormat('mm:ss'), true);
    assert.equal(XLSX.isTimeOnlyFormat('dd-mm-yyyy'), false);
    assert.equal(XLSX.isTimeOnlyFormat('mm-dd-yy'), false);
    assert.equal(XLSX.isTimeOnlyFormat('m/d/yy'), false);
    assert.equal(XLSX.isTimeOnlyFormat('General'), false);
  });

  it('rescues OOXML t="d" ISO dates and untyped DMY strings instead of returning "00:00"', async () => {
    const JSZip = (await import('jszip')).default;
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([
      ['employee_id', 'effective_from', 'effective_to'],
      ['L-161', new Date(Date.UTC(2026, 7, 1)), new Date(Date.UTC(2027, 5, 30))],
    ]);
    ws['B2'].z = 'dd-mm-yyyy';
    ws['C2'].z = 'dd-mm-yyyy';
    XLSX.utils.book_append_sheet(wb, ws, 'Salaries');

    const baseBuf = await XLSX.writeBuffer(wb);
    const zip = await JSZip.loadAsync(baseBuf);
    const sheetPath = 'xl/worksheets/sheet1.xml';
    let xml = await zip.file(sheetPath)!.async('string');
    // Simulate Excel OOXML cells that trigger ExcelJS 4.4 parseFloat() bug:
    // B2 -> t="d" ISO date, C2 -> untyped literal DMY date
    xml = xml
      .replace(/<c r="B2"([^>]*)>[\s\S]*?<\/c>/, '<c r="B2"$1 t="d"><v>2026-08-01</v></c>')
      .replace(/<c r="C2"([^>]*)>[\s\S]*?<\/c>/, '<c r="C2"$1><v>30-06-2027</v></c>');
    zip.file(sheetPath, xml);
    const patchedBuf = await zip.generateAsync({ type: 'nodebuffer' });

    const parsed = await XLSX.readWorkbook(patchedBuf);
    const parsedWs = parsed.Sheets[parsed.SheetNames[0]];
    assert.equal(parsedWs['B2'].v, '01-08-2026');
    assert.equal(parsedWs['C2'].v, '30-06-2027');

    const jsonRows = XLSX.utils.sheet_to_json<any>(parsedWs, { defval: '', raw: false });
    assert.equal(jsonRows[0].effective_from, '01-08-2026');
    assert.equal(jsonRows[0].effective_to, '30-06-2027');
  });

  it('handles self-closing <c/> cells immediately before untyped DMY and namespaced <x:c> date cells', async () => {
    const JSZip = (await import('jszip')).default;
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([
      ['employee_id', 'effective_from', 'effective_to'],
      ['L-161', new Date(Date.UTC(2026, 7, 1)), new Date(Date.UTC(2027, 5, 30))],
    ]);
    ws['B2'].z = 'dd-mm-yyyy';
    ws['C2'].z = 'dd-mm-yyyy';
    XLSX.utils.book_append_sheet(wb, ws, 'Salaries');

    const baseBuf = await XLSX.writeBuffer(wb);
    const zip = await JSZip.loadAsync(baseBuf);
    const sheetPath = 'xl/worksheets/sheet1.xml';
    let xml = await zip.file(sheetPath)!.async('string');
    xml = xml
      .replace(/<c r="B2"([^>]*)>[\s\S]*?<\/c>/, '<c r="Z1" s="1"/><c r="B2"$1><v>01-08-2026</v></c>')
      .replace(/<c r="C2"([^>]*)>[\s\S]*?<\/c>/, '<x:c r="C2"$1 t="d"><x:v>2027-06-30</x:v></x:c>');
    zip.file(sheetPath, xml);
    const patchedBuf = await zip.generateAsync({ type: 'nodebuffer' });

    const parsed = await XLSX.readWorkbook(patchedBuf);
    const parsedWs = parsed.Sheets[parsed.SheetNames[0]];
    assert.equal(parsedWs['B2'].v, '01-08-2026');
    assert.equal(parsedWs['C2'].v, '30-06-2027');
  });

  it('does not format date-only dd-mm-yyyy pre-1920 dates with rounding seconds as "00:00"', () => {
    const ws = XLSX.utils.aoa_to_sheet([
      ['effective_from'],
      [new Date(Date.UTC(1899, 11, 31, 0, 0, 1))],
    ]);
    ws['A2'].z = 'dd-mm-yyyy';
    const rows = XLSX.utils.sheet_to_json<any>(ws, { defval: '', raw: false });
    assert.equal(rows[0].effective_from, '31-12-1899');
  });

  it('never formats a real >=1920 date as "00:00" even if Excel attached a time-only format', () => {
    const ws = XLSX.utils.aoa_to_sheet([
      ['effective_from', 'shift_start'],
      [new Date(Date.UTC(2026, 7, 1, 0, 0, 0)), new Date(Date.UTC(1899, 11, 30, 9, 30, 0))],
    ]);
    ws['A2'].z = 'h:mm';
    ws['B2'].z = 'h:mm';
    const rows = XLSX.utils.sheet_to_json<any>(ws, { defval: '', raw: false });
    assert.equal(rows[0].effective_from, '01-08-2026');
    assert.equal(rows[0].shift_start, '09:30');
  });
});
