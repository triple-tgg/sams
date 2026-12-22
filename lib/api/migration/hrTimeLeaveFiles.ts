import { downloadMigrationExport, downloadMigrationTemplate, todayYmd } from "./migrationFiles";

/** GET /migration/timetable-assignments-template — Excel template for shift assignments. */
export const getTimetableAssignmentsTemplate = () =>
    downloadMigrationTemplate("/migration/timetable-assignments-template", "Timetable Assignments Template.xlsx");

/** POST /migration/timetable-assignments-export — all shift assignments as an Excel file. */
export const exportTimetableAssignments = () =>
    downloadMigrationExport(
        "/migration/timetable-assignments-export",
        `Timetable Assignments Export ${todayYmd()}.xlsx`,
        "Failed to export shift assignments"
    );

/** GET /migration/leaves-template — Excel template for staff leave. */
export const getLeavesTemplate = () => downloadMigrationTemplate("/migration/leaves-template", "Leaves Template.xlsx");

/** POST /migration/leaves-export — all staff leave as an Excel file. */
export const exportLeaves = () =>
    downloadMigrationExport("/migration/leaves-export", `Leaves Export ${todayYmd()}.xlsx`, "Failed to export leave");
