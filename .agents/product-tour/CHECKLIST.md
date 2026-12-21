# Definition of Done — Tutorial Review

A feature change passes tutorial review only when **every** item is checked. If any item fails,
the work is not complete — report it as a blocker or pending approval instead.

- [ ] Git diff inspected (`npm run tutorial:impact`)
- [ ] Tutorial impact analysed (semantic review of affected tutorials, not only the script)
- [ ] Affected modules identified
- [ ] New tutorial created when needed (new feature / page / What's New)
- [ ] Existing tutorials updated when needed — and left alone when not
- [ ] Tutorial content matches the real system (labels, behaviour, order)
- [ ] Tutorial targets correct (`data-tour` present, unique, visible; responsive variants)
- [ ] Workflow correct (step order, cross-page routes, completion conditions)
- [ ] Roles and permissions correct (tutorial/step rules match page guards and route map)
- [ ] Tutorial version correct (PATCH/MINOR/MAJOR, `since`, changelog, `lastUpdated`)
- [ ] Configuration validation passed (`npm run tutorial:validate -- --types`)
- [ ] Relevant automated tests passed (`npm run tutorial:test`; browser checks for UI changes)
- [ ] No broken tutorial related to the changed feature
- [ ] Tutorial Change Report written (`npm run tutorial:report`, all "TO COMPLETE" sections filled) — or "No Tutorial Impact" with evidence
- [ ] Blockers and pending approvals listed
- [ ] `documents/Technical/PERMISSION_CHECKLIST.md` updated if a menu/page/button changed
- [ ] No merge, release or deploy without human approval
