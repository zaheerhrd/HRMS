import test from 'node:test';
import assert from 'node:assert/strict';
import { getTableColumns } from 'drizzle-orm';
import { getTableConfig } from 'drizzle-orm/pg-core';
import {
  loanAdjustmentRequests,
  loanAdjustments,
  loanRecoveries,
  recruitmentAssessmentCategories,
} from './schema';
import {
  extractDrizzleDefaultSql,
  buildSetDefaultStatement,
  buildCreateIndexStatements,
} from './schemaDefaultHelper';

test('extractDrizzleDefaultSql resolves gen_random_uuid(), NOW(), and string defaults on loanAdjustmentRequests', () => {
  const cols = getTableColumns(loanAdjustmentRequests);

  assert.equal(extractDrizzleDefaultSql(cols.id), 'gen_random_uuid()');
  assert.equal(extractDrizzleDefaultSql(cols.createdAt), 'NOW()');
  assert.equal(extractDrizzleDefaultSql(cols.updatedAt), 'NOW()');
  assert.equal(extractDrizzleDefaultSql(cols.initiatedBy), "'EMPLOYEE'");
  assert.equal(extractDrizzleDefaultSql(cols.status), "'PENDING'");
  assert.equal(extractDrizzleDefaultSql(cols.reason), null);
});

test('extractDrizzleDefaultSql resolves primary keys and timestamps across related loan tables', () => {
  const adjCols = getTableColumns(loanAdjustments);
  const recCols = getTableColumns(loanRecoveries);

  assert.equal(extractDrizzleDefaultSql(adjCols.id), 'gen_random_uuid()');
  assert.equal(extractDrizzleDefaultSql(adjCols.createdAt), 'NOW()');
  assert.equal(extractDrizzleDefaultSql(recCols.id), 'gen_random_uuid()');
  assert.equal(extractDrizzleDefaultSql(recCols.createdAt), 'NOW()');
});

test('buildSetDefaultStatement generates safely escaped ALTER TABLE DDL for missing defaults', () => {
  const sqlId = buildSetDefaultStatement('loan_adjustment_requests', 'id', 'gen_random_uuid()');
  const sqlCreated = buildSetDefaultStatement('loan_adjustment_requests', 'created_at', 'NOW()');

  assert.equal(
    sqlId,
    'ALTER TABLE "loan_adjustment_requests" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();'
  );
  assert.equal(
    sqlCreated,
    'ALTER TABLE "loan_adjustment_requests" ALTER COLUMN "created_at" SET DEFAULT NOW();'
  );
});

test('buildCreateIndexStatements generates unique and standard index DDL for recruitmentAssessmentCategories', () => {
  const cfg = getTableConfig(recruitmentAssessmentCategories);
  const stmts = buildCreateIndexStatements('recruitment_assessment_categories', cfg.indexes);

  assert.deepEqual(stmts, [
    'CREATE UNIQUE INDEX IF NOT EXISTS "uq_rec_cat_code" ON "recruitment_assessment_categories" ("category_code");',
    'CREATE INDEX IF NOT EXISTS "idx_rec_cat_active" ON "recruitment_assessment_categories" ("is_active");',
  ]);
});
