import {
  assessIssueBlastRadiusLive,
  auditRunbookDriftLive,
  listProjectHotspotsLive,
  recordReleaseGateLive,
} from '../services/atlassianDataService.js';

/**
 * Rovo MCP & Action Tool 1: assess-blast-radius
 */
export async function assessBlastRadiusAction(payload) {
  const issueKey = String(payload?.issueKey || '').trim().toUpperCase();
  if (!issueKey) {
    return {
      error: 'Missing required input: issueKey (for example, "PAY-3").',
    };
  }
  const customQuery = String(payload?.serviceQuery || '').trim();
  return assessIssueBlastRadiusLive(issueKey, customQuery);
}

/**
 * Rovo MCP & Action Tool 2: audit-runbook-drift
 */
export async function auditRunbookDriftAction(payload) {
  const issueKey = String(payload?.issueKey || '').trim().toUpperCase();
  const serviceQuery = String(payload?.serviceQuery || '').trim();
  if (!issueKey && !serviceQuery) {
    return {
      error: 'Provide at least an issueKey or a serviceQuery to audit Confluence runbooks.',
    };
  }
  return auditRunbookDriftLive(issueKey, serviceQuery);
}

/**
 * Rovo MCP & Action Tool 3: record-release-gate
 */
export async function recordReleaseGateAction(payload) {
  const issueKey = String(payload?.issueKey || '').trim().toUpperCase();
  const decision = String(payload?.decision || 'HOLD').trim().toUpperCase();
  const rationale = String(payload?.rationale || '').trim();
  if (!issueKey) {
    return {
      error: 'Missing required input: issueKey.',
    };
  }
  return recordReleaseGateLive({
    issueKey,
    decision,
    rationale: rationale || 'Recorded via BlastGuard Rovo MCP tool.',
    postComment: true,
  });
}

/**
 * Rovo MCP & Action Tool 4: list-project-hotspots
 */
export async function listProjectHotspotsAction(payload) {
  const projectKey = String(payload?.projectKey || '').trim().toUpperCase();
  const limit = Number(payload?.limit) || 10;
  return listProjectHotspotsLive(projectKey, limit);
}
