"use client";

import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { ClipboardCheck, Eye, Lock, MoreHorizontal, Pencil } from "lucide-react";
import { useState } from "react";
import { useMappingStatuses } from "@/lib/api/hooks/useMappingStatuses";
import { useThfStates } from "@/lib/api/hooks/useThfStates";
import { useMenuPermission } from "@/hooks/use-menu-permission";
import { MENU } from "@/lib/permission-codes";
import { canLockThf, getThfStatus } from "@/lib/utils/thfStatus";
import { getPreInvoiceThfStatus } from "@/lib/utils/preInvoiceAudit";
import { getPreInvoiceTotals } from "@/lib/utils/preInvoiceTotals";
import { getInvoiceCurrency, type PreInvoiceItem } from "@/lib/api/contract/invoiceApi";
import { STICKY_TABLE_HEADER, STICKY_TABLE_WRAPPER } from "./stickyTable";
import { PreInvoiceAuditModal } from "./PreInvoiceAuditModal";
import { EditPreInvoicePriceModal } from "./EditPreInvoicePriceModal";
import { getPreInvoiceId } from "@/lib/api/contract/preInvoiceUpdate";
import { LockThfModal, type LockThfTarget } from "./LockThfModal";
import { PreviewThfModal } from "../../flight/list/components/PreviewThfModal";
import { PRE_INVOICE_COLUMNS, REMARK_COLUMN, formatValue, type DateTimeDisplay } from "./PreInvoiceColumns";

interface PreInvoiceTableProps {
    /** Rows of the current page. */
    invoices: PreInvoiceItem[];
    /** Rows of every page, for the totals under the table. */
    allInvoices: PreInvoiceItem[];
    isLoading?: boolean;
    currencyType?: string;
    /** Column ids hidden from the Columns button in the page header. */
    hiddenColumns?: string[];
    /** Date / time format of ATA and ATD. */
    dateTimeDisplay?: DateTimeDisplay;
}

export const PreInvoiceTable = ({
    invoices,
    allInvoices,
    isLoading = false,
    currencyType,
    hiddenColumns = [],
    dateTimeDisplay = "datetime",
}: PreInvoiceTableProps) => {
    const totals = getPreInvoiceTotals(allInvoices);
    const currency = getInvoiceCurrency(invoices, currencyType);

    // ── Column visibility ───────────────────────────────────
    const isVisible = (id: string) => !hiddenColumns.includes(id);
    const visibleColumns = PRE_INVOICE_COLUMNS.filter((c) => isVisible(c.id));
    const showRemark = isVisible(REMARK_COLUMN.id);
    // Visible data columns + Total + Remark (if shown) + Action
    const totalColumnCount = visibleColumns.length + 1 + (showRemark ? 1 : 0) + 1;

    // ── Row actions ─────────────────────────────────────────
    const invoicePerm = useMenuPermission(MENU.INVOICE);
    // Same rule as Flight List / THF Document: Preview THF needs view access to THF
    const thfPerm = useMenuPermission(MENU.THF);
    const [previewFlightInfosId, setPreviewFlightInfosId] = useState<number | null>(null);
    const mappingStatuses = useMappingStatuses();
    const thfStates = useThfStates();
    const [auditInvoice, setAuditInvoice] = useState<PreInvoiceItem | null>(null);
    const [editInvoice, setEditInvoice] = useState<PreInvoiceItem | null>(null);
    const [lockTarget, setLockTarget] = useState<LockThfTarget | null>(null);

    const getThfStatusSource = (inv: PreInvoiceItem | null) =>
        getPreInvoiceThfStatus(inv?.lineMaintenanceObj, mappingStatuses.data ?? [], thfStates.data ?? []);

    // Offered only when both status masters are loaded, so an open request can't be missed
    const canLock = (inv: PreInvoiceItem) =>
        invoicePerm.canEdit &&
        Boolean(inv.lineMaintenanceObj?.id) &&
        Boolean(mappingStatuses.data && thfStates.data) &&
        canLockThf(getThfStatusSource(inv));

    // A locked row keeps the menu item, disabled, so it is clear the THF is already locked
    const showLockedItem = (inv: PreInvoiceItem) => invoicePerm.canEdit && getThfStatus(getThfStatusSource(inv)).isLocked;

    // Disabled on a locked THF, and until the status masters are loaded because a lock can't be seen before that
    const canEditPrice = (inv: PreInvoiceItem) =>
        Boolean(inv.lineMaintenanceObj?.id) &&
        getPreInvoiceId(inv) !== null &&
        Boolean(mappingStatuses.data && thfStates.data) &&
        !getThfStatus(getThfStatusSource(inv)).isLocked;

    const handleLock = (inv: PreInvoiceItem) =>
        setLockTarget({
            lineMaintenancesId: inv.lineMaintenanceObj?.id ?? null,
            thfNumber: inv.lineMaintenanceObj?.thfNumber ?? null,
            arrivalFlightNo: inv.flightNo ?? "",
            departureFlightNo: "",
            airlineObj: inv.airlineObj,
            stationObj: { code: inv.stationCode },
        });

    if (isLoading) {
        return (
            <div className="flex items-center justify-center py-16">
                <div className="flex flex-col items-center gap-3">
                    <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
                    <p className="text-sm text-muted-foreground">Loading pre-invoice data...</p>
                </div>
            </div>
        );
    }

    return (
        <>
            <Table wrapperClassName={`${STICKY_TABLE_WRAPPER} whitespace-nowrap rounded-md border`}>
                <TableHeader className={STICKY_TABLE_HEADER}>
                    <TableRow className="bg-muted/50">
                        {visibleColumns.map((column, index) => (
                            <TableHead
                                key={column.id}
                                data-tour={index === 0 ? "invoice.pre-invoice.first-column" : undefined}
                                className={dateTimeDisplay !== "datetime" && column.narrowHeadClassName ? column.narrowHeadClassName : column.headClassName}
                            >{column.label}</TableHead>
                        ))}
                        {/* Total */}
                        <TableHead className="min-w-[120px] font-semibold">{currency ? `Total (${currency})` : "Total"}</TableHead>
                        {showRemark && <TableHead className={REMARK_COLUMN.headClassName}>{REMARK_COLUMN.label}</TableHead>}
                        <TableHead
                            className="sticky right-0 z-20 w-[72px] bg-default-100 px-4 text-center shadow-[-2px_0_4px_-2px_rgba(0,0,0,0.1)]"
                            data-tour="invoice.pre-invoice.action-column"
                        >
                            Action
                        </TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {invoices.length === 0 ? (
                        <TableRow>
                            <TableCell colSpan={totalColumnCount} className="text-center py-8 text-muted-foreground">
                                No pre-invoice records found
                            </TableCell>
                        </TableRow>
                    ) : (
                        <>
                            {invoices.map((inv, idx) => (
                                <TableRow key={idx}>
                                    {visibleColumns.map((column) => (
                                        <TableCell key={column.id} className={column.cellClassName}>{column.render(inv, { dateTimeDisplay })}</TableCell>
                                    ))}
                                    {/* Total */}
                                    <TableCell className="font-semibold text-primary">
                                        {formatValue(inv.totalServicePrice)}
                                    </TableCell>
                                    {showRemark && <TableCell className={REMARK_COLUMN.cellClassName}>{REMARK_COLUMN.render(inv, { dateTimeDisplay })}</TableCell>}
                                    <TableCell className="sticky right-0 z-10 bg-card px-4 text-center shadow-[-2px_0_4px_-2px_rgba(0,0,0,0.1)]">
                                        <DropdownMenu>
                                            <DropdownMenuTrigger asChild>
                                                <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Row actions">
                                                    <MoreHorizontal className="h-4 w-4" />
                                                </Button>
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent align="end" className="w-40">
                                                {thfPerm.canView && Boolean(inv.lineMaintenanceObj?.flightInfosId) && (
                                                    <DropdownMenuItem
                                                        className="cursor-pointer"
                                                        onSelect={() => setPreviewFlightInfosId(inv.lineMaintenanceObj?.flightInfosId ?? null)}
                                                    >
                                                        <Eye className="mr-2 h-4 w-4 text-primary" />
                                                        Preview THF
                                                    </DropdownMenuItem>
                                                )}
                                                <DropdownMenuItem className="cursor-pointer" onSelect={() => setAuditInvoice(inv)}>
                                                    <ClipboardCheck className="mr-2 h-4 w-4 text-primary" />
                                                    Audit
                                                </DropdownMenuItem>
                                                {invoicePerm.canEdit && (
                                                    <DropdownMenuItem
                                                        className="cursor-pointer"
                                                        disabled={!canEditPrice(inv)}
                                                        onSelect={() => setEditInvoice(inv)}
                                                    >
                                                        <Pencil className="mr-2 h-4 w-4 text-primary" />
                                                        Edit Price
                                                    </DropdownMenuItem>
                                                )}
                                                {(canLock(inv) || showLockedItem(inv)) && (
                                                    <DropdownMenuItem className="cursor-pointer" disabled={!canLock(inv)} onSelect={() => handleLock(inv)}>
                                                        <Lock className="mr-2 h-4 w-4 text-slate-600" />
                                                        Lock THF
                                                    </DropdownMenuItem>
                                                )}
                                            </DropdownMenuContent>
                                        </DropdownMenu>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </>
                    )}
                </TableBody>
            </Table>

            {/* Outside the table's scroll area, so the totals show without scrolling sideways */}
            {allInvoices.length > 0 && (
                <div className="mt-4 rounded-lg border px-4 py-5 sm:px-8" data-tour="invoice.pre-invoice.totals">
                    <dl className="ml-auto grid w-fit grid-cols-[auto_auto] gap-x-8 gap-y-2 text-right tabular-nums sm:gap-x-20">
                        {[
                            { label: "RETENTION FEE TOTAL", value: totals.retentionFee },
                            { label: "SERVICE TOTAL", value: totals.service },
                            { label: "GRAND TOTAL", value: totals.grand, isGrand: true },
                        ].map(({ label, value, isGrand }) => (
                            <div key={label} className={`contents ${isGrand ? "font-bold" : ""}`}>
                                <dt>{label}</dt>
                                <dd className={isGrand ? "text-primary" : ""}>
                                    {value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    {currency && ` ${currency}`}
                                </dd>
                            </div>
                        ))}
                    </dl>
                </div>
            )}

            <PreInvoiceAuditModal
                open={Boolean(auditInvoice)}
                onOpenChange={(open) => !open && setAuditInvoice(null)}
                invoice={auditInvoice}
                thfStatus={getThfStatusSource(auditInvoice)}
            />
            <EditPreInvoicePriceModal
                invoice={editInvoice}
                currencyType={currencyType}
                onClose={() => setEditInvoice(null)}
            />
            <PreviewThfModal
                open={previewFlightInfosId !== null}
                onOpenChange={(open) => !open && setPreviewFlightInfosId(null)}
                flightInfosId={previewFlightInfosId}
            />
            <LockThfModal
                open={Boolean(lockTarget)}
                onOpenChange={(open) => !open && setLockTarget(null)}
                flight={lockTarget}
            />
        </>
    );
};
