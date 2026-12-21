import { MENU } from "@/lib/permission-codes";
import type { Tutorial } from "../../types";

/**
 * Page introduction of a training session (/qa/training-scheduler/[id]).
 *
 * The entry route has a dynamic segment, so the tour is listed and runs only
 * while the user is on a session page (lib/tutorials/paths.ts matchesRoute).
 *
 * Read-only: every step only highlights. The page is full of writes — the
 * status select saves as soon as it changes (no confirm), Add / Remove staff,
 * Submit Score, the e-mail buttons send mail, Issue Certificates — so the
 * tour explains them and never lets the user press them.
 *
 * Content: messages/en.json › Tutorials.qa-training-session-introduction
 * Behaviour read from qa/training-scheduler/[id]/page.tsx (ALLOWED_NEXT_STATUS,
 * handleStatusChange, Add Staff panel, Enrolled Staff table) (2026-12-22).
 */
export const qaTrainingSessionIntroduction: Tutorial = {
    id: "qa-training-session-introduction",
    module: "qa",
    feature: "training-session",
    version: "1.0.0",
    type: "page-introduction",
    status: "active",
    roles: ["Any role with Training Scheduler › View"],
    permissions: { allOf: [{ menuCodes: MENU.QA_TRAINING_SCHEDULER, action: "canView" }] },
    entryRoute: "/qa/training-scheduler/[id]",
    trigger: "manual",
    relatedSourceFiles: ["app/[locale]/(protected)/qa/training-scheduler/[id]/page.tsx"],
    relatedComponents: ["ScheduleDetailPage", "PrintAttendanceModal", "EvidenceUploadModal", "CertificateModal", "CertificateAllModal", "EmailPreviewDialog"],
    relatedBusinessRules: [
        "Status changes save at once and follow ALLOWED_NEXT_STATUS (e.g. Open Registration → Registration Closed or Cancelled; Grading → Completed)",
        "Completed needs every enrolled staff graded and at least one evidence file",
        "Staff can be added only while the status is Open Registration and the session is not full",
        "Scores are entered during Grading; certificates are issued once Completed (Training Scheduler › Export)",
        "Only staff with Draft status can be removed",
        "E-mail buttons, Add / Remove staff and the status select need Training Scheduler › Edit; Print Attendance Form and certificates need › Export",
    ],
    steps: [
        { id: "overview" },
        // The session loads after the page opens.
        { id: "status", target: "qa.session.status-actions", placement: "bottom-right", timeoutMs: 10000 },
        { id: "session-info", target: "qa.session.capacity", placement: "right" },
        { id: "add-staff", target: "qa.session.add-staff", placement: "right" },
        { id: "enrolled-toolbar", target: "qa.session.enrolled-toolbar", placement: "bottom" },
        { id: "enrolled-table", target: "qa.session.enrolled-table", placement: "bottom" },
    ],
    lastUpdated: "2026-12-22",
    changelog: [{ version: "1.0.0", date: "2026-12-22", summary: "New: training session page introduction." }],
};
