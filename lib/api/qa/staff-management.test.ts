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
    splitEmploymentStatusIds,
    resolveStaffAmo145,
    staffPositionName,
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

describe("passport and English address fields", () => {
    it("keeps them when another section is saved", () => {
        const payload = buildStaffUpsertRequest(
            makeStaff({ passportNumber: "AA1234567", passportExpirationDate: "2030-05-01T00:00:00", addressEn: "1 Sukhumvit Rd, Bangkok" }),
            { phone: "02" },
        );
        expect(payload).toMatchObject({
            phone: "02",
            passportNumber: "AA1234567",
            passportExpirationDate: "2030-05-01",
            addressEn: "1 Sukhumvit Rd, Bangkok",
        });
    });

    it("sends blanks (null expiry) when they are not set", () => {
        const payload = buildStaffUpsertRequest(makeStaff({ passportNumber: null, passportExpirationDate: null, addressEn: null }));
        expect(payload).toMatchObject({ passportNumber: "", passportExpirationDate: null, addressEn: "" });
    });
});

describe("staff department mapping fields", () => {
    it("keeps the mapping and HR master ids when another field is edited", () => {
        const payload = buildStaffUpsertRequest(
            makeStaff({
                staffDepartmentMappingId: 12, staffNationalTypeId: 1, staffCareerTrackId: 2, staffJobGradeId: 3, staffEmploymentStatusId: 4,
                underCLevelId: 7, staffDivisionId: 8, staffDepartmentId: 9, staffDepartmentPositionId: 10, staffDepartmentPositionLevelId: 11, staffJobTitleId: 13,
            }),
            { phone: "02" },
        );
        expect(payload).toMatchObject({
            phone: "02", staffDepartmentMappingId: 12, staffNationalTypeId: 1, staffCareerTrackId: 2, staffJobGradeId: 3, staffEmploymentStatusId: 4,
            underCLevelId: 7, staffDivisionId: 8, staffDepartmentId: 9, staffDepartmentPositionId: 10, staffDepartmentPositionLevelId: 11, staffJobTitleId: 13,
        });
        for (const removed of ["isDepartmentAmo145", "staffDepartmentPositionAmo145Id"]) {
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
            name: "", employeeId: "", departmentId: 0, staffstypeId: [], sortBy: "", sortDirection: "",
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
describe("staff API fields (2026-12-18 / 2026-12-19)", () => {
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

    // Back in ReqStaffUpsert since 2026-12-22, stored apart from the mapping
    it("upsertStaff sends the staff's own organisation ids back unchanged, without a mapping lookup", async () => {
        axiosMock.get.mockReset();
        axiosMock.post.mockReset().mockResolvedValueOnce({ data: { message: "success" } });
        await upsertStaff(
            buildStaffUpsertRequest(
                makeStaff({ staffDepartmentMappingId: 12, underCLevelId: 3, staffDivisionId: 4, staffDepartmentId: 5 })
            )
        );
        expect(axiosMock.get).not.toHaveBeenCalled();
        expect(axiosMock.post.mock.calls[0][1]).toMatchObject({
            staffDepartmentMappingId: 12,
            underCLevelId: 3,
            staffDivisionId: 4,
            staffDepartmentId: 5,
            staffDepartmentPositionId: null,
            staffDepartmentPositionLevelId: null,
        });
    });

    it("sends the Department Mapping list filter only when it is set", async () => {
        const base = { name: "", employeeId: "", departmentId: 0, staffstypeId: [], sortBy: "", sortDirection: "", page: 1, perPage: 10 };
        axiosMock.post.mockReset().mockResolvedValue({ data: {} });
        await getQAStaffList(base);
        await getQAStaffList({ ...base, staffDepartmentMappingId: 12 });
        expect(axiosMock.post.mock.calls[0][1]).not.toHaveProperty("staffDepartmentMappingId");
        expect(axiosMock.post.mock.calls[1][1].staffDepartmentMappingId).toBe(12);
    });
});

describe("staffPositionName", () => {
    const staff = (over: Partial<StaffByIdData> = {}) =>
        makeStaff({ staffDepartmentMappingId: 82, positionObj: null, jobTitle: null, ...over });

    it("prefers the mapping's Position Display", () => {
        expect(
            staffPositionName(staff({ positionObj: { id: 1, name: "Mechanic" } as StaffByIdData["positionObj"] }), {
                id: 82,
                displayPosition: "  B1 Engineer Senior  ",
            })
        ).toBe("B1 Engineer Senior");
    });

    it("ignores a mapping that is not the staff member's own", () => {
        expect(staffPositionName(staff({ jobTitle: "Planner" }), { id: 99, displayPosition: "Other" })).toBe("Planner");
    });

    it("falls back to positionObj, then the job title, then empty", () => {
        expect(
            staffPositionName(staff({ positionObj: { id: 1, name: "Mechanic" } as StaffByIdData["positionObj"] }), {
                id: 82,
                displayPosition: " ",
            })
        ).toBe("Mechanic");
        expect(staffPositionName(staff({ jobTitle: "Planner" }))).toBe("Planner");
        expect(staffPositionName(staff())).toBe("");
    });
});

describe("splitEmploymentStatusIds", () => {
    it("uses the master's isActive flag when it is sent", () => {
        expect(
            splitEmploymentStatusIds([
                { id: 1, code: "Active", isActive: true },
                { id: 6, code: "Resign", isActive: true },
                { id: 8, code: "Terminated", isActive: false },
                { id: 9, code: "Old", isActive: false, isdelete: true },
            ])
        ).toEqual({ active: [1, 6], inactive: [8] });
    });

    it("treats Resign and Blacklist as inactive while the master has no flag", () => {
        expect(
            splitEmploymentStatusIds([
                { id: 1, code: "Active", name: "Active" },
                { id: 7, code: "Blacklist", name: "Blacklist" },
                { id: 6, code: "Resign", name: "Resign" },
                { id: 20, code: "BLACKLIST", name: "Black list (new id)" },
            ])
        ).toEqual({ active: [1], inactive: [7, 6, 20] });
    });

    it("returns empty lists for an empty master", () => {
        expect(splitEmploymentStatusIds([])).toEqual({ active: [], inactive: [] });
    });
});

describe("getQAStaffList employment status filter", () => {
    const base = { name: "", employeeId: "", departmentId: 0, staffstypeId: [], sortBy: "", sortDirection: "", page: 1, perPage: 10 };
    const statuses = {
        data: {
            responseData: [
                { id: 1, code: "Active", name: "Active", isdelete: false },
                { id: 2, code: "Active Quota", name: "Active Quota", isdelete: false },
                { id: 6, code: "Resign", name: "Resign", isdelete: false },
            ],
        },
    };

    beforeEach(() => {
        axiosMock.post.mockReset().mockResolvedValue({ data: {} });
        axiosMock.get.mockReset().mockResolvedValue(statuses);
    });

    it("sends every status when no filter is given and never sends isActive", async () => {
        await getQAStaffList(base);
        const body = axiosMock.post.mock.calls[0][1];
        expect(body.lsEmploymentStatusId).toEqual([]);
        expect(body).not.toHaveProperty("isActive");
    });

    it("sends the explicit list, dropping empty ids", async () => {
        await getQAStaffList({ ...base, lsEmploymentStatusId: [2, 0], isActive: false });
        expect(axiosMock.post.mock.calls[0][1].lsEmploymentStatusId).toEqual([2]);
    });

    it("turns isActive into the matching statuses from the master", async () => {
        await getQAStaffList({ ...base, isActive: true });
        await getQAStaffList({ ...base, isActive: false });
        expect(axiosMock.post.mock.calls[0][1].lsEmploymentStatusId).toEqual([1, 2]);
        expect(axiosMock.post.mock.calls[1][1].lsEmploymentStatusId).toEqual([6]);
    });
});
