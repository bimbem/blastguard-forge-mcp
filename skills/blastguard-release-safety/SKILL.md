---
name: blastguard-release-safety
description: Evaluate Jira pre-release blast radius, unresolved dependency blockers, and Confluence runbook drift before merging code, deploying services, or signing off production releases.
license: MIT
compatibility: Works with Atlassian Rovo, Atlassian Rovo MCP clients, Claude Code, Cursor, VS Code, and Antigravity.
allowed-tools: assess-blast-radius audit-runbook-drift record-release-gate list-project-hotspots
---

# BlastGuard Pre-Release Safety Skill

Use this skill whenever an engineer, release manager, or AI coding agent prepares to merge a feature branch, cut a release candidate, or approve a production deployment tied to Jira and Confluence.

## Standard Pre-Release Verification Workflow

1. **Scan Project Hotspots Before Cutting a Release**
   - Call `list-project-hotspots` with the target `projectKey` to surface the highest blast-radius issues currently open in the sprint or release train.
   - Review any issue scoring `>= 45` (`REVIEW REQUIRED`) or `>= 70` (`HOLD RELEASE`) before proceeding.

2. **Inspect Issue-Level Blast Radius & Blockers**
   - Call `assess-blast-radius` with the exact Jira `issueKey` (for example, `PAY-101`).
   - Inspect all five weighted risk dimensions:
     - Blocking & coupled Jira issue dependencies (`0-30`)
     - Confluence operational runbook drift (`0-25`)
     - Verification & QA subtask hygiene (`0-20`)
     - Change priority & production criticality (`0-15`)
     - Assignee workload & bus-factor concentration (`0-10`)

3. **Verify Operational Runbook & Rollback Readiness**
   - Call `audit-runbook-drift` with `issueKey` (and optional `serviceQuery`) to inspect linked or matching Confluence pages.
   - Confirm that at least one runbook has been updated within `45` days and includes explicit rollback and verification steps.

4. **Record an Auditable Release Gate Decision**
   - Once blockers are cleared (or an explicit engineering lead waiver is authorized), call `record-release-gate` with `issueKey`, `decision` (`APPROVED`, `CONDITIONAL_WAIVER`, or `HOLD`), and a concise plain-English `rationale`.
   - Never pass `APPROVED` automatically when `HOLD RELEASE` blockers remain unresolved unless a human operator explicitly instructs a `CONDITIONAL_WAIVER` with documented mitigation.
