import type { Tutorial } from "../../types";

/**
 * First-time onboarding + cross-page workflow. Starts on whatever page the
 * user is on (header / sidebar steps), then moves to Flight List — that last
 * part is dropped for users who cannot open Flight List.
 * Content: messages/en.json › Tutorials.app-getting-started
 */
export const appGettingStarted: Tutorial = {
    id: "app-getting-started",
    module: "app",
    feature: "navigation",
    version: "1.0.0",
    type: "first-time-onboarding",
    status: "active",
    roles: ["All signed-in users"],
    entryRoute: "/flight/list",
    launchAnywhere: true,
    // Auto-start additionally needs NEXT_PUBLIC_TUTORIAL_AUTO_START=true (off by default).
    trigger: "first-visit",
    relatedSourceFiles: [
        "components/partials/header/index.tsx",
        "components/partials/header/profile-info.tsx",
        "components/partials/sidebar/menu/menu-classic.tsx",
        "components/partials/sidebar/menu/sheet-menu.tsx",
        "components/tutorials/tutorial-launcher.tsx",
        "app/[locale]/(protected)/flight/list/components/list-table.tsx",
    ],
    relatedComponents: ["DashCodeHeader", "ProfileInfo", "MenuClassic", "SheetMenu", "TutorialLauncher"],
    relatedBusinessRules: ["Sidebar shows only menus the role can view (lib/menus.ts, use-filtered-menu-list)"],
    steps: [
        { id: "welcome" },
        {
            id: "navigation",
            target: "app.sidebar.nav",
            responsiveTargets: [{ below: 1280, target: "app.header.mobile-menu" }],
            placement: "right",
        },
        { id: "profile", target: "app.header.profile", placement: "bottom-right" },
        { id: "tutorials", target: "app.header.tutorials", placement: "bottom-right" },
        { id: "flight-list", target: "flight.list.header", placement: "bottom", route: "/flight/list" },
    ],
    lastUpdated: "2026-12-21",
    changelog: [{ version: "1.0.0", date: "2026-12-21", summary: "Pilot: first-time onboarding." }],
};
