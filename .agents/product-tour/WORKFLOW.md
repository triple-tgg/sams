# Mandatory Execution Workflow

Applies to every developer and coding agent, for every feature implementation, modification,
removal or refactoring — including changes to UI components, routes, forms/validation,
business logic, workflows, status transitions, roles/permissions, feature flags and
responsive layout.

```mermaid
flowchart TD
    A[Developer or Coding Agent] --> B[Feature Implementation]
    B --> C[Detect Git Changes]
    C --> D[Product Tour Agent]
    D --> E[Analyze Changed Features]
    E --> F[Identify Affected Tutorials]
    F --> G{Tutorial Impact?}

    G -->|No| H[Record No Impact]
    G -->|Yes| I[Create or Update Tutorial]

    I --> J[Validate Targets]
    J --> K[Validate Workflow and Permissions]
    K --> L[Update Tutorial Version]

    H --> M[Run Relevant Tests]
    L --> M

    M --> N{Tests Passed?}

    N -->|No| O[Repair or Report Blocker]
    O --> M

    N -->|Yes| P[Generate Change Report]
    P --> Q[Human Review]
    Q --> R{Approved?}

    R -->|No| S[Revise Implementation]
    S --> D

    R -->|Yes| T[Merge and Release]
```

## Execution sequence

| # | Step | How |
|---|---|---|
| 1 | Read agent instructions | AGENT.md, this file, RULES.md |
| 2 | Inspect git diff | `git diff origin/main...` + `npm run tutorial:impact` (merge-base → working tree, includes untracked files) |
| 3 | Identify changed files | impact output "Files"; `git status` |
| 4 | Identify changed features | Read the changed code — what does the user now see or do differently? |
| 5 | Identify affected modules | Module of each file (`app/[locale]/(protected)/<module>/…`, `components/<area>/…`) |
| 6 | Resolve related tutorials | impact output (definition, related files, routes, targets, permission codes, texts) |
| 7 | Analyse tutorial impact | **Semantic review**: read the tutorial steps/texts against the new behaviour. The script only says what *may* be affected. |
| 8 | Create / update tutorial when required | `lib/tutorials/tours/<module>/<id>.ts`, `messages/en.json › Tutorials.<id>`, `data-tour` targets |
| 9 | Validate targets | `npm run tutorial:validate` |
| 10 | Validate business workflow | Steps follow the real order; cross-page routes exist; completion conditions match the real form/validation |
| 11 | Validate roles & permissions | Tutorial/step `permissions` match the guards on the page (`PermissionActionGuard`, `ROUTE_PERMISSION_MAP`) |
| 12 | Update tutorial version | PATCH / MINOR / MAJOR (RULES.md §Versioning); add a `changelog` entry; set `since` on new/changed steps |
| 13 | Execute automated tests | `npm run tutorial:check` (validate + types + tests + strict impact); browser checks when UI changed (TESTING.md) |
| 14 | Generate Tutorial Change Report | `npm run tutorial:report -- --mode <MODE> --out reports/tutorial-change-report.md`, then complete every "TO COMPLETE" section |
| 15 | Submit for review | Attach the report to the merge request. Never merge or deploy. |

If there is **no impact**, report **No Tutorial Impact** with the evidence (impact output) and
the reason — and do not touch tutorials unnecessarily.

If a blocker cannot be fixed, stop retrying when there is no progress and report it clearly
(what, where, what was tried, what is needed).

## Automatic change detection — expected behaviour

The impact script (`lib/tutorials/impact.ts`) links each tutorial to its definition file,
`relatedSourceFiles`, routes (page, files under it, parent layouts/providers), `data-tour`
targets, menu-permission codes and `Tutorials.*` texts. File names or timestamps alone are
never proof that a tutorial is still correct — always combine with semantic review.

| Change type | Expected action |
|---|---|
| New feature / new page | Decide whether a tutorial, Feature Introduction or What's New is needed (impact lists it under "Changed UI with no tutorial linked"). |
| Changed UI | Check target, placement and content. |
| Changed form / validation | Check fields, validation text and completion conditions. Reuse the form's Zod schema; never re-implement business validation. |
| Changed workflow / status transition | Check step order and cross-page navigation. |
| Changed route | Update `entryRoute` / step `route`; validation fails on missing pages. |
| Changed permission | Check tutorial visibility and the actions it highlights. |
| Changed feature flag | Check `featureFlags`. |
| Responsive layout change | Check `responsiveTargets`. |
| Removed / renamed feature | Set the tutorial `status` to `deprecated` or `archived` (do not delete — strict impact fails on deletion), or update it. |
| New release | Create / update What's New for user-facing changes. |

Impact states: `updated` (definition/texts changed — check the bump), `review-required`
(affected, not updated — update or record No Impact with a reason), `check-recommended`
(only shared UI / engine changed — smoke-test), `no-impact`.

Blocking with `--strict`: definition changed without a version bump; version downgrade;
tutorial deleted; high-severity impact (target removed, page deleted, permission mapping
changed) on a tutorial that was not updated.

## Continuous maintenance triggers

| When | Mechanism | Status |
|---|---|---|
| During development | Root `AGENTS.md` rule → every coding agent reviews tutorial impact before closing work; Claude Code subagent `product-tour` | Instruction-based (no runtime enforcement) |
| Before commit | `.githooks/pre-commit` runs `tutorial:validate` when relevant files are staged | Opt-in: `git config core.hooksPath .githooks` (tested locally) |
| Merge request | `.gitlab-ci.yml` → `tutorial:validate` + `tutorial:impact` (strict) + change report artifact | Created, **not yet run on GitLab** |
| Before merge | Reviewer reads the change report; GitLab "Pipelines must succeed" makes the gate blocking | Project setting to enable |
| Before release | Tag pipeline → validate + tests + audit | Created, not yet run |
| Scheduled audit | Schedule with variable `TUTORIAL_AUDIT=true` | Needs a schedule approved by the team |
| Manual | `npm run tutorial:*`, GitLab "Run pipeline", or ask the `product-tour` agent | Available |

Automatic AI-agent invocation (patch / MR generation in CI) is **not installed** — see
README.md §Automation for what it needs. Never claim it runs.

## Tutorial Change Report (required for every run)

`npm run tutorial:report` fills every deterministic section; complete the rest by hand.
Separate verified facts from proposals and from things not checked.

```markdown
# Tutorial Change Report
## Executive Summary
## Working Mode
## Changed Features
## Affected Modules
## Affected Tutorials
## Tutorial Impact Analysis
## Created Tutorials
## Updated Tutorials
## Deprecated Tutorials
## Files Created
## Files Modified
## Version Changes
## Validation Results
## Automated Test Results        (Passed / Failed / Skipped / Not Executed)
## Risks & Limitations
## Blockers
## Pending Approval
## Recommended Next Actions
```

No impact → state **No Tutorial Impact** with evidence and reasons.
