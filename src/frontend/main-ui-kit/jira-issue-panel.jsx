import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Badge,
  Box,
  Button,
  ButtonGroup,
  CodeBlock,
  DynamicTable,
  Heading,
  HelperMessage,
  HorizontalBarChart,
  Inline,
  Label,
  Lozenge,
  ProgressBar,
  SectionMessage,
  Select,
  Spinner,
  Stack,
  Strong,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  Tag,
  TagGroup,
  Text,
  TextArea,
  Textfield,
} from '@forge/react';
import { invoke, NavigationTarget, router } from '@forge/bridge';

function getVerdictAppearance(verdict) {
  if (verdict === 'HOLD RELEASE') return 'removed';
  if (verdict === 'REVIEW REQUIRED') return 'moved';
  return 'success';
}

function getSectionAppearance(verdict) {
  if (verdict === 'HOLD RELEASE') return 'error';
  if (verdict === 'REVIEW REQUIRED') return 'warning';
  return 'confirmation';
}

const DECISION_OPTIONS = [
  { label: 'APPROVED — Safe to deploy to production', value: 'APPROVED' },
  { label: 'CONDITIONAL_WAIVER — Approved with mitigation plan', value: 'CONDITIONAL_WAIVER' },
  { label: 'HOLD — Block release until risks are resolved', value: 'HOLD' },
];

const IssuePanelApp = () => {
  const [scorecard, setScorecard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [customQuery, setCustomQuery] = useState('');
  const [decisionOption, setDecisionOption] = useState(DECISION_OPTIONS[2]);
  const [rationale, setRationale] = useState('');
  const [savingGate, setSavingGate] = useState(false);
  const [gateSuccessMsg, setGateSuccessMsg] = useState('');

  const loadScorecard = async (queryOverride = '') => {
    setLoading(true);
    setError(null);
    try {
      const result = await invoke('getIssueScorecard', { customQuery: queryOverride });
      setScorecard(result);
      if (result.verdict === 'SAFE TO SHIP') {
        setDecisionOption(DECISION_OPTIONS[0]);
      } else if (result.verdict === 'REVIEW REQUIRED') {
        setDecisionOption(DECISION_OPTIONS[1]);
      } else {
        setDecisionOption(DECISION_OPTIONS[2]);
      }
    } catch (err) {
      setError(err?.message || 'Unable to compute BlastGuard pre-release scorecard.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadScorecard();
  }, []);

  const handleSaveGate = async () => {
    if (!scorecard) return;
    setSavingGate(true);
    setGateSuccessMsg('');
    try {
      const updated = await invoke('recordGateDecision', {
        issueKey: scorecard.issueKey,
        decision: decisionOption?.value || 'HOLD',
        rationale:
          rationale.trim() ||
          `Release gate ${decisionOption?.value || 'HOLD'} recorded at Blast-Radius score ${scorecard.totalScore}/100.`,
        postComment: true,
      });
      setScorecard(updated);
      setRationale('');
      setGateSuccessMsg(
        `Saved ${decisionOption?.value || 'HOLD'} release gate to Forge Storage & posted Jira audit comment.`
      );
    } catch (err) {
      setError(err?.message || 'Failed to record release gate.');
    } finally {
      setSavingGate(false);
    }
  };

  if (loading) {
    return (
      <Stack space="space.150">
        <Inline space="space.100" alignBlock="center">
          <Spinner size="medium" />
          <Text>Analyzing Jira dependency blast radius and Confluence runbook drift...</Text>
        </Inline>
      </Stack>
    );
  }

  if (error) {
    return (
      <Stack space="space.150">
        <SectionMessage title="BlastGuard Assessment Error" appearance="error">
          <Text>{error}</Text>
        </SectionMessage>
        <Button onClick={() => loadScorecard(customQuery)}>Retry Analysis</Button>
      </Stack>
    );
  }

  if (!scorecard) return null;

  const chartData = scorecard.factors.map((f) => ({
    factor: f.label,
    points: f.score,
    category: f.score >= f.maxScore * 0.6 ? 'High Risk' : 'Controlled',
  }));

  const factorRows = scorecard.factors.map((f) => ({
    key: f.id,
    cells: [
      { key: 'label', content: <Strong>{f.label}</Strong> },
      {
        key: 'score',
        content: (
          <Lozenge
            appearance={
              f.score >= f.maxScore * 0.6
                ? 'removed'
                : f.score > 0
                ? 'moved'
                : 'success'
            }
          >
            {`${f.score} / ${f.maxScore}`}
          </Lozenge>
        ),
      },
      { key: 'detail', content: <Text>{f.detail}</Text> },
    ],
  }));

  const blockerItems = [
    ...scorecard.dependencies.unresolvedBlockers,
    ...scorecard.dependencies.unresolvedCoupled,
  ];

  const dependencyRows = blockerItems.map((dep) => ({
    key: dep.key,
    cells: [
      {
        key: 'issue',
        content: (
          <Button
            appearance="default"
            spacing="compact"
            iconAfter="shortcut"
            onClick={() =>
              router.open({ target: NavigationTarget.Issue, issueKey: dep.key })
            }
          >
            {dep.key}
          </Button>
        ),
      },
      { key: 'rel', content: <Lozenge appearance="removed">{dep.relation}</Lozenge> },
      { key: 'status', content: <Text>{dep.status}</Text> },
      { key: 'summary', content: <Text>{dep.summary}</Text> },
    ],
  }));

  const runbookRows = (scorecard.runbookAudit?.pages || []).map((page) => ({
    key: page.id,
    cells: [
      { key: 'title', content: <Strong>{page.title}</Strong> },
      {
        key: 'age',
        content: (
          <Lozenge appearance={page.isStale ? 'removed' : 'success'}>
            {`${page.daysOld}d old`}
          </Lozenge>
        ),
      },
      {
        key: 'rollback',
        content: (
          <Lozenge appearance={page.hasRollback ? 'success' : 'moved'}>
            {page.hasRollback ? 'Rollback Found' : 'No Rollback Keyword'}
          </Lozenge>
        ),
      },
    ],
  }));

  const mcpSnippet = `# Ask Claude Code, Cursor, Antigravity, or Rovo via BlastGuard Rovo MCP:
"Run assess-blast-radius and audit-runbook-drift for Jira issue ${scorecard.issueKey}.
If the verdict is HOLD RELEASE, list every blocking issue and missing rollback check before merging."`;

  return (
    <Stack space="space.200">
      <SectionMessage
        title={`Blast-Radius Score: ${scorecard.totalScore} / 100 — ${scorecard.verdict}`}
        appearance={getSectionAppearance(scorecard.verdict)}
      >
        <Stack space="space.100">
          <Inline space="space.100" alignBlock="center" shouldWrap>
            <Lozenge appearance={getVerdictAppearance(scorecard.verdict)} isBold>
              {scorecard.verdict}
            </Lozenge>
            <Lozenge appearance="new">{`Priority: ${scorecard.priorityName}`}</Lozenge>
            <Lozenge appearance="default">{`Owner: ${scorecard.assigneeName}`}</Lozenge>
            <Lozenge
              appearance={
                scorecard.runbookAudit.status === 'ALIGNED' ? 'success' : 'moved'
              }
            >
              {`Runbook: ${scorecard.runbookAudit.status}`}
            </Lozenge>
          </Inline>
          <ProgressBar
            ariaLabel="Blast radius score progress"
            value={Math.min(1, Math.max(0, scorecard.totalScore / 100))}
          />
          {scorecard.latestGate ? (
            <Text>
              <Strong>Latest Release Gate:</Strong>{' '}
              {`${scorecard.latestGate.decision} (recorded at score ${scorecard.latestGate.scoreAtDecision}/100) — "${scorecard.latestGate.rationale}"`}
            </Text>
          ) : (
            <Text>No formal release-gate sign-off recorded yet for this issue.</Text>
          )}
        </Stack>
      </SectionMessage>

      {scorecard.criticalSurfaces.length > 0 && (
        <Inline space="space.100" alignBlock="center" shouldWrap>
          <Strong>Detected Production Surfaces:</Strong>
          <TagGroup>
            {scorecard.criticalSurfaces.map((surf) => (
              <Tag key={surf} text={surf} color="red" />
            ))}
          </TagGroup>
        </Inline>
      )}

      <Tabs id="blastguard-issue-tabs">
        <TabList>
          <Tab>Risk Breakdown</Tab>
          <Tab>
            Dependencies{' '}
            <Badge appearance="important">{blockerItems.length}</Badge>
          </Tab>
          <Tab>Confluence Runbooks</Tab>
          <Tab>Release Gate & MCP</Tab>
        </TabList>

        <TabPanel>
          <Box paddingBlockStart="space.150">
            <Stack space="space.200">
              <HorizontalBarChart
                title="5-Factor Blast-Radius Contribution"
                subtitle="Weighted risk points across dependencies, runbooks, QA hygiene, criticality, and owner load"
                height={240}
                data={chartData}
                xAccessor="factor"
                yAccessor="points"
                colorAccessor="category"
              />
              <DynamicTable
                head={{
                  cells: [
                    { key: 'label', content: 'Risk Dimension' },
                    { key: 'score', content: 'Points' },
                    { key: 'detail', content: 'Live Finding' },
                  ],
                }}
                rows={factorRows}
              />
              <Box>
                <Heading size="small">Actionable Pre-Release Checklist</Heading>
                <Stack space="space.075">
                  {scorecard.recommendations.map((rec, idx) => (
                    <Text key={`rec-${idx}`}>{`${idx + 1}. ${rec}`}</Text>
                  ))}
                </Stack>
              </Box>
            </Stack>
          </Box>
        </TabPanel>

        <TabPanel>
          <Box paddingBlockStart="space.150">
            <Stack space="space.150">
              {dependencyRows.length === 0 ? (
                <SectionMessage
                  title="Zero Unresolved Linked Dependencies"
                  appearance="confirmation"
                >
                  <Text>
                    {`All ${scorecard.dependencies.resolvedDependencies.length} linked Jira issue(s) are either completed or non-blocking.`}
                  </Text>
                </SectionMessage>
              ) : (
                <DynamicTable
                  head={{
                    cells: [
                      { key: 'issue', content: 'Issue Key' },
                      { key: 'rel', content: 'Relationship' },
                      { key: 'status', content: 'Current Status' },
                      { key: 'summary', content: 'Summary' },
                    ],
                  }}
                  rows={dependencyRows}
                />
              )}
            </Stack>
          </Box>
        </TabPanel>

        <TabPanel>
          <Box paddingBlockStart="space.150">
            <Stack space="space.150">
              <SectionMessage
                title={`Runbook Drift Status: ${scorecard.runbookAudit.status}`}
                appearance={
                  scorecard.runbookAudit.status === 'ALIGNED'
                    ? 'confirmation'
                    : 'warning'
                }
              >
                <Text>{scorecard.runbookAudit.summary}</Text>
              </SectionMessage>

              <Stack space="space.100">
                <Label labelFor="runbook-search-input">
                  Filter or Match Confluence Runbook by Service Keyword
                </Label>
                <Inline space="space.100" alignBlock="center">
                  <Textfield
                    id="runbook-search-input"
                    placeholder="e.g. checkout, ledger, oauth, gateway"
                    value={customQuery}
                    onChange={(e) => setCustomQuery(e.target.value)}
                  />
                  <Button
                    appearance="primary"
                    onClick={() => loadScorecard(customQuery)}
                  >
                    Re-Scan Runbooks
                  </Button>
                </Inline>
              </Stack>

              {runbookRows.length > 0 && (
                <DynamicTable
                  head={{
                    cells: [
                      { key: 'title', content: 'Confluence Runbook Page' },
                      { key: 'age', content: 'Freshness' },
                      { key: 'rollback', content: 'Rollback Coverage' },
                    ],
                  }}
                  rows={runbookRows}
                />
              )}
            </Stack>
          </Box>
        </TabPanel>

        <TabPanel>
          <Box paddingBlockStart="space.150">
            <Stack space="space.200">
              {gateSuccessMsg && (
                <SectionMessage title="Release Gate Recorded" appearance="confirmation">
                  <Text>{gateSuccessMsg}</Text>
                </SectionMessage>
              )}

              <Stack space="space.100">
                <Heading size="small">Record Auditable Release Gate Sign-Off</Heading>
                <Label labelFor="gate-decision-select">Release Gate Decision</Label>
                <Select
                  inputId="gate-decision-select"
                  options={DECISION_OPTIONS}
                  value={decisionOption}
                  onChange={(val) => setDecisionOption(val)}
                />
                <Label labelFor="gate-rationale-input">
                  Engineering Lead Rationale & Mitigation Notes
                </Label>
                <TextArea
                  id="gate-rationale-input"
                  placeholder="Explain why this change is safe to deploy, what canary/feature flag covers rollback, or why release is held..."
                  value={rationale}
                  onChange={(e) => setRationale(e.target.value)}
                />
                <HelperMessage>
                  Persists an immutable audit record in Forge Storage and posts a structured gate comment on {scorecard.issueKey}.
                </HelperMessage>
                <ButtonGroup>
                  <Button
                    appearance="primary"
                    isDisabled={savingGate}
                    onClick={handleSaveGate}
                  >
                    {savingGate ? 'Recording Gate...' : 'Save Release Gate & Comment'}
                  </Button>
                  <Button onClick={() => loadScorecard(customQuery)}>
                    Refresh Scorecard
                  </Button>
                </ButtonGroup>
              </Stack>

              <Stack space="space.100">
                <Heading size="small">Atlassian Rovo MCP Agent Invocation</Heading>
                <Text>
                  External coding agents connected via Atlassian Rovo MCP automatically inherit your Jira & Confluence permissions and can invoke BlastGuard tools directly from your IDE:
                </Text>
                <CodeBlock language="bash" text={mcpSnippet} />
              </Stack>
            </Stack>
          </Box>
        </TabPanel>
      </Tabs>
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <IssuePanelApp />
  </React.StrictMode>
);
