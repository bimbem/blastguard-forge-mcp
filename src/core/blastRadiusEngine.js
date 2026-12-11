/**
 * BlastGuard MCP — Deterministic 5-Factor Pre-Release Blast-Radius & Runbook-Drift Engine.
 *
 * Pure domain module with zero runtime Forge SDK imports so it runs identically inside:
 *   1. Forge UI Kit 2 backend resolvers (jira:issuePanel & jira:globalPage)
 *   2. Atlassian Rovo MCP action tools (rovo:mcp + rovo:skill)
 *   3. Local Node.js unit test suite (`npm test` via `node --test`)
 */

export const CRITICAL_KEYWORDS = [
  'auth',
  'oauth',
  'token',
  'payment',
  'billing',
  'checkout',
  'ledger',
  'migration',
  'schema',
  'database',
  'prod',
  'production',
  'security',
  'encryption',
  'gateway',
  'webhook',
  'kafka',
  'redis',
  'cluster',
];

export const ROLLBACK_KEYWORDS = [
  'rollback',
  'revert',
  'fallback',
  'feature flag',
  'kill switch',
  'canary',
  'mitigation',
  'recovery',
  'restore',
];

/**
 * Extracts plain text recursively from an Atlassian Document Format (ADF) node or string.
 */
export function extractPlainTextFromAdf(node) {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) {
    return node.map((child) => extractPlainTextFromAdf(child)).join(' ');
  }
  if (typeof node === 'object') {
    const ownText = typeof node.text === 'string' ? node.text : '';
    const childText = Array.isArray(node.content)
      ? node.content.map((child) => extractPlainTextFromAdf(child)).join(' ')
      : '';
    return `${ownText} ${childText}`.trim();
  }
  return '';
}

/**
 * Evaluates Confluence runbook health against the target Jira issue timeline.
 *
 * @param {object} params
 * @param {Array<object>} params.runbooks - Candidate Confluence pages ({ id, title, url, updatedAt, excerpt })
 * @param {string} [params.issueUpdatedAt] - ISO timestamp of latest Jira issue update
 * @param {number} [params.nowMs] - Reference epoch ms for deterministic tests
 * @param {number} [params.staleThresholdDays] - Max acceptable age in days (default 45)
 */
export function evaluateRunbookDrift({
  runbooks = [],
  issueUpdatedAt = null,
  nowMs = Date.now(),
  staleThresholdDays = 45,
} = {}) {
  if (!Array.isArray(runbooks) || runbooks.length === 0) {
    return {
      status: 'MISSING',
      riskPoints: 25,
      maxPoints: 25,
      matchedCount: 0,
      freshestDaysOld: null,
      hasRollbackPlan: false,
      driftedFromIssue: true,
      summary: 'No linked or matching Confluence operational runbook found for this change.',
      pages: [],
    };
  }

  const issueUpdatedMs = issueUpdatedAt ? Date.parse(issueUpdatedAt) : null;
  const enrichedPages = runbooks.map((page) => {
    const updatedMs = page.updatedAt ? Date.parse(page.updatedAt) : null;
    const daysOld =
      updatedMs && !Number.isNaN(updatedMs)
        ? Math.max(0, Math.round((nowMs - updatedMs) / (1000 * 60 * 60 * 24)))
        : 999;
    const combinedText = `${page.title || ''} ${page.excerpt || ''}`.toLowerCase();
    const hasRollback = ROLLBACK_KEYWORDS.some((kw) => combinedText.includes(kw));
    const olderThanIssue =
      Boolean(issueUpdatedMs && updatedMs) &&
      issueUpdatedMs - updatedMs > 14 * 24 * 60 * 60 * 1000;

    return {
      id: String(page.id || ''),
      title: page.title || 'Untitled Confluence Page',
      url: page.url || '',
      updatedAt: page.updatedAt || null,
      daysOld,
      isStale: daysOld > staleThresholdDays,
      hasRollback,
      olderThanIssue,
    };
  });

  enrichedPages.sort((a, b) => a.daysOld - b.daysOld);
  const primary = enrichedPages[0];
  const anyHasRollback = enrichedPages.some((p) => p.hasRollback);

  let riskPoints = 0;
  let status = 'ALIGNED';
  const notes = [];

  if (primary.isStale) {
    riskPoints += 15;
    status = 'STALE';
    notes.push(`Freshest runbook "${primary.title}" is ${primary.daysOld} days old (> ${staleThresholdDays}d threshold).`);
  } else if (primary.olderThanIssue) {
    riskPoints += 8;
    status = 'DRIFT_WARNING';
    notes.push(`Jira scope changed >14 days after runbook "${primary.title}" was last updated.`);
  }

  if (!anyHasRollback) {
    riskPoints += 10;
    if (status === 'ALIGNED') status = 'MISSING_ROLLBACK';
    notes.push('Runbook excerpt/title lacks explicit rollback, feature-flag, or recovery guidance.');
  }

  riskPoints = Math.min(25, riskPoints);
  if (notes.length === 0) {
    notes.push(`Runbook "${primary.title}" was updated ${primary.daysOld}d ago and includes rollback coverage.`);
  }

  return {
    status,
    riskPoints,
    maxPoints: 25,
    matchedCount: enrichedPages.length,
    freshestDaysOld: primary.daysOld,
    hasRollbackPlan: anyHasRollback,
    driftedFromIssue: primary.isStale || primary.olderThanIssue,
    summary: notes.join(' '),
    pages: enrichedPages,
  };
}

/**
 * Computes the complete 5-factor BlastGuard Pre-Release Blast-Radius Scorecard (0-100).
 *
 * Score interpretation:
 *   0  - 39 : SAFE TO SHIP (LOW)
 *   40 - 69 : REVIEW REQUIRED (MEDIUM / ELEVATED)
 *   70 - 100: HOLD RELEASE (CRITICAL)
 */
export function computeBlastRadius({
  issue,
  runbooks = [],
  assigneeOpenIssueCount = 1,
  latestGate = null,
  nowMs = Date.now(),
} = {}) {
  if (!issue || typeof issue !== 'object') {
    throw new Error('computeBlastRadius requires a valid Jira issue object.');
  }

  const fields = issue.fields || {};
  const issueKey = issue.key || 'UNKNOWN-0';
  const summary = fields.summary || 'Untitled issue';
  const descriptionText = extractPlainTextFromAdf(fields.description);
  const priorityName = fields.priority?.name || 'Medium';
  const statusName = fields.status?.name || 'To Do';
  const statusCategory = fields.status?.statusCategory?.key || 'new';
  const issueType = fields.issuetype?.name || 'Task';
  const labels = Array.isArray(fields.labels) ? fields.labels : [];
  const components = Array.isArray(fields.components)
    ? fields.components.map((c) => c?.name).filter(Boolean)
    : [];
  const assigneeName = fields.assignee?.displayName || null;

  // -------------------------------------------------------------------------
  // Factor 1: Blocking & Coupled Dependencies (0 - 30 pts)
  // -------------------------------------------------------------------------
  const rawLinks = Array.isArray(fields.issuelinks) ? fields.issuelinks : [];
  const unresolvedBlockers = [];
  const unresolvedCoupled = [];
  const resolvedDependencies = [];

  for (const link of rawLinks) {
    const target = link.inwardIssue || link.outwardIssue;
    if (!target) continue;
    const directionLabel = link.inwardIssue
      ? link.type?.inward || 'linked from'
      : link.type?.outward || 'linked to';
    const typeName = (link.type?.name || '').toLowerCase();
    const targetDone = target.fields?.status?.statusCategory?.key === 'done';
    const entry = {
      key: target.key,
      summary: target.fields?.summary || 'Linked issue',
      status: target.fields?.status?.name || 'Unknown',
      priority: target.fields?.priority?.name || 'Medium',
      relation: directionLabel,
      done: targetDone,
    };

    if (targetDone) {
      resolvedDependencies.push(entry);
    } else if (
      typeName.includes('block') ||
      directionLabel.toLowerCase().includes('block') ||
      typeName.includes('cause')
    ) {
      unresolvedBlockers.push(entry);
    } else {
      unresolvedCoupled.push(entry);
    }
  }

  const dependencyPoints = Math.min(
    30,
    unresolvedBlockers.length * 14 + unresolvedCoupled.length * 5
  );

  // -------------------------------------------------------------------------
  // Factor 2: Runbook & Operational Readiness Drift (0 - 25 pts)
  // -------------------------------------------------------------------------
  const runbookAudit = evaluateRunbookDrift({
    runbooks,
    issueUpdatedAt: fields.updated || null,
    nowMs,
  });
  const runbookPoints = runbookAudit.riskPoints;

  // -------------------------------------------------------------------------
  // Factor 3: Verification & Subtask Hygiene (0 - 20 pts)
  // -------------------------------------------------------------------------
  const subtasks = Array.isArray(fields.subtasks) ? fields.subtasks : [];
  const incompleteSubtasks = subtasks.filter(
    (st) => st.fields?.status?.statusCategory?.key !== 'done'
  );
  const fullCorpus = `${summary} ${descriptionText} ${labels.join(' ')}`.toLowerCase();
  const mentionsRollbackInJira = ROLLBACK_KEYWORDS.some((kw) => fullCorpus.includes(kw));
  const hasTestEvidence =
    /\b(test|qa|verified|canary|smoke|unit|integration|staging)\b/i.test(fullCorpus);

  let hygienePoints = 0;
  if (incompleteSubtasks.length > 0) {
    hygienePoints += Math.min(12, incompleteSubtasks.length * 6);
  }
  if (!mentionsRollbackInJira) {
    hygienePoints += 4;
  }
  if (!hasTestEvidence) {
    hygienePoints += 4;
  }
  hygienePoints = Math.min(20, hygienePoints);

  // -------------------------------------------------------------------------
  // Factor 4: Change Priority & Production Scope Criticality (0 - 15 pts)
  // -------------------------------------------------------------------------
  const priorityScores = {
    highest: 9,
    critical: 9,
    blocker: 10,
    high: 7,
    medium: 4,
    low: 1,
    lowest: 0,
  };
  const basePriorityPts = priorityScores[priorityName.toLowerCase()] ?? 4;
  const matchedCriticalSurface = CRITICAL_KEYWORDS.filter((kw) =>
    `${fullCorpus} ${components.join(' ').toLowerCase()}`.includes(kw)
  );
  const surfacePts = Math.min(6, matchedCriticalSurface.length * 2);
  const criticalityPoints = Math.min(15, basePriorityPts + surfacePts);

  // -------------------------------------------------------------------------
  // Factor 5: Owner Load & Bus-Factor Concentration (0 - 10 pts)
  // -------------------------------------------------------------------------
  let ownerPoints = 0;
  let ownerDetail = '';
  if (!assigneeName) {
    ownerPoints = 8;
    ownerDetail = 'Unassigned change — no designated on-call release owner.';
  } else if (assigneeOpenIssueCount >= 8) {
    ownerPoints = 10;
    ownerDetail = `${assigneeName} carries ${assigneeOpenIssueCount} open active issues (severe context-switching load).`;
  } else if (assigneeOpenIssueCount >= 5) {
    ownerPoints = 6;
    ownerDetail = `${assigneeName} carries ${assigneeOpenIssueCount} open active issues (elevated load).`;
  } else {
    ownerPoints = 1;
    ownerDetail = `${assigneeName} carries a healthy load (${assigneeOpenIssueCount} active issues).`;
  }

  // -------------------------------------------------------------------------
  // Total Score, Release Verdict & Plain-English Remediation Actions
  // -------------------------------------------------------------------------
  const totalScore = Math.min(
    100,
    dependencyPoints + runbookPoints + hygienePoints + criticalityPoints + ownerPoints
  );

  let verdict = 'SAFE TO SHIP';
  let severity = 'LOW';
  if (totalScore >= 70 || unresolvedBlockers.length >= 2) {
    verdict = 'HOLD RELEASE';
    severity = 'CRITICAL';
  } else if (totalScore >= 40 || unresolvedBlockers.length === 1) {
    verdict = 'REVIEW REQUIRED';
    severity = 'ELEVATED';
  }

  const recommendations = [];
  if (unresolvedBlockers.length > 0) {
    recommendations.push(
      `Resolve ${unresolvedBlockers.length} open blocking issue(s) first: ${unresolvedBlockers
        .map((b) => `${b.key} (${b.status})`)
        .join(', ')}.`
    );
  }
  if (runbookAudit.status === 'MISSING') {
    recommendations.push(
      'Create or link a Confluence operational runbook covering deployment steps, health checks, and rollback.'
    );
  } else if (runbookAudit.status !== 'ALIGNED') {
    recommendations.push(runbookAudit.summary);
  }
  if (incompleteSubtasks.length > 0) {
    recommendations.push(
      `Complete ${incompleteSubtasks.length} remaining subtask(s) (${incompleteSubtasks
        .map((s) => s.key)
        .join(', ')}) before production cutover.`
    );
  }
  if (!mentionsRollbackInJira || !hasTestEvidence) {
    recommendations.push(
      'Document staging/QA verification evidence and an explicit rollback or feature-flag plan on the Jira issue.'
    );
  }
  if (!assigneeName) {
    recommendations.push('Assign an explicit engineering release owner before deployment.');
  }
  if (recommendations.length === 0) {
    recommendations.push(
      'All dependency, subtask, workload, and Confluence runbook checks look clean for release.'
    );
  }

  const factors = [
    {
      id: 'dependencies',
      label: 'Blocking & Coupled Dependencies',
      score: dependencyPoints,
      maxScore: 30,
      detail:
        unresolvedBlockers.length + unresolvedCoupled.length === 0
          ? '0 unresolved linked dependencies'
          : `${unresolvedBlockers.length} blocker(s), ${unresolvedCoupled.length} coupled open issue(s)`,
    },
    {
      id: 'runbook',
      label: 'Confluence Runbook Drift',
      score: runbookPoints,
      maxScore: 25,
      detail: runbookAudit.summary,
    },
    {
      id: 'hygiene',
      label: 'Verification & Subtask Hygiene',
      score: hygienePoints,
      maxScore: 20,
      detail: `${incompleteSubtasks.length}/${subtasks.length} subtasks open; rollback note: ${
        mentionsRollbackInJira ? 'present' : 'missing'
      }; QA evidence: ${hasTestEvidence ? 'present' : 'missing'}`,
    },
    {
      id: 'criticality',
      label: 'Priority & Surface Criticality',
      score: criticalityPoints,
      maxScore: 15,
      detail: `Priority ${priorityName}${
        matchedCriticalSurface.length > 0
          ? ` | Critical tags: ${matchedCriticalSurface.slice(0, 4).join(', ')}`
          : ''
      }`,
    },
    {
      id: 'ownership',
      label: 'Owner Workload & Bus Factor',
      score: ownerPoints,
      maxScore: 10,
      detail: ownerDetail,
    },
  ];

  return {
    issueKey,
    summary,
    issueType,
    statusName,
    statusCategory,
    priorityName,
    assigneeName: assigneeName || 'Unassigned',
    labels,
    components,
    totalScore,
    verdict,
    severity,
    factors,
    dependencies: {
      unresolvedBlockers,
      unresolvedCoupled,
      resolvedDependencies,
    },
    subtasks: {
      total: subtasks.length,
      incompleteCount: incompleteSubtasks.length,
      incompleteKeys: incompleteSubtasks.map((s) => s.key),
    },
    criticalSurfaces: matchedCriticalSurface,
    runbookAudit,
    recommendations,
    latestGate,
    evaluatedAt: new Date(nowMs).toISOString(),
  };
}
