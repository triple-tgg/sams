import type { Workbook } from "exceljs";

/** Added by the review file; a file imported again has it dropped. */
export const REVIEW_REMARK_HEADER = "Remark";
export const REVIEW_READY_TEXT = "Ready to import";

/** One thing wrong with a row. `header` is the column at fault; null when the problem is not tied to one. */
export interface ReviewProblem {
    header: string | null;
    reason: string;
    /** The row can still be imported. */
    warning?: boolean;
}

export interface ReviewSheet {
    name: string;
    headers: string[];
    rows: Array<{ values: string[]; problems: ReviewProblem[] }>;
}

const fill = (argb: string) => ({ type: "pattern" as const, pattern: "solid" as const, fgColor: { argb } });
const READY_FILL = fill("FFE2F0D9");
const ERROR_FILL = fill("FFFFC7CE");
const WARNING_FILL = fill("FFFFEB9C");
const HEADER_FILL = fill("FFE2E8F0");
const ERROR_FONT = { color: { argb: "FF9C0006" } };
const WARNING_FONT = { color: { argb: "FF7F6000" } };

/**
 * The import sheets as a workbook to hand back for correction: rows that can be imported are green, the cells
 * at fault are red (yellow when they do not stop the import), and the last column says why. Every value is text, so ids keep their leading zeros.
 */
export async function buildStaffImportReview(sheets: ReviewSheet[]): Promise<Workbook> {
    const module = await import("exceljs");
    const ExcelJS = module.default ?? module;
    const workbook = new ExcelJS.Workbook();

    for (const sheet of sheets) {
        const columns = [...sheet.headers, REVIEW_REMARK_HEADER];
        const ws = workbook.addWorksheet(sheet.name, { views: [{ state: "frozen", ySplit: 1 }] });

        const head = ws.addRow(columns);
        head.eachCell((cell) => {
            cell.font = { bold: true };
            cell.fill = HEADER_FILL;
        });

        for (const { values, problems } of sheet.rows) {
            const ready = problems.every((p) => p.warning);
            const reasons = Array.from(new Set(problems.map((p) => p.reason)));
            const row = ws.addRow([...values, [...(ready ? [REVIEW_READY_TEXT] : []), ...reasons].join("\n")]);
            const errors = new Set(problems.filter((p) => !p.warning).map((p) => p.header));
            const warnings = new Set(problems.filter((p) => p.warning).map((p) => p.header));
            columns.forEach((header, i) => {
                const isRemark = i === columns.length - 1;
                const cell = row.getCell(i + 1);
                cell.numFmt = "@";
                cell.alignment = { vertical: "top", wrapText: isRemark };
                if (isRemark ? !ready : errors.has(header)) {
                    cell.fill = ERROR_FILL;
                    cell.font = ERROR_FONT;
                } else if (isRemark ? problems.length > 0 : warnings.has(header)) {
                    cell.fill = WARNING_FILL;
                    cell.font = WARNING_FONT;
                } else if (ready) {
                    cell.fill = READY_FILL;
                }
            });
        }

        columns.forEach((header, i) => {
            const longest = sheet.rows.reduce((max, r) => Math.max(max, (r.values[i] ?? "").length), header.length);
            ws.getColumn(i + 1).width = i === columns.length - 1 ? 80 : Math.min(Math.max(longest + 3, 10), 40);
        });
        ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } };
    }
    return workbook;
}
