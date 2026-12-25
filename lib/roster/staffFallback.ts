import type { AircraftLicenceStaffRow, AmelPagination, AmelQualification, AmelStaffRow } from '@/lib/api/roster/certifyingStaff';
import type { RosterStaff } from './manpower';

/**
 * Fallback for the Certifying Staff / Mech Staff matrix pages: when the roster API
 * returns no staff rows, the page still lists every active staff member from
 * Staff Management. Licences that map to a matrix column are marked qualified;
 * everyone else is shown as not qualified.
 */

export interface StaffFallbackFilters {
    search: string;
    /** Station code, '' for all, or `unassignedValue` for staff without a station. */
    station: string;
    /** Family code ('' for all). Only staff holding a licence of that family match. */
    aircraftType: string;
    unassignedValue: string;
}

/** Matrix engine column id for an aircraft-engine combination (the API uses `engine-<combinationId>`). */
export const amelColumnId = (combinationId: number) => `engine-${combinationId}`;

export function filterFallbackStaff(staff: RosterStaff[], filters: StaffFallbackFilters): RosterStaff[] {
    const query = filters.search.trim().toLowerCase();
    return staff.filter((s) => {
        if (query) {
            const haystack = [s.name, s.employeeId, s.jobTitle].join(' ').toLowerCase();
            if (!haystack.includes(query)) return false;
        }
        if (filters.station === filters.unassignedValue) {
            if (s.stationCode) return false;
        } else if (filters.station) {
            const atStation =
                s.stationCode === filters.station || s.transfers.some((t) => t.stationCode === filters.station);
            if (!atStation) return false;
        }
        if (filters.aircraftType && !s.licences.some((l) => l.familyCode === filters.aircraftType)) return false;
        return true;
    });
}

function aircraftTypeLabel(s: RosterStaff): string {
    const families = Array.from(new Set(s.licences.map((l) => l.familyCode).filter(Boolean)));
    return families.length > 0 ? families.join('/') : '—';
}

function sortByName<T extends { name: string }>(rows: T[]): T[] {
    return [...rows].sort((a, b) => a.name.localeCompare(b.name));
}

export function buildFallbackAmelRows(staff: RosterStaff[], filters: StaffFallbackFilters): AmelStaffRow[] {
    return sortByName(
        filterFallbackStaff(staff, filters).map((s) => {
            const qualifications: Record<string, AmelQualification> = {};
            s.licences.forEach((l) => {
                qualifications[amelColumnId(l.combinationId)] = {
                    qualified: true,
                    licenceNo: null,
                    issueDate: null,
                    expiryDate: null,
                };
            });
            return {
                id: String(s.staffId),
                staffNo: s.employeeId,
                name: s.name,
                position: s.jobTitle,
                staffType: s.staffTypeName || null,
                aircraftType: aircraftTypeLabel(s),
                station: s.stationCode || null,
                qualifications,
            };
        })
    );
}

export function buildFallbackLicenceRows(staff: RosterStaff[], filters: StaffFallbackFilters): AircraftLicenceStaffRow[] {
    return sortByName(
        filterFallbackStaff(staff, filters).map((s) => ({
            id: String(s.staffId),
            staffNo: s.employeeId,
            name: s.name,
            position: s.jobTitle,
            aircraftType: aircraftTypeLabel(s),
            station: s.stationCode || null,
            authorizations: {},
        }))
    );
}

export function paginateRows<T>(rows: T[], page: number, pageSize: number): { rows: T[]; pagination: AmelPagination } {
    const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
    const current = Math.min(Math.max(1, page), totalPages);
    return {
        rows: rows.slice((current - 1) * pageSize, current * pageSize),
        pagination: { page: current, pageSize, totalRecords: rows.length, totalPages },
    };
}

/** The API answered but listed nobody: show the Staff Management list instead. */
export function shouldUseStaffFallback(data: { rows?: unknown[]; pagination?: { totalRecords?: number } } | undefined, isSuccess: boolean): boolean {
    if (!isSuccess || !data) return false;
    return (data.rows?.length ?? 0) === 0 && (data.pagination?.totalRecords ?? 0) === 0;
}
