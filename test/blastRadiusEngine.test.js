import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBlastRadius,
  evaluateRunbookDrift,
  extractPlainTextFromAdf,
} from '../src/core/blastRadiusEngine.js';

const REF_NOW = Date.parse('2026-12-11T10:00:00Z');

test('extractPlainTextFromAdf extracts nested text cleanly from ADF documents', () => {
  const adf = {
    type: 'doc',
    version: 1,
    content: [
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: 'Staging QA verified.' },
          { type: 'text', text: 'Rollback via feature flag checkout_v2.' },
        ],
      },
    ],
  };
  const extracted = extractPlainTextFromAdf(adf);
  assert.match(extracted, /Staging QA verified/);
  assert.match(extracted, /Rollback via feature flag/);
});

test('evaluateRunbookDrift flags missing runbooks with full 25-point risk penalty', () => {
  const res = evaluateRunbookDrift({ runbooks: [], nowMs: REF_NOW });
  assert.equal(res.status, 'MISSING');
  assert.equal(res.riskPoints, 25);
  assert.equal(res.hasRollbackPlan, false);
});

test('evaluateRunbookDrift rewards fresh Confluence runbooks containing rollback steps', () => {
  const res = evaluateRunbookDrift({
    runbooks: [
      {
        id: '101',
        title: 'Checkout Payment Gateway Deployment & Rollback Runbook',
        updatedAt: '2026-12-05T10:00:00Z',
        excerpt: 'Step 4: Instant rollback via feature flag kill switch.',
      },
    ],
    issueUpdatedAt: '2026-12-10T10:00:00Z',
    nowMs: REF_NOW,
  });
  assert.equal(res.status, 'ALIGNED');
  assert.equal(res.riskPoints, 0);
  assert.equal(res.hasRollbackPlan, true);
  assert.equal(res.freshestDaysOld, 6);
});

test('computeBlastRadius triggers HOLD RELEASE (>=70) on high-criticality changes with open blockers and missing runbook', () => {
  const riskyIssue = {
    key: 'PAY-204',
    fields: {
      summary: 'Production payment ledger schema migration & OAuth gateway cutover',
      description: 'Cutover to multi-currency settlement table.',
      priority: { name: 'Highest' },
      status: { name: 'In Progress', statusCategory: { key: 'indeterminate' } },
      issuetype: { name: 'Story' },
      labels: ['production', 'payment', 'migration'],
      components: [{ name: 'ledger-core' }],
      assignee: null,
      updated: '2026-12-10T12:00:00Z',
      issuelinks: [
        {
          type: { name: 'Blocks', inward: 'is blocked by' },
          inwardIssue: {
            key: 'PAY-199',
            fields: {
              summary: 'Fix lock contention on ledger v42',
              status: { name: 'In Progress', statusCategory: { key: 'indeterminate' } },
              priority: { name: 'Highest' },
            },
          },
        },
        {
          type: { name: 'Blocks', inward: 'is blocked by' },
          inwardIssue: {
            key: 'PAY-201',
            fields: {
              summary: 'OAuth replay guard patch',
              status: { name: 'To Do', statusCategory: { key: 'new' } },
              priority: { name: 'High' },
            },
          },
        },
      ],
      subtasks: [
        {
          key: 'PAY-205',
          fields: { status: { statusCategory: { key: 'indeterminate' } } },
        },
      ],
    },
  };

  const result = computeBlastRadius({
    issue: riskyIssue,
    runbooks: [],
    assigneeOpenIssueCount: 0,
    nowMs: REF_NOW,
  });

  assert.equal(result.verdict, 'HOLD RELEASE');
  assert.equal(result.severity, 'CRITICAL');
  assert.ok(result.totalScore >= 80, `Expected score >= 80, got ${result.totalScore}`);
  assert.equal(result.dependencies.unresolvedBlockers.length, 2);
  assert.ok(result.criticalSurfaces.includes('payment'));
  assert.ok(result.recommendations.length >= 3);
});

test('computeBlastRadius marks well-tested, unblocked change with fresh runbook as SAFE TO SHIP', () => {
  const cleanIssue = {
    key: 'UI-42',
    fields: {
      summary: 'Update receipt export tooltip copy',
      description:
        'Staging QA smoke test verified. Rollback via feature flag receipt_tooltip_v2 in <30s.',
      priority: { name: 'Low' },
      status: { name: 'In Review', statusCategory: { key: 'indeterminate' } },
      issuetype: { name: 'Task' },
      labels: ['ui'],
      components: [],
      assignee: { displayName: 'Ibrahim B', accountId: 'acc-1' },
      updated: '2026-12-10T09:00:00Z',
      issuelinks: [
        {
          type: { name: 'Blocks', inward: 'is blocked by' },
          inwardIssue: {
            key: 'UI-40',
            fields: {
              summary: 'Copy deck sign-off',
              status: { name: 'Done', statusCategory: { key: 'done' } },
            },
          },
        },
      ],
      subtasks: [],
    },
  };

  const result = computeBlastRadius({
    issue: cleanIssue,
    runbooks: [
      {
        id: '501',
        title: 'Frontend Release & Feature Flag Rollback Runbook',
        updatedAt: '2026-12-09T10:00:00Z',
        excerpt: 'Instant rollback via feature flag.',
      },
    ],
    assigneeOpenIssueCount: 2,
    nowMs: REF_NOW,
  });

  assert.equal(result.verdict, 'SAFE TO SHIP');
  assert.equal(result.severity, 'LOW');
  assert.ok(result.totalScore < 20, `Expected score < 20, got ${result.totalScore}`);
  assert.equal(result.dependencies.unresolvedBlockers.length, 0);
  assert.equal(result.dependencies.resolvedDependencies.length, 1);
});
