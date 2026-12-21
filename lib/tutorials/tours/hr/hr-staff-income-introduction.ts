import { MENU } from "@/lib/permission-codes";
import type { Tutorial } from "../../types";

/**
 * Page introduction of HR › Staff Income (/hr/employee-income).
 * Read-only: every step only highlights (no requiredAction); buttons that
 * change data are explained, never clicked.
 * Content: messages/en.json › Tutorials.hr-staff-income-introduction
 * Behaviour read from the related source files (2026-12-21).
 */
export const hrStaffIncomeIntroduction: Tutorial = {
    id: "hr-staff-income-introduction",
    module: "hr",
    feature: "staff-income",
    version: "1.0.0",
    type: "page-introduction",
    status: "active",
    roles: ["Any role with Staff Income › View"],
    permissions: { allOf: [{ menuCodes: MENU.HR_STAFF_INCOME, action: "canView" }] },
    entryRoute: "/hr/employee-income",
    trigger: "manual",
    relatedSourceFiles: [
        "app/[locale]/(protected)/hr/employee-income/page.tsx",
        "app/[locale]/(protected)/hr/employee-income/components/CalculationPreview.tsx",
        "app/[locale]/(protected)/hr/employee-income/components/RuleFormDialog.tsx",
        "lib/api/master/income-rules/income-rules.interface.ts",
    ],
    relatedComponents: ["EmployeeIncomePage", "CalculationPreview", "RuleFormDialog"],
    relatedBusinessRules: [
        "Rule categories: License, Type Rating (INCOME_RULE_CATEGORIES)",
        "Add Rule needs Staff Income › Create; Edit / Delete need Edit / Delete",
        "Calculation Preview is calculated in the page; it calls no API and saves nothing",
    ],
    steps: [
        { id: "overview" },
        { id: "header-actions", target: "hr.staff-income.header-actions", placement: "bottom-right" },
        { id: "tabs", target: "hr.staff-income.tabs", placement: "bottom" },
        { id: "rules", target: "hr.staff-income.rules-header", placement: "bottom" },
    ],
    lastUpdated: "2026-12-21",
    changelog: [{ version: "1.0.0", date: "2026-12-21", summary: "New: Staff Income page introduction." }],
};
