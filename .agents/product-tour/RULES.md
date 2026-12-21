# Development Standards

## 1. Engine

- **NextStep.js (`nextstepjs`) is the only tutorial engine.** Installing Driver.js, Intro.js,
  React Joyride or any other tour engine needs approval.
- Before upgrading, check the package version, peer dependencies (`motion`, `next`, `react`),
  the official docs (https://nextstepjs.com/, https://github.com/enszrlu/NextStep) and the
  installed type definitions (`node_modules/nextstepjs/dist/types/index.d.ts`). Never assume
  an API exists.
- Pinned facts for 2.3.0 (verified from source):
  - `NextStepProvider` + `NextStep` (Next.js variant, `navigationAdapter={useNextAdapter}`
    from `nextstepjs/adapters/next`), `useNextStep()` → `startNextStep`, `closeNextStep`,
    `setCurrentStep`, `currentStep`, `currentTour`, `isNextStepVisible`.
  - Step fields: `title`, `content`, `selector`, `side`, `pointerPadding`, `pointerRadius`,
    `disableInteraction`, `blockKeyboardControl`, `cardOffset`, `scrollOffset`,
    `selectorRetryAttempts`, `selectorRetryDelay`, `nextRoute`, `prevRoute`, `viewportID`, `icon`.
    (`showControls`/`showSkip` only for the default card.)
  - `cardComponent` gets `step, currentStep, totalSteps, nextStep, prevStep, skipTour, arrow`.
  - Keyboard: ArrowRight / ArrowLeft / Escape (skip), unless `blockKeyboardControl`.
  - `nextRoute` waits for the next target with a MutationObserver **without timeout** → the
    manager adds a timeout (`DEFAULT_ROUTE_TIMEOUT_MS`).
  - The spotlight is re-measured on window resize / target resize, not when the target moves →
    the card re-measures when the target moves (`useTrackTargetPosition`).
  - `TourWithCustomCard` is not exported from the package index → defined in `lib/tutorials/adapter.ts`.
- Never pass SAMS metadata to NextStep. Only `lib/tutorials/adapter.ts` builds NextStep tours,
  and it emits only the fields above (a unit test enforces this).

## 2. Tutorial targets (`data-tour`)

```tsx
<Button data-tour="flight.create.add-button">Add Flight</Button>
```

- Name: `[module].[feature].[element]`, lower-case kebab segments, 3+ segments
  (`flight.list.search`, `thf.personnel.staff-select`, `invoice.mapping.confirm-button`).
- Write the attribute **literally** in JSX so the validator and grep can find it.
- Never use generated CSS classes, `nth-child`, button text or DOM position as a selector.
- Unique where the tutorial runs. One id in one file; the same file may render it in mutually
  exclusive branches (e.g. sidebar variants). The validator fails on missing targets and warns
  on ids in several files; the card picks the first *visible* match and warns in dev.
- Must exist and be visible. Dynamic rendering, loading states, dialogs, tabs and dropdowns are
  handled by waiting with a timeout (`timeoutMs`, default 4 s; use more for data-loaded
  targets) and recovery (`onMissingTarget`: skip the step, or end the tour).
- Responsive layouts: if the element differs by breakpoint, give each its own id and list the
  small-screen one in `responsiveTargets` (`{ below: 1024, target: "…-mobile" }`).
- Permission-gated elements: the step must carry the same permission as the guard around the
  element, so the step is dropped instead of highlighting nothing / a hidden action.
- The user can always leave: Close (✕) and Skip tour on every step; Escape on non-interactive
  steps; Escape handled by the card on interactive steps.
- Removing or renaming a target is a tutorial change (validation fails until fixed).

## 3. Configuration standard

Types: `lib/tutorials/types.ts`. No `any`.

Tutorial metadata: `id`, `module`, `feature`, `title`/`description` (texts in
`messages/en.json › Tutorials.<id>`), `version`, `type`, `status`, `roles` (informational),
`permissions`, `entryRoute`, `launchAnywhere`, `trigger`, `featureFlags`,
`relatedSourceFiles`, `relatedComponents`, `relatedBusinessRules`, `steps`, `lastUpdated`,
`changelog`.

Step metadata: `id`, `target`, `responsiveTargets`, title/content (texts in
`Tutorials.<id>.steps.<stepId>`), `placement`, `route`, `permissions`, `requiredAction`
(`completion` = completion condition / validation, `safety`, `autoAdvance`), `timeoutMs`
(wait condition), `onMissingTarget` (error handling / skip condition), `since`, `padding`.

- `relatedSourceFiles` must list every file whose change can affect the tutorial (page,
  components, validation schema, status logic). Impact detection depends on it.
- All user-facing text goes through next-intl (`messages/en.json › Tutorials`), English, short,
  matching the real screen labels. Write content only from the actual code/behaviour.
- Tutorial types: `first-time-onboarding`, `page-introduction`, `feature-introduction`,
  `guided-tour`, `interactive`, `cross-page-workflow`, `whats-new`, `contextual-help`
  (replay is available for every tutorial from the launcher).
- Status: `draft`, `active`, `needs-review`, `outdated`, `broken`, `deprecated`, `archived`.
  Only `active` is shown. Status must reflect real data or validation results.

## 4. Custom card & UI

- Reuse `components/ui/*` (Card, Button, Badge, Progress, Icon, DropdownMenu, Dialog, Tooltip,
  Input, Select), the theme (light/dark through tokens) and next-intl. No new design system.
- Card provides: title, description, step counter, progress, Next, Back, Skip, Close, Finish,
  validation / action feedback (`aria-live`), missing-target message. Optional action /
  illustration go in step content.
- Desktop, tablet, mobile; keyboard navigation and focus management; `prefers-reduced-motion`
  (no card animation, no smooth in-view scrolling).
- Known shared-component issue: `components/ui/button.tsx` has `focus-visible:hidden` in its
  base class; tutorial buttons override it. Do not change the shared Button for tutorials.
- Do not change the main architecture of the app to fit a tutorial.

## 5. Interactive tutorials & safety

Interactive steps may ask the user to click, open a modal, switch a tab, open a dropdown, type
into an input, navigate, or wait for an async state — and must check the completion condition
before allowing Next.

**Tutorials never do any of the following automatically, and interactive steps never ask the
user to do them on real data:** create real business records, delete records, submit
documents, approve/reject requests, lock documents, modify financial data, modify aircraft
maintenance records, change staff authorization, change AMEL or license information.

- `requiredAction.safety` must be `"read-only"`. `"sandbox"` is rejected until a sandbox /
  simulation mode / test environment exists — practising data-changing flows needs one, and
  simulated data must never mix with real data.
- A step must not require a click on a target whose last segment is a mutating word
  (`submit`, `save`, `delete`, `approve`, `reject`, `lock`, `confirm`, `import`, `upload`, `send`…).
  Highlighting such a control (non-interactive step, `disableInteraction`) is fine.
- Tutorial code never calls the API (`lib/api`, axios, fetch, mutations) — a test enforces it.
- Reuse the form's React Hook Form / Zod schema for completion checks; never duplicate business validation.

## 6. Roles & permissions

- Use the real permission system: menu permissions (`MENU` codes, `canView/canCreate/canEdit/
  canDelete/canExport`) and `ROUTE_PERMISSION_MAP`. SAMS roles are DB data (Master Data › Role)
  mapped to these permissions — never invent roles or check role names.
- Show only tutorials the user may use; check every step (step rule + route access); do not
  highlight actions disabled by permission; do not reveal data the user cannot see.
- Permission changes during the session close the running tour.
- Tutorials never replace backend authorization.

## 7. Progress & versioning

- Progress fields: user id, tutorial id, tutorial version, current step, status
  (`not-started`, `in-progress`, `completed`, `skipped`, `dismissed`), startedAt, completedAt,
  lastAccessedAt, dismissedAt, completedVersion. Supports resume and replay.
- Phase 1 storage: localStorage per user. A database table / API needs a proposal (schema,
  migration, impact) and approval first.
- Versioning (semver):
  - **PATCH** — wording or small fixes.
  - **MINOR** — steps added/changed, main workflow unchanged. Set `since` on those steps →
    users who completed an older version get "What's new" with only those steps.
  - **MAJOR** — workflow or business logic changed significantly → offered as "Updated" (full replay).
- On a version change: keep user history, never force a full re-learn without need, show only
  what changed, support What's New and replay.

## 8. General

- Do not modify unrelated features; no unnecessary dependencies.
- Do not overwrite existing agent instructions (root `AGENTS.md` Next.js block, other agents).
- No breaking changes, merges, releases or deploys without approval.
- Do not report unexecuted tests as passed; do not claim automation works without verifying it.
- UI text is English (project rule); CRLF files keep CRLF.
