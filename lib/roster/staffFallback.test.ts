import { describe, expect, it } from 'vitest';
import type { RosterStaff } from './manpower';
import {
    buildFallbackAmelRows,
    buildFallbackLicenceRows,
    paginateRows,
    shouldUseStaffFallback,
} from './staffFallback';

const make = (over: Partial<RosterStaff>): RosterStaff => ({
    staffId: 1,
    employeeId: 'E001',
    name: 'Staff',
    jobTitle: 'Mechanic',
    staffTypeName: 'Frontline',
    isActive: true,
    stationId: null,
    stationCode: '',
    transfers: [],
    licences: [],
    amelLicenses: [],
    sams: null,
    airlineAuths: [],
    ...over,
});

const filters = { search: '', station: '', aircraftType: '', unassignedValue: '__none__' };

const staff = [
    make({ staffId: 2, employeeId: 'E002', name: 'Zed', stationCode: 'BKK', stationId: 1 }),
    make({
        staffId: 1,
        employeeId: 'E001',
        name: 'Amy',
        stationCode: 'CNX',
        stationId: 2,
        licences: [{ combinationId: 52, familyCode: 'A220', series: '100', engineCode: 'PW1500G' }],
    }),
    make({ staffId: 3, employeeId: 'E003', name: 'Bob', transfers: [{ id: 9, stationId: 1, stationCode: 'BKK' }] }),
];

describe('buildFallbackAmelRows', () => {
    it('lists every staff member, mapped or not, sorted by name', () => {
        const rows = buildFallbackAmelRows(staff, filters);
        expect(rows.map((r) => r.name)).toEqual(['Amy', 'Bob', 'Zed']);
        expect(rows[0].qualifications['engine-52']?.qualified).toBe(true);
        expect(rows[0].aircraftType).toBe('A220');
        expect(rows[1].qualifications).toEqual({});
        expect(rows[1].aircraftType).toBe('—');
        expect(rows[2].staffType).toBe('Frontline');
    });

    it('filters by search, station (incl. transfers), no station and aircraft type', () => {
        expect(buildFallbackAmelRows(staff, { ...filters, search: 'e002' }).map((r) => r.name)).toEqual(['Zed']);
        expect(buildFallbackAmelRows(staff, { ...filters, station: 'BKK' }).map((r) => r.name)).toEqual(['Bob', 'Zed']);
        expect(buildFallbackAmelRows(staff, { ...filters, station: '__none__' }).map((r) => r.name)).toEqual(['Bob']);
        expect(buildFallbackAmelRows(staff, { ...filters, aircraftType: 'A220' }).map((r) => r.name)).toEqual(['Amy']);
    });
});

describe('buildFallbackLicenceRows', () => {
    it('lists staff with no authorizations', () => {
        const rows = buildFallbackLicenceRows(staff, filters);
        expect(rows).toHaveLength(3);
        expect(rows.every((r) => Object.keys(r.authorizations).length === 0)).toBe(true);
    });
});

describe('paginateRows', () => {
    it('slices and clamps the page', () => {
        const items = Array.from({ length: 45 }, (_, i) => i);
        expect(paginateRows(items, 3, 20)).toEqual({
            rows: [40, 41, 42, 43, 44],
            pagination: { page: 3, pageSize: 20, totalRecords: 45, totalPages: 3 },
        });
        expect(paginateRows(items, 9, 20).pagination.page).toBe(3);
        expect(paginateRows([], 1, 20).pagination).toEqual({ page: 1, pageSize: 20, totalRecords: 0, totalPages: 1 });
    });
});

describe('shouldUseStaffFallback', () => {
    it('only when the API succeeded with no rows', () => {
        expect(shouldUseStaffFallback({ rows: [], pagination: { totalRecords: 0 } }, true)).toBe(true);
        expect(shouldUseStaffFallback({ rows: [{}], pagination: { totalRecords: 1 } }, true)).toBe(false);
        expect(shouldUseStaffFallback({ rows: [], pagination: { totalRecords: 0 } }, false)).toBe(false);
        expect(shouldUseStaffFallback(undefined, true)).toBe(false);
    });
});
