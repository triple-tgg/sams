"use client";
import { ColumnDef } from "@tanstack/react-table";
import type { FlightItem, ThfMappingStatus } from "@/lib/api/flight/filghtlist.interface";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { CircleOff, MoreHorizontal, FileCheck, FilePenLine, Paperclip, SquarePen, Eye, Mail, BadgeDollarSign, AlertTriangle, Lock, LockKeyhole, RotateCcw, RefreshCw, Trash2 } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import clsx from "clsx";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { formatUtcToLocalDisplay } from "@/lib/utils/flightDatetime";
import { PermissionActionGuard } from "@/components/partials/auth/PermissionActionGuard";
import { canLockThf, getThfStatus } from "@/lib/utils/thfStatus";
import { MENU } from "@/lib/permission-codes";
import { useMenuPermission } from "@/hooks/use-menu-permission";

interface FlightActionsMenuProps {
  flight: FlightItem;
  isLockedFromEdit: boolean;
  isRevisionRequired: boolean;
  isPendingUnlock: boolean;
  mappingStatus?: ThfMappingStatus;
  isCancelLoading: boolean;
  isPreInvoiceLoading: boolean;
  hideStatusActions: boolean;
  onEditFlight?: (flight: FlightItem) => void;
  onCreateTHF?: (flight: FlightItem) => void;
  onRequestUnlock?: (flight: FlightItem) => void;
  onRequestRevision?: (flight: FlightItem) => void;
  onReviewUnlock?: (flight: FlightItem) => void;
  onPreviewTHF?: (flight: FlightItem) => void;
  onPreInvoice?: (flight: FlightItem) => void;
  onLockTHF?: (flight: FlightItem) => void;
  onAttach?: (filePath: string) => void;
  onCancel?: (flight: FlightItem) => void;
  onDelete?: (flight: FlightItem) => void;
}

interface ThfStatusButtonProps {
  flight: FlightItem;
  isLocked: boolean;
  isLockedFromEdit: boolean;
  onPreviewTHF?: (flight: FlightItem) => void;
}

/** THF status icon. Opens the THF preview when the user can view THFs. */
function ThfStatusButton({ flight, isLocked, isLockedFromEdit, onPreviewTHF }: ThfStatusButtonProps) {
  const thfPerm = useMenuPermission(MENU.THF);
  const isDone = flight.state === "save" || flight.state === "submitted";
  const canPreview = !!onPreviewTHF && thfPerm.canView && flight.statusObj?.code !== "Cancel";

  const label = isLocked
    ? `Locked (THF:${flight.thfNumber})`
    : isLockedFromEdit
      ? `Mapped – Pre-Invoice issued (THF:${flight.thfNumber})`
      : isDone
        ? `Done (THF:${flight.thfNumber})`
        : `Draft (THF:${flight.thfNumber})`;

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            color="secondary"
            aria-label={canPreview ? `Preview THF ${flight.thfNumber ?? ""}`.trim() : label}
            className={clsx(
              "h-8 w-8 disabled:opacity-100",
              canPreview ? "cursor-pointer" : "cursor-default",
              !isLockedFromEdit && isDone
                ? "text-emerald-600 dark:text-emerald-500 hover:text-emerald-600"
                : "text-muted-foreground"
            )}
            tabIndex={canPreview ? 0 : -1}
            disabled={!canPreview}
            onClick={() => onPreviewTHF?.(flight)}
          >
            {isLockedFromEdit ? (
              <Lock className="h-4 w-4" />
            ) : (
              <FileCheck
                className={clsx("h-4 w-4", isDone && "text-emerald-600 dark:text-emerald-500")}
              />
            )}
          </Button>
        </TooltipTrigger>
        <TooltipContent>
          {label}
          {canPreview && <span className="block text-[10px] opacity-75">Click to preview</span>}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

/** Row "..." menu. Each item is permission-gated; the whole button is hidden when no item is available. */
function FlightActionsMenu({
  flight,
  isLockedFromEdit,
  isRevisionRequired,
  isPendingUnlock,
  mappingStatus,
  isCancelLoading,
  isPreInvoiceLoading,
  hideStatusActions,
  onEditFlight,
  onCreateTHF,
  onRequestUnlock,
  onRequestRevision,
  onReviewUnlock,
  onPreviewTHF,
  onPreInvoice,
  onLockTHF,
  onAttach,
  onCancel,
  onDelete,
}: FlightActionsMenuProps) {
  const flightPerm = useMenuPermission(MENU.FLIGHT_LIST);
  const thfPerm = useMenuPermission(MENU.THF);
  const isCancelled = flight.statusObj?.code === "Cancel";

  // A LOCKED THF is a completed job: the flight can't be edited, cancelled or sent for unlock,
  // and there is no re-mapping or revision
  const isThfLocked = mappingStatus === "LOCKED";
  const showEdit = !!onEditFlight && flightPerm.canEdit && !isThfLocked;
  const showThf = !!onCreateTHF && !isLockedFromEdit && (flight.state === "plan" ? thfPerm.canCreate : thfPerm.canEdit);
  const showRequestUnlock = !hideStatusActions && isLockedFromEdit && !isThfLocked && !!onRequestUnlock && thfPerm.canEdit;
  const showRequestRevision = hideStatusActions && !!onRequestRevision && !isThfLocked && !isPendingUnlock && !isRevisionRequired;
  const showReviewUnlock = hideStatusActions && isPendingUnlock && !!onReviewUnlock;
  const showPreview = !!onPreviewTHF && flight.state !== "plan" && thfPerm.canView;
  const showPreInvoice = !!onPreInvoice && !isThfLocked;
  const showLock = !!onLockTHF && canLockThf(flight) && !!flight.lineMaintenancesId;
  const showAttach = !!onAttach && !!flight.isFiles;
  const showCancel = !!onCancel && flightPerm.canDelete && !isThfLocked;
  const showDelete = !!onDelete && flightPerm.canDelete;

  const hasAnyAction =
    showEdit || showThf || showRequestUnlock || showRequestRevision || showReviewUnlock ||
    showPreview || showPreInvoice || showLock || showAttach || showCancel || showDelete;

  if (!hasAnyAction) return null;

  const canOpenThf = showThf && !isPendingUnlock && !isCancelled && !isCancelLoading;
  const canOpenMenu = !isCancelled && !isCancelLoading;

  return (
    // Tutorial target (flight-list-row-actions) only on rows whose menu can be opened
    <span className="inline-flex" data-tour={canOpenMenu ? "flight.list.row-menu-trigger" : undefined}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild disabled={isCancelled || isCancelLoading}>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            disabled={isCancelled || isCancelLoading}
            aria-label="Row actions"
            // Tutorial target only on rows whose menu has a usable Create / Edit THF item
            data-tour={canOpenThf ? "flight.list.row-actions" : undefined}
          >
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" data-tour="flight.list.row-menu">
          {showEdit && (
            <DropdownMenuItem
              className="cursor-pointer"
              disabled={isCancelled}
              onClick={() => onEditFlight?.(flight)}
            >
              <SquarePen className="h-4 w-4 mr-2" />
              Edit Flight
            </DropdownMenuItem>
          )}

          {/* Create / Edit THF */}
          {showThf && (
            <DropdownMenuItem
              className={clsx(
                "cursor-pointer",
                isRevisionRequired && "text-amber-600 font-semibold focus:text-amber-600",
                isPendingUnlock && "opacity-60 pointer-events-none"
              )}
              disabled={isCancelled || isPendingUnlock}
              onClick={() => onCreateTHF?.(flight)}
              data-tour="flight.list.row-thf"
            >
              {isRevisionRequired ? (
                <>
                  <AlertTriangle className="h-4 w-4 mr-2 text-amber-600" />
                  Edit THF (Revision Required)
                </>
              ) : isPendingUnlock ? (
                <>
                  <Lock className="h-4 w-4 mr-2 text-yellow-600" />
                  Edit THF (Pending Approval)
                </>
              ) : (
                <>
                  <FilePenLine className="h-4 w-4 mr-2" />
                  {flight.state === "plan" ? "Create THF" : "Edit THF"}
                </>
              )}
            </DropdownMenuItem>
          )}

          {/* Engineer Request Edit: THF has an issued Pre-Invoice but is not LOCKED yet */}
          {showRequestUnlock && (
            <DropdownMenuItem
              className="cursor-pointer text-blue-600 focus:text-blue-600"
              disabled={isCancelled}
              onSelect={() => onRequestUnlock?.(flight)}
              onClick={() => onRequestUnlock?.(flight)}
            >
              <LockKeyhole className="h-4 w-4 mr-2" />
              Request Edit
            </DropdownMenuItem>
          )}

          {/* Accounting: Request Revision (in Invoice THF DOCUMENT) */}
          {showRequestRevision && (
            <DropdownMenuItem
              className="cursor-pointer text-amber-600 focus:text-amber-600"
              disabled={isCancelled}
              onSelect={() => onRequestRevision?.(flight)}
              onClick={() => onRequestRevision?.(flight)}
            >
              <RotateCcw className="h-4 w-4 mr-2" />
              Request Revision
            </DropdownMenuItem>
          )}

          {/* Accounting: Review Unlock / Edit Request (in Invoice THF DOCUMENT) */}
          {showReviewUnlock && (
            <DropdownMenuItem
              className="cursor-pointer text-blue-600 focus:text-blue-600 font-medium bg-blue-50/50"
              disabled={isCancelled}
              onSelect={() => onReviewUnlock?.(flight)}
              onClick={() => onReviewUnlock?.(flight)}
            >
              <LockKeyhole className="h-4 w-4 mr-2 text-blue-600" />
              Review Edit Request
            </DropdownMenuItem>
          )}

          {showPreview && (
            <DropdownMenuItem
              className="cursor-pointer"
              disabled={isCancelled}
              onClick={() => onPreviewTHF?.(flight)}
            >
              <Eye className="h-4 w-4 mr-2" />
              Preview THF
            </DropdownMenuItem>
          )}
          {showPreInvoice && (
            <DropdownMenuItem
              className="cursor-pointer"
              disabled={isCancelled || isRevisionRequired || isPendingUnlock || isPreInvoiceLoading}
              onClick={() => onPreInvoice?.(flight)}
            >
              <BadgeDollarSign className="h-4 w-4 mr-2" />
              Create Invoice
            </DropdownMenuItem>
          )}
          {showLock && (
            <DropdownMenuItem
              className="cursor-pointer"
              disabled={isCancelled || isPreInvoiceLoading}
              onClick={() => onLockTHF?.(flight)}
            >
              <Lock className="h-4 w-4 mr-2" />
              Lock THF
            </DropdownMenuItem>
          )}
          {showAttach && (
            <DropdownMenuItem
              className="cursor-pointer"
              onClick={() => flight.filePath && onAttach?.(flight.filePath)}
            >
              <Paperclip className="h-4 w-4 mr-2" />
              View Attachment
            </DropdownMenuItem>
          )}
          {showCancel && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="cursor-pointer text-destructive focus:text-destructive"
                disabled={isCancelled}
                onClick={() => onCancel?.(flight)}
              >
                <CircleOff className="h-4 w-4 mr-2" />
                Cancel Flight
              </DropdownMenuItem>
            </>
          )}
          {showDelete && (
            <>
              {!showCancel && <DropdownMenuSeparator />}
              <DropdownMenuItem
                className="cursor-pointer text-destructive focus:text-destructive"
                // A flight with an issued Pre-Invoice (isMapping) or a LOCKED THF must not be deleted
                disabled={!flight.flightInfosId || flight.isMapping === true || isThfLocked}
                onClick={() => onDelete?.(flight)}
              >
                <Trash2 className="h-4 w-4 mr-2" />
                Delete Flight
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </span>
  );
}

const getDatasourceColor = (datasource?: string | null) => {
  const ds = datasource?.trim().toLowerCase();
  if (ds === "adhoc") return "text-primary";
  if (ds === "recurring") return "text-purple-800 dark:text-purple-300";
  return "";
};

const getThfTagStyle = (flight: FlightItem) => {
  const { isLocked, isRevisionRequired, isPendingUnlock } = getThfStatus(flight);
  const isLockedFromEdit = (flight.isMapping === true || isLocked) && !isRevisionRequired && !isPendingUnlock;
  const isDone = flight.state === "save" || flight.state === "submitted";

  if (isRevisionRequired) {
    return {
      label: "Revision Required",
      className: "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
      dot: "bg-amber-500",
    };
  }
  if (isPendingUnlock) {
    return {
      label: "Pending Approval",
      className: "bg-yellow-100 text-yellow-800 dark:bg-yellow-950/60 dark:text-yellow-300",
      dot: "bg-yellow-500",
    };
  }
  // LOCKED = the THF job is finished; MAPPED = a Pre-Invoice was issued and can still be re-mapped
  if (isLocked) {
    return {
      label: "Locked",
      className: "bg-slate-100 text-slate-600 border border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-600",
      dot: "bg-slate-600",
    };
  }
  if (isLockedFromEdit) {
    return {
      label: "Mapped",
      className: "bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300",
      dot: "bg-blue-500",
    };
  }
  if (isDone) {
    return {
      label: "Done",
      className: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
      dot: "bg-emerald-500",
    };
  }
  return {
    label: "Draft",
    className: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
    dot: "bg-slate-400",
  };
};

export function getFlightColumns({
  onCreateTHF,
  onEditFlight,
  onPreviewTHF,
  onAttach,
  onCancel,
  onDelete,
  enableSelection = false,
  onSendEmail,
  isCancelLoading = false,
  hideStatusActions = false,
  onPreInvoice,
  isPreInvoiceLoading = false,
  acTypeField = "code",
  airlineHeader = "airline Code",
  showAirlineFullName = false,
  showDepartureFlightNo = false,
  hideThfTag = false,
  onRequestRevision,
  onRequestUnlock,
  onReviewUnlock,
  onLockTHF,
}: {
  onCreateTHF?: (flight: FlightItem) => void;
  onEditFlight?: (flight: FlightItem) => void;
  onPreviewTHF?: (flight: FlightItem) => void;
  onAttach?: (filePath: string) => void;
  onCancel?: (flight: FlightItem) => void;
  /** Delete Flight action (POST /flight/delete-flightinfos). Menu item is gated by FLIGHT › canDelete. */
  onDelete?: (flight: FlightItem) => void;
  /** Adds a leading checkbox column for multi-select delete. Pass only when the user has FLIGHT › canDelete. */
  enableSelection?: boolean;
  onSendEmail?: (flight: FlightItem) => void;
  isCancelLoading?: boolean;
  hideStatusActions?: boolean;
  onPreInvoice?: (flight: FlightItem) => void;
  /** Disables "Create Invoice" while a Pre-Invoice request is running / being re-checked. */
  isPreInvoiceLoading?: boolean;
  /** Which field of acTypeObj the "A/C Type" column shows */
  acTypeField?: "code" | "familyCode";
  /** Header label for the Airline column */
  airlineHeader?: string;
  /** When true, displays the Airline full name, adding "(CODE)" only if the name doesn't already contain the code */
  showAirlineFullName?: boolean;
  /** When true, the "Flight No" column shows labelled arrival and departure flight numbers */
  showDepartureFlightNo?: boolean;
  /** Hides the THF number tag in the "Flight No" column, for tables that show the THF separately */
  hideThfTag?: boolean;
  onRequestRevision?: (flight: FlightItem) => void;
  onRequestUnlock?: (flight: FlightItem) => void;
  onReviewUnlock?: (flight: FlightItem) => void;
  /** "Lock THF" action, shown for MAPPED rows only. */
  onLockTHF?: (flight: FlightItem) => void;
}): ColumnDef<FlightItem>[] {
  const selectColumn: ColumnDef<FlightItem> = {
    id: "select",
    enableSorting: false,
    enableHiding: false,
    header: ({ table }) => (
      <Checkbox
        checked={table.getIsAllPageRowsSelected() || (table.getIsSomePageRowsSelected() && "indeterminate")}
        onCheckedChange={(value) => table.toggleAllPageRowsSelected(!!value)}
        aria-label="Select all flights on this page"
        className="border-white/80 bg-white/10 data-[state=checked]:bg-white data-[state=checked]:border-white data-[state=checked]:text-primary [&_svg]:stroke-primary"
      />
    ),
    cell: ({ row }) => (
      <Checkbox
        checked={row.getIsSelected()}
        disabled={!row.getCanSelect()}
        onCheckedChange={(value) => row.toggleSelected(!!value)}
        aria-label="Select flight"
      />
    ),
  };

  return [
    ...(enableSelection ? [selectColumn] : []),
    // {
    //   accessorKey: "status", header: "-",
    //   cell: ({ row }) => <div className="bg-primary/10 border-l-4 border-l-red-600 px-6 h-20"></div>
    {
      accessorKey: "arrivalFlightNo", header: "Flight No",
      cell: ({ row }) => {
        const flight = row.original;
        const thfNo = (flight.thfNumber || (flight as any).thfNo)?.trim();
        const displayThf = thfNo ? (thfNo.toLowerCase().startsWith("thf") ? thfNo : `THF: ${thfNo}`) : "";
        const tagStyle = thfNo ? getThfTagStyle(flight) : null;

        return (
          <div className="flex flex-col items-start gap-0.5 ">
            {showDepartureFlightNo ? (
              [
                { label: "Arrival", flightNo: flight.arrivalFlightNo },
                { label: "Departure", flightNo: flight.departureFlightNo },
              ].map(({ label, flightNo }) => (
                <span key={label} className="whitespace-nowrap text-[9px] text-slate-500">
                  {label} :{" "}
                  <span className={clsx("font-medium text-xs", getDatasourceColor(flight.datasource) || "text-slate-700")}>
                    {flightNo || "-"}
                  </span>
                </span>
              ))
            ) : (
              <span className={clsx("font-medium text-sm whitespace-nowrap", getDatasourceColor(flight.datasource))}>
                {row.getValue("arrivalFlightNo")}
              </span>
            )}
            {!hideThfTag && thfNo && tagStyle && (
              <span
                title={`THF No: ${thfNo} (${tagStyle.label})`}
                className={clsx(
                  "inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-medium leading-none whitespace-nowrap",
                  tagStyle.className
                )}
              >
                <span className={clsx("w-1.5 h-1.5 rounded-full shrink-0", tagStyle.dot)} />
                <span>{displayThf}</span>
              </span>
            )}
          </div>
        );
      },
    },
    {
      id: "station",
      header: "STATION",
      accessorFn: (row) => row?.stationObj?.code ?? "",
      cell: ({ row, getValue }) => <span className={clsx("whitespace-nowrap", getDatasourceColor(row.original.datasource))}>{getValue() as string || "-"}</span>,
      filterFn: (row, _id, filterValue?: string[]) => {
        if (!filterValue?.length) return true;
        const cell = row.getValue("station") as string;
        return filterValue.includes(cell);
      },
    },
    {
      accessorKey: "airlineObj", header: airlineHeader,
      accessorFn: (row) => {
        const code = row?.airlineObj?.code?.trim() ?? "";
        const name = row?.airlineObj?.name?.trim() ?? "";
        if (showAirlineFullName) {
          // Names such as "ABL (Air Busan)" already carry the code, so it isn't added again
          const nameHasCode = name.split(/[^A-Za-z0-9]+/).includes(code);
          if (name && code && !nameHasCode) return `${name} (${code})`;
          return name || code;
        }
        return code;
      },
      cell: ({ row }) => <span className={clsx("whitespace-nowrap", getDatasourceColor(row.original.datasource))}>{row.getValue("airlineObj") || "-"}</span>,
    },
    {
      accessorKey: "acReg", header: "A/C Reg",
      cell: ({ row }) => <span className={clsx("whitespace-nowrap", getDatasourceColor(row.original.datasource))}>{row.getValue("acReg") || "-"}</span>
    },
    {
      accessorKey: "acType", header: "A/C Type",
      accessorFn: (row) =>
        `${(acTypeField === "familyCode" ? row?.acTypeObj?.familyCode : row?.acTypeObj?.code) ?? ""}`,
      cell: ({ row }) => <span className={clsx("whitespace-nowrap", getDatasourceColor(row.original.datasource))}>{row.getValue("acType") || "-"}</span>,
    },
    {
      id: "sta", header: "STA(Local)",
      accessorFn: (row) => formatUtcToLocalDisplay(row?.arrivalStaDate),
      cell: ({ row }) => <span className={clsx("whitespace-nowrap", getDatasourceColor(row.original.datasource))}>{(row.getValue("sta") as string) || "-"}</span>
    },
    {
      id: "std", header: "STD(Local)",
      accessorFn: (row) => formatUtcToLocalDisplay(row?.departureStdDate),
      cell: ({ row }) => <span className={clsx("whitespace-nowrap", getDatasourceColor(row.original.datasource))}>{(row.getValue("std") as string) || "-"}</span>
    },
    {
      id: "ata", header: "ATA(Local)",
      accessorFn: (row) => formatUtcToLocalDisplay(row?.arrivalAtaDate),
      cell: ({ row }) => <span className={clsx("whitespace-nowrap", getDatasourceColor(row.original.datasource))}>{(row.getValue("ata") as string) || "-"}</span>
    },
    {
      id: "atd", header: "ATD(Local)",
      accessorFn: (row) => formatUtcToLocalDisplay(row?.departureAtdDate),
      cell: ({ row }) => <span className={clsx("whitespace-nowrap", getDatasourceColor(row.original.datasource))}>{row.getValue("atd") as string || "-"}</span>
    },
    {
      id: "actions",
      header: "Action",
      enableHiding: false,
      cell: ({ row }) => {
        const flight = row.original;
        const { mappingStatus, isLocked, isRevisionRequired, isPendingUnlock } = getThfStatus(flight);
        // THF can't be edited once a Pre-Invoice has been issued (isMapping from /flight/listdata) or it is LOCKED
        const isLockedFromEdit = (flight.isMapping === true || isLocked) && !isRevisionRequired && !isPendingUnlock;

        return (
          <div className="flex items-center justify-end gap-1.5">
            {/* Revision Required Badge for Flight List */}
            {!hideStatusActions && isRevisionRequired && (
              <TooltipProvider>
                <Tooltip>
                  <PermissionActionGuard
                    menuCode={MENU.THF}
                    action="canEdit"
                    fallback={
                      <TooltipTrigger asChild>
                        <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 text-xs font-semibold text-amber-600 cursor-default">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          <span>Revision Required</span>
                        </span>
                      </TooltipTrigger>
                    }
                  >
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        onClick={() => onCreateTHF?.(flight)}
                        className="inline-flex items-center gap-1 rounded bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 text-xs font-semibold text-amber-600 hover:bg-amber-500/25 transition-colors cursor-pointer animate-pulse"
                      >
                        <AlertTriangle className="h-3.5 w-3.5" />
                        <span>Revision Required</span>
                      </button>
                    </TooltipTrigger>
                  </PermissionActionGuard>
                  <TooltipContent className="max-w-xs text-xs">
                    <p className="font-semibold text-amber-500">Revision Requested by {flight.revisionRequestedBy || 'Accounting'}:</p>
                    <p className="text-slate-100 mt-0.5">{flight.revisionReason || 'Please review and update this THF.'}</p>
                    {flight.revisionCategory && (
                      <p className="text-[10px] text-slate-400 mt-1">Category: {flight.revisionCategory}</p>
                    )}
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            )}

            {/* Pending Unlock Badge for Flight List */}
            {!hideStatusActions && isPendingUnlock && (
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className="inline-flex items-center gap-1 rounded bg-yellow-500/15 border border-yellow-500/30 px-2 py-0.5 text-xs font-semibold text-yellow-600 cursor-default">
                      <Lock className="h-3.5 w-3.5" />
                      <span>Pending Approval</span>
                    </span>
                  </TooltipTrigger>
                  <TooltipContent className="max-w-xs text-xs">
                    <p className="font-semibold text-yellow-500">Waiting for Accounting Approval:</p>
                    <p className="text-slate-100 mt-0.5">{flight.unlockReason || 'Permission requested to edit document'}</p>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            )}

            {!hideStatusActions && (flight.state === "save" || flight.state === "submitted" || mappingStatus === "LOCKED") && !isRevisionRequired && !isPendingUnlock && (
              <PermissionActionGuard menuCode={MENU.FLIGHT_LIST} action="canEdit">
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <div className="relative inline-flex">
                        <Button
                          variant="ghost"
                          size="icon"
                          color="secondary"
                          className="h-8 w-8"
                          disabled={!flight.airlineObj?.emailTo && !flight.airlineObj?.emailCc}
                          onClick={() => onSendEmail?.(flight)}
                        >
                          <Mail className="h-4 w-4" />
                        </Button>
                        {(flight.emailSuccessCount ?? 0) > 0 && (
                          <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-500 px-1 text-[10px] font-semibold text-white leading-none pointer-events-none">
                            {flight.emailSuccessCount}
                          </span>
                        )}
                      </div>
                    </TooltipTrigger>
                    <TooltipContent>
                      {flight.airlineObj?.emailTo || flight.airlineObj?.emailCc
                        ? `Send email to ${flight.airlineObj?.emailTo || flight.airlineObj?.emailCc}`
                        : 'No email configured'}
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              </PermissionActionGuard>
            )}

            {!hideStatusActions && flight.state !== "plan" && !isRevisionRequired && !isPendingUnlock && (
              <ThfStatusButton
                flight={flight}
                isLocked={isLocked}
                isLockedFromEdit={isLockedFromEdit}
                onPreviewTHF={onPreviewTHF}
              />
            )}

            <FlightActionsMenu
              flight={flight}
              isLockedFromEdit={isLockedFromEdit}
              isRevisionRequired={isRevisionRequired}
              isPendingUnlock={isPendingUnlock}
              mappingStatus={mappingStatus}
              isCancelLoading={isCancelLoading}
              isPreInvoiceLoading={isPreInvoiceLoading}
              hideStatusActions={hideStatusActions}
              onEditFlight={onEditFlight}
              onCreateTHF={onCreateTHF}
              onRequestUnlock={onRequestUnlock}
              onRequestRevision={onRequestRevision}
              onReviewUnlock={onReviewUnlock}
              onPreviewTHF={onPreviewTHF}
              onPreInvoice={onPreInvoice}
              onLockTHF={onLockTHF}
              onAttach={onAttach}
              onCancel={onCancel}
              onDelete={onDelete}
            />
          </div>
        );
      },
    },
  ];
}
