import * as React from "react"
import {
    ColumnFiltersState, SortingState, VisibilityState, flexRender,
    getCoreRowModel, getFilteredRowModel, getSortedRowModel, useReactTable,
} from "@tanstack/react-table"
import { Button } from "@/components/ui/button"
import { ChevronLeft, ChevronRight, Download, Plus, AlignStartVertical, FileUp, Search, MapPin, Plane, Calendar, Zap, RotateCcw, Loader2, X, MoreVertical } from "lucide-react"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { useAircraftSchedMappingTemplate } from "@/hooks/use-aircraft-sched-mapping-template"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Controller, FormProvider, SubmitHandler, useForm } from "react-hook-form"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { FlightItem } from "@/lib/api/flight/filghtlist.interface"
import { getFlightColumns } from "./columns"
import { useParams, useRouter } from "next/navigation"
import { DateRange } from "react-day-picker"
import dayjs from "dayjs"
import { useCancelFlightMutation } from "@/lib/api/hooks/useCancelFlightMutation"
import { useDeleteFlightInfosMutation } from "@/lib/api/hooks/useDeleteFlightInfosMutation"
import { useMenuPermission } from "@/hooks/use-menu-permission"
import { Trash2 } from "lucide-react"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import clsx from "clsx"
import FilterRange from "./FilterRange"
import DateRangeFilter from "./DateRange"
import EditFlight from "../../edit-project"
import { useStationsOptions } from "@/lib/api/hooks/useStations"
import { useFlightListContext } from "../../List.provider"
import { useAirlineOptions } from "@/lib/api/hooks/useAirlines"
import { routerPushNewTab } from "@/lib/utils/navigation"
import { Pagination } from "./Pagination"
import TableSkeleton from "@/components/skeketon/TableSkeleton"
import { ExcelImportModal } from "@/components/flight-timeline/ExcelImportModal"
import { useFlightExcelImport } from "@/hooks/use-flight-excel-import"
import CreateProject from "../../create-project"
import CreateThfModal from "../../thf/create/components/CreateThfModal"
import { PreviewThfModal } from "./PreviewThfModal"
import EmailPreviewModal from "./EmailPreviewModal"
import { RequestUnlockModal } from "./RequestUnlockModal"
import { PermissionActionGuard } from "@/components/partials/auth/PermissionActionGuard"
import { AlertTriangle } from "lucide-react"
import { cn } from "@/lib/utils"
import { useConfig } from "@/hooks/use-config"
import { MENU } from "@/lib/permission-codes";
import { getThfStatus } from "@/lib/utils/thfStatus"

interface Option {
    value: string; label: string; image?: string;
}

type Inputs = {
    search: string
    airlineId: string
    stationCode: string | undefined
    dateRange: DateRange | undefined
}

export interface FilterParams {
    flightNo?: string
    airlineId?: string
    stationCodeList?: string[]
    stationCode: string
    dateStart: string
    dateEnd: string
}

type PaginationProps = {
    page: number
    perPage: number
    total: number
    onPageChange: (next: number) => void
    onPerPageChange: (pp: number) => void
}

interface ListTableProps {
    isLoading: boolean
    isFetching: boolean
    projects: FlightItem[]
    pagination: PaginationProps
    onFilterChange: (filters: FilterParams) => void
    initialFilters?: FilterParams
}

// ถ้าจะใช้กรองฝั่ง client ต่อ ก็เก็บไว้ได้
const stationInList = (row: any, _columnId: string, filterValue: string[] | undefined) => {
    if (!filterValue || filterValue.length === 0) return true
    const cell = row.getValue("station") as string
    return filterValue.includes(cell)
}

const ListTable = ({
    projects,
    // pagination,
    isLoading,
    isFetching,
    onFilterChange,
    initialFilters
}: ListTableProps) => {
    const { pagination, totalItems: total, setTotalItems, updateFilters, goToPage, resetAll } = useFlightListContext();

    const router = useRouter()
    const { locale } = useParams()
    // Template comes from the API so its reference sheets stay current
    const { downloadTemplate, isDownloading: isDownloadingTemplate } = useAircraftSchedMappingTemplate();

    // Excel import hook with preview, validation, and upload (same as Flight Timeline)
    const excelImport = useFlightExcelImport();

    // const { page, perPage, total, onPageChange, onPerPageChange } = pagination
    const [open, setOpen] = React.useState<boolean>(false);
    const [openEditFlight, setOpenEditFlight] = React.useState<boolean>(false);
    const [editFlightId, setEditFlightId] = React.useState<number | null>(null);

    // Create THF Modal State
    const [createThfOpen, setCreateThfOpen] = React.useState(false)
    const [selectedFlightThfId, setSelectedFlightThfId] = React.useState<number | null>(null)

    // Preview THF Modal State
    const [previewThfOpen, setPreviewThfOpen] = React.useState(false)
    const [selectedPreviewThfId, setSelectedPreviewThfId] = React.useState<number | null>(null)

    const [sorting, setSorting] = React.useState<SortingState>([])
    const [columnFilters, setColumnFilters] = React.useState<ColumnFiltersState>([])
    const [columnVisibility, setColumnVisibility] = React.useState<VisibilityState>({})
    const [rowSelection, setRowSelection] = React.useState({})

    // Email preview modal state
    const [emailModalOpen, setEmailModalOpen] = React.useState(false);
    const [selectedEmailFlight, setSelectedEmailFlight] = React.useState<FlightItem | null>(null);

    // Request Unlock Modal State
    const [requestUnlockOpen, setRequestUnlockOpen] = React.useState(false);
    const [selectedUnlockFlight, setSelectedUnlockFlight] = React.useState<FlightItem | null>(null);

    const [config] = useConfig();
    const isSidebarLight = config?.sidebarColor === "light";

    // Cancel flight mutation
    const cancelFlightMutation = useCancelFlightMutation();

    // Delete flight(s) — POST /flight/delete-flightinfos, gated by FLIGHT › canDelete
    const { canDelete: canDeleteFlight } = useMenuPermission(MENU.FLIGHT_LIST);
    const deleteFlightsMutation = useDeleteFlightInfosMutation();
    const [deleteTargets, setDeleteTargets] = React.useState<FlightItem[] | null>(null);
    // Flights with an issued Pre-Invoice (isMapping) can't be deleted
    const isDeletableFlight = (flight: FlightItem) =>
        !!flight.flightInfosId && flight.isMapping !== true && !getThfStatus(flight).isLocked;

    // Convert initialFilters to form format
    const initialDateRange = React.useMemo(() => {
        if (initialFilters?.dateStart && initialFilters?.dateEnd) {
            return {
                from: new Date(initialFilters.dateStart),
                to: new Date(initialFilters.dateEnd)
            }
        }
        return undefined
    }, [initialFilters])

    const initialStationCode = React.useMemo(() => {
        return initialFilters?.stationCode || "all"
    }, [initialFilters])
    const initialAirlineId = React.useMemo(() => {
        return initialFilters?.airlineId || "all"
    }, [initialFilters])

    const { register, handleSubmit, control, watch, setValue, getValues, ...props } = useForm<Inputs>({
        defaultValues: {
            search: initialFilters?.flightNo || "",
            stationCode: initialStationCode,
            airlineId: initialAirlineId,
            dateRange: initialDateRange
        },
    })

    // const searchValue = watch("search")
    // const stationCodeValue = watch("stationCode")
    const dateRangeValue = watch("dateRange")
    const columns = getFlightColumns({
        onCreateTHF: (flight) => {
            if (flight.flightInfosId) {
                setSelectedFlightThfId(flight.flightInfosId)
                setCreateThfOpen(true)
            }
        },
        onEditFlight: (flight) => {
            setEditFlightId(flight.flightInfosId || null);
            setOpenEditFlight(true);
        },
        onPreviewTHF: (flight) => {
            if (flight.flightInfosId) {
                setSelectedPreviewThfId(flight.flightInfosId)
                setPreviewThfOpen(true)
            }
        },
        onRequestUnlock: (flight) => {
            setSelectedUnlockFlight(flight);
            setRequestUnlockOpen(true);
        },
        onAttach: (filePath: string) => {
            console.log("Attach file:", filePath);
            routerPushNewTab(filePath);
        },
        onCancel: (flight) => {
            if (!flight.flightInfosId) return;
            if (confirm(`Are you sure you want to cancel flight ${flight.arrivalFlightNo || flight.flightInfosId}?`)) {
                cancelFlightMutation.mutate({
                    flightInfosId: flight.flightInfosId
                });
            }
        },
        isCancelLoading: cancelFlightMutation.isPending,
        onDelete: (flight) => setDeleteTargets([flight]),
        enableSelection: canDeleteFlight,
        onSendEmail: (flight) => {
            setSelectedEmailFlight(flight);
            setEmailModalOpen(true);
        },
    })

    const pageCount = Math.max(1, Math.ceil(total / Math.max(1, pagination.perPage)))
    const table = useReactTable({
        data: projects,
        columns,
        state: {
            sorting,
            columnFilters,
            columnVisibility,
            rowSelection,
            // map state จากพาเรนต์ (page เริ่มที่ 1 -> pageIndex เริ่มที่ 0)
            pagination: { pageIndex: Math.max(0, pagination.page - 1), pageSize: pagination.perPage },
        },
        onSortingChange: setSorting,
        onColumnFiltersChange: setColumnFilters,
        onColumnVisibilityChange: setColumnVisibility,
        onRowSelectionChange: setRowSelection,
        getRowId: (row, index) => (row.flightInfosId ? String(row.flightInfosId) : `row-${index}`),
        enableRowSelection: (row) => canDeleteFlight && isDeletableFlight(row.original),

        // bridge การเปลี่ยนหน้า/ขนาดหน้า -> callback พาเรนต์
        onPaginationChange: (updater) => {
            const prev = { pageIndex: Math.max(0, pagination.page - 1), pageSize: pagination.perPage }
            const next = typeof updater === "function" ? updater(prev) : updater
            if (next.pageSize !== pagination.perPage) goToPage(next.pageSize)
            if (next.pageIndex !== prev.pageIndex) goToPage(next.pageIndex + 1)
        },

        // server-side pagination
        manualPagination: true,
        pageCount,

        getCoreRowModel: getCoreRowModel(),
        getSortedRowModel: getSortedRowModel(),
        getFilteredRowModel: getFilteredRowModel(),

        filterFns: { stationInList },
    })

    // Selection is per page — drop it whenever the page data changes (paging, filters, refetch after delete)
    React.useEffect(() => { setRowSelection({}) }, [projects])
    const selectedFlights = table.getSelectedRowModel().rows.map((row) => row.original)

    const confirmDelete = () => {
        if (!deleteTargets?.length) return
        const ids = deleteTargets.map((flight) => flight.flightInfosId).filter((id): id is number => !!id)
        deleteFlightsMutation.mutate(ids, {
            onSuccess: () => {
                setDeleteTargets(null)
                setRowSelection({})
            },
        })
    }

    // ✅ ใช้ id คอลัมน์ให้ตรงกับ accessor จริง (มักเป็น "arrivalFlightNo")
    // React.useEffect(() => {
    //     table.getColumn("arrivalFlightNo")?.setFilterValue(searchValue ?? "")
    // }, [searchValue, table])

    // React.useEffect(() => {
    //     const filterValue = stationCodeValue ? [stationCodeValue] : []
    //     table.getColumn("station")?.setFilterValue(filterValue)
    // }, [stationCodeValue, table])


    const onSubmit: SubmitHandler<Inputs> = (data) => {
        // Convert form data to API params 
        const filters: FilterParams = {
            flightNo: data.search || "",
            airlineId: data.airlineId !== "all" ? (data.airlineId || "") : "",
            stationCode: data.stationCode !== "all" ? (data.stationCode || "") : "",
            dateStart: data.dateRange?.from ?
                dayjs(data.dateRange.from).format('YYYY-MM-DD') : "",
            dateEnd: data.dateRange?.to ?
                dayjs(data.dateRange.to).format('YYYY-MM-DD') : ""
        }
        // Send to parent component
        onFilterChange(filters)

        // Reset to page 1 when filtering
        goToPage(1)
    }

    const handleResetFilters = () => {
        const defaultDateRange = {
            from: dayjs().subtract(1, "day").toDate(),
            to: dayjs().toDate(),
        };
        setValue("search", "");
        setValue("stationCode", "all");
        setValue("airlineId", "all");
        setValue("dateRange", defaultDateRange);

        onFilterChange({
            flightNo: "",
            airlineId: "",
            stationCode: "",
            dateStart: dayjs().subtract(1, "day").format("YYYY-MM-DD"),
            dateEnd: dayjs().format("YYYY-MM-DD"),
        });
        goToPage(1);
    };

    const {
        options: stationOptions,
        isLoading: loadingStations,
        error: stationsError,
        usingFallback: stationsUsingFallback
    } = useStationsOptions();

    const {
        options: airlinesOptions,
        isLoading: loadingAirlines,
        error: airlinesError,

    } = useAirlineOptions();

    const stationOptionsWithAll = React.useMemo(() => {
        const allOption = { value: "all", label: "All Stations" }
        return [allOption, ...stationOptions]
    }, [stationOptions])
    const airlinesOptionsWithAll = React.useMemo(() => {
        const allOption = { value: "all", label: "All Airlines", id: 0 }
        return [allOption, ...airlinesOptions]
    }, [airlinesOptions])

    const onEditFlightClose = () => {
        setOpenEditFlight(false);
        setEditFlightId(null);
    }
    return (
        <Card className="w-full max-w-full overflow-hidden shadow-sm">
            <EditFlight open={openEditFlight} setOpen={setOpenEditFlight} flightInfosId={editFlightId} onClose={onEditFlightClose} />
            <CreateProject open={open} setOpen={setOpen} />

            <CreateThfModal
                open={createThfOpen}
                onOpenChange={setCreateThfOpen}
                flightInfosId={selectedFlightThfId}
                listRow={projects.find((flight) => flight.flightInfosId === selectedFlightThfId)}
                onClose={() => setSelectedFlightThfId(null)}
            />
            <EmailPreviewModal
                open={emailModalOpen}
                onOpenChange={setEmailModalOpen}
                flightInfosId={selectedEmailFlight?.flightInfosId ?? null}
                flightNo={selectedEmailFlight?.arrivalFlightNo}
                emailTo={selectedEmailFlight?.airlineObj?.emailTo}
                emailCc={selectedEmailFlight?.airlineObj?.emailCc}
            />
            <RequestUnlockModal
                open={requestUnlockOpen}
                onOpenChange={setRequestUnlockOpen}
                flight={selectedUnlockFlight}
                onSuccess={() => setSelectedUnlockFlight(null)}
            />
            {/* Header Section with Title and Buttons */}
            <CardHeader className="p-4 sm:p-6 pb-3 sm:pb-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div data-tour="flight.list.header">
                        <CardTitle className="text-xl sm:text-2xl font-bold">Flight List</CardTitle>
                        <CardDescription className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                            Manage flight schedules and maintenance service records.
                        </CardDescription>
                    </div>
                    {/* Hidden Excel Import File Input (shared by desktop and mobile) */}
                    <input
                        type="file"
                        ref={excelImport.fileInputRef}
                        onChange={excelImport.handleFileSelect}
                        accept=".xlsx,.xls"
                        className="hidden"
                    />

                    {/* Mobile & Tablet (< lg): [:] Dropdown Button */}
                    <div data-tour="flight.list.actions-mobile" className="flex lg:hidden items-center gap-1.5 self-end sm:self-auto">
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    className="h-8 sm:h-9 w-8 sm:w-9 p-0 flex items-center justify-center border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 shadow-2xs"
                                    aria-label="More actions"
                                >
                                    <MoreVertical className="w-4 h-4" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-48">
                                <PermissionActionGuard menuCode={MENU.FLIGHT_LIST} action="canCreate">
                                    <DropdownMenuItem
                                        className="cursor-pointer"
                                        onClick={() => setOpen(true)}
                                    >
                                        <Plus className="w-4 h-4 mr-2 text-primary" />
                                        <span>Add Flight</span>
                                    </DropdownMenuItem>
                                    <DropdownMenuItem
                                        className="cursor-pointer"
                                        onClick={excelImport.openFilePicker}
                                        disabled={excelImport.isParsing}
                                    >
                                        <FileUp className="w-4 h-4 mr-2 text-primary" />
                                        <span>{excelImport.isParsing ? 'Loading...' : 'Import'}</span>
                                    </DropdownMenuItem>
                                </PermissionActionGuard>

                                <PermissionActionGuard menuCode={MENU.FLIGHT_LIST} action={["canCreate", "canExport"]}>
                                <DropdownMenuItem
                                    className="cursor-pointer"
                                    onClick={downloadTemplate}
                                    disabled={isDownloadingTemplate}
                                >
                                    {isDownloadingTemplate ? (
                                        <Loader2 className="w-4 h-4 mr-2 animate-spin text-muted-foreground" />
                                    ) : (
                                        <Download className="w-4 h-4 mr-2 text-muted-foreground" />
                                    )}
                                    <span>Template</span>
                                </DropdownMenuItem>
                                </PermissionActionGuard>

                                <PermissionActionGuard menuCode={MENU.FLIGHT_TIMELINE} action="canView">
                                    <DropdownMenuItem
                                        className="cursor-pointer"
                                        onClick={() => window.open(`/${locale}/views-flight-timeline`, '_blank')}
                                    >
                                        <AlignStartVertical className="w-4 h-4 mr-2 text-slate-700 dark:text-slate-300" />
                                        <span>Timeline</span>
                                    </DropdownMenuItem>
                                </PermissionActionGuard>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    </div>

                    {/* Desktop (>= lg): Full Action Buttons Row */}
                    <div data-tour="flight.list.actions" className="hidden lg:flex items-center gap-1.5 sm:gap-2 flex-nowrap shrink-0">
                        <PermissionActionGuard menuCode={MENU.FLIGHT_LIST} action="canCreate">
                            <Button color="primary" onClick={() => setOpen(true)} size="sm" className="h-8 sm:h-9 text-xs sm:text-sm">
                                <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4 mr-1.5" />
                                <span>Add Flight</span>
                            </Button>

                            <Button
                                className="flex-none h-8 sm:h-9 text-xs sm:text-sm"
                                color="primary"
                                variant="outline"
                                onClick={excelImport.openFilePicker}
                                disabled={excelImport.isParsing}
                                size="sm"
                            >
                                <FileUp className="w-3.5 h-3.5 sm:w-4 sm:h-4 mr-1.5" />
                                <span>{excelImport.isParsing ? 'Loading...' : 'Import'}</span>
                            </Button>
                        </PermissionActionGuard>
                        {/* Download Template Button */}
                        <PermissionActionGuard menuCode={MENU.FLIGHT_LIST} action={["canCreate", "canExport"]}>
                        <Button
                            className="flex-none h-8 sm:h-9 text-xs sm:text-sm"
                            color="secondary"
                            variant="outline"
                            onClick={downloadTemplate}
                            disabled={isDownloadingTemplate}
                            size="sm"
                        >
                            {isDownloadingTemplate
                                ? <Loader2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 mr-1.5 animate-spin" />
                                : <Download className="w-3.5 h-3.5 sm:w-4 sm:h-4 mr-1.5" />}
                            <span>Template</span>
                        </Button>
                        </PermissionActionGuard>
                        <PermissionActionGuard menuCode={MENU.FLIGHT_TIMELINE} action="canView">
                            <Button color="default" onClick={() => window.open(`/${locale}/views-flight-timeline`, '_blank')} size="sm" className="h-8 sm:h-9 text-xs sm:text-sm">
                                <AlignStartVertical className="w-3.5 h-3.5 sm:w-4 sm:h-4 mr-1.5" />
                                <span>Timeline</span>
                            </Button>
                        </PermissionActionGuard>
                    </div>
                </div>
            </CardHeader>

            {/* Filter Section */}
            <FormProvider {...{ register, handleSubmit, control, watch, setValue, getValues, ...props }}>
                <form onSubmit={handleSubmit(onSubmit)}>
                    <div className="px-3 sm:px-6 pb-4">
                        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 shadow-sm overflow-hidden">
                            {/* Filter Row */}
                            <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-3 sm:gap-4 p-3 sm:p-4">
                                {/* Left Section: Flight No, Station, Airline */}
                                {/* Mobile (<sm): Flight No full width (col-span-2), Station & Airline side-by-side (col-span-1 each) */}
                                {/* Tablet & Desktop (sm+): 3 equal columns */}
                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3.5 w-full xl:w-auto xl:flex-1">
                                    {/* Flight No. */}
                                    <div data-tour="flight.list.search" className="col-span-2 sm:col-span-1 flex flex-col gap-1 w-full min-w-0 sm:min-w-[140px]">
                                        <label className="text-[11px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                                            <Search className="h-3 w-3" />
                                            Flight No.
                                        </label>
                                        <div className="relative">
                                            <Input
                                                className="h-8 sm:h-9 text-xs sm:text-sm bg-white dark:bg-slate-700 border-slate-200 dark:border-slate-600 w-full pr-8"
                                                type="text"
                                                placeholder="Search flight no..."
                                                {...register("search")}
                                                onKeyDown={(e) => {
                                                    if (e.key === "Enter") {
                                                        e.preventDefault();
                                                        handleSubmit(onSubmit)();
                                                    }
                                                }}
                                            />
                                            {watch("search") && (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setValue("search", "");
                                                        handleSubmit(onSubmit)();
                                                    }}
                                                    aria-label="Clear flight number"
                                                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 transition-colors hover:text-slate-600 dark:hover:text-slate-200"
                                                >
                                                    <X className="h-3.5 w-3.5" />
                                                </button>
                                            )}
                                        </div>
                                    </div>

                                    {/* Station */}
                                    <div data-tour="flight.list.station-filter" className="col-span-1 flex flex-col gap-1 w-full min-w-0 sm:min-w-[140px]">
                                        <label className="text-[11px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                                            <MapPin className="h-3 w-3" />
                                            Station
                                        </label>
                                        <Controller
                                            name="stationCode"
                                            control={control}
                                            render={({ field }) => (
                                                <Select value={field.value} onValueChange={(value) => {
                                                    field.onChange(value);
                                                    handleSubmit(onSubmit)();
                                                }}>
                                                    <SelectTrigger className="h-8 sm:h-9 text-xs sm:text-sm bg-white dark:bg-slate-700 border-slate-200 dark:border-slate-600 w-full truncate">
                                                        <SelectValue placeholder="All Stations" />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        {stationOptionsWithAll.map((option) => (
                                                            <SelectItem key={option.value} value={option.value}>
                                                                {option.label}
                                                            </SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                            )}
                                        />
                                    </div>

                                    {/* Airline */}
                                    <div data-tour="flight.list.airline-filter" className="col-span-1 flex flex-col gap-1 w-full min-w-0 sm:min-w-[140px]">
                                        <label className="text-[11px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                                            <Plane className="h-3 w-3" />
                                            Airline
                                        </label>
                                        <Controller
                                            name="airlineId"
                                            control={control}
                                            render={({ field }) => (
                                                <Select value={String(field.value)} onValueChange={(value) => {
                                                    field.onChange(value);
                                                    handleSubmit(onSubmit)();
                                                }}>
                                                    <SelectTrigger className="h-8 sm:h-9 text-xs sm:text-sm bg-white dark:bg-slate-700 border-slate-200 dark:border-slate-600 w-full truncate">
                                                        <SelectValue placeholder="All Airlines" />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        {airlinesOptionsWithAll.map((option) => (
                                                            <SelectItem key={String(option.id)} value={String(option.id)}>
                                                                {option.label}
                                                            </SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                            )}
                                        />
                                    </div>
                                </div>

                                {/* Separator on XL screens */}
                                <div className="hidden xl:block w-px h-9 bg-slate-200 dark:bg-slate-600 flex-none self-center" />

                                {/* Right Section: Date Range & Action Buttons */}
                                <div className="flex flex-col sm:flex-row sm:items-end justify-between xl:justify-start gap-2.5 sm:gap-3 w-full xl:w-auto flex-none">
                                    {/* Date Range */}
                                    <div data-tour="flight.list.date-filter" className="flex flex-col gap-1 w-full sm:w-auto flex-1 sm:flex-none">
                                        <label className="text-[11px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                                            <Calendar className="h-3 w-3" />
                                            Date Range
                                        </label>
                                        <Controller
                                            name="dateRange"
                                            control={control}
                                            render={({ field }) => (
                                                <DateRangeFilter
                                                    value={field.value}
                                                    onChange={(dateRange) => {
                                                        field.onChange(dateRange);
                                                        setTimeout(() => {
                                                            handleSubmit(onSubmit)();
                                                        }, 100);
                                                    }}
                                                    placeholder="DD/MM/YYYY"
                                                />
                                            )}
                                        />
                                    </div>

                                    {/* Search & Reset Buttons */}
                                    <div data-tour="flight.list.search-actions" className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full sm:w-auto flex-none">
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            className="h-8 sm:h-9 text-xs sm:text-sm px-3 gap-1.5 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 shadow-2xs justify-center"
                                            onClick={handleResetFilters}
                                            disabled={isLoading || isFetching}
                                        >
                                            <RotateCcw className="h-3.5 w-3.5" />
                                            <span>Reset</span>
                                        </Button>
                                        <Button
                                            data-tour="flight.list.search-button"
                                            type="submit"
                                            size="sm"
                                            className="h-8 sm:h-9 text-xs sm:text-sm px-4 gap-1.5 bg-primary text-primary-foreground hover:bg-primary/90 font-medium shadow-xs justify-center"
                                            disabled={isLoading || isFetching}
                                        >
                                            {isFetching ? (
                                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                            ) : (
                                                <Search className="h-3.5 w-3.5" />
                                            )}
                                            <span>{isFetching ? "Searching..." : "Search"}</span>
                                        </Button>
                                    </div>
                                </div>
                            </div>

                            {/* Total Count Bar */}
                            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 px-3 sm:px-4 py-2 border-t border-slate-200 dark:border-slate-700 bg-white/50 dark:bg-slate-800/30 rounded-b-xl">
                                <div className="flex items-center gap-2">
                                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                                        Showing
                                        <span className="inline-flex items-center justify-center min-w-[24px] px-1.5 py-0.5 rounded-full bg-sky-100 dark:bg-sky-900/40 text-sky-700 dark:text-sky-300 font-bold text-xs">
                                            {total}
                                        </span>
                                        flights
                                    </span>
                                    {selectedFlights.length > 0 && (
                                        <PermissionActionGuard menuCode={MENU.FLIGHT_LIST} action="canDelete">
                                            <span className="text-xs font-medium text-slate-500">· {selectedFlights.length} selected</span>
                                            <Button
                                                type="button"
                                                size="sm"
                                                color="destructive"
                                                className="h-7 gap-1 px-2.5 text-xs"
                                                disabled={deleteFlightsMutation.isPending}
                                                onClick={() => setDeleteTargets(selectedFlights)}
                                            >
                                                <Trash2 className="h-3.5 w-3.5" /> Delete selected
                                            </Button>
                                        </PermissionActionGuard>
                                    )}
                                </div>
                                {/* Quick Range */}
                                <div data-tour="flight.list.quick-range" className="flex items-center gap-1.5 self-end sm:self-auto">
                                    <label className="text-[11px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1">
                                        <Zap className="h-3 w-3" />
                                        Quick
                                    </label>

                                    <FilterRange
                                        value={dateRangeValue}
                                        onClick={() => handleSubmit(onSubmit)()}
                                    />
                                </div>

                            </div>
                        </div>
                    </div>
                </form>
            </FormProvider>
            {/* Revision Required Alert Banner */}
            {(() => {
                const revisionRequiredCount = projects.filter(p => getThfStatus(p).isRevisionRequired).length;

                if (revisionRequiredCount === 0) return null;

                return (
                    <div className="mx-3 sm:mx-6 mb-3 p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200 shadow-xs">
                        <div className="flex items-center gap-2 font-medium">
                            <AlertTriangle className="h-4 w-4 text-amber-600 animate-pulse flex-none" />
                            <span><strong>{revisionRequiredCount}</strong> flight{revisionRequiredCount > 1 ? "s" : ""} have THF revisions requested by Accounting (Revision Required)</span>
                        </div>
                        <span className="text-[11px] text-amber-700 dark:text-amber-400">Please review and click <strong>Edit THF (Revision Required)</strong> on the highlighted flight{revisionRequiredCount > 1 ? "s" : ""}.</span>
                    </div>
                );
            })()}

            {(isLoading || isFetching) && <TableSkeleton columns={7} rows={5} />}
            {!isLoading && !isFetching && (
                <CardContent data-tour="flight.list.table" className="p-0 overflow-x-auto w-full max-w-full">
                    <Table className="relative">
                        <TableHeader className="bg-primary border-none [&_tr]:border-none">
                            {table.getHeaderGroups().map((hg) => (
                                <TableRow key={hg.id} className="border-none hover:bg-primary">
                                    {hg.headers.map((h) => (
                                        <TableHead 
                                            key={h.id}
                                            className={clsx(
                                                "bg-primary font-semibold text-xs uppercase border-none text-white",
                                                h.id === 'actions' ? 'sticky right-0 z-20 bg-primary border-none shadow-[-2px_0_4px_-2px_rgba(0,0,0,0.2)] text-white' : ''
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
                                    const { isRevisionRequired } = getThfStatus(flight);

                                    return (
                                        <TableRow
                                            key={row.id}
                                            data-state={row.getIsSelected() && "selected"}
                                            className={clsx(
                                                isCancelled && "bg-destructive/5 border-l-4 border-l-destructive",
                                                isRevisionRequired && "bg-amber-500/10 border-l-4 border-l-amber-500 hover:bg-amber-500/15"
                                            )}
                                        >
                                            {row.getVisibleCells().map((cell) => (
                                                <TableCell 
                                                    key={cell.id}
                                                    className={cell.column.id === 'actions' ? 'sticky right-0 z-10 bg-background shadow-[-2px_0_4px_-2px_rgba(0,0,0,0.1)]' : ''}
                                                >
                                                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                                                </TableCell>
                                            ))}
                                        </TableRow>
                                    );
                                })
                            ) : (
                                <TableRow>
                                    <TableCell colSpan={columns.length} className="h-24 text-center">
                                        No results.
                                    </TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                    <Pagination
                        pageIndex={table.getState().pagination.pageIndex}
                        pageCount={pageCount}
                        onPageChange={(page) => table.setPageIndex(page)}
                        onNextPage={() => table.nextPage()}
                        onPrevPage={() => table.previousPage()}
                    />
                </CardContent>
            )}
            {/* Excel Import Modal with Preview and Validation (same as Flight Timeline) */}
            <ExcelImportModal
                isOpen={excelImport.isModalOpen}
                onClose={excelImport.closeModal}
                sheets={excelImport.sheets}
                activeSheetIndex={excelImport.activeSheetIndex}
                onSheetChange={excelImport.setActiveSheetIndex}
                validatedRows={excelImport.validatedRows}
                validatedRowsBySheet={excelImport.validatedRowsBySheet}
                hasValidated={excelImport.hasValidated}
                validRows={excelImport.validRows}
                invalidRows={excelImport.invalidRows}
                warningRows={excelImport.warningRows}
                canUpload={excelImport.canUpload}
                isValidating={excelImport.isValidating}
                isUploading={excelImport.isUploading}
                onValidate={excelImport.validateData}
                onUpload={excelImport.uploadData}
                onDeleteRow={excelImport.deleteRow}
                onEditRow={excelImport.editRow}
                onUpdateSheetName={excelImport.updateSheetName}
            />
            
            <PreviewThfModal
                open={previewThfOpen}
                onOpenChange={setPreviewThfOpen}
                flightInfosId={selectedPreviewThfId}
            />
            {/* Delete flight(s) confirmation */}
            <AlertDialog open={!!deleteTargets} onOpenChange={(open) => { if (!open && !deleteFlightsMutation.isPending) setDeleteTargets(null) }}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            Delete {deleteTargets && deleteTargets.length > 1 ? `${deleteTargets.length} flights` : "flight"}?
                        </AlertDialogTitle>
                        <AlertDialogDescription asChild>
                            <div className="space-y-2">
                                <p>This permanently removes the flight information. This action cannot be undone.</p>
                                <ul className="max-h-40 overflow-y-auto rounded-md border border-border bg-muted/30 px-3 py-2 text-xs text-foreground">
                                    {deleteTargets?.map((flight) => (
                                        <li key={flight.flightInfosId ?? flight.arrivalFlightNo}>
                                            {[flight.arrivalFlightNo, flight.departureFlightNo].filter(Boolean).join(" / ") || `#${flight.flightInfosId}`}
                                            {flight.stationObj?.code && <span className="text-muted-foreground"> · {flight.stationObj.code}</span>}
                                            {flight.acReg && <span className="text-muted-foreground"> · {flight.acReg}</span>}
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={deleteFlightsMutation.isPending}>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={(e) => { e.preventDefault(); confirmDelete() }}
                            disabled={deleteFlightsMutation.isPending}
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        >
                            {deleteFlightsMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            Delete
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </Card>
    )
}

export default ListTable
