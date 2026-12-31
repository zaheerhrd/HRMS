import test from 'node:test';
import assert from 'node:assert/strict';
import { scaleColumnsToWidth } from './crystalLeavePdfExport.ts';

test('scaleColumnsToWidth fits 17 leave balance columns strictly within A4 landscape content width', () => {
  const cols = [
    { width: 24 },
    { width: 46 },
    { width: 92 },
    { width: 76 },
    { width: 32 },
    { width: 35 },
    { width: 32 },
    { width: 35 },
    { width: 32 },
    { width: 40 },
    { width: 35 },
    { width: 35 },
    { width: 33 },
    { width: 32 },
    { width: 44 },
    { width: 42 },
    { width: 42 },
  ];
  const contentWidth = 789.89;
  const scaled = scaleColumnsToWidth(cols, contentWidth);
  assert.equal(scaled.length, cols.length);
  const total = scaled.reduce((s, w) => s + w, 0);
  assert.ok(total <= contentWidth + 0.01, `scaled total ${total} exceeds ${contentWidth}`);
  assert.ok(total >= contentWidth - 1, `scaled total ${total} underfills ${contentWidth}`);
  assert.ok(scaled.every((w) => w > 0));
});
