import { describe, expect, it } from "vitest";
import { paginateRows } from "./paginateRows";

const paginate = (rowHeights: number[]) =>
    paginateRows({ rowHeights, firstCapacity: 300, nextCapacity: 500, totalHeight: 40, rowPadding: 20, lineHeight: 16 });

describe("paginateRows", () => {
    it("keeps everything on one page when it fits", () => {
        expect(paginate([100, 160])).toEqual([{ rows: [{ index: 0 }, { index: 1 }], showTotal: true }]);
    });

    it("moves a row that does not fit to the next page", () => {
        expect(paginate([200, 200])).toEqual([
            { rows: [{ index: 0 }], showTotal: false },
            { rows: [{ index: 1 }], showTotal: true },
        ]);
    });

    it("gives the total its own page when the last page is full", () => {
        expect(paginate([290])).toEqual([
            { rows: [{ index: 0 }], showTotal: false },
            { rows: [], showTotal: true },
        ]);
    });

    it("cuts a row taller than a page without losing content or overflowing", () => {
        const content = 16 * 80;
        const pages = paginate([100, content + 20, 100]);
        const slices = pages.flatMap((p) => p.rows).filter((r) => r.index === 1).map((r) => r.slice!);

        expect(slices[0].offset).toBe(0);
        slices.slice(1).forEach((s, i) => expect(s.offset).toBe(slices[i].offset + slices[i].height));
        expect(slices.reduce((sum, s) => sum + s.height, 0)).toBe(content);
        slices.forEach((s) => expect(s.offset % 16).toBe(0));
        pages.forEach((page, i) => {
            const used = page.rows.reduce((sum, r) => sum + (r.slice ? r.slice.height + 20 : 100), page.showTotal ? 40 : 0);
            expect(used).toBeLessThanOrEqual(i === 0 ? 300 : 500);
        });
    });

    it("returns one page for no rows", () => {
        expect(paginate([])).toEqual([{ rows: [], showTotal: true }]);
    });
});
