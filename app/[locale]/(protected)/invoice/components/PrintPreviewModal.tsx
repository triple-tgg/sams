"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Printer } from "lucide-react";
import { getInvoiceCurrency, type DraftInvoiceItem } from "@/lib/api/contract/invoiceApi";
import { paginateRows, type PageRow, type RowPage } from "@/lib/utils/paginateRows";

interface PrintPreviewModalProps {
    open: boolean;
    onClose: () => void;
    invoices: DraftInvoiceItem[];
    isLoading?: boolean;
    isError?: boolean;
    canPrint: boolean;
    airlineCode?: string;
    stationCodes?: string;
    dateRange?: string;
    currencyType?: string;
}

const LINE_HEIGHT = 16;
const CELL_PADDING = 8;
const ROW_BORDER = 1;
// A4 minus the 15mm margins, in CSS px, with a little slack for rounding
const CONTENT_HEIGHT = Math.floor((267 / 25.4) * 96) - 4;

// The preview and the printed document share this CSS. It sets everything the pages need,
// because the app's own styles do not reach the print frame.
const PAGE_CSS = `
.di-page, .di-measure { box-sizing: border-box; font: 12px/${LINE_HEIGHT}px Arial, Helvetica, sans-serif; color: #333; text-align: left; letter-spacing: normal; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.di-page { position: relative; width: 210mm; height: 297mm; padding: 15mm; background: #fff; overflow: hidden; }
.di-measure { width: 180mm; }
.di-page *, .di-measure * { box-sizing: border-box; margin: 0; padding: 0; line-height: inherit; }
.di-page b, .di-page strong, .di-measure b, .di-measure strong { font-weight: bold; }
.di-head { padding-bottom: 32px; text-align: center; }
.di-head h1 { font-size: 22px; line-height: 28px; font-weight: bold; letter-spacing: 1px; color: #2b62a6; }
.di-head .di-rule { margin-top: 12px; border-top: 2px solid #2b62a6; }
.di-head .di-date { margin-top: 8px; margin-bottom: -20px; font-size: 10px; text-align: right; color: #888; }
.di-table { width: 100%; table-layout: fixed; border-collapse: separate; border-spacing: 0; }
.di-table th, .di-table td { padding: ${CELL_PADDING}px; text-align: left; vertical-align: top; overflow-wrap: anywhere; }
.di-table th { background: #2b62a6; color: #fff; font-size: 10px; font-weight: bold; text-transform: uppercase; }
.di-table td { border-bottom: ${ROW_BORDER}px solid #e5e7eb; }
.di-table .di-num { text-align: right; overflow-wrap: normal; }
.di-table .di-even td { background: #f9fafb; }
.di-table .di-total td { border-top: 2px solid #2b62a6; background: #eff6ff; font-weight: bold; }
.di-desc { white-space: pre-line; }
.di-slice { overflow: hidden; }
.di-foot { position: absolute; right: 15mm; bottom: 6mm; font-size: 10px; color: #888; }
`;

const PRINT_CSS = `
@page { size: A4 portrait; margin: 0; }
html, body { margin: 0; padding: 0; background: #fff; }
.di-page { break-after: page; }
.di-page:last-child { break-after: auto; }
`;

const formatCurrency = (value: number) =>
    value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

type DocumentProps = Pick<PrintPreviewModalProps, "invoices" | "airlineCode" | "stationCodes" | "dateRange" | "currencyType">;

const DocumentHeader = ({ airlineCode, stationCodes, dateRange }: DocumentProps) => (
    <div className="di-head">
        <h1>DRAFT-INVOICE</h1>
        <p><strong>Customer:</strong> {airlineCode || "All Airlines"}</p>
        <p><strong>Station:</strong> {stationCodes || "All Stations"}</p>
        <p><strong>Period:</strong> {dateRange}</p>
        <div className="di-rule" />
        <p className="di-date">
            Printed: {new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}
        </p>
    </div>
);

const InvoiceRow = ({ invoice, row }: { invoice: DraftInvoiceItem; row: PageRow }) => {
    const { slice } = row;
    const isContinued = Boolean(slice && slice.offset > 0);
    const description = <div className="di-desc" dangerouslySetInnerHTML={{ __html: invoice.descrition }} />;

    return (
        <tr className={row.index % 2 === 1 ? "di-even" : undefined}>
            <td>{!isContinued && invoice.item}</td>
            <td>
                {slice ? (
                    <div className="di-slice" style={{ height: slice.height }}>
                        <div style={{ marginTop: -slice.offset }}>{description}</div>
                    </div>
                ) : (
                    description
                )}
            </td>
            <td className="di-num">{!isContinued && formatCurrency(invoice.quantity)}</td>
            <td className="di-num">{!isContinued && formatCurrency(invoice.unitPrice)}</td>
            <td className="di-num">{!isContinued && formatCurrency(invoice.amount)}</td>
        </tr>
    );
};

const InvoiceTable = ({ invoices, currencyType, page }: DocumentProps & { page: RowPage }) => {
    const currency = getInvoiceCurrency(invoices, currencyType);
    const withCurrency = (label: string) => (currency ? `${label} (${currency})` : label);

    return (
        <table className="di-table">
            <colgroup>
                <col style={{ width: 60 }} />
                <col />
                <col style={{ width: 85 }} />
                <col style={{ width: 120 }} />
                <col style={{ width: 130 }} />
            </colgroup>
            <thead>
                <tr>
                    <th>Item</th>
                    <th>Description</th>
                    <th className="di-num">Quantity</th>
                    <th className="di-num">{withCurrency("Unit Price")}</th>
                    <th className="di-num">{withCurrency("Amount")}</th>
                </tr>
            </thead>
            <tbody>
                {page.rows.map(
                    (row) =>
                        // A refetch can shorten the list before the pages are measured again
                        invoices[row.index] && (
                            <InvoiceRow key={`${row.index}-${row.slice?.offset ?? 0}`} invoice={invoices[row.index]} row={row} />
                        )
                )}
                {page.showTotal && (
                    <tr className="di-total">
                        <td colSpan={2}>TOTAL</td>
                        <td className="di-num">{formatCurrency(invoices.reduce((sum, inv) => sum + inv.quantity, 0))}</td>
                        <td />
                        <td className="di-num">
                            {formatCurrency(invoices.reduce((sum, inv) => sum + inv.amount, 0))}
                            {currency && ` ${currency}`}
                        </td>
                    </tr>
                )}
            </tbody>
        </table>
    );
};

/** Lays the whole document out off screen, measures it, then shows it cut into A4 pages. */
const InvoicePages = ({ pagesRef, ...props }: DocumentProps & { pagesRef: React.RefObject<HTMLDivElement | null> }) => {
    const { invoices, airlineCode, stationCodes, dateRange, currencyType } = props;
    const measureRef = useRef<HTMLDivElement>(null);
    const [pages, setPages] = useState<RowPage[]>([]);

    useLayoutEffect(() => {
        const root = measureRef.current;
        if (!root) return;
        // offsetHeight, not getBoundingClientRect: the dialog's opening animation scales the latter
        const heightOf = (selector: string) => root.querySelector<HTMLElement>(selector)?.offsetHeight ?? 0;
        const rowHeights = Array.from(root.querySelectorAll<HTMLElement>("tbody > tr:not(.di-total)"), (tr) => tr.offsetHeight);
        const nextCapacity = CONTENT_HEIGHT - heightOf("thead");

        setPages(
            paginateRows({
                rowHeights,
                firstCapacity: nextCapacity - heightOf(".di-head"),
                nextCapacity,
                totalHeight: heightOf(".di-total"),
                rowPadding: CELL_PADDING * 2 + ROW_BORDER,
                lineHeight: LINE_HEIGHT,
            })
        );
    }, [invoices, airlineCode, stationCodes, dateRange, currencyType]);

    return (
        <>
            <div className="invisible absolute h-0 overflow-hidden" aria-hidden>
                <div ref={measureRef} className="di-measure">
                    <DocumentHeader {...props} />
                    <InvoiceTable {...props} page={{ rows: invoices.map((_, index) => ({ index })), showTotal: true }} />
                </div>
            </div>
            <div ref={pagesRef} className="mx-auto flex w-fit flex-col gap-6">
                {pages.map((page, i) => (
                    <div key={i} className="di-page shadow-xl">
                        {i === 0 && <DocumentHeader {...props} />}
                        <InvoiceTable {...props} page={page} />
                        <div className="di-foot">
                            Page {i + 1} of {pages.length}
                        </div>
                    </div>
                ))}
            </div>
        </>
    );
};

const printPages = (html: string) => {
    const iframe = document.createElement("iframe");
    iframe.style.cssText = "position:fixed;width:0;height:0;border:0;visibility:hidden";
    iframe.onload = () => {
        const win = iframe.contentWindow;
        if (!win) return;
        win.onafterprint = () => iframe.remove();
        win.focus();
        win.print();
    };
    iframe.srcdoc = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>DRAFT-INVOICE</title><style>${PAGE_CSS}${PRINT_CSS}</style></head><body>${html}</body></html>`;
    document.body.appendChild(iframe);
};

export const PrintPreviewModal = ({
    open,
    onClose,
    isLoading = false,
    isError = false,
    canPrint,
    ...documentProps
}: PrintPreviewModalProps) => {
    const pagesRef = useRef<HTMLDivElement>(null);
    const hasInvoices = !isLoading && !isError && documentProps.invoices.length > 0;

    return (
        <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
            <DialogContent size="full" className="flex flex-col gap-0 border-0 p-0 sm:rounded-none" aria-describedby={undefined}>
                <style>{PAGE_CSS}</style>
                <DialogHeader className="shrink-0 flex-row items-center justify-between space-y-0 border-b py-3 pl-6 pr-14">
                    <DialogTitle className="text-lg">Draft Invoice Preview</DialogTitle>
                    {canPrint && (
                        <Button
                            size="sm"
                            className="gap-2"
                            disabled={!hasInvoices}
                            onClick={() => pagesRef.current && printPages(pagesRef.current.innerHTML)}
                        >
                            <Printer className="h-4 w-4" />
                            Print
                        </Button>
                    )}
                </DialogHeader>

                <div className="relative min-h-0 flex-1 overflow-auto bg-slate-200 p-6">
                    {hasInvoices ? (
                        <InvoicePages {...documentProps} pagesRef={pagesRef} />
                    ) : (
                        <div className="flex h-full flex-col items-center justify-center gap-3 text-sm text-slate-600">
                            {isLoading ? (
                                <>
                                    <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
                                    <p>Loading draft invoice...</p>
                                </>
                            ) : (
                                <p>{isError ? "Could not load the draft invoice. Please search again." : "No draft invoice records found"}</p>
                            )}
                        </div>
                    )}
                </div>
            </DialogContent>
        </Dialog>
    );
};
