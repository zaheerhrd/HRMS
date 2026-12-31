import test from 'node:test';
import assert from 'node:assert/strict';
import { computeSafePageSlices } from './pdfPageBreaks.ts';

test('computeSafePageSlices splits 3+ page report strictly between rows with safety padding', () => {
  const rowHeight = 32;
  const rows = Array.from({ length: 40 }, (_, i) => ({
    top: 80 + i * rowHeight,
    bottom: 80 + (i + 1) * rowHeight,
  }));
  const totalHeightPx = 80 + 40 * rowHeight + 60;
  const pageHeightPx = 420;
  const safetyPaddingPx = 2;

  const slices = computeSafePageSlices({
    totalHeightPx,
    pageHeightPx,
    atomicBounds: rows,
    safetyPaddingPx,
  });

  assert.ok(slices.length >= 3, `Expected 3+ pages, got ${slices.length}`);
  assert.equal(slices[0].startY, 0);
  assert.equal(slices[slices.length - 1].endY, totalHeightPx);

  for (let i = 0; i < slices.length - 1; i++) {
    const cutY = slices[i].endY;
    assert.equal(slices[i + 1].startY, cutY, 'Slices must be contiguous with no dropped pixels');
    for (const row of rows) {
      const cutsInsideRow = cutY > row.top && cutY < row.bottom;
      assert.equal(cutsInsideRow, false, `Page break at ${cutY} cuts row [${row.top}, ${row.bottom}]`);
    }
  }
});

test('computeSafePageSlices honors forced breaks between separate letters/sections', () => {
  const totalHeightPx = 1800;
  const pageHeightPx = 900;
  const slices = computeSafePageSlices({
    totalHeightPx,
    pageHeightPx,
    atomicBounds: [],
    forcedBreaksPx: [620, 1280],
  });

  assert.equal(slices.length, 3);
  assert.deepEqual(
    slices.map((s) => [s.startY, s.endY]),
    [
      [0, 620],
      [620, 1280],
      [1280, 1800],
    ]
  );
});

test('computeSafePageSlices pulls page break above an orphaned heading near page bottom', () => {
  const slices = computeSafePageSlices({
    totalHeightPx: 1400,
    pageHeightPx: 700,
    atomicBounds: [
      { top: 0, bottom: 630 },
      { top: 640, bottom: 672 },
      { top: 678, bottom: 820 },
    ],
    headingBounds: [{ top: 640, bottom: 672 }],
  });

  assert.ok(slices.length >= 2);
  assert.equal(slices[0].endY, 640, 'Break should move above orphaned heading at y=640');
});
