import type { Tutorial } from "../../types";

/**
 * What's New: the Tutorials menu itself (this release).
 * Content: messages/en.json › Tutorials.whats-new-tutorials
 */
export const whatsNewTutorials: Tutorial = {
    id: "whats-new-tutorials",
    module: "app",
    feature: "tutorials",
    version: "1.0.0",
    type: "whats-new",
    status: "active",
    roles: ["All signed-in users"],
    entryRoute: "/flight/list",
    launchAnywhere: true,
    trigger: "manual",
    relatedSourceFiles: ["components/tutorials/tutorial-launcher.tsx"],
    relatedComponents: ["TutorialLauncher"],
    steps: [{ id: "launcher", target: "app.header.tutorials", placement: "bottom-right", since: "1.0.0" }],
    lastUpdated: "2026-12-21",
    changelog: [{ version: "1.0.0", date: "2026-12-21", summary: "Introduce the Tutorials menu." }],
};
