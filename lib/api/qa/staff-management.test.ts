import { beforeEach, describe, expect, it, vi } from "vitest";

const axiosMock = vi.hoisted(() => ({
    get: vi.fn(),
    post: vi.fn(),
}));

vi.mock("@/lib/axios.config", () => ({ default: axiosMock }));

import {
    buildStaffUpsertRequest,
    deleteStaff,
    getQAStaffList,
    isAmo145Staff,
    resolveStaffAmo145,
    formatEducationYears,
    uploadStaffFile,
    upsertStaff,
    type StaffByIdData,
} from "./staff-management";

const makeStaff = (over: Partial<StaffByIdData> = {}): StaffByIdData => ({
    id: 163,
    code: "EMP-0163",
    titleId: 1,
    titleObj: { id: 1, nameEn: "Mr.", nameTh: "นาย", sortOrder: 10, isdelete: false },
    name: "Aleks Reymer",
    fullNameEn: "Aleks Reymer",
    dateOfBirth: "2026-05-19",
    placeOfBirth: "-",
    nationality: "Thai",
    idCardNo: "1234567890",
    phone: "099999999",
    email: "Aleks@sams.aero",
    address: "Address",
    employeeId: "EMP-0163",
    startDate: "2026-05-19",
    endWorkingDate: null,
    positionObj: {
        id: 4, code: "CM", name: "Commercial Manager", description: null, staffDepartmentId: 2,
        isdelete: false, createddate: "2026-01-01", createdby: "system", updateddate: null, updatedby: null,
    },
    departmentObj: {
        id: 2, code: "Commercial", name: "Commercial", description: null,
        isdelete: false, createddate: "2026-01-01", createdby: "system", updateddate: null, updatedby: null,
    },
    staffstypeObj: {
        id: 1, code: "STAFF", name: "Staff", description: "Staff",
        isdelete: false, createddate: "2026-01-01", createdby: "system",
        updateddate: "2026-01-01", updatedby: "system",
    },
    stationId: null,
    stationObj: null,
    jobTitle: "Commercial Manager",
    profileImagePath: "/old/profile.jpg",
    educations: [],
    workExperiences: [],
    staffDocumentList: [],
    staffAircraftLicenseList: [],
    staffAmelLicenseList: [],
    staffStationTransferList: [],
    isActive: true,
    createddate: "2026-01-01",
    createdby: "system",
    updateddate: "2026-07-19",
    updatedby: "navee",
    ...over,
});

describe("staff profile image API flow", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("uploads the image then sends the returned filePath in a complete staff upsert", async () => {
        const staff = makeStaff();
        const uploadRequest = {
            FileBase64: "aW1hZ2U=",
            FileType: "staff_profile",
            ExtensionFile: "png",
            FileName: "profile",
        };
        const uploadResponse = {
            message: "success",
            responseData: [{
                filePath: "/uploads/staff/profile.png",
                fileName: "profile.png",
                fileType: "staff_profile",
            }],
            error: null,
        };
        const upsertResponse = {
            message: "success",
            responseData: [{ staffId: 163 }],
            error: "",
        };
        axiosMock.post
            .mockResolvedValueOnce({ data: uploadResponse })
            .mockResolvedValueOnce({ data: upsertResponse });

        const uploaded = await uploadStaffFile(uploadRequest);
        const payload = buildStaffUpsertRequest(staff, {
            profileImagePath: uploaded.responseData[0].filePath,
        });
        await expect(upsertStaff(payload)).resolves.toEqual(upsertResponse);

        expect(axiosMock.post).toHaveBeenNthCalledWith(
            1,
            "/master/staff-management/uploadfile",
            uploadRequest,
        );
        expect(axiosMock.post).toHaveBeenNthCalledWith(
            2,
            "/master/staff-management/upsert",
            expect.objectContaining({
                staffId: 163,
                titleId: 1,
                fullNameTh: "Aleks Reymer",
                employeeId: "EMP-0163",
                profileImagePath: "/uploads/staff/profile.png",
            }),
        );
    });
});

describe("deleteStaff", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("posts id and userName to the delete endpoint", async () => {
        const response = { message: "success", responseData: null, error: "" };
        axiosMock.post.mockResolvedValueOnce({ data: response });

        await expect(deleteStaff({ id: 163, userName: "navee" })).resolves.toEqual(response);
        expect(axiosMock.post).toHaveBeenCalledWith("/master/staff-management/delete", { id: 163, userName: "navee" });
    });

    it("throws the API error message when the request fails", async () => {
        axiosMock.post.mockRejectedValueOnce({ response: { data: { error: "Staff is in use" } } });
        vi.spyOn(console, "error").mockImplementation(() => {});

        await expect(deleteStaff({ id: 1, userName: "navee" })).rejects.toThrow("Staff is in use");
    });
});

describe("staff education years", () => {
    it("formats start / end years, treating 0 and null as unknown", () => {
        expect(formatEducationYears(2017, 2021)).toBe("2017 – 2021");
        expect(formatEducationYears(null, 2021)).toBe("2021");
        expect(formatEducationYears(0, 2021)).toBe("2021");
        expect(formatEducationYears(2021, 2021)).toBe("2021");
        expect(formatEducationYears(2024, 0)).toBe("2024 – Present");
        expect(formatEducationYears(null, null)).toBe("");
    });

    it("sends startYear / endYear and drops deleted educations in the upsert", () => {
        const audit = { staffId: 163, createddate: "", createdby: "", updateddate: "", updatedby: "" };
        const payload = buildStaffUpsertRequest(makeStaff({
            educations: [
                { id: 1, degree: "Bachelor", institution: "KMITL", fieldOfStudy: "Aero", startYear: 2017, endYear: 2021, isdelete: false, ...audit },
                { id: 2, degree: "Master", institution: "CU", fieldOfStudy: "", startYear: null, endYear: 2023, isdelete: false, ...audit },
                { id: 3, degree: "Old", institution: "X", fieldOfStudy: "", startYear: 2000, endYear: 2004, isdelete: true, ...audit },
            ],
        }));
        expect(payload.educations).toEqual([
            { id: 1, degree: "Bachelor", institution: "KMITL", fieldOfStudy: "Aero", startYear: 2017, endYear: 2021 },
            { id: 2, degree: "Master", institution: "CU", fieldOfStudy: "", startYear: 0, endYear: 2023 },
        ]);
    });
});

describe("staff department mapping fields", () => {
    it("keeps the mapping and HR master ids when another field is edited", () => {
        const payload = buildStaffUpsertRequest(
            makeStaff({ staffDepartmentMappingId: 12, staffNationalTypeId: 1, staffCareerTrackId: 2, staffJobGradeId: 3, staffEmploymentStatusId: 4 }),
            { phone: "02" },
        );
        expect(payload).toMatchObject({
            phone: "02", staffDepartmentMappingId: 12, staffNationalTypeId: 1, staffCareerTrackId: 2, staffJobGradeId: 3, staffEmploymentStatusId: 4,
        });
        for (const removed of ["staffDepartmentPositionId", "isDepartmentAmo145", "staffDepartmentPositionAmo145Id"]) {
            expect(payload).not.toHaveProperty(removed);
        }
    });

    it("sends null, not 0, for ids that are not set", () => {
        expect(buildStaffUpsertRequest(makeStaff())).toMatchObject({
            staffDepartmentMappingId: null, staffNationalTypeId: null, staffCareerTrackId: null, staffJobGradeId: null, staffEmploymentStatusId: null,
        });
    });

    it("does not send the removed AMO 145 flag in the list filter", async () => {
        axiosMock.post.mockReset().mockResolvedValueOnce({ data: {} });
        await getQAStaffList({
            name: "", employeeId: "", departmentId: 0, staffstypeId: [], isActive: true, sortBy: "", sortDirection: "",
            page: 1, perPage: 10, staffDepartmentPositionAmo145IdList: [3, 0],
        });
        const body = axiosMock.post.mock.calls[0][1];
        expect(body.staffDepartmentPositionAmo145IdList).toEqual([3]);
        expect(body).not.toHaveProperty("isDepartmentAmo145");
    });

    it("reads AMO 145 from the joined objects", () => {
        expect(isAmo145Staff(null)).toBe(false);
        expect(isAmo145Staff(makeStaff({ staffDepartmentPositionAmo145Obj: null }))).toBe(false);
        expect(isAmo145Staff(makeStaff({ staffDepartmentPositionAmo145Obj: { id: 1 } as never }))).toBe(true);
    });

    describe("resolveStaffAmo145", () => {
        const none = { staffDepartmentPositionAmo145Obj: null, staffDepartmentAmo145Obj: null };
        const mapping = {
            id: 12,
            isAmo145: true,
            staffDepartmentAmo145Obj: { id: 1, code: "MNT", name: "Maintenance" },
            staffDepartmentPositionAmo145Obj: { id: 6, code: "DE", name: "Duty Engineer" },
        } as never;

        it("uses the objects from the staff API when they are there", () => {
            const staff = makeStaff({
                staffDepartmentMappingId: 12,
                staffDepartmentAmo145Obj: { name: "Quality" } as never,
                staffDepartmentPositionAmo145Obj: { name: "Auditor" } as never,
            });
            expect(resolveStaffAmo145(staff, mapping)).toEqual({ isAmo145: true, department: "Quality", position: "Auditor" });
        });

        it("falls back to the mapping when byid sends null", () => {
            const staff = makeStaff({ ...none, staffDepartmentMappingId: 12 });
            expect(resolveStaffAmo145(staff, mapping)).toEqual({ isAmo145: true, department: "Maintenance", position: "Duty Engineer" });
        });

        it("is not known until the right mapping is loaded", () => {
            const staff = makeStaff({ ...none, staffDepartmentMappingId: 12 });
            expect(resolveStaffAmo145(staff).isAmo145).toBeNull();
            expect(resolveStaffAmo145(staff, { id: 13, isAmo145: true } as never).isAmo145).toBeNull();
        });

        it("is No without a mapping, or when the mapping is not AMO 145", () => {
            expect(resolveStaffAmo145(makeStaff({ ...none, staffDepartmentMappingId: null })).isAmo145).toBe(false);
            const staff = makeStaff({ ...none, staffDepartmentMappingId: 12 });
            expect(resolveStaffAmo145(staff, { id: 12, isAmo145: false } as never).isAmo145).toBe(false);
        });
    });
});

// Fields added to the staff API on 2026-12-18 (staging Swagger)
describe("staff API fields added 2026-12-18", () => {
    const license = (over: Record<string, unknown> = {}) => ({
        id: 5, staffId: 163, aircraftEngineId: 42, aircraftEngineObj: null, isdelete: false,
        createddate: "2026-01-01", createdby: "system", updateddate: "2026-01-01", updatedby: "system", ...over,
    });

    it("sends the aircraft licence type back unchanged when the staff record has one", () => {
        const payload = buildStaffUpsertRequest(makeStaff({ staffAircraftLicenseList: [license({ staffAircraftLicensTypeId: 2 })] }));
        expect(payload.staffAircraftLicenseList).toEqual([{ id: 5, aircraftEngineId: 42, staffAircraftLicensTypeId: 2, isDelete: false }]);
    });

    it("leaves the licence type out when the staff record has none", () => {
        const payload = buildStaffUpsertRequest(makeStaff({ staffAircraftLicenseList: [license({ staffAircraftLicensTypeId: null })] }));
        expect(payload.staffAircraftLicenseList[0]).not.toHaveProperty("staffAircraftLicensTypeId");
    });

    it("leaves the organisation ids out of the built request; upsertStaff adds them", () => {
        const payload = buildStaffUpsertRequest(makeStaff({ staffDepartmentMappingId: 12 }));
        expect(payload.staffDepartmentMappingId).toBe(12);
        for (const key of ["underCLevelId", "staffDivisionId", "staffDepartmentId", "staffDepartmentPositionId", "staffDepartmentPositionLevelId"]) {
            expect(payload).not.toHaveProperty(key);
        }
    });

    it("upsertStaff sends the organisation ids of the staff member's mapping", async () => {
        axiosMock.get.mockReset().mockResolvedValueOnce({
            data: { message: "success", error: "", responseData: { id: 12, positionId: "POS-012", isAmo145: false, staffUnitId: 1, staffDivisionId: 3, staffDepartmentId: 4, staffDepartmentPositionId: 5, staffDepartmentPositionLevelId: 6 } },
        });
        axiosMock.post.mockReset().mockResolvedValueOnce({ data: { message: "success" } });
        await upsertStaff(buildStaffUpsertRequest(makeStaff({ staffDepartmentMappingId: 12 })));
        expect(axiosMock.get).toHaveBeenCalledWith("/staffs/department-mappings/byid/12");
        const body = axiosMock.post.mock.calls[0][1];
        expect(body).toMatchObject({ staffDepartmentMappingId: 12, staffDivisionId: 3, staffDepartmentId: 4, staffDepartmentPositionId: 5, staffDepartmentPositionLevelId: 6 });
        expect(body).not.toHaveProperty("underCLevelId");
    });

    it("upsertStaff saves without organisation ids when there is no mapping or it cannot be loaded", async () => {
        axiosMock.get.mockReset().mockRejectedValueOnce(new Error("down"));
        axiosMock.post.mockReset().mockResolvedValue({ data: { message: "success" } });
        vi.spyOn(console, "warn").mockImplementation(() => {});
        await upsertStaff(buildStaffUpsertRequest(makeStaff({ staffDepartmentMappingId: 12 })));
        await upsertStaff(buildStaffUpsertRequest(makeStaff()));
        expect(axiosMock.get).toHaveBeenCalledTimes(1);
        for (const call of axiosMock.post.mock.calls) {
            expect(call[1]).not.toHaveProperty("staffDepartmentId");
        }
    });

    it("sends the Department Mapping list filter only when it is set", async () => {
        const base = { name: "", employeeId: "", departmentId: 0, staffstypeId: [], isActive: true, sortBy: "", sortDirection: "", page: 1, perPage: 10 };
        axiosMock.post.mockReset().mockResolvedValue({ data: {} });
        await getQAStaffList(base);
        await getQAStaffList({ ...base, staffDepartmentMappingId: 12 });
        expect(axiosMock.post.mock.calls[0][1]).not.toHaveProperty("staffDepartmentMappingId");
        expect(axiosMock.post.mock.calls[1][1].staffDepartmentMappingId).toBe(12);
    });
});
