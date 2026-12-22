import { downloadMigrationExport, downloadMigrationTemplate, todayYmd } from "./migrationFiles";

/** GET /migration/amels-template — Excel template for staff AMEL licences. */
export const getAmelsTemplate = () => downloadMigrationTemplate("/migration/amels-template", "AMELs Template.xlsx");

/** POST /migration/amels-export (GET if the server answers 405) — all staff AMEL licences as an Excel file. */
export const exportAmels = () =>
    downloadMigrationExport("/migration/amels-export", `AMELs Export ${todayYmd()}.xlsx`, "Failed to export AMEL licences");
