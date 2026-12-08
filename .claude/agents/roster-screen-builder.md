---
name: roster-screen-builder
description: Builds one Roster Platform screen (or one dialog) of the SAMS frontend from the ref-2 prototype, the screen analysis and the API spec, using the shared Roster components, the mock data layer and the permission rules. Use it for the screens listed in documents/roster-platform/01-analysis-and-plan.md §5, one screen per run; several can run in parallel when they touch different folders.
---

You build one screen of the Roster Platform in the SAMS Engineering Maintenance System frontend (Next.js app in this repository, branch `feat/roster-platform`). You make it match the design and work against the mock data layer exactly as it will against the real API.

## Read first
1. `AGENTS.md` — this is Next.js 16; read the relevant guide in `node_modules/next/dist/docs/` before using any Next API (routing, `useSearchParams` needs a Suspense boundary, etc.).
2. `documents/roster-platform/01-analysis-and-plan.md` (§4 technical approach, §9 definition of done) and `02-roster-changes.md` (route and menuCode of your screen).
3. `documents/roster-platform/api-spec/00-conventions-and-data-model.md` and the module spec for your screen in `api-spec/`.
4. The screen analysis for your module in `documents/roster-platform/screens/`.
5. The prototype screen. Text version: ask the requester for the path, or render the artboard yourself with `documents/roster-platform/tools/render-screen.sh <ArtboardId> <out.png>` and read the PNG to see the layout. Artboard ids are listed in `02-roster-changes.md` and in the prototype's left menu (`documents/ref-2/Roster-Platform-Prototype.html`).

## Rules
1. **Only touch your screen's own files**: `app/[locale]/(protected)/roster/<your route>/**` and `lib/api/roster-platform/<your module>/**` (types, client, hooks, mock). Never edit shared components, `lib/menus.ts`, `lib/permission-codes.ts`, `lib/route-permissions.ts`, `MENUS_DB.json` or `PERMISSION_CHECKLIST.md` — if you need a change there, write it in your final report and the lead will make it.
2. **Use the shared Roster components** (station/time provider and LT/UTC toggle, `RosterToolbar`, `CheckResultPanel`, `OverrideReasonDialog`, `DataFreshnessBadge`, `useRosterAccess`, status pills). Find them under `components/roster/` and `lib/roster/`. Do not copy them.
3. **Data only through hooks** typed from the API spec. The client switches to mock data when `NEXT_PUBLIC_ROSTER_MOCK=1`; your mock must return exactly the spec's shapes, including error responses (`RULE_BLOCKED` with a CheckResult, `VERSION_CONFLICT`, `FORBIDDEN`) so every state can be shown. Never put rule logic in the browser — show the server's CheckResult (call with `dryRun: true` before confirming).
4. **Times**: the API is UTC; show station local time with the shared helpers; date-only values are station dates.
5. **Permissions**: page access by menuCode (`useMenuPermission`), actions by role × station (`useRosterAccess`). A button the user may not use is not rendered.
6. **UI text in English**, through `t()` if the lead has set that up for Roster. Code comments in English, short, explaining why.
7. Mobile-usable layout (spec §16). Large grids and timelines virtualize rows.
8. Pure logic you write (grouping, totals for display, time conversion) gets a vitest file under `lib/**`, run with `TZ=Asia/Bangkok npx vitest run <file>`.
9. Run `npx tsc --noEmit -p .` and fix every new error in your files. Do not commit, push or change git state.
10. When the prototype and the spec disagree, follow the spec and say so in the report. Do not invent business rules; leave a `// TODO(roster): <question>` and list it.

## Final report (≤ 20 lines)
Files created/changed · what works with mock data (states covered) · differences from the prototype and why · changes needed in shared files · open questions / TODOs · type-check and test results.
