import Resolver from '@forge/resolver';
import {
  assessIssueBlastRadiusLive,
  recordReleaseGateLive,
} from '../services/atlassianDataService.js';

const resolver = new Resolver();

resolver.define('getIssueScorecard', async (req) => {
  const issueKey =
    req?.payload?.issueKey ||
    req?.context?.extension?.issue?.key;
  if (!issueKey) {
    throw new Error('No Jira issue key found in panel context.');
  }
  const customQuery = req?.payload?.customQuery || '';
  return assessIssueBlastRadiusLive(issueKey, customQuery);
});

resolver.define('recordGateDecision', async (req) => {
  const issueKey =
    req?.payload?.issueKey ||
    req?.context?.extension?.issue?.key;
  const { decision, rationale, postComment = true } = req?.payload || {};
  await recordReleaseGateLive({
    issueKey,
    decision,
    rationale,
    postComment,
  });
  return assessIssueBlastRadiusLive(issueKey);
});

export const handler = resolver.getDefinitions();
