# Tutorial backlog

State on 2026-12-22, after MR !78 merged the whole stack into `main` (merge commit `78b663ab`).
Start every new tutorial branch from `main`. Follow `WORKFLOW.md` and `CHECKLIST.md` for each item.

## Where things stand

- 45 tutorials (all `active`, version 1.0.0). `npm run tutorial:check` passes: 0 errors, 0 warnings, 48 tests.
- `npm run tutorial:audit` coverage: 39 of 62 permission-mapped pages (63%).

| Module | Covered | Not covered |
|---|---|---|
| contract | 2/2 | — |
| invoice | 1/1 | — |
| report | 1/1 | — |
| qa | 8/9 | `/qa` (redirect) |
| master-data | 17/24 | 7 redirects + `/master-data` placeholder |
| hr | 5/8 | `/hr/staff/[id]`, `/hr/staff/new`, `/hr/workload` |
| roster | 4/9 | redirects, manpower planning / scheduling |
| flight | 1/3 | `/flight` (redirect), `/flight/thf/create`, `/views-flight-timeline` |
| production-planner | 0/4 | all |

The audit counts redirect pages as uncovered. Real gaps are listed below.

## 1. Ready to build (real data, no approval needed)

Ordered by value to users.

| # | Item | Route | Notes |
|---|---|---|---|
| 1.1 | Staff profile introduction | `/hr/staff/[id]` | Now possible: the engine supports dynamic entry routes (!77). `StaffProfileView.tsx`. Read-only. |
| 1.2 | New Staff form walkthrough | `/hr/staff/new` | 1,400-line form using `useUpsertStaff`. Highlight sections and required fields only; never press Save. |
| 1.3 | Invoice THF DOCUMENT row menu tour | `/invoice` | Offered on 2026-12-22, not chosen then. Same pattern as `flight-list-row-actions`: the user opens ⋯ and the tour explains Edit THF, Preview THF, Create Invoice, Lock THF, Request Revision and Review Edit Request. |
| 1.4 | IT Support introduction | `/it-support` | Not in `ROUTE_PERMISSION_MAP`. Uses real hooks. Check what the page sends before writing the tour. |
| 1.5 | Account Settings introduction | `/account-settings` | Not in `ROUTE_PERMISSION_MAP`. Explain only; never type into password fields. |

## 2. Needs a decision or approval first

| # | Item | What to decide |
|---|---|---|
| 2.1 | Flight Timeline tour (`/views-flight-timeline`) | The `(protected-fullscreen)` layout has no `TutorialProvider` and no launcher. Adding them is a shared-layout architecture change. Declined on 2026-12-21; ask again. |
| 2.2 | First-visit auto-start | Implemented but off (`NEXT_PUBLIC_TUTORIAL_AUTO_START`). Product decision: which tours start on first visit. |
| 2.3 | Server-side progress | Progress is in localStorage only (per browser, no statistics). A progress API needs backend and DB approval. |
| 2.4 | Tutorial Management Center | Admin page proposal in `ARCHITECTURE.md`. Needs a new menu code, a DB row and a route map entry. |
| 2.5 | Scheduled audit in CI | `.gitlab-ci.yml` supports a schedule with `TUTORIAL_AUDIT=true`. Nobody has created the schedule in GitLab. |
| 2.6 | Staging test data | Instructor `TEST-TOUR01` and training session id 24 were created for the Training Session tour (2026-12-22). The user said to keep them for now; delete them when no longer needed. |

## 3. Blocked: mock data or changes that aren't saved

Rule from 2026-12-21: no tutorial until the page uses real APIs. Re-check these when their APIs land.

| Page | Why blocked |
|---|---|
| `/hr/workload` | Mock data |
| `/production-planner/*` (dashboard, production-plan, revenue-plan, customer-service-type) | Mock data |
| `/roster/manpower/planning` | Default Summary tab is mock; Settings "Save" only shows an alert |
| `/roster/manpower/scheduling` | Shift and flight assignments are kept in component state only |

## 4. No tutorial needed

- Redirects: `/flight`, `/qa`, `/roster`, `/roster/manpower`, `/roster/manpower-analysis`, and the master-data redirects `position-level(-amo145)`, `staff-unit`, `staff-division`, `staff-job-title` and `set-permission`.
- `/master-data` root is a placeholder card.
- `/flight/thf/create` is not linked from anywhere. Users open the THF form as a modal from Flight List, which `thf-create-walkthrough` covers.

## 5. Test gaps in existing tutorials

`TESTING.md` lists 33 checks marked **Not Executed**. They fall into these groups:

| Gap | What is needed |
|---|---|
| Mobile and tablet widths (nearly every tour) | A browser run below 1024 px. The Chrome window couldn't be resized in recent runs. |
| Roles with fewer rights (steps hidden without Create / Edit / Export) | A test account with a view-only role, provided by the user. |
| States missing on staging | A Grading / Completed training session, a `plan`-state flight (Create THF path), Invoice with no rows, and a Contract log with several pages. |
| THF create walkthrough regression | Re-run in the browser: the Flight List ⋯ button is now inside a wrapper span (!75). |
| Existing Invoice tour | Re-run in the browser: the tabs gained new `data-tour` attributes (!76). |

## 6. Housekeeping

- `ARCHITECTURE.md` › Roadmap is out of date. Phase 4 still says "GitLab CI not yet run", but it ran and passed on !78. Phase 6 "Expansion" still says "awaiting approval", but it is in progress.
- After each new tutorial, update this file, `TESTING.md`, `PERMISSION_CHECKLIST.md` and the coverage numbers.

## 7. App issues found while building tutorials (not fixed, outside tutorial scope)

| Page | Issue |
|---|---|
| QA › Authorization | Dashboard cards call `onNavigate('sams')`, but the SAMS tab is hidden, so the content goes blank. |
| Report | The airline field label reads "Alrline *". |
| Report | The Report Generator header shows "Airline ID: 0" (the id, not the name) for All Airlines. |
| Flight List | With the default range the stats show Additional 20 / Actual 20 while the list is empty (2026-12-21). |
