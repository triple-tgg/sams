"use client";

import React, { useState, useMemo, useCallback, useEffect } from "react";
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import {
    flexRender,
    getCoreRowModel,
    useReactTable,
} from "@tanstack/react-table";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useThfDocumentListQuery } from "@/lib/api/hooks/useThfDocumentListQuery";
import {
    buildListDoneOrMappedRequest,
    mapDoneOrMappedToFlightItem,
} from "@/lib/api/lineMaintenances/listDoneOrMapped";
import { getFlightColumns } from "../../flight/list/components/columns";
import { Pagination } from "../../flight/list/components/Pagination";
import { useAirlines } from "@/lib/api/hooks/useAirlines";
import { useStations } from "@/lib/api/hooks/useStations";
import { useAircraftTypesFull } from "@/lib/api/hooks/useAircraftTypesFull";
import { useStatus } from "@/lib/api/hooks/useStatus";
import type { InvoiceRequest } from "@/lib/api/contract/invoiceApi";
import { useCancelFlightMutation } from "@/lib/api/hooks/useCancelFlightMutation";
import { PreviewThfModal } from "../../flight/list/components/PreviewThfModal";
import CreateThfModal from "../../flight/thf/create/components/CreateThfModal";

import type { FlightItem, ThfMappingStatus } from "@/lib/api/flight/filghtlist.interface";
import clsx from "clsx";
import { routerPushNewTab } from "@/lib/utils/navigation";
import { Checkbox } from "@/components/ui/checkbox";
import { useCreateInvoice } from "@/lib/api/contract/useCreateInvoice";
import { useMapContractsCreateAll } from "@/lib/api/contract/mappingContractsV2.hooks";
import type { RoleSelectionTarget } from "@/lib/api/contract/serviceTypeRole";
import { SelectServiceTypeRoleModal } from "./SelectServiceTypeRoleModal";
import { RequestRevisionModal } from "./RequestRevisionModal";
import { Button } from "@/components/ui/button";
import { BadgeDollarSign, AlertCircle, RotateCcw, RefreshCw, Layers, LockKeyhole, Lock } from "lucide-react";
import { findLockedThfs } from "@/lib/api/lineMaintenances/findLockedThfs";
import { getApiErrorMessage } from "@/lib/api/apiErrorMessage";
import { useThfStates } from "@/lib/api/hooks/useThfStates";
import { getThfStatus, THF_STATUS_LABELS } from "@/lib/utils/thfStatus";
import { STICKY_TABLE_HEADER, STICKY_TABLE_WRAPPER } from "./stickyTable";
import { formatUtcToLocalDisplay } from "@/lib/utils/flightDatetime";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { toast } from "sonner";
import { ReviewUnlockModal } from "./ReviewUnlockModal";
import { LockThfModal } from "./LockThfModal";
import { MENU } from "@/lib/permission-codes";
import { useMenuPermission } from "@/hooks/use-menu-permission";

const STATUS_DESCRIPTIONS: Record<ThfMappingStatus, string> = {
    MAPPED: "Services are mapped to a contract and the Pre-Invoice / Draft Invoice are created. It can be re-mapped to recalculate prices until the THF is locked.",
    LOCKED: "This THF job is completed. It can no longer be re-mapped or sent back for revision.",
    REVISED: "Data has been revised successfully.",
    REVISION_REQUESTED: "The person responsible for THF data entry must re-enter the data correctly.",
    NONE: "THF status is done but not yet MAPPED.",
};

/** What Create Invoice needs from a table row. */
function toInvoiceTarget(flight: FlightItem & { lineMaintenancesId: number }): RoleSelectionTarget {
    return {
        lineMaintenanceId: flight.lineMaintenancesId,
        thfNumber: flight.thfNumber ?? null,
        isRemap: getThfStatus(flight).mappingStatus !== "NONE",
        flightInfosId: flight.flightInfosId,
        airlineCode: flight.airlineObj?.code,
        stationCode: flight.stationObj?.code,
        flightNo: flight.arrivalFlightNo || flight.departureFlightNo,
    };
}

const hasLineMaintenance = (flight: FlightItem): flight is FlightItem & { lineMaintenancesId: number } =>
    !!flight.lineMaintenancesId;

interface ThfDocumentTableProps {
    searchParams: InvoiceRequest;
    hasSearched: boolean;
    searchTrigger?: number;
}

export const ThfDocumentTable = ({
    searchParams,
    hasSearched,
    searchTrigger = 0,
}: ThfDocumentTableProps) => {
    const invoicePerm = useMenuPermission(MENU.INVOICE);
    const [page, setPage] = useState(1);
    const perPage = 50;

    useEffect(() => {
        setPage(1);
    }, [searchParams, searchTrigger]);

    const listRequest = useMemo(
        () => buildListDoneOrMappedRequest(searchParams, page, perPage),
        [searchParams, page]
    );

    const { data, isLoading, isError, error, isFetching } = useThfDocumentListQuery(
        listRequest,
        hasSearched,
        searchTrigger
    );

    // Master data → resolve the ids returned by the endpoint into codes
    const { data: airlinesData } = useAirlines();
    const { data: stationsData } = useStations();
    const { data: aircraftTypes } = useAircraftTypesFull();
    const { data: statusData } = useStatus();
    // Needed to know which rows are waiting for revision / unlock approval
    const thfStates = useThfStates();

    const lookups = useMemo(
        () => ({
            airlineCodeById: new Map(
                (airlinesData?.responseData ?? []).map((a) => [a.id, a.code] as const)
            ),
            airlineById: new Map(
                (airlinesData?.responseData ?? []).map(
                    (a) => [a.id, { code: a.code, name: a.name }] as const
                )
            ),
            stationCodeById: new Map(
                (stationsData?.responseData ?? []).map((s) => [s.id, s.code] as const)
            ),
            acTypeById: new Map(
                (aircraftTypes ?? []).map(
                    (t) => [t.id, { code: t.code, familyCode: t.familyCode }] as const
                )
            ),
            statusCodeById: new Map(
                (statusData?.responseData ?? []).map((s) => [s.id, s.code] as const)
            ),
            thfStateCodeById: new Map(
                (thfStates.data ?? []).map((s) => [s.id, s.code] as const)
            ),
        }),
        [airlinesData, stationsData, aircraftTypes, statusData, thfStates.data]
    );

    const rows: FlightItem[] = useMemo(
        () => (data?.responseData ?? []).map((item) => mapDoneOrMappedToFlightItem(item, lookups)),
        [data, lookups]
    );
    const total = data?.totalAll ?? 0;
    const pageCount = Math.max(1, Math.ceil(total / perPage));

    // Modals state
    const [createThfOpen, setCreateThfOpen] = useState(false);
    const [selectedFlightThfId, setSelectedFlightThfId] = useState<number | null>(null);

    const [previewThfOpen, setPreviewThfOpen] = useState(false);
    const [selectedPreviewThfId, setSelectedPreviewThfId] = useState<number | null>(null);

    const [revisionModalOpen, setRevisionModalOpen] = useState(false);
    const [selectedRevisionFlight, setSelectedRevisionFlight] = useState<FlightItem | null>(null);

    const [reviewUnlockOpen, setReviewUnlockOpen] = useState(false);
    const [selectedUnlockFlight, setSelectedUnlockFlight] = useState<FlightItem | null>(null);

    const [lockModalOpen, setLockModalOpen] = useState(false);
    const [selectedLockFlight, setSelectedLockFlight] = useState<FlightItem | null>(null);

    const [rowSelection, setRowSelection] = useState({});
    const [mounted, setMounted] = useState(false);

    // A selection never carries over to another page or search result
    useEffect(() => {
        setRowSelection({});
    }, [searchParams, searchTrigger, page]);

    useEffect(() => {
        setMounted(true);
    }, []);

    const cancelFlightMutation = useCancelFlightMutation();
    const createInvoice = useCreateInvoice({ onCreated: () => setRowSelection({}) });

    const createAll = useMapContractsCreateAll();
    const [isCheckingAll, setIsCheckingAll] = useState(false);

    const isPreInvoiceProcessing = createInvoice.isProcessing || createAll.isProcessing || isCheckingAll;

    // The hook ignores repeat calls while a request is running or the role dialog is open
    const handleCreatePreInvoice = useCallback((flights: FlightItem[]) => {
        createInvoice.start(flights.filter(hasLineMaintenance).map(toInvoiceTarget));
    }, [createInvoice]);

    const handleRequestRevision = useCallback((flight: FlightItem) => {
        setSelectedRevisionFlight(flight);
        setRevisionModalOpen(true);
    }, []);

    const handleReviewUnlock = useCallback((flight: FlightItem) => {
        setSelectedUnlockFlight(flight);
        setReviewUnlockOpen(true);
    }, []);

    const handleLockThf = useCallback((flight: FlightItem) => {
        setSelectedLockFlight(flight);
        setLockModalOpen(true);
    }, []);

    const columns = useMemo(() => {
        const baseColumns = getFlightColumns({
            hideStatusActions: true,
            // A/C Type shows the family code (e.g. A320) on THF DOCUMENT
            acTypeField: "familyCode",
            airlineHeader: "Airline",
            showAirlineFullName: true,
            showDepartureFlightNo: true,
            hideThfTag: true,
            onRequestRevision: invoicePerm.canEdit ? handleRequestRevision : undefined,
            onReviewUnlock: invoicePerm.canEdit ? handleReviewUnlock : undefined,
            onPreviewTHF: (flight) => {
                if (flight.flightInfosId) {
                    setSelectedPreviewThfId(flight.flightInfosId);
                    setPreviewThfOpen(true);
                }
            },
            isPreInvoiceLoading: isPreInvoiceProcessing,
            onLockTHF: invoicePerm.canEdit ? handleLockThf : undefined,
            onPreInvoice: !invoicePerm.canCreate ? undefined : (flight) => handleCreatePreInvoice([flight]),
        });

        // Workflow status badge, shown under the THF number
        const renderStatusBadge = (flight: FlightItem) => {
            const { mappingStatus, isPendingUnlock, isRevisionRequired } = getThfStatus(flight);
            const status: ThfMappingStatus = isRevisionRequired ? "REVISION_REQUESTED" : mappingStatus;

            if (isPendingUnlock) {
                return (
                    <TooltipProvider>
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <button
                                    type="button"
                                    onClick={() => invoicePerm.canEdit && handleReviewUnlock(flight)}
                                    disabled={!invoicePerm.canEdit}
                                    className="inline-flex items-center gap-1 whitespace-nowrap rounded border px-1.5 text-[9px] font-semibold leading-4 tracking-wide bg-orange-100 hover:bg-orange-200 text-orange-700 border-orange-300 animate-pulse cursor-pointer transition-colors"
                                >
                                    <LockKeyhole className="h-2.5 w-2.5 text-orange-600" />
                                    UNLOCK REQUESTED
                                </button>
                            </TooltipTrigger>
                            <TooltipContent className="max-w-xs text-xs">
                                <p className="font-semibold text-orange-400">Maintenance Requested Edit:</p>
                                <p className="text-slate-100 mt-0.5">{flight.unlockReason || "Requested edit permission"}</p>
                                {flight.unlockRequestedAt && (
                                    <p className="text-[10px] text-slate-400 mt-0.5">
                                        Requested: {formatUtcToLocalDisplay(flight.unlockRequestedAt)}
                                    </p>
                                )}
                                {invoicePerm.canEdit && <p className="text-[10px] text-orange-400 font-semibold mt-1">Click to Review / Approve</p>}
                            </TooltipContent>
                        </Tooltip>
                    </TooltipProvider>
                );
            }

            // REVISED : blue
            if (status === "REVISED") {
                return (
                    <TooltipProvider>
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <span className="inline-flex items-center gap-1 whitespace-nowrap rounded border px-1.5 text-[9px] font-semibold leading-4 tracking-wide bg-blue-50 text-blue-700 border-blue-300 cursor-help">
                                    <RotateCcw className="h-2.5 w-2.5 text-blue-600" />
                                    REVISED
                                </span>
                            </TooltipTrigger>
                            <TooltipContent className="max-w-xs text-xs">
                                <p className="font-semibold text-blue-400 mb-0.5">REVISED</p>
                                <p className="text-slate-100">{STATUS_DESCRIPTIONS.REVISED}</p>
                            </TooltipContent>
                        </Tooltip>
                    </TooltipProvider>
                );
            }

            // 2. REVISION_REQUESTED : red
            if (status === "REVISION_REQUESTED") {
                return (
                    <TooltipProvider>
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <span className="inline-flex items-center gap-1 whitespace-nowrap rounded border px-1.5 text-[9px] font-semibold leading-4 tracking-wide bg-red-50 text-red-700 border-red-200 cursor-help">
                                    <AlertCircle className="h-2.5 w-2.5 text-red-600" />
                                    REVISION REQUESTED
                                </span>
                            </TooltipTrigger>
                            <TooltipContent className="max-w-xs text-xs">
                                <p className="font-semibold text-red-400 mb-0.5">REVISION REQUESTED</p>
                                <p className="text-slate-100">{STATUS_DESCRIPTIONS.REVISION_REQUESTED}</p>
                                {flight.revisionReason && (
                                    <p className="text-[11px] text-amber-300 mt-1">Reason: {flight.revisionReason}</p>
                                )}
                                {flight.revisionCategory && (
                                    <p className="text-[10px] text-slate-400 mt-0.5">Category: {flight.revisionCategory}</p>
                                )}
                                <p className="text-[10px] text-slate-400 mt-0.5">
                                    By: {flight.revisionRequestedBy || "Accounting"} ({formatUtcToLocalDisplay(flight.revisionRequestedAt) || "-"})
                                </p>
                            </TooltipContent>
                        </Tooltip>
                    </TooltipProvider>
                );
            }

            // 5. LOCKED : light gray
            if (status === "LOCKED") {
                return (
                    <TooltipProvider>
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <span className="inline-flex items-center gap-1 whitespace-nowrap rounded border px-1.5 text-[9px] font-semibold leading-4 tracking-wide bg-slate-100 text-slate-600 border-slate-300 cursor-help">
                                    <Lock className="h-2.5 w-2.5 text-slate-500" />
                                    LOCKED
                                </span>
                            </TooltipTrigger>
                            <TooltipContent className="max-w-xs text-xs">
                                <p className="font-semibold text-slate-300 mb-0.5">LOCKED</p>
                                <p className="text-slate-100">{STATUS_DESCRIPTIONS.LOCKED}</p>
                            </TooltipContent>
                        </Tooltip>
                    </TooltipProvider>
                );
            }

            // 4. MAPPED : primary color
            if (status === "MAPPED") {
                return (
                    <TooltipProvider>
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <span className="inline-block whitespace-nowrap rounded border px-1.5 text-[9px] font-semibold leading-4 tracking-wide bg-primary/10 text-primary border-primary/30 cursor-help">
                                    MAPPED
                                </span>
                            </TooltipTrigger>
                            <TooltipContent className="max-w-xs text-xs">
                                <p className="font-semibold text-primary mb-0.5">MAPPED</p>
                                <p className="text-slate-100">{STATUS_DESCRIPTIONS.MAPPED}</p>
                            </TooltipContent>
                        </Tooltip>
                    </TooltipProvider>
                );
            }

            // NONE : dark gray
            return (
                <TooltipProvider>
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <span className="inline-block whitespace-nowrap rounded border px-1.5 text-[9px] font-semibold leading-4 tracking-wide bg-slate-200 text-slate-800 border-slate-400 cursor-help">
                                NONE
                            </span>
                        </TooltipTrigger>
                        <TooltipContent className="max-w-xs text-xs">
                            <p className="font-semibold text-slate-300 mb-0.5">NONE</p>
                            <p className="text-slate-100">{STATUS_DESCRIPTIONS.NONE}</p>
                        </TooltipContent>
                    </Tooltip>
                </TooltipProvider>
            );
        };

        return [
            {
                id: "select",
                header: ({ table }) => (
                    <Checkbox
                        checked={table.getIsAllPageRowsSelected() || (table.getIsSomePageRowsSelected() && "indeterminate")}
                        onCheckedChange={(value) => table.toggleAllPageRowsSelected(!!value)}
                        aria-label="Select all"
                    />
                ),
                cell: ({ row }) => {
                    const flight = row.original;
                    const isCancelled = flight.statusObj?.code === "Cancel";
                    const { isLocked, isPendingUnlock } = getThfStatus(flight);

                    if (!row.getCanSelect()) {
                        return (
                            <TooltipProvider>
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <div className="inline-block cursor-not-allowed opacity-40">
                                            <Checkbox disabled checked={false} aria-label="Cannot select item" />
                                        </div>
                                    </TooltipTrigger>
                                    <TooltipContent className="text-xs">
                                        {isCancelled
                                            ? "Cannot be selected: Flight is cancelled"
                                            : isLocked
                                            ? "Cannot be selected: THF is locked"
                                            : isPendingUnlock
                                                ? "Cannot be selected: Edit approval pending from Accounting"
                                                : "Cannot be selected while under revision (Revision Requested)"}
                                    </TooltipContent>
                                </Tooltip>
                            </TooltipProvider>
                        );
                    }

                    return (
                        <Checkbox
                            checked={row.getIsSelected()}
                            onCheckedChange={(value) => row.toggleSelected(!!value)}
                            aria-label="Select row"
                        />
                    );
                },
                enableSorting: false,
                enableHiding: false,
            },
            {
                accessorKey: "thfNumber",
                header: "THF NUMBER",
                cell: ({ row }) => (
                    <div className="flex flex-col items-start gap-1">
                        <span className="font-medium text-sm whitespace-nowrap text-slate-700">
                            {row.original.thfNumber || "-"}
                        </span>
                        {renderStatusBadge(row.original)}
                    </div>
                ),
            },
            ...baseColumns
        ];
    }, [handleRequestRevision, handleReviewUnlock, handleLockThf, handleCreatePreInvoice, isPreInvoiceProcessing, invoicePerm.canEdit, invoicePerm.canCreate]);

    const table = useReactTable({
        data: rows,
        columns,
        state: {
            pagination: { pageIndex: Math.max(0, page - 1), pageSize: perPage },
            rowSelection,
        },
        // Select by THF, not by row position, so a refreshed list can't move the tick to another document
        getRowId: (flight, index) => flight.lineMaintenancesId ? String(flight.lineMaintenancesId) : `row-${index}`,
        // Cancelled, locked, under-revision and pending-unlock rows can't go into a Pre-Invoice (also applies to "select all")
        enableRowSelection: (row) => {
            const flight = row.original;
            if (flight.statusObj?.code === "Cancel") return false;
            const { isLocked, isPendingUnlock, isRevisionRequired } = getThfStatus(flight);
            return !isLocked && !isPendingUnlock && !isRevisionRequired;
        },
        onRowSelectionChange: setRowSelection,
        manualPagination: true,
        pageCount,
        getCoreRowModel: getCoreRowModel(),
    });

    // Only ticked rows that are on screen and still eligible are counted and sent
    const selectedRows = table.getSelectedRowModel().rows.filter((r) => r.getCanSelect());
    const selectedCount = selectedRows.length;

    const handleCreatePreInvoiceForSelection = () => {
        handleCreatePreInvoice(selectedRows.map((r) => r.original));
    };

    // "Select all" ticks every selectable row on this page → offer Create Invoice for the whole search result
    const selectableCount = table.getRowModel().rows.filter((r) => r.getCanSelect()).length;
    const isAllSelected = selectableCount > 0 && selectedCount === selectableCount;

    const handleCreateInvoiceAll = async () => {
        if (isPreInvoiceProcessing || isFetching) return;

        // A locked THF can't be invoiced, and it may be on a page that isn't shown
        let resultTotal: number;
        setIsCheckingAll(true);
        try {
            const check = await findLockedThfs(listRequest, lookups.thfStateCodeById);
            if (check.locked.length) {
                const shown = check.locked.slice(0, 5).join(", ");
                toast.warning("Cannot create all invoices: the search result includes Locked THF.", {
                    description: `Change the Status filter to exclude ${THF_STATUS_LABELS.LOCKED}, then search again. Found: ${shown}${check.locked.length > 5 ? ", ..." : ""}`,
                    duration: Infinity,
                    closeButton: true,
                });
                return;
            }
            resultTotal = check.total;
        } catch (error) {
            toast.error(getApiErrorMessage(error) ?? "Failed to check THF before creating the invoices.", {
                duration: Infinity,
                closeButton: true,
            });
            return;
        } finally {
            setIsCheckingAll(false);
        }

        createAll.mutate(
            // The list request, widened to one page that holds every result
            { ...listRequest, page: 1, perPage: resultTotal },
            { onSuccess: () => setRowSelection({}) },
        );
    };

    // Calculate summary counts across currently displayed rows (must be before any early return)
    const summaryStats = useMemo(() => {
        let mapped = 0;
        let none = 0;
        let revisionReq = 0;
        let revised = 0;
        let locked = 0;
        let pendingUnlock = 0;

        rows.forEach(r => {
            const { mappingStatus: status, isPendingUnlock, isRevisionRequired } = getThfStatus(r);
            if (isPendingUnlock) {
                pendingUnlock++;
            }
            if (isRevisionRequired) revisionReq++;
            else if (status === "REVISED") revised++;
            else if (status === "LOCKED") locked++;
            else if (status === "MAPPED") mapped++;
            else none++;
        });

        return { total: rows.length, mapped, none, revisionReq, revised, locked, pendingUnlock };
    }, [rows]);

    // Create Invoice All is only offered when no result is locked, including the pages that aren't shown.
    // The key starts with "thfDocumentList" so the check refreshes together with the list.
    const lockedCheck = useQuery({
        queryKey: ["thfDocumentList", "lockedCheck", { ...listRequest, page: 1 }, searchTrigger],
        queryFn: () => findLockedThfs(listRequest, lookups.thfStateCodeById),
        enabled: invoicePerm.canCreate && isAllSelected && !isFetching && pageCount > 1 && summaryStats.locked === 0,
        staleTime: 0,
        gcTime: 0,
        retry: 1,
        refetchOnWindowFocus: false,
    });
    const hasLockedResult = summaryStats.locked > 0 || (pageCount > 1 && Boolean(lockedCheck.data?.locked.length));
    // If the check itself fails the button stays: pressing it checks again and reports the error
    const canCreateAll = isAllSelected && !hasLockedResult && !lockedCheck.isFetching;

    if (!hasSearched) return null;

    if (thfStates.isLoading || ((isLoading || isFetching) && !rows.length && !isPreInvoiceProcessing)) {
        return (
            <div className="flex items-center justify-center py-16">
                <div className="flex flex-col items-center gap-3">
                    <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
                    <p className="text-sm text-muted-foreground">Loading THF Documents...</p>
                </div>
            </div>
        );
    }

    // Without THF states, rows awaiting approval would look actionable — don't show the list
    if (isError || thfStates.isError) {
        return (
            <div className="p-4 text-red-600 bg-red-50 rounded-md">
                {((error ?? thfStates.error) as Error | null)?.message ?? "Failed to load THF Documents"}
            </div>
        );
    }

    return (
        <div className="w-full bg-white rounded-md border">
            {/* Status Overview Header Bar */}
            <div className="p-3 border-b bg-slate-50/70 text-xs min-h-[52px]" data-tour="invoice.thf-document.status-summary">
                {/* Mobile View (< md): Clean Dashboard Cards Layout */}
                <div className="flex flex-col gap-2.5 md:hidden">
                    <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-700 tracking-tight">STATUS SUMMARY</span>
                        <span className="text-[11px] font-medium text-slate-500 bg-slate-200/60 px-2 py-0.5 rounded-full">
                            Total: {summaryStats.total}
                        </span>
                    </div>

                    {/* 5-Column Stat Cards */}
                    <div className="grid grid-cols-5 gap-1.5">
                        {/* 1. None */}
                        <TooltipProvider>
                            <Tooltip>
                                <TooltipTrigger asChild>
                                    <div className="flex flex-col items-center justify-center py-1.5 px-1 rounded-md bg-slate-200 border border-slate-400 text-slate-800 text-center cursor-help min-h-[48px] shadow-2xs">
                                        <span className="text-sm font-bold leading-none mb-1">{summaryStats.none}</span>
                                        <span className="text-[9.5px] font-medium leading-tight text-slate-700">None</span>
                                    </div>
                                </TooltipTrigger>
                                <TooltipContent className="max-w-xs text-xs">
                                    <p className="font-semibold text-slate-300 mb-0.5">NONE</p>
                                    <p className="text-slate-100">{STATUS_DESCRIPTIONS.NONE}</p>
                                </TooltipContent>
                            </Tooltip>
                        </TooltipProvider>

                        {/* 2. Revision Requested */}
                        <TooltipProvider>
                            <Tooltip>
                                <TooltipTrigger asChild>
                                    <div className="flex flex-col items-center justify-center py-1.5 px-1 rounded-md bg-red-50 border border-red-200 text-red-700 text-center cursor-help min-h-[48px] shadow-2xs">
                                        <div className="flex items-center gap-0.5 leading-none mb-1">
                                            <AlertCircle className="h-3 w-3 text-red-600 shrink-0" />
                                            <span className="text-sm font-bold leading-none">{summaryStats.revisionReq}</span>
                                        </div>
                                        <span className="text-[9px] font-medium leading-tight text-red-700">Revision Req.</span>
                                    </div>
                                </TooltipTrigger>
                                <TooltipContent className="max-w-xs text-xs">
                                    <p className="font-semibold text-red-400 mb-0.5">REVISION REQUESTED</p>
                                    <p className="text-slate-100">{STATUS_DESCRIPTIONS.REVISION_REQUESTED}</p>
                                </TooltipContent>
                            </Tooltip>
                        </TooltipProvider>

                        {/* 3. Revised */}
                        <TooltipProvider>
                            <Tooltip>
                                <TooltipTrigger asChild>
                                    <div className="flex flex-col items-center justify-center py-1.5 px-1 rounded-md bg-blue-50 border border-blue-300 text-blue-700 text-center cursor-help min-h-[48px] shadow-2xs">
                                        <div className="flex items-center gap-0.5 leading-none mb-1">
                                            <RotateCcw className="h-3 w-3 text-blue-600 shrink-0" />
                                            <span className="text-sm font-bold leading-none">{summaryStats.revised}</span>
                                        </div>
                                        <span className="text-[9.5px] font-medium leading-tight text-blue-700">Revised</span>
                                    </div>
                                </TooltipTrigger>
                                <TooltipContent className="max-w-xs text-xs">
                                    <p className="font-semibold text-blue-400 mb-0.5">REVISED</p>
                                    <p className="text-slate-100">{STATUS_DESCRIPTIONS.REVISED}</p>
                                </TooltipContent>
                            </Tooltip>
                        </TooltipProvider>

                        {/* 4. Mapped */}
                        <TooltipProvider>
                            <Tooltip>
                                <TooltipTrigger asChild>
                                    <div className="flex flex-col items-center justify-center py-1.5 px-1 rounded-md bg-primary/10 border border-primary/30 text-primary text-center cursor-help min-h-[48px] shadow-2xs">
                                        <span className="text-sm font-bold leading-none mb-1">{summaryStats.mapped}</span>
                                        <span className="text-[9.5px] font-medium leading-tight text-primary">Mapped</span>
                                    </div>
                                </TooltipTrigger>
                                <TooltipContent className="max-w-xs text-xs">
                                    <p className="font-semibold text-primary mb-0.5">MAPPED</p>
                                    <p className="text-slate-100">{STATUS_DESCRIPTIONS.MAPPED}</p>
                                </TooltipContent>
                            </Tooltip>
                        </TooltipProvider>

                        {/* 5. Locked */}
                        <TooltipProvider>
                            <Tooltip>
                                <TooltipTrigger asChild>
                                    <div className="flex flex-col items-center justify-center py-1.5 px-1 rounded-md bg-slate-100 border border-slate-300 text-slate-600 text-center cursor-help min-h-[48px] shadow-2xs">
                                        <div className="flex items-center gap-0.5 leading-none mb-1">
                                            <Lock className="h-3 w-3 text-slate-500 shrink-0" />
                                            <span className="text-sm font-bold leading-none">{summaryStats.locked}</span>
                                        </div>
                                        <span className="text-[9.5px] font-medium leading-tight text-slate-600">Locked</span>
                                    </div>
                                </TooltipTrigger>
                                <TooltipContent className="max-w-xs text-xs">
                                    <p className="font-semibold text-slate-300 mb-0.5">LOCKED</p>
                                    <p className="text-slate-100">{STATUS_DESCRIPTIONS.LOCKED}</p>
                                </TooltipContent>
                            </Tooltip>
                        </TooltipProvider>
                    </div>

                    {/* Pending Unlock on Mobile */}
                    {summaryStats.pendingUnlock > 0 && (
                        <TooltipProvider>
                            <Tooltip>
                                <TooltipTrigger asChild>
                                    <div className="flex items-center justify-between p-2 rounded-md bg-orange-100 border border-orange-300 text-orange-800 text-xs font-semibold animate-pulse cursor-help">
                                        <span className="flex items-center gap-1.5">
                                            <LockKeyhole className="h-3.5 w-3.5 text-orange-600 shrink-0" />
                                            Unlock Requested
                                        </span>
                                        <span className="px-1.5 py-0.5 rounded-full bg-orange-200 text-orange-900 font-bold text-xs">
                                            {summaryStats.pendingUnlock}
                                        </span>
                                    </div>
                                </TooltipTrigger>
                                <TooltipContent className="max-w-xs text-xs">
                                    <p className="font-semibold text-orange-400 mb-0.5">UNLOCK REQUESTED</p>
                                    <p className="text-slate-100">There are THF unlock requests from Maintenance awaiting Accounting approval.</p>
                                </TooltipContent>
                            </Tooltip>
                        </TooltipProvider>
                    )}

                    {/* Row Selection on Mobile */}
                    {invoicePerm.canCreate && selectedCount > 0 && (
                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200">
                            <span className="text-xs font-medium text-slate-700">
                                {selectedCount} selected
                            </span>
                            <div className="flex flex-wrap justify-end gap-2">
                                <Button
                                    size="sm"
                                    className="h-8 text-xs"
                                    disabled={isPreInvoiceProcessing}
                                    onClick={handleCreatePreInvoiceForSelection}
                                >
                                    <BadgeDollarSign className="w-4 h-4 mr-1.5" />
                                    Create Invoice ({selectedCount})
                                </Button>
                                {canCreateAll && (
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        className="h-8 text-xs"
                                        disabled={isPreInvoiceProcessing || isFetching}
                                        onClick={handleCreateInvoiceAll}
                                    >
                                        <BadgeDollarSign className="w-4 h-4 mr-1.5" />
                                        Create Invoice All
                                    </Button>
                                )}
                            </div>
                        </div>
                    )}
                </div>

                {/* Desktop View (>= md): Single Line Bar */}
                <div className="hidden md:flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-slate-700">STATUS SUMMARY:</span>
                        {/* 1. NONE : dark gray */}
                        <TooltipProvider>
                            <Tooltip>
                                <TooltipTrigger asChild>
                                    <span className="inline-flex items-center rounded-full bg-slate-200 border border-slate-400 px-2.5 py-0.5 font-medium text-slate-800 cursor-help">
                                        {THF_STATUS_LABELS.NONE}: {summaryStats.none}
                                    </span>
                                </TooltipTrigger>
                                <TooltipContent className="max-w-xs text-xs">
                                    <p className="font-semibold text-slate-300 mb-0.5">NONE</p>
                                    <p className="text-slate-100">{STATUS_DESCRIPTIONS.NONE}</p>
                                </TooltipContent>
                            </Tooltip>
                        </TooltipProvider>

                        {/* 2. REVISION_REQUESTED : red */}
                        <TooltipProvider>
                            <Tooltip>
                                <TooltipTrigger asChild>
                                    <span className="inline-flex items-center gap-1 rounded-full bg-red-50 border border-red-200 px-2.5 py-0.5 font-medium text-red-700 cursor-help">
                                        <AlertCircle className="h-3 w-3 text-red-600" />
                                        {THF_STATUS_LABELS.REVISION_REQUESTED}: {summaryStats.revisionReq}
                                    </span>
                                </TooltipTrigger>
                                <TooltipContent className="max-w-xs text-xs">
                                    <p className="font-semibold text-red-400 mb-0.5">REVISION REQUESTED</p>
                                    <p className="text-slate-100">{STATUS_DESCRIPTIONS.REVISION_REQUESTED}</p>
                                </TooltipContent>
                            </Tooltip>
                        </TooltipProvider>

                        {/* 3. REVISED : blue */}
                        <TooltipProvider>
                            <Tooltip>
                                <TooltipTrigger asChild>
                                    <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 border border-blue-300 px-2.5 py-0.5 font-medium text-blue-700 cursor-help">
                                        <RotateCcw className="h-3 w-3 text-blue-600" />
                                        {THF_STATUS_LABELS.REVISED}: {summaryStats.revised}
                                    </span>
                                </TooltipTrigger>
                                <TooltipContent className="max-w-xs text-xs">
                                    <p className="font-semibold text-blue-400 mb-0.5">REVISED</p>
                                    <p className="text-slate-100">{STATUS_DESCRIPTIONS.REVISED}</p>
                                </TooltipContent>
                            </Tooltip>
                        </TooltipProvider>

                        {/* 4. MAPPED : primary color */}
                        <TooltipProvider>
                            <Tooltip>
                                <TooltipTrigger asChild>
                                    <span className="inline-flex items-center rounded-full bg-primary/10 border border-primary/30 px-2.5 py-0.5 font-medium text-primary cursor-help">
                                        {THF_STATUS_LABELS.MAPPED}: {summaryStats.mapped}
                                    </span>
                                </TooltipTrigger>
                                <TooltipContent className="max-w-xs text-xs">
                                    <p className="font-semibold text-primary mb-0.5">MAPPED</p>
                                    <p className="text-slate-100">{STATUS_DESCRIPTIONS.MAPPED}</p>
                                </TooltipContent>
                            </Tooltip>
                        </TooltipProvider>

                        {/* 5. LOCKED : light gray */}
                        <TooltipProvider>
                            <Tooltip>
                                <TooltipTrigger asChild>
                                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 border border-slate-300 px-2.5 py-0.5 font-medium text-slate-600 cursor-help">
                                        <Lock className="h-3 w-3 text-slate-500" />
                                        {THF_STATUS_LABELS.LOCKED}: {summaryStats.locked}
                                    </span>
                                </TooltipTrigger>
                                <TooltipContent className="max-w-xs text-xs">
                                    <p className="font-semibold text-slate-300 mb-0.5">LOCKED</p>
                                    <p className="text-slate-100">{STATUS_DESCRIPTIONS.LOCKED}</p>
                                </TooltipContent>
                            </Tooltip>
                        </TooltipProvider>

                        {/* PENDING UNLOCK (Awaiting Approval) */}
                        {summaryStats.pendingUnlock > 0 && (
                            <TooltipProvider>
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <span className="inline-flex items-center gap-1 rounded-full bg-orange-100 border border-orange-300 px-2.5 py-0.5 font-semibold text-orange-800 animate-pulse cursor-help">
                                            <LockKeyhole className="h-3 w-3 text-orange-600" />
                                            Unlock Requested: {summaryStats.pendingUnlock}
                                        </span>
                                    </TooltipTrigger>
                                    <TooltipContent className="max-w-xs text-xs">
                                        <p className="font-semibold text-orange-400 mb-0.5">UNLOCK REQUESTED</p>
                                        <p className="text-slate-100">There are THF unlock requests from Maintenance awaiting Accounting approval.</p>
                                    </TooltipContent>
                                </Tooltip>
                            </TooltipProvider>
                        )}
                    </div>

                    {invoicePerm.canCreate && selectedCount > 0 && (
                        <div className="flex items-center gap-3 ml-auto">
                            <span className="text-xs font-medium text-slate-700">
                                {selectedCount} selected
                            </span>
                            <Button
                                size="sm"
                                className="h-8 text-xs"
                                disabled={isPreInvoiceProcessing}
                                onClick={handleCreatePreInvoiceForSelection}
                            >
                                <BadgeDollarSign className="w-4 h-4 mr-1.5" />
                                Create Invoice ({selectedCount})
                            </Button>
                            {canCreateAll && (
                                <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-8 text-xs"
                                    disabled={isPreInvoiceProcessing || isFetching}
                                    onClick={handleCreateInvoiceAll}
                                >
                                    <BadgeDollarSign className="w-4 h-4 mr-1.5" />
                                    Create Invoice All
                                </Button>
                            )}
                        </div>
                    )}
                </div>
            </div>

            {/* Create Invoice All is hidden while a result is locked: say why */}
            {invoicePerm.canCreate && isAllSelected && hasLockedResult && (
                <div role="status" className="mx-3 mt-3 p-3 bg-amber-50 border border-amber-300 rounded-lg flex items-center gap-2 text-xs text-amber-900">
                    <Lock className="h-4 w-4 shrink-0 text-amber-600" />
                    <span>
                        <strong>Create Invoice All is not available:</strong> the search result includes {THF_STATUS_LABELS.LOCKED} THF. Change the Status filter to exclude {THF_STATUS_LABELS.LOCKED}, then search again.
                    </span>
                </div>
            )}

            {/* Pending Unlock Alert Banner */}
            {summaryStats.pendingUnlock > 0 && (
                <div className="mx-3 mt-3 p-3 bg-orange-50 dark:bg-orange-950/30 border border-orange-300 dark:border-orange-800 rounded-lg flex items-center justify-between text-xs text-orange-900 dark:text-orange-200 shadow-xs">
                    <div className="flex items-center gap-2 font-medium">
                        <LockKeyhole className="h-4 w-4 text-orange-600 animate-pulse" />
                        <span><strong>{summaryStats.pendingUnlock}</strong> flight(s) have THF edit requests from Maintenance awaiting your approval.</span>
                    </div>
                    <span className="text-[11px] text-orange-700 dark:text-orange-400">Click <strong>UNLOCK REQUESTED</strong> or <strong>... &gt; Review Edit Request</strong> to approve or reject.</span>
                </div>
            )}
            <div>
                <Table wrapperClassName={STICKY_TABLE_WRAPPER}>
                    <TableHeader className={STICKY_TABLE_HEADER} data-tour="invoice.thf-document.table-header">
                        {table.getHeaderGroups().map((hg) => (
                            <TableRow key={hg.id}>
                                {hg.headers.map((h) => (
                                    <TableHead
                                        key={h.id}
                                        className={clsx(
                                            "whitespace-nowrap px-4 py-3 text-xs",
                                            h.id === "select" &&
                                                "sticky left-0 z-20 w-[44px] min-w-[44px] max-w-[44px] bg-default-100",
                                            h.id === "thfNumber" &&
                                                "sticky left-[44px] z-20 bg-default-100 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.1)]",
                                            h.id === "actions" &&
                                                "sticky right-0 z-20 bg-default-100 shadow-[-2px_0_4px_-2px_rgba(0,0,0,0.1)]"
                                        )}
                                    >
                                        {h.isPlaceholder ? null : flexRender(h.column.columnDef.header, h.getContext())}
                                    </TableHead>
                                ))}
                            </TableRow>
                        ))}
                    </TableHeader>

                    <TableBody>
                        {table.getRowModel().rows?.length ? (
                            table.getRowModel().rows.map((row) => {
                                const flight = row.original;
                                const isCancelled = flight.statusObj?.code === "Cancel";
                                return (
                                    <TableRow
                                        key={row.id}
                                        data-state={row.getIsSelected() && "selected"}
                                        className={clsx(
                                            "group hover:bg-slate-50",
                                            isCancelled && "bg-destructive/5 border-l-4 border-l-destructive"
                                        )}
                                    >
                                        {row.getVisibleCells().map((cell) => (
                                            <TableCell
                                                key={cell.id}
                                                className={clsx(
                                                    "px-4 py-3 text-sm",
                                                    cell.column.id === "select" &&
                                                        "sticky left-0 z-10 w-[44px] min-w-[44px] max-w-[44px] bg-background group-hover:bg-slate-50 group-data-[state=selected]:bg-muted",
                                                    cell.column.id === "thfNumber" &&
                                                        "sticky left-[44px] z-10 bg-background group-hover:bg-slate-50 group-data-[state=selected]:bg-muted shadow-[2px_0_4px_-2px_rgba(0,0,0,0.1)]",
                                                    cell.column.id === "actions" &&
                                                        "sticky right-0 z-10 bg-background group-hover:bg-slate-50 group-data-[state=selected]:bg-muted shadow-[-2px_0_4px_-2px_rgba(0,0,0,0.1)]"
                                                )}
                                            >
                                                {flexRender(cell.column.columnDef.cell, cell.getContext())}
                                            </TableCell>
                                        ))}
                                    </TableRow>
                                );
                            })
                        ) : (
                            <TableRow>
                                <TableCell colSpan={columns.length} className="h-24 text-center text-slate-500">
                                    No Results.
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            </div>
            
            <div className="p-4 border-t border-slate-100 bg-white rounded-b-md">
                <Pagination
                    pageIndex={table.getState().pagination.pageIndex}
                    pageCount={pageCount}
                    onPageChange={(p) => setPage(p + 1)}
                    onNextPage={() => setPage(p => Math.min(pageCount, p + 1))}
                    onPrevPage={() => setPage(p => Math.max(1, p - 1))}
                />
            </div>

            {createThfOpen && (
                <CreateThfModal
                    open={createThfOpen}
                    onOpenChange={setCreateThfOpen}
                    flightInfosId={selectedFlightThfId}
                    onClose={() => setSelectedFlightThfId(null)}
                />
            )}

            <PreviewThfModal
                open={previewThfOpen}
                onOpenChange={setPreviewThfOpen}
                flightInfosId={selectedPreviewThfId}
            />

            {/* While the role dialog is open it shows its own saving state */}
            {mounted && (isCheckingAll || createAll.isProcessing || createInvoice.isChecking || createInvoice.isMapping || (createInvoice.isSaving && !createInvoice.pendingSelection)) && typeof document !== "undefined" && createPortal(
                <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
                    <div className="bg-white dark:bg-slate-900 rounded-xl p-6 shadow-2xl flex flex-col items-center gap-3 border border-slate-200 dark:border-slate-800 min-w-[300px] max-w-sm mx-4">
                        <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent" />
                        <div className="text-center">
                            <p className="font-semibold text-slate-800 dark:text-slate-100 text-sm">
                                {createInvoice.isAwaitingServer || createAll.isAwaitingServer
                                    ? "Invoice is still processing..."
                                    : createInvoice.isMapping || createAll.isProcessing
                                      ? "Creating Invoice..."
                                      : "Checking THF..."}
                            </p>
                            <p className="text-xs text-muted-foreground mt-1">
                                {createInvoice.isAwaitingServer || createAll.isAwaitingServer
                                    ? "Please wait a moment — the list will refresh automatically."
                                    : createInvoice.isMapping || createAll.isProcessing
                                      ? "Sending contract mapping request, please wait..."
                                      : "Checking the THF status, please wait..."}
                            </p>
                        </div>
                    </div>
                </div>,
                document.body
            )}

            {createInvoice.pendingSelection && (
                <SelectServiceTypeRoleModal
                    plan={createInvoice.pendingSelection}
                    isSaving={createInvoice.isSaving}
                    onCancel={createInvoice.cancelSelection}
                    onConfirm={createInvoice.confirmSelection}
                />
            )}

            <RequestRevisionModal
                open={revisionModalOpen}
                onOpenChange={setRevisionModalOpen}
                flight={selectedRevisionFlight}
                onSuccess={() => setSelectedRevisionFlight(null)}
            />

            <LockThfModal
                open={lockModalOpen}
                onOpenChange={setLockModalOpen}
                flight={selectedLockFlight}
                onSuccess={() => {
                    setSelectedLockFlight(null);
                    setRowSelection({});
                }}
            />

            <ReviewUnlockModal
                open={reviewUnlockOpen}
                onOpenChange={setReviewUnlockOpen}
                flight={selectedUnlockFlight}
                onSuccess={() => setSelectedUnlockFlight(null)}
            />
        </div>
    );
};
