import test from 'node:test';
import assert from 'node:assert/strict';
import { computeSafePageSlices } from '../../utils/pdfPageBreaks.ts';

test('computeSafePageSlices returns single slice when content fits one page', () => {
  const slices = computeSafePageSlices({
    totalHeightPx: 900,
    pageHeightPx: 1100,
    atomicBounds: [
      { top: 0, bottom: 200 },
      { top: 210, bottom: 850 },
    ],
  });

  assert.deepEqual(slices, [{ startY: 0, endY: 900, height: 900 }]);
});

test('computeSafePageSlices pushes straddling table row intact onto next page instead of slicing in half', () => {
  // Simulate 15 rows (~80px each) starting after a 240px header + KPI block:
  // Row 12 spans y=1120..1200, straddling pageHeightPx=1150.
  const bounds = [{ top: 20, bottom: 230 }]; // Header + KPIs
  for (let i = 0; i < 15; i++) {
    const top = 240 + i * 80;
    bounds.push({ top, bottom: top + 80 });
  }
  const totalHeightPx = 1560; // Includes totals & signature block

  const slices = computeSafePageSlices({
    totalHeightPx,
    pageHeightPx: 1150,
    atomicBounds: bounds,
  });

  assert.equal(slices.length, 2);
  // Page 1 must end cleanly at row 12 top (y=1120) rather than slicing row 12 at y=1150
  assert.equal(slices[0].startY, 0);
  assert.equal(slices[0].endY, 1120);
  // Page 2 must start at row 12 top (y=1120) so zero pixels are cropped or duplicated
  assert.equal(slices[1].startY, 1120);
  assert.equal(slices[1].endY, 1560);

  // Verify no row is ever cut across a slice boundary
  for (const row of bounds) {
    const cutBySlice = slices.some((s) => s.endY > row.top && s.endY < row.bottom);
    assert.equal(cutBySlice, false, `Row ${row.top}..${row.bottom} was sliced across a page break`);
  }
});

test('computeSafePageSlices handles nested or overlapping atomic blocks safely without skipping height', () => {
  const slices = computeSafePageSlices({
    totalHeightPx: 2500,
    pageHeightPx: 1000,
    atomicBounds: [
      { top: 0, bottom: 300 },
      { top: 960, bottom: 1040 }, // straddles page 1 break (1000)
      { top: 1920, bottom: 2020 }, // straddles next break (1960)
      { top: 2050, bottom: 2450 },
    ],
  });

  assert.equal(slices[0].endY, 960);
  assert.equal(slices[1].startY, 960);
  assert.equal(slices[1].endY, 1920);
  assert.equal(slices[2].startY, 1920);
  assert.equal(slices[2].endY, 2500);
});

test('computeSafePageSlices still progresses when a single atomic element exceeds pageHeightPx', () => {
  const slices = computeSafePageSlices({
    totalHeightPx: 2200,
    pageHeightPx: 1000,
    atomicBounds: [{ top: 100, bottom: 1900 }],
  });

  assert.equal(slices.length, 3);
  assert.equal(slices[0].endY, 1000);
  assert.equal(slices[1].endY, 2000);
  assert.equal(slices[2].endY, 2200);
});
