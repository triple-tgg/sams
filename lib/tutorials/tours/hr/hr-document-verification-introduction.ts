import { MENU } from "@/lib/permission-codes";
import type { Tutorial } from "../../types";

/**
 * Page introduction of HR › Document Verification (/hr/document-verification).
 * Read-only: every step only highlights (no requiredAction); buttons that
 * change data are explained, never clicked.
 * Content: messages/en.json › Tutorials.hr-document-verification-introduction
 * Behaviour read from the related source files (2026-12-21).
 */
export const hrDocumentVerificationIntroduction: Tutorial = {
    id: "hr-document-verification-introduction",
    module: "hr",
    feature: "document-verification",
    version: "1.0.0",
    type: "page-introduction",
    status: "active",
    roles: ["Any role with Document Verification › View"],
    permissions: { allOf: [{ menuCodes: MENU.HR_DOCUMENT_VERIFICATION, action: "canView" }] },
    entryRoute: "/hr/document-verification",
    trigger: "manual",
    relatedSourceFiles: [
        "app/[locale]/(protected)/hr/document-verification/page.tsx",
    ],
    relatedComponents: ["DocumentVerificationPage"],
    relatedBusinessRules: [
        "Approve / Reject only for Pending documents and need Document Verification › Edit",
        "Reject needs a remark",
    ],
    steps: [
        { id: "overview" },
        { id: "filters", target: "hr.document-verification.filters", placement: "bottom" },
        { id: "table", target: "hr.document-verification.table-header", placement: "bottom" },
    ],
    lastUpdated: "2026-12-21",
    changelog: [{ version: "1.0.0", date: "2026-12-21", summary: "New: Document Verification page introduction." }],
};
