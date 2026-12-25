import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  formatChineseDate,
  formatCopyrightYears,
  formatShanghaiIsoDate,
} from './date.ts';

describe('date helpers', () => {
  it('formats plain ISO dates without timezone shift', () => {
    assert.equal(formatShanghaiIsoDate('2026-12-25'), '2026-12-25');
    assert.equal(formatChineseDate('2026-01-05'), '2026 年 1 月 5 日');
    assert.equal(formatShanghaiIsoDate('2026-02-30'), null);
  });

  it('formats copyright year range', () => {
    assert.equal(formatCopyrightYears('2026-12-25', 2026), '2026');
    assert.equal(formatCopyrightYears('2028-01-01', 2026), '2026 - 2028');
  });
});
