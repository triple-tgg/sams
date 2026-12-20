import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { buildStaffImportReview } from "./staffImportReview";

const color = (cell: ExcelJS.Cell) => (cell.fill as ExcelJS.FillPattern | undefined)?.fgColor?.argb;

describe("buildStaffImportReview", () => {
    it("colours ready rows green and only the faulty cells red, with the reasons in Remark", async () => {
        const built = await buildStaffImportReview([
            {
                name: "Staff Info",
                headers: ["Employee ID", "Position", "Station ID"],
                rows: [
                    { values: ["0004", "Duty Engineer", "BKK"], problems: [] },
                    {
                        values: ["0005", "", "HQ"],
                        problems: [
                            { header: "Position", reason: "No position." },
                            { header: "Station ID", reason: "Station is unknown." },
                        ],
                    },
                    { values: ["0006", "Duty Engineer", "BKK"], problems: [{ header: null, reason: "Rejected." }] },
                    { values: ["0007", "", "BKK"], problems: [{ header: "Position", reason: "No position.", warning: true }] },
                    {
                        values: ["0008", "", "HQ"],
                        problems: [
                            { header: "Position", reason: "No position.", warning: true },
                            { header: "Station ID", reason: "Station is unknown." },
                        ],
                    },
                ],
            },
        ]);
        // Through a real file, as Excel will open it
        const workbook = new ExcelJS.Workbook();
        await workbook.xlsx.load(await built.xlsx.writeBuffer());
        const ws = workbook.getWorksheet("Staff Info")!;

        expect(ws.getCell("D1").value).toBe("Remark");
        expect(ws.getCell("A2").value).toBe("0004");
        expect(["A2", "B2", "C2", "D2"].map((c) => color(ws.getCell(c)))).toEqual(Array(4).fill("FFE2F0D9"));
        expect(ws.getCell("D2").value).toBe("Ready to import");

        expect(["A3", "B3", "C3", "D3"].map((c) => color(ws.getCell(c)))).toEqual([undefined, "FFFFC7CE", "FFFFC7CE", "FFFFC7CE"]);
        expect(ws.getCell("D3").value).toBe("No position.\nStation is unknown.");

        expect(["A4", "D4"].map((c) => color(ws.getCell(c)))).toEqual([undefined, "FFFFC7CE"]);

        // A warning leaves the row importable; with an error beside it the row is not
        expect(["A5", "B5", "C5", "D5"].map((c) => color(ws.getCell(c)))).toEqual(["FFE2F0D9", "FFFFEB9C", "FFE2F0D9", "FFFFEB9C"]);
        expect(ws.getCell("D5").value).toBe("Ready to import\nNo position.");
        expect(["A6", "B6", "C6", "D6"].map((c) => color(ws.getCell(c)))).toEqual([undefined, "FFFFEB9C", "FFFFC7CE", "FFFFC7CE"]);
    });
});
