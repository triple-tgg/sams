# Product Tour — Setup, Usage, Maintenance

Tutorials for SAMS built on **NextStep.js 2.3.0**. Agent definition: [AGENT.md](AGENT.md).

## Setup

Already installed: `nextstepjs@^2.3.0`, `motion@^11.18.2` (peer of nextstepjs; same major as
the app's `framer-motion`). Nothing else is required.

Optional environment variables:

| Variable | Default | Effect |
|---|---|---|
| `NEXT_PUBLIC_TUTORIAL_AUTO_START` | off | `true` → first-visit tutorials start by themselves once per user |
| `NEXT_PUBLIC_TUTORIAL_FLAGS` | empty | comma-separated feature flags that tutorials may require |

Optional pre-commit check (per clone): `git config core.hooksPath .githooks`.

## Usage (end users)

Header → graduation-cap icon **Tutorials**: tutorials for this page first, then others.
Badges: New, In progress (Resume), Completed (Replay), What's new (only changed steps),
Updated (major change → full tour). A dot on the icon means something new.

## Add a tutorial (CREATE)

1. Read the page code. Write down what the user really sees and can do, and the guards
   (`PermissionActionGuard`, `ROUTE_PERMISSION_MAP`).
2. Add `data-tour="<module>.<feature>.<element>"` to the elements (literal attribute; keep CRLF
   files CRLF).
3. Create `lib/tutorials/tours/<module>/<id>.ts` (copy `flight/flight-list-introduction.ts`):
   metadata, `relatedSourceFiles`, permissions, steps, `version: "1.0.0"`, changelog.
4. Add texts to `messages/en.json › Tutorials.<id>` (`title`, `description`,
   `steps.<stepId>.title/content`).
5. Register it in `lib/tutorials/registry.ts`.
6. `npm run tutorial:check`, then test it in the browser (TESTING.md).
7. `npm run tutorial:report -- --mode CREATE --out reports/tutorial-change-report.md`.

Interactive step: `requiredAction: { completion: { type: "click" | "input-value" |
"element-visible" | "route", … }, safety: "read-only", autoAdvance? }` — read RULES.md §5 first.

## Maintain (UPDATE / REPAIR / RELEASE)

- Every change: follow [WORKFLOW.md](WORKFLOW.md); `npm run tutorial:impact` shows what to review.
- Broken target: `npm run tutorial:validate` names the tutorial/step and the missing `data-tour`.
- Removed feature: set `status: "deprecated"` / `"archived"`; do not delete the file.
- Release: `npm run tutorial:audit`; add What's New (`type: "whats-new"`, steps with `since`) or
  bump MINOR with `since` on new steps of an existing tutorial.

## Automation status (verified 2026-12-21)

| Mechanism | State |
|---|---|
| Root `AGENTS.md` rule for all coding agents | Installed (instruction only — not enforced at runtime) |
| Claude Code subagent `.claude/agents/product-tour.md` | Installed — run by asking Claude Code to use the `product-tour` agent |
| Deterministic scripts `tutorial:validate/impact/audit/report/check` | Installed and run locally |
| Pre-commit hook `.githooks/pre-commit` | Installed, opt-in; tested locally (blocks a removed target) |
| GitLab CI `.gitlab-ci.yml` (MR / tag / schedule / manual) | Created — **not yet run on GitLab** |
| AI agent in CI (auto patch / MR) | **Not installed** |

To finish the CI setup (team / GitLab maintainer):

1. Push the branch and open an MR; confirm `tutorial:validate` and `tutorial:impact` run and pass
   (runners must be available to the project; image `node:22-bookworm`).
2. Settings → Merge requests → enable **Pipelines must succeed** to make the gate blocking.
3. Optional: CI/CD → Schedules → new schedule (e.g. weekly) with variable `TUTORIAL_AUDIT=true`.
4. The pipeline needs no secrets and calls no AI service.

To add an AI agent runtime later (needs approval): a manual GitLab job running Claude Code in
headless mode (`claude -p "…use .agents/product-tour… on this MR…"`) with a **masked,
protected** `ANTHROPIC_API_KEY` CI variable, a GitLab project access token limited to
creating branches/MRs (never pushing to protected branches, never merging), and a policy on
what source code may be sent to the AI service. Its output must be a patch / MR for human
review only.
