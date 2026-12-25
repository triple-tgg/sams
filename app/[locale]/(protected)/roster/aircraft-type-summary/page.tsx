'use client';

import { Fragment, useEffect, useMemo, useState } from 'react';
import { Icon } from '@/components/ui/icon';
import { ChevronRight, ChevronsDownUp, ChevronsUpDown, Search, UserCheck } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { useStations } from '@/lib/api/hooks/useStations';
import {
    useEngineSummary,
    type EngineSummaryCombination,
    type EngineSummaryEngine,
} from '@/lib/api/roster/engineSummary';
import { EmptyBlock, LoadingBlock, RosterHeader } from '../components/RosterUi';

const TH_CLASS =
    'whitespace-nowrap border-b border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 py-3 px-4 text-[11px] font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300';
const TD_FAMILY = 'py-3 px-4 border-t border-slate-200/90 dark:border-slate-700';
const TD_ENGINE = 'py-2.5 px-4 border-t border-slate-100 dark:border-slate-800/60';

/** Status severity: NO_* worst, LOW* next, anything else is covered. */
function statusRank(status: string): number {
    const s = status.toUpperCase();
    if (s.startsWith('NO_')) return 0;
    if (s.includes('LOW')) return 1;
    return 2;
}

/** Family row status: the worst engine status, and how many engines are fully covered. */
function familyStatus(engines: EngineSummaryEngine[]): { status: string; label: string; coveredCount: number } | null {
    if (engines.length === 0) return null;
    const worst = engines.reduce((a, b) => (statusRank(b.status) < statusRank(a.status) ? b : a));
    return {
        status: worst.status,
        label: worst.statusLabel || worst.status,
        coveredCount: engines.filter((e) => statusRank(e.status) === 2).length,
    };
}

function CountWithUnit({ value, unit, strong }: { value: number; unit: string; strong?: boolean }) {
    return (
        <span className="whitespace-nowrap">
            <span className={cn('text-slate-900 dark:text-slate-100', strong ? 'font-extrabold' : 'font-semibold')}>{value}</span>{' '}
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">{unit}</span>
        </span>
    );
}

/** Badge + progress-bar colours per backend status code; unknown codes fall back by keyword. */
function statusStyle(status: string): { badgeClass: string; barClass: string } {
    const s = status.toUpperCase();
    if (s.startsWith('NO_')) {
        return {
            badgeClass: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-400 dark:border-rose-800/50',
            barClass: 'bg-rose-500',
        };
    }
    if (s.includes('LOW')) {
        return {
            badgeClass: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-400 dark:border-amber-800/50',
            barClass: 'bg-amber-500',
        };
    }
    return {
        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800/50',
        barClass: 'bg-emerald-500',
    };
}

/** Drawer component displaying the Aircraft Engine Combinations list for an expanded aircraft engine row */
function EngineCombinationsDrawer({
    familyCode,
    engineCode,
    combinations,
}: {
    familyCode: string;
    engineCode: string;
    combinations: EngineSummaryCombination[];
}) {
    // Fallback display if not yet registered in master combination table
    const combos: EngineSummaryCombination[] =
        combinations.length > 0
            ? combinations
            : [
                  {
                      id: 0,
                      familyCode,
                      series: '',
                      engineCode,
                      displayLabel: `${familyCode} (${engineCode || 'All'})`,
                      similarTechnology: null,
                  },
              ];

    return (
        <div className="space-y-2 py-1.5 px-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-primary inline-block" />
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                        Aircraft Engine Combinations List ({combos.length})
                    </h4>
                </div>
                <span className="text-[11px] text-muted-foreground font-medium">
                    Family: <strong className="text-slate-700 dark:text-slate-300">{familyCode}</strong> · Engine:{' '}
                    <strong className="text-slate-700 dark:text-slate-300">{engineCode || '—'}</strong>
                </span>
            </div>

            <ul className="space-y-1.5">
                {combos.map((c) => (
                    <li
                        key={c.id || `${c.familyCode}-${c.series}-${c.engineCode}`}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs shadow-xs hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
                    >
                        <div className="flex items-center gap-2.5 min-w-0">
                            <span className="text-slate-400 font-black">•</span>
                            <Icon icon="mdi:airplane" className="h-4 w-4 text-slate-500 shrink-0" />
                            <div className="flex items-baseline gap-2 flex-wrap">
                                <span className="font-bold text-slate-900 dark:text-slate-100">
                                    {c.displayLabel || `${c.familyCode}${c.series ? `-${c.series}` : ''} (${c.engineCode})`}
                                </span>
                                {c.series && (
                                    <span className="text-[11px] text-muted-foreground font-mono">
                                        Series: {c.series}
                                    </span>
                                )}
                            </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                            <span className="inline-flex items-center rounded-md border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                                {c.engineCode}
                            </span>
                            {c.similarTechnology && (
                                <span className="inline-flex items-center rounded-full bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/50 px-2 py-0.5 text-[10px] font-bold text-blue-700 dark:text-blue-300">
                                    {c.similarTechnology}
                                </span>
                            )}
                            {c.id > 0 && (
                                <span className="font-mono text-[11px] text-slate-400">
                                    #{c.id}
                                </span>
                            )}
                        </div>
                    </li>
                ))}
            </ul>
        </div>
    );
}

export default function AircraftTypeSummaryPage() {
    const { data: stationsResp } = useStations();
    const stations = useMemo(() => (stationsResp?.responseData ?? []).filter((s) => !s.isdelete), [stationsResp]);
    const [stationCode, setStationCode] = useState('');
    const [search, setSearch] = useState('');
    // Debounced copy of search — keeps typing from firing a request per keystroke
    const [appliedSearch, setAppliedSearch] = useState('');
    const [expanded, setExpanded] = useState<Set<string>>(new Set());

    useEffect(() => {
        const timer = setTimeout(() => setAppliedSearch(search.trim()), 400);
        return () => clearTimeout(timer);
    }, [search]);

    const { data, isLoading, error } = useEngineSummary({ station: stationCode, search: appliedSearch });
    const kpi = data?.kpiSummary;
    const families = data?.families ?? [];

    const toggle = (key: string) =>
        setExpanded((prev) => {
            const next = new Set(prev);
            next.has(key) ? next.delete(key) : next.add(key);
            return next;
        });

    // Aircraft model rows are collapsed by default; a search opens every match.
    const [openFamilies, setOpenFamilies] = useState<Set<string>>(new Set());
    const toggleFamily = (code: string) =>
        setOpenFamilies((prev) => {
            const next = new Set(prev);
            next.has(code) ? next.delete(code) : next.add(code);
            return next;
        });
    const expandAll = () => setOpenFamilies(new Set(families.map((f) => f.familyCode)));
    const collapseAll = () => setOpenFamilies(new Set());
    const allOpen = families.length > 0 && families.every((f) => openFamilies.has(f.familyCode));

    useEffect(() => {
        if (appliedSearch) setOpenFamilies(new Set((data?.families ?? []).map((f) => f.familyCode)));
    }, [appliedSearch, data]);

    return (
        <div className="space-y-4">
            <Card className="overflow-hidden border border-slate-200/90 dark:border-slate-800 shadow-sm bg-white dark:bg-slate-900">
                <RosterHeader
                    icon={<Icon icon="mdi:engine" className="h-5 w-5" />}
                    title="Engine Summary"
                    subtitle="Manpower coverage and certifying staff authorization across fleet aircraft and engine types"
                >
                    <div className="flex flex-wrap items-center gap-3" data-tour="roster.engine-summary.filters">
                        {/* Station Filter */}
                        <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-slate-600 dark:text-slate-400">Station</span>
                            <select
                                value={stationCode}
                                onChange={(e) => setStationCode(e.target.value)}
                                className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-semibold text-slate-800 dark:text-slate-200 shadow-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
                            >
                                <option value="">All Stations</option>
                                {stations.map((s) => (
                                    <option key={s.id} value={s.code}>
                                        {s.code}
                                    </option>
                                ))}
                            </select>
                        </div>

                        {/* Search Filter */}
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                            <input
                                type="text"
                                placeholder="Search Filter..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                className="h-9 w-44 sm:w-56 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 text-xs text-slate-800 dark:text-slate-200 placeholder:text-slate-400 shadow-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
                            />
                        </div>
                    </div>
                </RosterHeader>
                {/* KPI Overview Cards (Matching Example Image) */}
                <div data-tour="roster.engine-summary.kpis" className="grid grid-cols-2 gap-3.5 bg-slate-50/50 dark:bg-slate-900/50 p-4 sm:grid-cols-2 lg:grid-cols-4">
                    {/* 1. Fleet Models */}
                    <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm">
                        <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300">
                            <Icon icon="mdi:airplane" className="h-4 w-4 text-slate-500" />
                            <span>Fleet Models</span>
                        </div>
                        <div className="mt-2 flex items-baseline gap-1.5">
                            <span className="text-2xl font-black tracking-tight text-slate-900 dark:text-slate-100 tabular-nums">
                                {kpi?.fleetModelsCount ?? 0}
                            </span>
                            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Models</span>
                        </div>
                    </div>

                    {/* 2. Engine Variants */}
                    <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm">
                        <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300">
                            <Icon icon="mdi:cog-outline" className="h-4 w-4 text-slate-500" />
                            <span>Engine Variants</span>
                        </div>
                        <div className="mt-2 flex items-baseline gap-1.5">
                            <span className="text-2xl font-black tracking-tight text-slate-900 dark:text-slate-100 tabular-nums">
                                {kpi?.engineVariantsCount ?? 0}
                            </span>
                            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Types</span>
                        </div>
                    </div>

                    {/* 3. Licence Holders */}
                    <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm">
                        <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300">
                            <Icon icon="lucide:user" className="h-4 w-4 text-slate-500" />
                            <span>Licence Holders</span>
                        </div>
                        <div className="mt-2 flex items-baseline gap-1.5">
                            <span className="text-2xl font-black tracking-tight text-slate-900 dark:text-slate-100 tabular-nums">
                                {kpi?.licenceHoldersCount ?? 0}
                            </span>
                            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Staff</span>
                        </div>
                    </div>

                    {/* 4. Active CS */}
                    <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm">
                        <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300">
                            <UserCheck className="h-4 w-4 text-slate-500" />
                            <span>Active CS</span>
                        </div>
                        <div className="mt-2 flex items-baseline gap-2">
                            <span className="text-2xl font-black tracking-tight text-slate-900 dark:text-slate-100 tabular-nums">
                                {kpi?.activeCsCount ?? 0}
                            </span>
                            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Authorized</span>
                            <span className="text-slate-300 dark:text-slate-600">|</span>
                            <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                                {kpi?.coveragePercentage ?? 0}% Coverage
                            </span>
                        </div>
                    </div>
                </div>
            </Card>

            {/* Main Hierarchical Capability Matrix Table */}
            <Card className="overflow-hidden border border-slate-200/90 dark:border-slate-800 shadow-sm bg-white dark:bg-slate-900">
                {isLoading ? (
                    <LoadingBlock label="Loading engine summary..." />
                ) : error ? (
                    <EmptyBlock>Failed to load engine summary: {error.message}</EmptyBlock>
                ) : families.length === 0 ? (
                    <EmptyBlock>No aircraft or engines match your filter criteria.</EmptyBlock>
                ) : (
                    <>
                        {/* Table toolbar: expand / collapse every aircraft model */}
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-700 px-4 py-2">
                            <span className="text-[11px] font-medium text-muted-foreground">
                                {families.length} aircraft models · {openFamilies.size} expanded
                            </span>
                            <div className="flex items-center gap-1.5">
                                <button
                                    type="button"
                                    onClick={expandAll}
                                    disabled={allOpen}
                                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 disabled:pointer-events-none"
                                >
                                    <ChevronsUpDown className="h-3.5 w-3.5" />
                                    Expand all
                                </button>
                                <button
                                    type="button"
                                    onClick={collapseAll}
                                    disabled={openFamilies.size === 0}
                                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 disabled:pointer-events-none"
                                >
                                    <ChevronsDownUp className="h-3.5 w-3.5" />
                                    Collapse all
                                </button>
                            </div>
                        </div>

                        {/* Own scroll area so the column header stays visible (sticky) */}
                        <div className="max-h-[calc(100vh-200px)] overflow-auto">
                            <table className="w-full min-w-[960px] border-separate border-spacing-0 text-xs">
                                {/* Table Column Headers */}
                                <thead data-tour="roster.engine-summary.table-header" className="sticky top-0 z-20">
                                    <tr>
                                        <th className={cn(TH_CLASS, 'text-left w-[180px]')}>AIRCRAFT MODEL</th>
                                        <th className={cn(TH_CLASS, 'text-left')}>ENGINE VARIANT</th>
                                        <th className={cn(TH_CLASS, 'text-right w-[190px]')}>LICENCE HOLDERS (AMEL)</th>
                                        <th className={cn(TH_CLASS, 'text-right w-[190px]')}>VALID CS (LINE RELEASE)</th>
                                        <th className={cn(TH_CLASS, 'text-left w-[320px]')}>COVERAGE &amp; READINESS STATUS</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {families.map((fam) => {
                                        const famOpen = openFamilies.has(fam.familyCode);
                                        const famStatus = familyStatus(fam.engines);
                                        const famStyle = famStatus ? statusStyle(famStatus.status) : null;

                                        return (
                                            <Fragment key={fam.familyCode}>
                                                {/* Family Model Header Row (e.g. A318, A319, A320, B777) — click to show / hide its engines */}
                                                <tr
                                                    className="cursor-pointer bg-slate-50/70 dark:bg-slate-800/40 hover:bg-slate-100/80 dark:hover:bg-slate-800/70 transition-colors"
                                                    onClick={() => toggleFamily(fam.familyCode)}
                                                    aria-expanded={famOpen}
                                                >
                                                    {/* Column 1: AIRCRAFT MODEL */}
                                                    <td className={cn(TD_FAMILY, 'font-black text-sm text-slate-900 dark:text-slate-100')}>
                                                        <div className="inline-flex items-center gap-2">
                                                            <ChevronRight
                                                                className={cn(
                                                                    'h-4 w-4 text-slate-400 transition-transform duration-200',
                                                                    famOpen && 'rotate-90 text-primary'
                                                                )}
                                                            />
                                                            <span>{fam.familyCode}</span>
                                                            {fam.familyName && fam.familyName !== fam.familyCode && (
                                                                <span className="text-xs font-semibold text-slate-500">{fam.familyName}</span>
                                                            )}
                                                            <Icon icon="mdi:airplane" className="h-4 w-4 text-slate-500 opacity-90 inline-block" />
                                                        </div>
                                                    </td>

                                                    {/* Column 2: ENGINE VARIANT (All engines) */}
                                                    <td className={cn(TD_FAMILY, 'font-semibold text-slate-700 dark:text-slate-300')}>
                                                        All engines
                                                        <span className="ml-1.5 text-[11px] font-medium text-muted-foreground">
                                                            ({fam.engines.length})
                                                        </span>
                                                    </td>

                                                    {/* Column 3: LICENCE HOLDERS */}
                                                    <td className={cn(TD_FAMILY, 'text-right tabular-nums')}>
                                                        <CountWithUnit value={fam.summary.licensedCount} unit="Staff" strong />
                                                    </td>

                                                    {/* Column 4: VALID CS */}
                                                    <td className={cn(TD_FAMILY, 'text-right tabular-nums')}>
                                                        <CountWithUnit value={fam.summary.certifyingCount} unit="Authorised" strong />
                                                    </td>

                                                    {/* Column 5: worst engine status + engines covered */}
                                                    <td className={TD_FAMILY}>
                                                        {famStatus && famStyle && (
                                                            <div className="flex items-center gap-3">
                                                                <span
                                                                    className={cn(
                                                                        'inline-flex min-w-[115px] items-center justify-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold text-center',
                                                                        famStyle.badgeClass
                                                                    )}
                                                                >
                                                                    {famStatus.label}
                                                                </span>
                                                                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                                                                    {famStatus.coveredCount} of {fam.engines.length} {fam.engines.length === 1 ? 'engine' : 'engines'} covered
                                                                </span>
                                                            </div>
                                                        )}
                                                    </td>
                                                </tr>

                                                {/* Engine Variant Sub-rows */}
                                                {famOpen &&
                                                    fam.engines.map((e) => {
                                                        const key = `${fam.familyCode}|${e.engineCode}`;
                                                        const open = expanded.has(key);
                                                        const { badgeClass, barClass } = statusStyle(e.status);
                                                        const pct = Math.max(0, Math.min(100, Math.round(e.coveragePercentage)));

                                                        return (
                                                            <Fragment key={key}>
                                                                <tr
                                                                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                                                                    onClick={() => toggle(key)}
                                                                >
                                                                    {/* Column 1: Blank for sub-rows */}
                                                                    <td className={TD_ENGINE}></td>

                                                                    {/* Column 2: Engine Variant with Chevron and Tag */}
                                                                    <td className={TD_ENGINE}>
                                                                        <div className="inline-flex items-center gap-1.5">
                                                                            <ChevronRight
                                                                                className={cn(
                                                                                    'h-3.5 w-3.5 text-slate-400 transition-transform duration-200',
                                                                                    open && 'rotate-90 text-primary'
                                                                                )}
                                                                            />
                                                                            <span className="font-semibold text-slate-800 dark:text-slate-200">
                                                                                {e.engineName || e.engineCode || '—'}
                                                                            </span>
                                                                        </div>
                                                                    </td>

                                                                    {/* Column 3: Licence holders count */}
                                                                    <td className={cn(TD_ENGINE, 'text-right tabular-nums')}>
                                                                        <CountWithUnit value={e.licensedCount} unit="Staff" />
                                                                    </td>

                                                                    {/* Column 4: Valid CS */}
                                                                    <td className={cn(TD_ENGINE, 'text-right tabular-nums')}>
                                                                        <CountWithUnit value={e.certifyingCount} unit="Authorised" />
                                                                    </td>

                                                                    {/* Column 5: Status Badge + Progress Bar + % */}
                                                                    <td className={TD_ENGINE}>
                                                                        <div className="flex items-center gap-3">
                                                                            <span
                                                                                className={cn(
                                                                                    'inline-flex min-w-[115px] items-center justify-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold text-center',
                                                                                    badgeClass
                                                                                )}
                                                                            >
                                                                                {e.statusLabel || e.status}
                                                                            </span>

                                                                            {/* Progress Bar */}
                                                                            <div className="h-2 flex-1 max-w-[130px] rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                                                                <div
                                                                                    className={cn('h-full rounded-full transition-all duration-300', barClass)}
                                                                                    style={{ width: `${pct}%` }}
                                                                                />
                                                                            </div>

                                                                            {/* Percentage Text */}
                                                                            <span className="w-9 text-right font-bold text-xs text-slate-700 dark:text-slate-300 tabular-nums">
                                                                                {pct}%
                                                                            </span>
                                                                        </div>
                                                                    </td>
                                                                </tr>

                                                                {/* Expanded Details: Aircraft Engine Combinations List */}
                                                                {open && (
                                                                    <tr className="bg-slate-50/90 dark:bg-slate-800/60">
                                                                        <td className="py-3 px-4 border-t border-slate-200/80 dark:border-slate-700"></td>
                                                                        <td className="py-3 px-4 border-t border-slate-200/80 dark:border-slate-700" colSpan={4}>
                                                                            <EngineCombinationsDrawer
                                                                                familyCode={fam.familyCode}
                                                                                engineCode={e.engineCode}
                                                                                combinations={e.combinations ?? []}
                                                                            />
                                                                        </td>
                                                                    </tr>
                                                                )}
                                                            </Fragment>
                                                        );
                                                    })}
                                            </Fragment>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </>
                )}
            </Card>
        </div>
    );
}
