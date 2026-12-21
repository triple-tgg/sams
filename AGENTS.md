<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Mandatory Product Tour Maintenance

Applies to every developer and coding agent working in this repository. Product tours use
NextStep.js; the Product Tour Agent lives in `.agents/product-tour/` (Claude Code subagent:
`product-tour`).

For every feature implementation, modification, removal, or refactoring — including changes
to UI components, routes, forms or validation, business logic, workflows, status
transitions, roles or permissions, feature flags, and removed features:

1. Read the Product Tour Agent instructions (`.agents/product-tour/AGENT.md`, `WORKFLOW.md`, `RULES.md`).
2. Analyze the changed files and affected features (`npm run tutorial:impact`).
3. Evaluate the impact on existing tutorials.
4. Create or update affected NextStep.js tutorials.
5. Validate tutorial targets and workflow (`npm run tutorial:validate -- --types`).
6. Execute relevant automated tests (`npm run tutorial:check`).
7. Report tutorial changes or no-impact findings (`npm run tutorial:report`), with evidence.

Do not mark feature implementation as complete until tutorial impact has been reviewed
(`.agents/product-tour/CHECKLIST.md`). Never remove or rename a `data-tour` attribute
without updating the tutorial that uses it. Tutorials must never change production data.
