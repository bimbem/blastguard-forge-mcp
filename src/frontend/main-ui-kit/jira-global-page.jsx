import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  BarChart,
  Box,
  Button,
  ButtonGroup,
  CodeBlock,
  DynamicTable,
  EmptyState,
  Heading,
  Inline,
  Label,
  Lozenge,
  SectionMessage,
  Spinner,
  Stack,
  Strong,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  Text,
  Textfield,
} from '@forge/react';
import { invoke, NavigationTarget, router } from '@forge/bridge';

function verdictAppearance(verdict) {
  if (verdict === 'HOLD RELEASE') return 'removed';
  if (verdict === 'REVIEW REQUIRED') return 'moved';
  return 'success';
}

const GlobalPageApp = () => {
  const [dashboard, setDashboard] = useState(null);
  const [projectFilter, setProjectFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [seedBanner, setSeedBanner] = useState('');
  const [error, setError] = useState(null);

  const loadDashboard = async (projKey = '') => {
    setLoading(true);
    setError(null);
    try {
      const res = await invoke('getReleaseCommandCenter', { projectKey: projKey });
      setDashboard(res);
    } catch (err) {
      setError(err?.message || 'Unable to load BlastGuard Release Command Center.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard('');
  }, []);

  const handleSeedDemo = async () => {
    setSeeding(true);
    setError(null);
    setSeedBanner('');
    try {
      const res = await invoke('seedDemoScenario', { projectKey: projectFilter });
      setDashboard(res.dashboard);
      setSeedBanner(
        `Seeded live release scenario in project ${res.seeded.projectKey}: created ${res.seeded.createdKeys.join(
          ', '
        )} (open ${res.seeded.primaryDemoIssue} in Jira to inspect the interactive BlastGuard Issue Panel!).`
      );
    } catch (err) {
      setError(err?.message || 'Unable to seed demo scenario.');
    } finally {
      setSeeding(false);
    }
  };

  if (loading) {
    return (
      <Box padding="space.300">
        <Inline space="space.150" alignBlock="center">
          <Spinner size="large" />
          <Text>Scanning Jira release train hotspots and Confluence runbook coverage...</Text>
        </Inline>
      </Box>
    );
  }

  const hotspots = dashboard?.hotspots || [];
  const recentGates = dashboard?.recentGates || [];

  const barChartData = hotspots.slice(0, 10).map((item) => ({
    issue: item.issueKey,
    score: item.totalScore,
    verdict: item.verdict,
  }));

  const hotspotRows = hotspots.map((item) => ({
    key: item.issueKey,
    cells: [
      {
        key: 'key',
        content: (
          <Button
            appearance="default"
            spacing="compact"
            iconAfter="shortcut"
            onClick={() =>
              router.open({ target: NavigationTarget.Issue, issueKey: item.issueKey })
            }
          >
            {item.issueKey}
          </Button>
        ),
      },
      { key: 'summary', content: <Text>{item.summary}</Text> },
      {
        key: 'score',
        content: (
          <Lozenge appearance={verdictAppearance(item.verdict)} isBold>
            {`${item.totalScore} / 100`}
          </Lozenge>
        ),
      },
      {
        key: 'verdict',
        content: (
          <Lozenge appearance={verdictAppearance(item.verdict)}>
            {item.verdict}
          </Lozenge>
        ),
      },
      {
        key: 'blockers',
        content: (
          <Text>
            {`${item.dependencies.unresolvedBlockers.length} blocker(s) | Runbook: ${item.runbookAudit.status}`}
          </Text>
        ),
      },
      { key: 'owner', content: <Text>{item.assigneeName}</Text> },
    ],
  }));

  const gateRows = recentGates.map((g) => ({
    key: `${g.issueKey}-${g.recordedAt}`,
    cells: [
      {
        key: 'issue',
        content: (
          <Button
            appearance="default"
            spacing="compact"
            iconAfter="shortcut"
            onClick={() =>
              router.open({ target: NavigationTarget.Issue, issueKey: g.issueKey })
            }
          >
            {g.issueKey}
          </Button>
        ),
      },
      {
        key: 'decision',
        content: (
          <Lozenge
            appearance={
              g.decision === 'APPROVED'
                ? 'success'
                : g.decision === 'CONDITIONAL_WAIVER'
                ? 'moved'
                : 'removed'
            }
            isBold
          >
            {g.decision}
          </Lozenge>
        ),
      },
      { key: 'score', content: <Text>{`${g.scoreAtDecision} / 100`}</Text> },
      { key: 'rationale', content: <Text>{g.rationale}</Text> },
      { key: 'time', content: <Text>{g.recordedAt.slice(0, 19).replace('T', ' ')}</Text> },
    ],
  }));

  const mcpToolsDoc = `MCP Server Module : rovo:mcp (key: blastguard-mcp-server, name: "BlastGuard Release MCP")
Bundled Rovo Skill: rovo:skill (skills/blastguard-release-safety/SKILL.md)

Exposed MCP Tools:
  1. assess-blast-radius   (GET)    -> 5-factor blast-radius score (0-100), linked Jira blockers & Confluence runbook drift
  2. audit-runbook-drift   (GET)    -> Staleness (>45d), rollback coverage & scope-drift check across Confluence pages
  3. record-release-gate   (CREATE) -> Immutable Forge KVS release-gate sign-off + structured Jira audit comment
  4. list-project-hotspots (GET)    -> Ranked high-risk release hotspots across any Jira project key`;

  return (
    <Box padding="space.300">
      <Stack space="space.250">
        <Inline spread="space-between" alignBlock="center" shouldWrap>
          <Stack space="space.050">
            <Heading size="large">BlastGuard MCP — Pre-Release Safety Command Center</Heading>
            <Text>
              Live Jira dependency blast-radius scoring, Confluence runbook-drift detection, and Atlassian Rovo MCP tools for AI coding agents.
            </Text>
          </Stack>
          <ButtonGroup>
            <Button
              appearance="primary"
              isDisabled={seeding}
              onClick={handleSeedDemo}
            >
              {seeding ? 'Seeding Demo Issues...' : 'Seed Live Release Scenario'}
            </Button>
            <Button onClick={() => loadDashboard(projectFilter)}>Refresh Scan</Button>
          </ButtonGroup>
        </Inline>

        {error && (
          <SectionMessage title="Command Center Notice" appearance="error">
            <Text>{error}</Text>
          </SectionMessage>
        )}

        {seedBanner && (
          <SectionMessage title="Live Release Scenario Created" appearance="confirmation">
            <Text>{seedBanner}</Text>
          </SectionMessage>
        )}

        <SectionMessage
          title={`Release Train Snapshot (${dashboard?.projectKey || 'ALL'}): ${
            dashboard?.totalEvaluated || 0
          } Issues Evaluated | Average Blast Radius: ${dashboard?.avgScore || 0}/100`}
          appearance={
            (dashboard?.counts?.hold || 0) > 0
              ? 'warning'
              : 'information'
          }
        >
          <Inline space="space.150" alignBlock="center" shouldWrap>
            <Lozenge appearance="removed" isBold>
              {`HOLD RELEASE: ${dashboard?.counts?.hold || 0}`}
            </Lozenge>
            <Lozenge appearance="moved" isBold>
              {`REVIEW REQUIRED: ${dashboard?.counts?.review || 0}`}
            </Lozenge>
            <Lozenge appearance="success" isBold>
              {`SAFE TO SHIP: ${dashboard?.counts?.safe || 0}`}
            </Lozenge>
          </Inline>
        </SectionMessage>

        <Inline space="space.100" alignBlock="end">
          <Box>
            <Label labelFor="project-key-filter">Filter by Jira Project Key (optional)</Label>
            <Textfield
              id="project-key-filter"
              placeholder="e.g. KAN, PAY, CORE (blank = all)"
              value={projectFilter}
              onChange={(e) => setProjectFilter(e.target.value)}
            />
          </Box>
          <Button onClick={() => loadDashboard(projectFilter)}>Apply Filter</Button>
        </Inline>

        <Tabs id="blastguard-global-tabs">
          <TabList>
            <Tab>Release Hotspot Radar</Tab>
            <Tab>Release Gate Audit Ledger</Tab>
            <Tab>Rovo MCP & Skill Spec</Tab>
          </TabList>

          <TabPanel>
            <Box paddingBlockStart="space.200">
              {hotspots.length === 0 ? (
                <EmptyState
                  header="No Jira issues found yet on this site"
                  description="Click 'Seed Live Release Scenario' above to create a realistic 4-issue linked payment release train and inspect live BlastGuard scoring."
                  primaryAction={
                    <Button
                      appearance="primary"
                      isDisabled={seeding}
                      onClick={handleSeedDemo}
                    >
                      Seed Live Release Scenario
                    </Button>
                  }
                />
              ) : (
                <Stack space="space.250">
                  <BarChart
                    title="Top Jira Release Hotspots by Blast-Radius Score (0-100)"
                    subtitle="Scores >= 70 trigger HOLD RELEASE; scores 40-69 require engineering lead review"
                    height={280}
                    data={barChartData}
                    xAccessor="issue"
                    yAccessor="score"
                    colorAccessor="verdict"
                  />
                  <DynamicTable
                    head={{
                      cells: [
                        { key: 'key', content: 'Issue' },
                        { key: 'summary', content: 'Summary' },
                        { key: 'score', content: 'Blast Radius' },
                        { key: 'verdict', content: 'Release Verdict' },
                        { key: 'blockers', content: 'Blockers & Runbook Drift' },
                        { key: 'owner', content: 'Owner' },
                      ],
                    }}
                    rows={hotspotRows}
                  />
                </Stack>
              )}
            </Box>
          </TabPanel>

          <TabPanel>
            <Box paddingBlockStart="space.200">
              {gateRows.length === 0 ? (
                <SectionMessage title="No Release Gates Recorded Yet" appearance="information">
                  <Text>
                    Open any Jira issue panel or invoke the record-release-gate MCP tool from Rovo / Claude Code / Antigravity to log an auditable release decision.
                  </Text>
                </SectionMessage>
              ) : (
                <DynamicTable
                  head={{
                    cells: [
                      { key: 'issue', content: 'Issue' },
                      { key: 'decision', content: 'Gate Decision' },
                      { key: 'score', content: 'Score at Gate' },
                      { key: 'rationale', content: 'Rationale' },
                      { key: 'time', content: 'Recorded (UTC)' },
                    ],
                  }}
                  rows={gateRows}
                />
              )}
            </Box>
          </TabPanel>

          <TabPanel>
            <Box paddingBlockStart="space.200">
              <Stack space="space.150">
                <Heading size="medium">Atlassian Rovo MCP Server & Native Skill Architecture</Heading>
                <Text>
                  BlastGuard exposes its pre-release intelligence natively through Forge rovo:mcp and rovo:skill modules so external AI coding assistants verify Jira dependency chains and Confluence runbook freshness before merging or deploying code.
                </Text>
                <CodeBlock language="yaml" text={mcpToolsDoc} />
              </Stack>
            </Box>
          </TabPanel>
        </Tabs>
      </Stack>
    </Box>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <GlobalPageApp />
  </React.StrictMode>
);
