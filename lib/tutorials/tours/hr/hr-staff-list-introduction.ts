import { MENU } from "@/lib/permission-codes";
import type { Tutorial } from "../../types";

/**
 * Page introduction of HR › Staff List (/hr/staff).
 * Read-only: every step only highlights (no requiredAction); buttons that
 * change data are explained, never clicked.
 * Content: messages/en.json › Tutorials.hr-staff-list-introduction
 * Behaviour read from the related source files (2026-12-25).
 */
export const hrStaffListIntroduction: Tutorial = {
    id: "hr-staff-list-introduction",
    module: "hr",
    feature: "staff",
    version: "1.2.0",
    type: "page-introduction",
    status: "active",
    roles: ["Any role with HR Staff › View"],
    permissions: { allOf: [{ menuCodes: MENU.HR_STAFF, action: "canView" }] },
    entryRoute: "/hr/staff",
    trigger: "manual",
    relatedSourceFiles: [
        "app/[locale]/(protected)/hr/staff/page.tsx",
        "app/[locale]/(protected)/hr/staff/components/DeleteStaffDialog.tsx",
        "app/[locale]/(protected)/hr/staff/components/StaffExcelImportModal.tsx",
        "lib/api/migration/amelFiles.ts",
        "lib/api/migration/amelImport.ts",
    ],
    relatedComponents: ["StaffListPage", "StaffExcelImportModal", "DeleteStaffDialog"],
    relatedBusinessRules: [
        "Search is sent to the API as keyword (server-side)",
        "Export needs HR Staff › Export; Template, Import Excel and New Staff need HR Staff › Create; Delete (row menu) needs HR Staff › Delete",
        "AMEL button menu: Import AMEL (POST /migration/import-list-staff-amels, after a preview) and AMEL Template (GET /migration/amels-template) need HR Staff › Create; AMEL Export (/migration/amels-export) needs HR Staff › Export",
        "Refresh clears search and filters and reloads; clicking a row opens the staff profile",
        "Employment Status filter (multi-select) sends lsEmploymentStatusId; default Current staff = every status the master flags active (Resign and Blacklist are inactive); All Status sends []",
    ],
    steps: [
        { id: "overview" },
        {
            id: "header-actions",
            target: "hr.staff.header-actions",
            placement: "bottom-right",
            since: "1.2.0",
            // Every button here is behind canExport or canCreate: without both the area is empty.
            permissions: { anyOf: [{ menuCodes: MENU.HR_STAFF, action: ["canExport", "canCreate"] }] },
        },
        { id: "filters", target: "hr.staff.filters", placement: "bottom" },
        { id: "table", target: "hr.staff.table-header", placement: "bottom" },
    ],
    lastUpdated: "2026-12-25",
    changelog: [
        { version: "1.2.0", date: "2026-12-25", summary: "Header actions step: AMEL menu adds Import AMEL (preview before saving)." },
        { version: "1.1.0", date: "2026-12-23", summary: "Header actions step: new AMEL button with AMEL Template and AMEL Export." },
        { version: "1.0.4", date: "2026-12-22", summary: "Header actions step: ⋮ menu order is now Import Excel, Export, Template." },
        { version: "1.0.3", date: "2026-12-22", summary: "Header actions step: Export, Template and Import Excel moved into the ⋮ menu." },
        { version: "1.0.2", date: "2026-12-22", summary: "Wording: Current staff = every status the Employment Status master flags active (Resign and Blacklist are inactive)." },
        { version: "1.0.1", date: "2026-12-22", summary: "Wording: the list starts at Current staff; the Status filter is now Employment Status (multi-select)." },
        { version: "1.0.0", date: "2026-12-21", summary: "New: Staff List page introduction." },
    ],
};
