# BlastGuard MCP — Jira Pre-Release Blast-Radius, Dependency & Confluence Runbook-Drift Gate

> **Atlassian Codegeist 2026 Submission**
> - **Primary Category:** Apps for Software Teams
> - **Bonus Prize Pool:** Best app with Atlassian MCP (`rovo:mcp` + `rovo:skill` + UI Kit 2)
> - **Runtime:** Atlassian Forge (`nodejs24.x` `arm64`, `@forge/react` v12 Native UI Kit, `@forge/api`, `@forge/kvs`)

---

## 1. Problem Statement

Software teams rarely cause outages because they cannot write code—they cause outages because **release risk context is fragmented** across tools:
1. Unresolved **blocking Jira dependencies** hidden two hops away.
2. **Stale or missing Confluence runbooks** that haven't been updated since the service architecture changed (or lack rollback instructions).
3. **Unfinished QA subtasks** and overloaded release owners juggling 8+ concurrent tickets.
4. **AI coding assistants** (Claude Code, Cursor, Antigravity, VS Code) merging pull requests and preparing releases with zero live visibility into Jira blast radius or Confluence operational readiness.

**BlastGuard MCP** closes this gap inside Jira **and** across every MCP-connected AI coding agent.

---

## 2. Architecture & Forge Modules

| Module Type | Key | Purpose |
|---|---|---|
| `rovo:mcp` | `blastguard-mcp-server` | Native Atlassian Rovo MCP server (`BlastGuard Release MCP`) exposing 4 permission-aware pre-release tools to external AI agents |
| `rovo:skill` | `blastguard-release-skill` | Native Forge Rovo Skill (`skills/blastguard-release-safety/SKILL.md`) guiding Rovo & coding agents through pre-release safety checks |
| `action` (×4) | `assess-blast-radius`, `audit-runbook-drift`, `record-release-gate`, `list-project-hotspots` | Typed GET/CREATE actions shared across Rovo MCP, Rovo Skills, and Rovo Chat |
| `jira:issuePanel` | `blastguard-issue-scorecard` | Interactive Native UI Kit 2 scorecard embedded on every Jira issue with 5-factor `HorizontalBarChart`, dependency table, Confluence runbook scanner, and Forge KVS Release Gate sign-off |
| `jira:globalPage` | `blastguard-command-center` | Project-wide Release Hotspot Radar (`BarChart` + `DynamicTable`), Release Gate Audit Ledger, and **1-Click Live Release Scenario Seeder** |

### Deterministic 5-Factor Blast-Radius Engine (`0–100`)

1. **Blocking & Coupled Jira Dependencies (`0–30 pts`):** Weighs open `Blocks` / `Causes` links (`14 pts` each) and open coupled links (`5 pts` each).
2. **Confluence Runbook & Rollback Drift (`0–25 pts`):** Audits linked/matched Confluence pages for missing runbooks (`25 pts`), staleness `> 45` days (`15 pts`), post-runbook Jira scope drift (`8 pts`), and missing rollback/feature-flag coverage (`10 pts`).
3. **Verification & Subtask Hygiene (`0–20 pts`):** Checks incomplete Jira subtasks, QA/staging verification evidence, and rollback notes.
4. **Priority & Production Surface Criticality (`0–15 pts`):** Combines Jira priority (`Highest`/`High`) with sensitive production surface keywords (`payment`, `ledger`, `oauth`, `migration`, `database`, `gateway`).
5. **Owner Workload & Bus Factor (`0–10 pts`):** Flags unassigned changes (`8 pts`) or overloaded owners carrying `5–8+` active open issues.

- **`0–39`:** `SAFE TO SHIP`
- **`40–69` (or 1 open blocker):** `REVIEW REQUIRED`
- **`70–100` (or 2+ open blockers):** `HOLD RELEASE`

---

## 3. Judge Quick-Start (Under 60 Seconds)

1. Install **BlastGuard MCP** onto your Jira Cloud / Rovo test site using the Forge Sharing Installation Link provided on Devpost.
2. In Jira, open **Apps -> BlastGuard Release Radar** (`jira:globalPage`).
3. If testing on an empty sandbox project, click **"Seed Live Release Scenario"** in the top-right corner — BlastGuard creates a realistic 4-issue linked payment release train (`Release v2.8` blocked by 2 database/OAuth issues + 1 low-risk verified feature-flag change).
4. Open the seeded release candidate issue to inspect the **BlastGuard Release Safety** issue panel (`jira:issuePanel`), explore the 4 tabs (*Risk Breakdown*, *Dependencies*, *Confluence Runbooks*, *Release Gate & MCP*), and record a Release Gate decision!
5. Connect Rovo or an external MCP client to `BlastGuard Release MCP` (`rovo:mcp`) and invoke `list-project-hotspots`, `assess-blast-radius`, `audit-runbook-drift`, and `record-release-gate`.

---

## 4. Local Verification & Deployment

```bash
# Run deterministic unit test suite (Node.js v24+)
npm test

# Validate Forge manifest, Rovo MCP tools, and Rovo Skill frontmatter/rules
forge lint

# Deploy & install to production
forge deploy --non-interactive -e production
forge install --non-interactive --site <your-site>.atlassian.net --product jira -e production
```

## License

MIT — see [LICENSE](./LICENSE).
