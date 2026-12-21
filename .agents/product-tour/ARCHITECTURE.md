# Tutorial System Architecture

```text
Next.js Application  (app/[locale]/(protected)/layout.tsx)
        |
Global Tutorial Provider        components/tutorials/tutorial-provider.tsx  (NextStepProvider)
        |
Tutorial Manager                same file: start/resume/what's-new, progress, recovery, auto-start
        |
Tutorial Registry               lib/tutorials/registry.ts
        |
NextStep.js Engine              <NextStep> + useNextAdapter (nextstepjs 2.3.0)
        |
Custom React Tutorial Card      components/tutorials/tutorial-card.tsx (+ use-step-target.ts)
        |
Module Tutorial Configurations  lib/tutorials/tours/<module>/*.ts  + messages/en.json › Tutorials
        |
Permission & Progress Services  lib/tutorials/access.ts, progress.ts, versioning.ts
        |
Validation & Automated Testing  lib/tutorials/validators/*, impact.ts, *.test.ts, scripts/tutorials/*
```

## Source layout (adapted to this repo — there is no `src/`)

The spec's `src/features/tutorials/` is split to follow the project convention (pure logic in
`lib/`, React in `components/`, tests only under `lib/**/*.test.ts` per `vitest.config.ts`):

| Spec folder | Here |
|---|---|
| types/ | `lib/tutorials/types.ts` |
| registry/ | `lib/tutorials/registry.ts` |
| tours/<module>/ | `lib/tutorials/tours/<module>/` (`app/`, `flight/`) |
| permissions/ | `lib/tutorials/access.ts` |
| services/ (progress, versioning) | `lib/tutorials/progress.ts`, `versioning.ts` |
| utils/ | `lib/tutorials/targets.ts`, `paths.ts`, `adapter.ts` (internal → NextStep) |
| validators/ | `lib/tutorials/validators/static.ts` (pure), `source-scan.ts` (Node only) |
| — (impact) | `lib/tutorials/impact.ts` |
| tests/ | `lib/tutorials/*.test.ts` |
| providers/, hooks/ | `components/tutorials/tutorial-provider.tsx`, `tutorial-context.ts`, `use-step-target.ts` |
| components/tutorial-card | `components/tutorials/tutorial-card.tsx` |
| components/tutorial-launcher, tutorial-progress, whats-new | `components/tutorials/tutorial-launcher.tsx` (list, progress badges, What's New, replay/resume) |
| scripts/tutorials/{audit,impact,validate,report}.ts | same, + `shared.ts`; run with vite-node via `npm run tutorial:*` |
| .github/workflows/tutorial-check.yml | `.gitlab-ci.yml` (the project is on GitLab) |

## Runtime flow

1. `TutorialProvider` sits inside `PermissionGuard` (needs loaded permissions) and wraps header,
   sidebar and content of every protected page. The fullscreen timeline route is outside.
2. The launcher (header, `data-tour="app.header.tutorials"`) lists `availableTutorials()` —
   active, feature flags on (`NEXT_PUBLIC_TUTORIAL_FLAGS`), permission rule passes, entry route
   accessible, ≥1 visible step — with progress/version state.
3. `start()` builds a run with `buildTutorialRun()`: drops steps the user may not see, picks
   responsive targets for the current width, adds locale-prefixed `nextRoute`/`prevRoute`
   where the route changes, maps to NextStep steps (non-interactive steps:
   `disableInteraction`; interactive: `blockKeyboardControl`; `selectorRetryAttempts` from
   `timeoutMs`). If the first step is on another page the manager navigates first (10 s timeout).
4. The card reads the step's metadata by index: waits for the target (polling, timeout →
   "not available" + skip/close), checks completion conditions, auto-advances, re-measures
   when the target moves, manages focus.
5. Progress events (start/step/complete/skip/dismiss) are stored per user. Cross-page steps
   that don't appear in time and permission changes during a tour close it with a toast.
6. First-visit auto-start is implemented but off unless `NEXT_PUBLIC_TUTORIAL_AUTO_START=true`
   (product decision pending).

## Progress persistence

Phase 1: `localStorage["sams.tutorials.progress.v1:<userId>"]` (same mechanism as the stored
`users` session). Per browser/device only; cleared with browser data; no statistics.

Proposal (not implemented — needs backend/DB approval):

```sql
CREATE TABLE user_tutorial_progress (
  id               BIGSERIAL PRIMARY KEY,
  user_id          BIGINT       NOT NULL REFERENCES users(id),
  tutorial_id      VARCHAR(100) NOT NULL,
  tutorial_version VARCHAR(20)  NOT NULL,
  current_step_id  VARCHAR(100),
  status           VARCHAR(20)  NOT NULL,  -- not-started|in-progress|completed|skipped|dismissed
  completed_version VARCHAR(20),
  started_at TIMESTAMPTZ, completed_at TIMESTAMPTZ, last_accessed_at TIMESTAMPTZ, dismissed_at TIMESTAMPTZ,
  UNIQUE (user_id, tutorial_id)
);
-- GET  /tutorial-progress            → own rows
-- PUT  /tutorial-progress/{tutorialId} → upsert own row (user id from token, never from body)
```

Impact: one table + 2 endpoints; frontend swaps `createLocalProgressStore()` for an API store
behind the same `ProgressStore` interface (one-time migration from localStorage). Enables
cross-device resume and completion statistics for the Management Center.

## Module & feature inventory (from `app/[locale]` and `ROUTE_PERMISSION_MAP`, 2026-12-21)

| Module | Pages (routes) | Menu codes | Tutorials |
|---|---|---|---|
| app shell | header, sidebar, profile, account-settings, it-support | — (all signed-in users) | app-getting-started, whats-new-tutorials |
| flight | /flight/list, /flight/thf/create, /views-flight-timeline | FLIGHT_LIST, THF, FLIGHT_TIMELINE | flight-list-introduction, flight-list-search-practice, thf-create-walkthrough, flight-list-row-actions (Flight Timeline: none — the (protected-fullscreen) layout has no TutorialProvider or launcher; adding them is an architecture change, not approved yet) |
| contract | /contract, /contract/log | CONTRACT | contract-list-introduction, contract-log-introduction (contract dialog: no walkthrough — its first Next uploads the file) |
| invoice | /invoice | INVOICE | invoice-introduction, invoice-pre-invoice-tour (THF DOCUMENT row menu: no tour yet) |
| report | /report | REPORT | report-introduction |
| production-planner | dashboard, production-plan, revenue-plan, customer-service-type | PRODUCTION_* , REVENUE_PLAN, CUSTOMER_SERVICE_TYPE | — (skipped by decision 2026-12-21: all 4 pages show mock data only, plan edits live in an in-memory store; build when real APIs land) |
| hr | staff (list/new/[id]), employee-income, document-verification, workload, shift-schedule, leave | HR_* | hr-staff-list-introduction, hr-staff-income-introduction, hr-document-verification-introduction, hr-shift-schedule-introduction, hr-leave-introduction (workload: none — mock data only) |
| qa | monitoring, course-management, training-scheduler(/[id]), instructor, authorization, qa-document/* | QA_* | qa-training-monitoring-introduction, qa-course-management-introduction, qa-training-scheduler-introduction, qa-instructor-introduction, qa-authorization-introduction, qa-staff-records-introduction, qa-logbook-records-introduction, qa-training-session-introduction (training-scheduler/[id] — dynamic entry route, see below) |
| roster | flight-roster, certifying-staff, mech-staff, aircraft-type-summary, manpower(+planning/scheduling), manpower-analysis | ROSTER, FLIGHT_ROSTER, CERTIFYING_STAFF, MECH_STAFF, AIRCRAFT_TYPE_SUMMARY, MANPOWER_ANALYSIS | flight-roster-introduction, roster-certifying-staff-introduction, roster-mech-staff-introduction, roster-engine-summary-introduction (manpower planning/scheduling: none — Summary tab is mock, Settings save and shift assignments are not persisted; Roster Platform rebuild on feat/roster-platform not covered) |
| master-data | 24 routes = 17 pages + 7 redirects (position-level(-amo145), staff-unit, staff-division, staff-job-title → Organization tabs; set-permission → role) | MASTER_DATA_* | 17 `master-data-*-introduction` tours: 5 Code/Name lists (career-track, employment-status, job-grade, national-type, leave-type), company / AMO145 organization, aircraft-engine, customer-airline, authority, station, time-table, training-venues, org-chart (staff-department-mapping), role, permission-menu, user-login |

Run `npm run tutorial:audit` for the current coverage table and unused targets.
Feature flags: the app has none; tutorials support `featureFlags` via `NEXT_PUBLIC_TUTORIAL_FLAGS`.
Locales: `en` only is used (UI English by rule); Thai tutorials would need a `th` locale in
next-intl and a product decision.

## Tutorial Management Center (proposal — not built)

Phase-1 equivalents: launcher (list, replay, What's New), `tutorial:audit` (list, status,
version, coverage, broken/unused targets), `tutorial:report` (impact).
A later admin page (`/master-data/tutorials`, new menu code + DB row + route map per project
rules) could add: module/role filters, preview, enable/disable (needs server-side config),
version history (from `changelog`), completion statistics (needs the progress API), coverage,
broken/outdated detection and validation results (from CI artifacts). Status values must come
from data or validation, never set by hand without evidence.

## Roadmap

| Phase | Content | State |
|---|---|---|
| 1 Discovery & agent setup | inventory, compatibility, agent files, root AGENTS.md | done |
| 2 Core infrastructure | NextStep install, provider, manager, registry, types, card, selector standard | done |
| 3 Pilot (Flight) | page intro, guided tour, interactive step, permission check, dynamic target, replay, tests | done |
| 4 Continuous maintenance | git diff analysis, impact, validation, tests, report, CI, pre-commit | scripts done & tested locally; GitLab CI not yet run; AI runtime not installed |
| 5 Advanced | progress persistence (local), versioning, cross-page, role-based, What's New | done (local storage); analytics pending API |
| 6 Expansion | other modules by priority | **awaiting approval** |
| 7 Management & optimisation | Management Center, coverage monitoring, a11y, continuous audit | proposal |

## Dynamic entry routes

`entryRoute` may contain `[param]` segments (e.g. `/qa/training-scheduler/[id]`), matched by
`matchesRoute` in `lib/tutorials/paths.ts`. Such a tutorial:

- is listed in the launcher only while the user is on a matching page (never under "Other tutorials");
- runs every step on the page the user is on (`buildTutorialRun` uses the current path) and can't be built elsewhere;
- can't navigate to its page, so it must not be a cross-page workflow or a step `route` of another tutorial.

