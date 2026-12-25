import { downloadMigrationExport, downloadMigrationTemplate, todayYmd } from "./migrationFiles";

/** GET /migration/amels-template — Excel template for staff AMEL licences. */
export const getAmelsTemplate = () => downloadMigrationTemplate("/migration/amels-template", "AMELs Template.xlsx");

/** GET /migration/amels-export — all staff AMEL licences as an Excel file. */
export const exportAmels = () =>
    downloadMigrationExport("/migration/amels-export", `AMELs Export ${todayYmd()}.xlsx`, "Failed to export AMEL licences");
