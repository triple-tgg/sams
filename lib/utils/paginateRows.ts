/** A row on a page; a row too tall for one page is cut into several, each showing `height` px of its content from `offset`. */
export interface PageRow {
    index: number;
    slice?: { offset: number; height: number };
}

export interface RowPage {
    rows: PageRow[];
    showTotal: boolean;
}

interface PaginateOptions {
    /** Full height of each row in px, padding included. */
    rowHeights: number[];
    /** Space for rows on the first page (below the document header) and on the others. */
    firstCapacity: number;
    nextCapacity: number;
    totalHeight: number;
    /** Padding and border of a row: the part of its height that is not content. */
    rowPadding: number;
    /** Rows are cut only between lines of text. */
    lineHeight: number;
}

/** A cut row shows at least this many lines, so a page never ends with one stray line of it. */
const MIN_SLICE_LINES = 4;

/** Splits table rows into printed pages. The total goes after the last row, on a new page when it does not fit. */
export const paginateRows = ({
    rowHeights,
    firstCapacity,
    nextCapacity,
    totalHeight,
    rowPadding,
    lineHeight,
}: PaginateOptions): RowPage[] => {
    const pages: RowPage[] = [{ rows: [], showTotal: false }];
    let space = firstCapacity;

    const addPage = () => {
        pages.push({ rows: [], showTotal: false });
        space = nextCapacity;
    };
    const addRow = (row: PageRow, height: number) => {
        pages[pages.length - 1].rows.push(row);
        space -= height;
    };

    rowHeights.forEach((rowHeight, index) => {
        if (rowHeight <= space) return addRow({ index }, rowHeight);
        if (rowHeight <= nextCapacity) {
            addPage();
            return addRow({ index }, rowHeight);
        }

        const contentHeight = rowHeight - rowPadding;
        let offset = 0;
        while (offset < contentHeight) {
            const left = contentHeight - offset;
            let lines = Math.floor((space - rowPadding) / lineHeight);
            if (lines * lineHeight < left && lines < MIN_SLICE_LINES) {
                addPage();
                lines = Math.max(1, Math.floor((space - rowPadding) / lineHeight));
            }
            const height = Math.min(left, lines * lineHeight);
            addRow({ index, slice: { offset, height } }, height + rowPadding);
            offset += height;
        }
    });

    if (totalHeight > space) addPage();
    pages[pages.length - 1].showTotal = true;
    return pages;
};
