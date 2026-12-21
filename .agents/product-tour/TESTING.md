# Testing Requirements

Use the project's frameworks: **vitest** (Node environment, `lib/**/*.test.ts`) for logic and
static validation; **browser checks** (Claude in Chrome against the local dev server, or by
hand) for runtime/UI. There is no E2E framework yet — Playwright is the recommendation if the
team approves adding one (it needs a test login and test data on staging).

Never report a test as passed unless it was executed. Report every result as
**Passed / Failed / Skipped / Not Executed**, and say how it was tested (unit, script, browser).

## Commands

```bash
npm run tutorial:test                      # vitest: lib/tutorials (TZ=Asia/Bangkok)
npm run tutorial:validate -- --types       # static + safety + type check of tutorial files
npm run tutorial:impact [-- --strict]      # impact of this branch (merge-base origin/main → working tree)
npm run tutorial:audit -- --out reports/tutorial-audit.md
npm run tutorial:report -- --mode UPDATE --tests reports/tutorial-tests.json --types --out reports/tutorial-change-report.md
npm run tutorial:check                     # validate --types + tests + impact --strict (the local gate)
```

`npx tsc --noEmit` has pre-existing errors outside tutorial code (e.g.
`aircraftEngine.completeness.test.ts`); `tutorial:validate --types` counts only errors in
`lib/tutorials`, `components/tutorials`, `scripts/tutorials`. The full `npm test` has known
failing files on `main` (see `.claude/agents/qa-tester.md`); tutorial CI runs only `lib/tutorials`.

## Static validation (automated — `validation.test.ts`, `tutorial:validate`)

| Check | Where |
|---|---|
| Tutorial / step id uniqueness and format | `validators/static.ts` |
| Configuration schema (required metadata, types via TypeScript) | static.ts + tsc |
| Version format, `since` ≤ version, changelog current | static.ts |
| Selector format and existence (`data-tour` rendered in source), duplicates | static.ts + source-scan.ts |
| Route references (entry, step, completion) exist as pages | static.ts |
| Dependency references (`relatedSourceFiles` exist, menu codes exist in `MENU`) | static.ts |
| Texts exist in `messages/en.json` | static.ts |
| Safety: read-only actions, no click on mutating targets, no API calls in tutorial code | static.ts, `scanTutorialCodeForApiCalls` |

## Logic tests (automated — `core.test.ts`, `impact.test.ts`)

Role/permission visibility and step filtering, feature flags, status; versioning (bump
classification, What's New steps, update state); progress (events, history kept, resume,
corrupt storage); adapter (only NextStep-native fields, locale routes for cross-page,
responsive targets, interaction/keyboard flags, retry from timeout); impact (no-impact,
review-required, removed/moved target, permission change, version bump, deleted page,
parent provider, removed tutorial, coverage gaps).

## Runtime validation (browser)

Start the dev server (`npm run dev`), sign in yourself (agents never type passwords), install
the write guard from `.claude/agents/qa-tester.md` before clicking, then check:

- Tutorial starts; target exists and is visible; placement correct.
- Next / Back / Skip / Close / Finish; keyboard (arrows, Escape).
- Replay (completed → "Replay"), resume (in-progress → "Resume").
- Cross-page navigation (start Getting started on another page → ends on Flight List).
- Modal / dialog / tabs / dropdown targets (when a tutorial uses them).
- Dynamic rendering and loading state (table step waits for the list query).
- Missing-target recovery (remove the attribute in DevTools → "not available" + Skip this step).
- No runtime error, no hydration error in the console; `window.__blocked` stays empty.

## Business validation

Role-based visibility (users with/without Flight List › View / Create), permission
restrictions (Actions step dropped without Create/Export/Timeline), form validation /
completion condition (Next disabled until done), workflow sequence, version behaviour
(PATCH/MINOR/MAJOR), progress persistence (reload keeps status).

## UI validation

Desktop, tablet, mobile (responsive targets), light and dark mode, keyboard navigation and
focus, accessibility (`role="dialog"`, labelled title, `aria-live` feedback, labelled close
button), reduced motion (`prefers-reduced-motion`).

## Safety validation

No unauthorized action, no production data modification, no sensitive information exposure,
no unexpected API mutation (write guard + static API scan), no runtime error, no hydration error.

## Pilot results (2026-12-21, local dev server → staging API, existing signed-in session)

| Area | Result | How |
|---|---|---|
| Unit + static tests (44) | Passed | `npm run tutorial:test` |
| Validate + type check (tutorial files) | Passed | `npm run tutorial:validate -- --types` |
| Broken target detection | Passed (validate exit 1, pre-commit exit 1 when a target is removed; 0 after restore) | mutation test |
| Impact / audit / report scripts | Passed | run locally against origin/main |
| GitLab CI pipeline | **Not Executed** (file created, never run on GitLab) | — |
| Launcher list filtered by permission | Passed | browser |
| Flight List tour 9 steps, keyboard, Finish → Completed/Replay | Passed | browser |
| Highlighted Add Flight not clickable during tour | Passed | browser |
| Interactive: Next disabled until typed; Search click auto-advances; table waits for reload | Passed (after fixing autoAdvance) | browser |
| Close → dismissed; Escape → skipped; completion history kept | Passed | browser + localStorage |
| Cross-page Getting started (/profile → /flight/list) | Passed (after fixing spotlight re-measure) | browser |
| Missing target → waiting → "not available" → Skip this step | Passed | browser (attribute removed in DOM) |
| Dark mode card | Passed (visual) | browser |
| Write guard: no blocked writes; only `POST /flight/listdata` (list query) | Passed | browser |
| Console: no tutorial / hydration errors | Passed (only pre-existing QA staff list error + extension noise) | browser |
| Mobile / tablet widths, `responsiveTargets` at runtime | **Not Executed** (window could not be resized); logic unit-tested | — |
| Reduced motion, screen reader | **Not Executed** | — |
| Other roles (no Flight access) at runtime | **Not Executed**; unit-tested | — |

## THF create walkthrough (`thf-create-walkthrough` 1.0.0, 2026-12-21, local dev server → staging API, existing signed-in session)

| Area | Result | How |
|---|---|---|
| Unit + static tests (45, incl. conditional `data-tour` scan) | Passed | `npm run tutorial:check` (exit 0) |
| Validate + type check (5 tutorials, 0 errors / 0 warnings) | Passed | `npm run tutorial:validate -- --types` |
| Launcher shows "Create a THF" (New) for a user with THF access | Passed | browser |
| Step 1 card visible | Passed after fix — the first version targeted the whole table; with 20 rows it is 1248 px tall and the card was placed off-screen (y = −549). Now targets the search box | browser |
| Step 2 targets only rows whose menu has a usable Create / Edit THF item (2 of 20 rows on staging) | Passed after fix — first version highlighted row 1, whose menu had no THF item | browser |
| Step 2 completes when the menu opens | Passed after fix — `click` completion never fired on the Radix trigger (opens on pointerdown, then blocks pointer events); now `element-visible` of the THF item | browser |
| Step 3 opens the form (Edit THF on test flight TESTOC21) and advances | Passed | browser |
| Card usable over the Radix Dialog (click + ArrowRight), spotlight tracks the ScrollArea scroll | Passed | browser |
| Fields and Next Step inside the form are not clickable during the tour | Passed (`elementFromPoint` = nextstep-pointer) | browser |
| Back after the menu closed → reopening the menu auto-advances again | Passed after fix (`tutorial-card.tsx` re-arms auto-advance) | browser |
| Finish → status completed (localStorage), form stays open; closed with × | Passed | browser |
| Write guard: 0 blocked; only `POST /flight/listdata`, `POST /flight/aircraftTypes-listdata` (list queries) | Passed | browser |
| Console: no tutorial errors (extension noise only) | Passed | browser |
| Create THF (flight state `plan`) path | **Not Executed** — no `plan` flight in the tested range; same menu item and modal | — |
| Mobile / tablet (`stepper-mobile` responsive target) | **Not Executed** (window could not be resized) | — |
| Keyboard Tab into the card while the Dialog is open | **Not Executed** — Radix focus trap keeps Tab inside the Dialog; arrows / mouse work | — |

## Flight Roster introduction (`flight-roster-introduction` 1.0.0, 2026-12-21, local dev server → staging API, existing signed-in session)

| Area | Result | How |
|---|---|---|
| Unit + static tests (45) | Passed (impact fixture moved from roster to invoice — roster now has a tutorial) | `npm run tutorial:check` (exit 0) |
| Validate + type check (6 tutorials, 0 errors / 0 warnings) | Passed | `npm run tutorial:validate -- --types` |
| Launcher shows "Flight Roster tour" (New) under On this page | Passed | browser |
| 8 steps (centred overview, station, week, view, Add Flight, stats, filters, legend) with ArrowRight; card placement on screen | Passed — BKK, week 23–29 Nov 2026 (17 flights) | browser |
| Add Flight highlighted but not clickable | Passed (`elementFromPoint` = nextstep-pointer) | browser |
| Legend step scrolls to the key below the timeline; text matches TimelineLegend | Passed | browser |
| Week with no flights: legend step waits 10 s then shows "not available" + Close (last step) | Passed; step text now explains when the key is shown | browser |
| Finish → status completed | Passed | localStorage |
| Write guard: 0 blocked; only `POST /flight/listdata` (list query) | Passed | browser |
| Console errors | None | browser |
| Add Flight step hidden without Flight Roster › Create | **Not Executed** at runtime (test account has Create); covered by step permission rule | — |
| Mobile / tablet widths | **Not Executed** | — |

## Invoice introduction (`invoice-introduction` 1.0.0, 2026-12-21, local dev server → staging API, existing signed-in session)

| Area | Result | How |
|---|---|---|
| Unit + static tests (45) | Passed (impact fixtures: unrelated file → `lib/utils/flightDatetime.ts`, uncovered module → qa) | `npm run tutorial:check` (exit 0) |
| Validate + type check (7 tutorials, 0 errors / 0 warnings) | Passed | `npm run tutorial:validate -- --types` |
| Launcher shows "Invoice tour" (New) under On this page | Passed | browser |
| 5 steps with no results (today): overview, filters, tabs, status summary, table header | Passed | browser |
| 5 steps with 20 THFs (1 Nov – 21 Dec 2026): status summary and table header highlighted, card on screen | Passed | browser |
| Header select-all checkbox and row ⋯ menus not clickable during the tour | Passed (`elementFromPoint` = nextstep-pointer / prevent-click overlay) | browser |
| List request failing → status / table steps show "Waiting for this part of the page to load" | Passed (seen when the write guard wrongly blocked the list request; guard fixed, no write involved) | browser |
| Finish → status completed | Passed | localStorage |
| Write guard: 0 blocked; only `POST /lineMaintenances/list-done-or-mapped` (list query) | Passed | browser |
| Console errors | None | browser |
| PRE-INVOICE / DRAFT-INVOICE tabs | **Not part of the tour** (explained in the tabs step only) | — |
| Mobile / tablet widths, role without Invoice › Create / Edit | **Not Executed** | — |


## HR page introductions (5 tutorials 1.0.0, 2026-12-21, local dev server → staging API, existing signed-in session)

Tutorials: `hr-staff-list-introduction`, `hr-staff-income-introduction`, `hr-document-verification-introduction`, `hr-shift-schedule-introduction`, `hr-leave-introduction`.

| Area | Result | How |
|---|---|---|
| Unit + static tests (45) | Passed | `npm run tutorial:check` (exit 0) |
| Validate + type check (12 tutorials, 0 errors / 0 warnings) | Passed | `npm run tutorial:validate -- --types` |
| Staff List: 4 steps (overview, header actions, search/filters, table header), card on screen | Passed | browser |
| Staff Income: 4 steps (overview, header actions, tabs, rule table header), card on screen | Passed | browser |
| Document Verification: 3 steps (overview, filters, table header), card on screen | Passed | browser |
| Shift Schedule: 4 steps (overview, view/actions, week filters, week grid header), card on screen | Passed | browser |
| Leave: 4 steps (overview, header actions, filters, table header), card on screen | Passed | browser |
| Highlighted targets not clickable during the tour (New Staff, Add Rule, Assign Shift, Add Leave…) | Passed (`elementFromPoint` = nextstep-pointer on every targeted step) | browser |
| Write guard: 0 blocked, 0 non-GET requests on all 5 pages | Passed | browser |
| Staff List header-actions step hidden without HR_STAFF canExport / canCreate (area would be empty) | **Not Executed** at runtime (test account has both); covered by step permission rule | — |
| Workload (`/hr/workload`) | **No tutorial** — the page shows only mock data (`MOCK_SUMMARY`, `MOCK_MECHANICS`, `MOCK_TIMESLOTS`), no API, and the month selector has no effect; a tour would teach behaviour that does not exist | — |
| Staff create / edit pages (`/hr/staff/new`, `/hr/staff/[id]`) | **No tutorial** in this round (page introductions only) | — |
| Mobile / tablet widths, roles without Create | **Not Executed** | — |

## QA page introductions (7 tutorials 1.0.0, 2026-12-21, local dev server → staging API, signed in by the user, viewport 1920×909–965)

Tutorials: `qa-training-monitoring-introduction`, `qa-course-management-introduction`, `qa-training-scheduler-introduction`, `qa-instructor-introduction`, `qa-authorization-introduction`, `qa-staff-records-introduction`, `qa-logbook-records-introduction`.

| Area | Result | How |
|---|---|---|
| Unit + static tests (45) | Passed (impact fixture: uncovered module qa → report, now that qa has tutorials) | `npm run tutorial:check` (exit 0) |
| Validate + type check (19 tutorials, 0 errors / 0 warnings) | Passed | `npm run tutorial:validate -- --types` |
| Training Monitoring: 7 steps (tabs, year, KPIs, course filter, expiry summary, month grid) | Passed | browser |
| Course Management: 7 steps (actions, Courses/Matrix, sidebar filters, stats, search, table header) | Passed | browser |
| Training Scheduler: 5 steps (stats, view switcher + New Session, month nav, calendar day headers) | Passed | browser |
| Instructor: 5 steps (Add Instructor, stats, filters, table header) | Passed after fix — Add Instructor card was off-screen on the right with `bottom-left`; now `bottom-right` | browser |
| Authorization: 5 steps (tabs, metrics, health, expiry outlook) | Passed | browser |
| Staff Records: 3 steps (filters, table header) | Passed | browser |
| Logbook Records: 3 steps (filters, table) | Passed after fix — the 2,677 px wide table header pushed the card off-screen; target moved to the first header cell | browser |
| Highlighted targets not clickable during the tour | Passed (`elementFromPoint` = nextstep-pointer on every targeted step) | browser |
| Write guard: 0 blocked, 0 non-GET requests on all 7 pages | Passed | browser |
| Course Management actions / Add Instructor steps hidden without the permission | **Not Executed** at runtime (test account has them); covered by step permission rules | — |
| Training session detail page (`/qa/training-scheduler/[id]`) | **No tutorial** in this round | — |
| Mobile / tablet widths, view-only roles | **Not Executed** | — |

Found while testing (not a tutorial issue, not fixed): on Authorization › Dashboard, metric cards, the attention list and the expiry windows call `onNavigate('sams')`, but the SAMS Auth tab is commented out — after the click no tab is active and the content area is empty (confirmed in the browser, no request sent). The tutorial does not ask users to click them.

## Report introduction (`report-introduction` 1.0.0, 2026-12-21, local dev server → staging API, existing signed-in session, viewport 1186×965)

| Area | Result | How |
|---|---|---|
| Unit + static tests (45) | Passed (impact fixture: uncovered module report → contract, now that report has a tutorial) | `npm run tutorial:check` (exit 0) |
| Validate + type check (20 tutorials, 0 errors / 0 warnings) | Passed | `npm run tutorial:validate -- --types` |
| 4 steps (overview, date range + airline, quick ranges, report list), card on screen | Passed | browser |
| Download buttons highlighted but not clickable during the tour | Passed (`elementFromPoint` = nextstep-pointer) | browser |
| Write guard: 0 blocked, 0 non-GET requests; no download started | Passed | browser |
| Role without Report › Export (no Download buttons) | **Not Executed** at runtime; the step text says Download depends on the role | — |
| Invalid date range (downloads disabled) | **Not Executed** in the browser; behaviour read from `reportFormSchema.ts` / `CardList.tsx` | — |
| Mobile / tablet widths | **Not Executed** | — |

Found while testing (not changed): the airline field label reads "Alrline *" (typo), and the Report Generator header shows "Airline ID: 0" (the id, not the airline name) for All Airlines.

## Contract introductions (`contract-list-introduction`, `contract-log-introduction` 1.0.0, 2026-12-21, local dev server → staging API, existing signed-in session, viewport 1286×965)

| Area | Result | How |
|---|---|---|
| Unit + static tests (45) | Passed (impact fixture: uncovered module contract → production-planner) | `npm run tutorial:check` (exit 0) |
| Validate + type check (22 tutorials, 0 errors / 0 warnings) — incl. conditional targets `contract.list.row-actions`, `contract.log.first-event` | Passed | `npm run tutorial:validate -- --types` |
| Contract: 5 steps (overview, New Contract, filters, table header, first row ⋯ menu), card on screen | Passed | browser |
| New Contract and the row ⋯ menu highlighted but not clickable; contract dialog never opened | Passed (`elementFromPoint` = nextstep-pointer) | browser |
| Contract Log with a contract (`?contractNo=0228/25//TC EP`): 4 steps (overview, Back, saves toolbar, newest save) | Passed | browser |
| Contract Log without a contract (launched from elsewhere): steps 3–4 wait 10 s, then offer "Skip this step" / "Close"; tour never stuck | Passed | browser |
| Write guard: 0 blocked, 0 non-GET requests on both pages | Passed | browser |
| New Contract step hidden without Contract › Create | **Not Executed** at runtime; covered by step permission rule | — |
| Contract with several pages of log ("Load older") | **Not Executed** — the tested contract had one page | — |
| New / Edit Contract dialog walkthrough | **Not built** — its first Next uploads the attached contract file (a write) | — |
| Mobile / tablet widths | **Not Executed** | — |

## Roster page introductions (3 tutorials 1.0.0, 2026-12-21, local dev server → staging API, existing signed-in session, viewport 1920×965)

Tutorials: `roster-certifying-staff-introduction`, `roster-mech-staff-introduction`, `roster-engine-summary-introduction`.

| Area | Result | How |
|---|---|---|
| Unit + static tests (45) | Passed | `npm run tutorial:check` (exit 0) |
| Validate + type check (25 tutorials, 0 errors / 0 warnings) | Passed | `npm run tutorial:validate -- --types` |
| Certifying Staff: 6 steps (KPIs, AMEL / Aircraft Licence tabs, filters, matrix title, legend + pages) | Passed | browser |
| Mech Staff: 5 steps (same view, AMEL only — no tabs step) | Passed | browser |
| Engine Summary: 4 steps (station + search, fleet KPIs, coverage table header) | Passed | browser |
| Highlighted targets not clickable during the tour | Passed (`elementFromPoint` = nextstep-pointer) | browser |
| Write guard: 0 blocked, 0 non-GET requests on all 3 pages | Passed | browser |
| Engine Summary coverage colours | Only "No Authorised CS" (red) exists on staging; amber (LOW*) and green read from `statusStyle` in the page | browser + source |
| Aircraft Licence tab content | **Not part of the tour** (explained in the tabs step only) | — |
| Manpower Planning / Scheduling | **No tutorial** — Planning's default Summary tab is mock data and Settings "Save" only shows an alert; Scheduling keeps shift/flight assignments in component state only | — |
| Mobile / tablet widths | **Not Executed** | — |

## Master Data page introductions (17 tutorials 1.0.0, 2026-12-21, local dev server → staging API, existing signed-in session, viewports 1286×965 and 1440×729)

Tutorials: `master-data-career-track-introduction`, `-employment-status-`, `-job-grade-`, `-national-type-`, `-leave-type-`, `-department-` (Company Organization), `-department-amo145-`, `-aircraft-engine-`, `-customer-airline-`, `-authority-`, `-station-`, `-time-table-`, `-training-venues-`, `-org-chart-` (Staff Department Mapping), `-role-`, `-permission-menu-`, `-user-login-introduction`.

| Area | Result | How |
|---|---|---|
| Unit + static tests (45) | Passed | `npm run tutorial:check` (exit 0) |
| Validate + type check (42 tutorials, 0 errors / 0 warnings) — incl. conditional `master-data.code-name.header-actions` (hidden when the page is embedded in the Organization tabs) | Passed | `npm run tutorial:validate -- --types` |
| All 17 tours run start to Finish, every card on screen, no "isn't available" step | Passed | browser |
| Highlighted targets not clickable during the tour | Passed (`elementFromPoint` = nextstep-pointer) | browser |
| Write guard: 0 blocked, 0 non-GET requests on all 17 pages | Passed | browser |
| Company Organization step 5 first targeted the whole departments panel (826 px tall) → card off-screen; moved the target to the department list's search header, placement `right` | Fixed, re-run passed on both Organization tours | browser |
| Customer Airline / User Login: the runner measured a 6×6 spotlight (timing while the script ran in the background); checked each step by screenshot — spotlight on the right element | Passed | browser (screenshots) |
| Filter text: Clear only appears when a filter is active → text changed to "Once a filter is active, Clear resets the fields" (Customer Airline, Station, User Login) | Fixed | source + browser |
| Authority / Permission Menus "Add" step hidden without Create | **Not Executed** at runtime; covered by step permission rule (canCreate) | — |
| Role without Edit (Save Permissions hidden) | **Not Executed** at runtime; the step text says it depends on the role | — |
| Add / Edit / Delete dialogs, Save Permissions, Save Order | **Not part of the tours** (explained only; tours never open them) | — |
| Mobile / tablet widths | **Not Executed** | — |

## Flight row actions (`flight-list-row-actions` 1.0.0, 2026-12-21, local dev server → staging API, existing signed-in session, viewport 1440×785)

| Area | Result | How |
|---|---|---|
| Unit + static tests (45) | Passed | `npm run tutorial:check` (exit 0) |
| Validate + type check (43 tutorials, 0 errors / 0 warnings) — incl. conditional `flight.list.row-menu-trigger` (rows whose menu can be opened) and `flight.list.row-menu` (menu content) | Passed | `npm run tutorial:validate -- --types` |
| Step 2 completes when the user clicks ⋯ (element-visible of the menu) and moves to step 3 | Passed (real mouse click) | browser |
| Step 3 card beside the open menu, on screen; menu items not clickable (`elementFromPoint` = nextstep-pointer) | Passed | browser |
| Finish closes the card and the menu; no dialog opened | Passed | browser |
| Empty list (no rows in range): step 2 waits 10 s, then offers "Skip this step" | Passed | browser |
| Write guard: 0 blocked; only `POST /flight/listdata` (list query) | Passed | browser |
| Menu items for other roles / THF states (Edit Flight, Create / Edit THF, Request Edit, Cancel Flight) | **Not Executed** — the tested row showed Preview THF, View Attachment and a disabled Delete Flight; the text is read from `columns.tsx` | source |
| THF create walkthrough regression (its `flight.list.row-actions` target on the ⋯ button is unchanged; the button is now inside a wrapper span) | **Not Executed** in the browser this round; validate passes | — |
| Mobile / tablet widths | **Not Executed** | — |

## Pre-Invoice tour (`invoice-pre-invoice-tour` 1.0.0, 2026-12-22, local dev server → staging API, existing signed-in session, viewport 1022×785)

| Area | Result | How |
|---|---|---|
| Unit + static tests (45) | Passed | `npm run tutorial:check` (exit 0) |
| Validate + type check (44 tutorials, 0 errors / 0 warnings) — incl. conditional `invoice.pre-invoice.header-actions` (PRE-INVOICE tab only) and `invoice.pre-invoice.first-column` (first visible column) | Passed | `npm run tutorial:validate -- --types` |
| Step 2 completes when the user clicks PRE-INVOICE | Passed (real mouse click) | browser |
| Step 3 completes when the user picks an airline and presses Search (ABL, 01–30 Nov 2026 → 3 rows) | Passed (real clicks) | browser |
| Steps 4–8 (Columns / Export, first column, Action column, totals, DRAFT-INVOICE tab): card on screen, spotlight on the right element | Passed (screenshots) | browser |
| Highlighted DRAFT-INVOICE tab not clickable; Finish leaves no dialog open | Passed (`elementFromPoint` = nextstep-pointer) | browser |
| Requests: `POST /contract/pre-invoice`, `POST /contract/draft-invoice`, `POST /lineMaintenances/list-done-or-mapped` — the list queries the page sends on every search (`getPreInvoice` / `getDraftInvoice` in `invoiceApi.ts`; price changes use `/contract/pre-invoice/update`, which was not called). The write guard was widened to allow exactly these two list URLs | Passed | browser + source |
| Search with no rows (totals step skipped) | **Not Executed** — the searched range had rows | — |
| Export button hidden without Invoice › Export | **Not Executed** at runtime; the text says it depends on the role | — |
| Row menu opened during the tour | **Not part of the tour** — the Action column is explained only | — |
| Desktop ≥ 1280 px / mobile widths | **Not Executed** this round (tested at 1022 px) | — |

## Training Session introduction + dynamic entry routes (`qa-training-session-introduction` 1.0.0, 2026-12-22, local dev server → staging API, existing signed-in session)

Engine change: `entryRoute` may contain `[param]` segments (`isRoutePattern` / `matchesRoute` in `paths.ts`, used by `adapter.ts` and `tutorial-provider.tsx`).

| Area | Result | How |
|---|---|---|
| Unit + static tests (48, incl. 3 new: pattern matching, run on the matching page, no run elsewhere) | Passed | `npm run tutorial:check` (exit 0) |
| Validate + type check (45 tutorials, 0 errors / 0 warnings) | Passed | `npm run tutorial:validate -- --types` |
| Launcher on `/qa/training-scheduler` (list): Training Session tour **not** listed | Passed | browser |
| Launcher on `/qa/training-scheduler/1` (no such session): listed under "On this page"; tour runs 6 steps and Finish closes it — never stuck | Passed | browser |
| Test session `/qa/training-scheduler/24` (status Open Registration), viewport 1920×909: 6 steps, every card on screen, spotlight on the right element, highlighted controls not clickable (`elementFromPoint` = nextstep-pointer) | Passed (run twice) | browser |
| Write guard during the tour: 0 blocked, 0 non-GET requests | Passed | browser |
| Test data created on staging for this test (user approved): external instructor `TEST-TOUR01` "TEST Tutorial Instructor" (tutorial.test@example.com) and session id 24 (SAMS-INT-002 CAAS SAR Regulation, 30 Dec 2026, Open Registration, note "TEST session for tutorial testing - safe to delete") | Created via the UI; **not deleted** | browser |
| Other statuses (Grading / Completed: Submit Score, certificates; locked Add Staff panel) | **Not Executed** — the test session is in Open Registration; the locked panel has the same target id | source |
| Narrow / mobile widths (single-column layout below 1280 px) | **Not Executed** — the window resize did not apply | — |
