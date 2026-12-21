import { MENU } from "@/lib/permission-codes";
import type { Tutorial } from "../../types";

/**
 * Page introduction of Contract › Contract Log (/contract/log?contractNo=…).
 * The page needs a contract chosen in the list (row ⋯ › View Log). Launched
 * without one, the log steps wait and then offer to continue without them.
 * Read-only: "Load older" and "Show unchanged values" are explained, not used.
 * Content: messages/en.json › Tutorials.contract-log-introduction
 * Behaviour read from the related source files (2026-12-21).
 */
export const contractLogIntroduction: Tutorial = {
    id: "contract-log-introduction",
    module: "contract",
    feature: "log",
    version: "1.0.0",
    type: "page-introduction",
    status: "active",
    roles: ["Any role with Contract › View"],
    permissions: { allOf: [{ menuCodes: MENU.CONTRACT, action: "canView" }] },
    entryRoute: "/contract/log",
    trigger: "manual",
    relatedSourceFiles: [
        "app/[locale]/(protected)/contract/log/page.tsx",
        "lib/utils/contractLog.ts",
        "lib/api/hooks/useContractLog.ts",
    ],
    relatedComponents: ["ContractLogPage", "LogEventCard", "ChangeTable"],
    relatedBusinessRules: [
        "Newest save first; each save is tagged Edited or First version",
        "Changed values show Before (struck through) and After on an amber row",
        "Older saves load page by page with Load older",
    ],
    steps: [
        { id: "overview" },
        { id: "back", target: "contract.log.back", placement: "bottom-left" },
        { id: "toolbar", target: "contract.log.toolbar", placement: "bottom", timeoutMs: 10000 },
        { id: "event", target: "contract.log.first-event", placement: "bottom-left", timeoutMs: 10000 },
    ],
    lastUpdated: "2026-12-21",
    changelog: [{ version: "1.0.0", date: "2026-12-21", summary: "New: Contract Log page introduction." }],
};
