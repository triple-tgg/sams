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
import { CheckCircle2, ClipboardCheck, Lock, MoreHorizontal, XCircle } from "lucide-react";
import { useState } from "react";
import { useMappingStatuses } from "@/lib/api/hooks/useMappingStatuses";
import { useThfStates } from "@/lib/api/hooks/useThfStates";
import { useMenuPermission } from "@/hooks/use-menu-permission";
import { MENU } from "@/lib/permission-codes";
import { canLockThf, getThfStatus } from "@/lib/utils/thfStatus";
import { getPreInvoiceThfStatus } from "@/lib/utils/preInvoiceAudit";
import { getInvoiceCurrency, type PreInvoiceItem } from "@/lib/api/contract/invoiceApi";
import { STICKY_TABLE_HEADER, STICKY_TABLE_WRAPPER } from "./stickyTable";
import { PreInvoiceAuditModal } from "./PreInvoiceAuditModal";
import { LockThfModal, type LockThfTarget } from "./LockThfModal";

interface PreInvoiceTableProps {
    invoices: PreInvoiceItem[];
    isLoading?: boolean;
    currencyType?: string;
}

const formatDate = (dateString: string | null) => {
    if (!dateString) return "-";
    return new Date(dateString).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    });
};

const formatValue = (value: number | null) => {
    if (!value) return "-";
    return value.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
};

export const PreInvoiceTable = ({
    invoices,
    isLoading = false,
    currencyType,
}: PreInvoiceTableProps) => {
    // Calculate grand total
    const grandTotal = invoices.reduce((sum, inv) => sum + (inv.totalServicePrice ?? 0), 0);
    const currency = getInvoiceCurrency(invoices, currencyType);

    // ── Row actions ─────────────────────────────────────────
    const invoicePerm = useMenuPermission(MENU.INVOICE);
    const mappingStatuses = useMappingStatuses();
    const thfStates = useThfStates();
    const [auditInvoice, setAuditInvoice] = useState<PreInvoiceItem | null>(null);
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
                        {/* Flight Info */}
                        <TableHead className="min-w-[100px]">Date</TableHead>
                        <TableHead className="min-w-[80px]">Airline</TableHead>
                        <TableHead className="min-w-[80px]">Station</TableHead>
                        <TableHead className="min-w-[80px]">Currency</TableHead>
                        <TableHead className="min-w-[140px]">Retention Fee</TableHead>
                        <TableHead className="min-w-[130px]">Flight No.</TableHead>
                        <TableHead className="min-w-[100px]">Aircraft</TableHead>
                        <TableHead className="min-w-[90px]">A/C Reg.</TableHead>
                        <TableHead className="min-w-[70px] text-center">Cert</TableHead>
                        {/* Time */}
                        <TableHead className="min-w-[60px]">ATA</TableHead>
                        <TableHead className="min-w-[60px]">ATD</TableHead>
                        <TableHead className="min-w-[70px]">T/R Time</TableHead>
                        {/* Transit Checks - With Cert */}
                        <TableHead className="min-w-[100px]">&lt;2hrs Cert</TableHead>
                        <TableHead className="min-w-[100px]">2-3hrs Cert</TableHead>
                        <TableHead className="min-w-[100px]">3-4hrs Cert</TableHead>
                        <TableHead className="min-w-[100px]">4-5hrs Cert</TableHead>
                        <TableHead className="min-w-[100px]">5-6hrs Cert</TableHead>
                        <TableHead className="min-w-[100px]">6+hrs Cert</TableHead>
                        {/* Transit Checks - Without Cert */}
                        <TableHead className="min-w-[110px]">&lt;2hrs NoCert</TableHead>
                        <TableHead className="min-w-[110px]">2-3hrs NoCert</TableHead>
                        <TableHead className="min-w-[110px]">3-4hrs NoCert</TableHead>
                        <TableHead className="min-w-[110px]">4-5hrs NoCert</TableHead>
                        <TableHead className="min-w-[110px]">5-6hrs NoCert</TableHead>
                        <TableHead className="min-w-[110px]">6+hrs NoCert</TableHead>
                        {/* Other Checks */}
                        <TableHead className="min-w-[100px]">Role</TableHead>
                        <TableHead className="min-w-[140px]">Standby (Engineer)</TableHead>
                        <TableHead className="min-w-[140px]">Standby (Mechanic)</TableHead>
                        <TableHead className="min-w-[140px]">On-Call (Engineer)</TableHead>
                        <TableHead className="min-w-[140px]">On-Call (Mechanic)</TableHead>
                        <TableHead className="min-w-[100px]">Pre-Flight</TableHead>
                        <TableHead className="min-w-[90px]">Weekly</TableHead>
                        <TableHead className="min-w-[90px]">Night Stop</TableHead>
                        {/* Labor */}
                        <TableHead className="min-w-[100px]">Add. LAE</TableHead>
                        <TableHead className="min-w-[100px]">Add. Mech</TableHead>
                        {/* Ground */}
                        <TableHead className="min-w-[90px]">Towing</TableHead>
                        <TableHead className="min-w-[100px]">Marshalling</TableHead>
                        {/* Fluids */}
                        <TableHead className="min-w-[100px]">Engine Oil</TableHead>
                        <TableHead className="min-w-[110px]">Hydraulic</TableHead>
                        {/* Total */}
                        <TableHead className="min-w-[120px] font-semibold">{currency ? `Total (${currency})` : "Total"}</TableHead>
                        <TableHead className="min-w-[180px]">Remark</TableHead>
                        <TableHead className="sticky right-0 z-20 w-[72px] bg-default-100 px-4 text-center shadow-[-2px_0_4px_-2px_rgba(0,0,0,0.1)]">Action</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {invoices.length === 0 ? (
                        <TableRow>
                            <TableCell colSpan={41} className="text-center py-8 text-muted-foreground">
                                No pre-invoice records found
                            </TableCell>
                        </TableRow>
                    ) : (
                        <>
                            {invoices.map((inv, idx) => (
                                <TableRow key={idx}>
                                    {/* Flight Info */}
                                    <TableCell className="font-medium">{formatDate(inv.activityDate)}</TableCell>
                                    <TableCell>
                                        <span
                                            className="px-1.5 py-0.5 rounded text-xs font-medium"
                                            style={{
                                                backgroundColor: inv.airlineObj?.colorBackground || "#e5e7eb",
                                                color: inv.airlineObj?.colorForeground || "#374151",
                                            }}
                                        >
                                            {inv.airlineObj?.code || "-"}
                                        </span>
                                    </TableCell>
                                    <TableCell>{inv.stationCode}</TableCell>
                                    <TableCell>{inv.currencyType || "-"}</TableCell>
                                    <TableCell>
                                        {inv.retentionFeeObj && inv.retentionFeeObj.length > 0 ? (
                                            <div className="flex flex-col gap-0.5">
                                                {inv.retentionFeeObj.map((rf, rfIdx) => (
                                                    <div key={rfIdx} className="text-xs">
                                                        {rf.contractNo ? (
                                                            <>
                                                                <span className="text-muted-foreground">{rf.contractNo}: </span>
                                                                <span className="font-medium">{formatValue(rf.retentionFee)}</span>
                                                            </>
                                                        ) : (
                                                            <span className="font-medium">{formatValue(rf.retentionFee)}</span>
                                                        )}
                                                    </div>
                                                ))}
                                            </div>
                                        ) : (
                                            "-"
                                        )}
                                    </TableCell>
                                    <TableCell className="font-medium">{inv.flightNo}</TableCell>
                                    <TableCell>{inv.aircraftCode}</TableCell>
                                    <TableCell>{inv.acReg || "-"}</TableCell>
                                    <TableCell>
                                        <div className="flex items-center justify-center">
                                            {inv.flagCert ? (
                                                <CheckCircle2 className="h-5 w-5 text-success" />
                                            ) : (
                                                <XCircle className="h-5 w-5 text-muted-foreground/40" />
                                            )}
                                        </div>
                                    </TableCell>
                                    {/* Time */}
                                    <TableCell>{inv.ataTime || "-"}</TableCell>
                                    <TableCell>{inv.atdTime || "-"}</TableCell>
                                    <TableCell>{inv.trTime || "-"}</TableCell>
                                    {/* Transit Checks - With Cert */}
                                    <TableCell>{formatValue(inv.tsChkUnder2hrsCert)}</TableCell>
                                    <TableCell>{formatValue(inv.tsChk2to3hrsCert)}</TableCell>
                                    <TableCell>{formatValue(inv.tsChk3to4hrsCert)}</TableCell>
                                    <TableCell>{formatValue(inv.tsChk4to5hrsCert)}</TableCell>
                                    <TableCell>{formatValue(inv.tsChk5to6hrsCert)}</TableCell>
                                    <TableCell>{formatValue(inv.additionalFee6hrsPlusCert)}</TableCell>
                                    {/* Transit Checks - Without Cert */}
                                    <TableCell>{formatValue(inv.tsChkUnder2hrsNoCert)}</TableCell>
                                    <TableCell>{formatValue(inv.tsChk2to3hrsNoCert)}</TableCell>
                                    <TableCell>{formatValue(inv.tsChk3to4hrsNoCert)}</TableCell>
                                    <TableCell>{formatValue(inv.tsChk4to5hrsNoCert)}</TableCell>
                                    <TableCell>{formatValue(inv.tsChk5to6hrsNoCert)}</TableCell>
                                    <TableCell>{formatValue(inv.additionalFee6hrsPlusNoCert)}</TableCell>
                                    {/* Other Checks */}
                                    <TableCell>{inv.serviceTypeRoleName || "-"}</TableCell>
                                    <TableCell>{formatValue(inv.standbyEngineer)}</TableCell>
                                    <TableCell>{formatValue(inv.standbyMechanic)}</TableCell>
                                    <TableCell>{formatValue(inv.onCallEngineer)}</TableCell>
                                    <TableCell>{formatValue(inv.onCallMechanic)}</TableCell>
                                    <TableCell>{formatValue(inv.preFlightCheck)}</TableCell>
                                    <TableCell>{formatValue(inv.weeklyCheck)}</TableCell>
                                    <TableCell>{formatValue(inv.nightStop)}</TableCell>
                                    {/* Labor */}
                                    <TableCell>{formatValue(inv.additionalLaeMhHr)}</TableCell>
                                    <TableCell>{formatValue(inv.additionalMechMhHr)}</TableCell>
                                    {/* Ground */}
                                    <TableCell>{formatValue(inv.towingPerService)}</TableCell>
                                    <TableCell>{formatValue(inv.marshalling)}</TableCell>
                                    {/* Fluids */}
                                    <TableCell>{formatValue(inv.engineOilQuad)}</TableCell>
                                    <TableCell>{formatValue(inv.hydraulicFluidQuad)}</TableCell>
                                    {/* Total */}
                                    <TableCell className="font-semibold text-primary">
                                        {formatValue(inv.totalServicePrice)}
                                    </TableCell>
                                    <TableCell className="text-muted-foreground">{inv.remark || "-"}</TableCell>
                                    <TableCell className="sticky right-0 z-10 bg-card px-4 text-center shadow-[-2px_0_4px_-2px_rgba(0,0,0,0.1)]">
                                        <DropdownMenu>
                                            <DropdownMenuTrigger asChild>
                                                <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Row actions">
                                                    <MoreHorizontal className="h-4 w-4" />
                                                </Button>
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent align="end" className="w-40">
                                                <DropdownMenuItem className="cursor-pointer" onSelect={() => setAuditInvoice(inv)}>
                                                    <ClipboardCheck className="mr-2 h-4 w-4 text-primary" />
                                                    Audit
                                                </DropdownMenuItem>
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
                            {/* Grand Total Row */}
                            {invoices.length > 0 && (
                                <TableRow className="bg-muted/30 border-t-2">
                                    <TableCell colSpan={38} className="font-bold text-right">
                                        GRAND TOTAL
                                    </TableCell>
                                    <TableCell className="font-bold text-primary">
                                        {grandTotal.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                        {currency && <span className="ml-1">{currency}</span>}
                                    </TableCell>
                                    <TableCell />
                                    <TableCell className="sticky right-0 z-10 bg-card" />
                                </TableRow>
                            )}
                        </>
                    )}
                </TableBody>
            </Table>

            <PreInvoiceAuditModal
                open={Boolean(auditInvoice)}
                onOpenChange={(open) => !open && setAuditInvoice(null)}
                invoice={auditInvoice}
                thfStatus={getThfStatusSource(auditInvoice)}
            />
            <LockThfModal
                open={Boolean(lockTarget)}
                onOpenChange={(open) => !open && setLockTarget(null)}
                flight={lockTarget}
            />
        </>
    );
};
