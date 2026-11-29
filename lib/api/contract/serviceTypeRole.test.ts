import { beforeEach, describe, expect, it, vi } from "vitest";

const axiosMock = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn() }));
vi.mock("@/lib/axios.config", () => ({ default: axiosMock }));

import {
    describeAutoSelections,
    findThfsNeedingServices,
    getRoleChanges,
    getServiceTypeRoles,
    planRoleSelection,
    preCheckMappingContracts,
    saveRoleChanges,
    saveSelectedRoles,
    updateServiceTypeRole,
    withoutSkipped,
    type PreCheckItem,
    type RoleSelectionTarget,
} from "./serviceTypeRole";

const engineer = { id: 1, code: "ENGINEER", name: "Engineer", sortOrder: 1, isdelete: false };
const mechanic = { id: 2, code: "MECHANIC", name: "Mechanic", sortOrder: 2, isdelete: false };

const target = (id: number, extra: Partial<RoleSelectionTarget> = {}): RoleSelectionTarget => ({
    lineMaintenanceId: id,
    thfNumber: `THF-${id}`,
    isRemap: false,
    ...extra,
});

const roles = [engineer, mechanic];

/** A THF with Standby / On-Call whose contract has both rates, unless `extra` says otherwise. */
const checked = (id: number, roleId: number | null, extra: Partial<PreCheckItem> = {}): PreCheckItem => ({
    lineMaintenanceId: id,
    thfNumber: `THF-${id}`,
    serviceTypeRoleId: roleId,
    serviceTypeRoleObj: roleId === 1 ? engineer : roleId === 2 ? mechanic : null,
    requiresRoleSelection: true,
    effectiveServiceTypeRoleId: roleId,
    contractId: 20,
    contractPricingId: 29,
    standbyEngineerRate: 113,
    standbyMechanicRate: 90,
    onCallEngineerRate: 195,
    onCallMechanicRate: 150,
    ...extra,
});

const noMechanicRate = { standbyMechanicRate: 0, onCallMechanicRate: null };
const noRates = { standbyEngineerRate: 0, onCallEngineerRate: 0, standbyMechanicRate: null, onCallMechanicRate: null };

const allServices = { standby: true, onCall: true };
const standbyOnly = { standby: true, onCall: false };
/** Every THF has both services unless a test says otherwise. */
const servicesFor = (targets: RoleSelectionTarget[], services = allServices) =>
    new Map(targets.map((t) => [t.lineMaintenanceId, services] as const));

const planFor = (targets: RoleSelectionTarget[], items: PreCheckItem[], services = allServices) =>
    planRoleSelection(targets, items, roles, servicesFor(targets, services));

beforeEach(() => {
    vi.clearAllMocks();
});

describe("preCheckMappingContracts", () => {
    it("posts the ids with the field name the API expects", async () => {
        axiosMock.post.mockResolvedValue({ data: { message: "success", responseData: [checked(7, 1)] } });

        await expect(preCheckMappingContracts([7])).resolves.toEqual([checked(7, 1)]);
        expect(axiosMock.post).toHaveBeenCalledWith("/lineMaintenances/mapping-contracts-v2/pre-check", {
            lineMaintenanceIdLiist: [7],
        });
    });

    it("throws the API error", async () => {
        axiosMock.post.mockResolvedValue({ data: { message: "error", error: "THF not found" } });

        await expect(preCheckMappingContracts([7])).rejects.toThrow("THF not found");
    });

    it("throws when the response has no list", async () => {
        axiosMock.post.mockResolvedValue({ data: { message: "success", responseData: null } });

        await expect(preCheckMappingContracts([7])).rejects.toThrow("Failed to check THF");
    });
});

describe("getServiceTypeRoles", () => {
    it("leaves out deleted roles and follows sortOrder", async () => {
        axiosMock.get.mockResolvedValue({
            data: { message: "success", responseData: [mechanic, { ...engineer, id: 3, isdelete: true }, engineer] },
        });

        await expect(getServiceTypeRoles()).resolves.toEqual([engineer, mechanic]);
        expect(axiosMock.get).toHaveBeenCalledWith("/master/serviceTypeRoles/listdata");
    });

    it("throws the API error", async () => {
        axiosMock.get.mockResolvedValue({ data: { message: "error", error: "No permission" } });

        await expect(getServiceTypeRoles()).rejects.toThrow("No permission");
    });
});

describe("updateServiceTypeRole", () => {
    it("posts the role of one THF", async () => {
        axiosMock.post.mockResolvedValue({ data: { message: "success" } });

        await updateServiceTypeRole(7, 2);

        expect(axiosMock.post).toHaveBeenCalledWith("/lineMaintenances/7/update-serviceTypeRole", {
            serviceTypeRoleId: 2,
        });
    });

    it("throws the API error", async () => {
        axiosMock.post.mockResolvedValue({ data: { message: "error", error: "Role not found" } });

        await expect(updateServiceTypeRole(7, 9)).rejects.toThrow("Role not found");
    });
});

describe("planRoleSelection", () => {
    const asked = (plan: ReturnType<typeof planFor>) => plan.rows.map((row) => row.lineMaintenanceId);

    it("never asks about a THF without Standby / On-Call, with or without a saved role", () => {
        const notRequired = { requiresRoleSelection: false, ...noRates };
        const plan = planFor(
            [target(1), target(2, { isRemap: true })],
            [checked(1, null, notRequired), checked(2, 1, notRequired)],
        );

        expect(asked(plan)).toEqual([]);
        expect(plan.targets.map((t) => t.lineMaintenanceId)).toEqual([1, 2]);
        expect(plan.ready).toEqual([
            { lineMaintenanceId: 1, thfNumber: "THF-1", reason: "notRequired", roleName: null },
            { lineMaintenanceId: 2, thfNumber: "THF-2", reason: "notRequired", roleName: null },
        ]);
    });

    it("asks only about the THFs that have no role yet, and keeps every THF in the request", () => {
        const plan = planFor([target(1), target(2), target(3)], [checked(1, 1), checked(2, null), checked(3, 2)]);

        expect(asked(plan)).toEqual([2]);
        expect(plan.rows[0]).toMatchObject({ savedRoleId: null, defaultRoleId: null });
        expect(plan.targets).toHaveLength(3);
        expect(plan.ready.map((r) => [r.lineMaintenanceId, r.reason, r.roleName])).toEqual([
            [1, "saved", "Engineer"],
            [3, "saved", "Mechanic"],
        ]);
    });

    it.each([
        ["the API names none", null],
        ["the API names it", 1],
    ])("selects the only role with a rate by itself when %s", (_case, effective) => {
        const plan = planFor([target(1)], [checked(1, null, { ...noMechanicRate, effectiveServiceTypeRoleId: effective })]);

        expect(asked(plan)).toEqual([]);
        expect(plan.autoSelections).toEqual([
            { lineMaintenanceId: 1, thfNumber: "THF-1", serviceTypeRoleId: 1, roleName: "Engineer" },
        ]);
        expect(plan.ready).toEqual([{ lineMaintenanceId: 1, thfNumber: "THF-1", reason: "auto", roleName: "Engineer" }]);
    });

    it("selects it before a re-map too", () => {
        const plan = planFor([target(1, { isRemap: true })], [checked(1, null, noMechanicRate)]);

        expect(plan.autoSelections).toHaveLength(1);
        expect(asked(plan)).toEqual([]);
    });

    it.each([
        ["Standby", { onCallEngineerRate: 0 }],
        ["On-Call", { standbyEngineerRate: null }],
    ])("asks, with it preselected, when the only role has just the %s rate", (_case, missing) => {
        const plan = planFor([target(1)], [checked(1, null, { ...noMechanicRate, ...missing })]);

        expect(plan.autoSelections).toEqual([]);
        expect(plan.rows[0].defaultRoleId).toBe(1);
    });

    it("ignores a role whose only rate is for a service the THF doesn't have", () => {
        const onCallOnly = { standby: false, onCall: true };
        const split = { standbyEngineerRate: 234, onCallEngineerRate: 0, standbyMechanicRate: 0, onCallMechanicRate: 100 };
        const plan = planFor([target(1)], [checked(1, null, split)], onCallOnly);

        expect(asked(plan)).toEqual([]);
        expect(plan.autoSelections.map((s) => s.roleName)).toEqual(["Mechanic"]);
    });

    it("selects the only role by itself when it has a rate for every service the THF has", () => {
        const plan = planFor([target(1)], [checked(1, null, { ...noMechanicRate, onCallEngineerRate: 0 })], standbyOnly);

        expect(asked(plan)).toEqual([]);
        expect(plan.autoSelections.map((s) => s.serviceTypeRoleId)).toEqual([1]);
    });

    const engineerStandbyOnly = { ...noMechanicRate, onCallEngineerRate: 0 };

    it("leaves a saved role alone when it has a rate for every service of the THF", () => {
        const plan = planFor([target(1)], [checked(1, 1, engineerStandbyOnly)], standbyOnly);

        expect(plan.autoSelections).toEqual([]);
        expect(asked(plan)).toEqual([]);
    });

    it.each([false, true])("asks when the saved role lacks a rate for a service (re-map: %s)", (isRemap) => {
        const plan = planFor([target(1, { isRemap })], [checked(1, 1, engineerStandbyOnly)]);

        expect(asked(plan)).toEqual([1]);
        expect(plan.rows[0]).toMatchObject({ defaultRoleId: 1, services: allServices });
    });

    it("stops when it needs the services of a THF and doesn't have them", () => {
        expect(() => planRoleSelection([target(1)], [checked(1, null, engineerStandbyOnly)], roles, new Map())).toThrow(
            "Could not read the services of THF-1",
        );
    });

    it("offers each role with its rates and closes the one without any", () => {
        const plan = planFor([target(1)], [checked(1, 2, noMechanicRate)]);

        expect(plan.rows[0].options).toEqual([
            { id: 1, name: "Engineer", standbyRate: 113, onCallRate: 195, isAvailable: true },
            { id: 2, name: "Mechanic", standbyRate: 0, onCallRate: null, isAvailable: false },
        ]);
    });

    it("keeps a role open when it has only one of the two rates", () => {
        const plan = planFor([target(1)], [checked(1, null, { standbyMechanicRate: 0 })]);

        expect(plan.rows[0].options[1].isAvailable).toBe(true);
    });

    it.each([
        ["the API still names it", 2],
        ["the API picked the other one", 1],
    ])("asks instead of replacing a saved role that has no rate, when %s", (_case, effective) => {
        const plan = planFor([target(1)], [checked(1, 2, { ...noMechanicRate, effectiveServiceTypeRoleId: effective })]);

        expect(asked(plan)).toEqual([1]);
        expect(plan.rows[0].savedRoleId).toBe(2);
        expect(plan.rows[0].defaultRoleId).toBe(1);
        expect(plan.autoSelections).toEqual([]);
    });

    it("asks before a re-map when there is another role to change to", () => {
        const plan = planFor([target(1, { isRemap: true })], [checked(1, 2)]);

        expect(asked(plan)).toEqual([1]);
        expect(plan.rows[0]).toMatchObject({ savedRoleId: 2, defaultRoleId: 2 });
    });

    it("does not ask or save before a re-map when only the saved role has a rate", () => {
        const plan = planFor([target(1, { isRemap: true })], [checked(1, 1, noMechanicRate)]);

        expect(asked(plan)).toEqual([]);
        expect(plan.autoSelections).toEqual([]);
    });

    it("shows a THF with no rate at all, with nothing to choose", () => {
        const plan = planFor([target(1)], [checked(1, null, { ...noRates, contractId: null })]);

        expect(plan.rows[0].contractId).toBeNull();
        expect(plan.rows[0].options.every((option) => !option.isAvailable)).toBe(true);
    });

    it.each([true, false])("sets aside a THF without a contract (needs a role: %s)", (requiresRoleSelection) => {
        const plan = planFor([target(1), target(2)], [
            checked(1, null, { ...noRates, requiresRoleSelection, contractId: null, contractPricingId: null }),
            checked(2, 1),
        ]);

        expect(asked(plan)).toEqual([1]);
        expect(plan.rows[0]).toMatchObject({ contractId: null, options: [] });
        expect(plan.ready.map((r) => r.lineMaintenanceId)).toEqual([2]);
    });

    it("treats a deleted role as not selected", () => {
        const plan = planFor([target(1)], [checked(1, 3)]);

        expect(plan.rows[0].defaultRoleId).toBeNull();
    });

    it("stops when a role is needed but the master has none", () => {
        expect(() => planRoleSelection([target(1)], [checked(1, null)], [], new Map())).toThrow(
            "No Engineer / Mechanic roles",
        );
    });

    it("takes the THF number from the API when the row has none", () => {
        const plan = planFor([target(1, { thfNumber: null })], [checked(1, null)]);

        expect(plan.rows[0].thfNumber).toBe("THF-1");
        expect(plan.targets[0].thfNumber).toBe("THF-1");
    });

    it("stops when the API did not check every THF", () => {
        expect(() => planFor([target(1), target(2)], [checked(1, 1)])).toThrow("THF-2");
    });
});

describe("withoutSkipped", () => {
    it("drops the skipped THFs from every part of the plan", () => {
        const plan = planFor(
            [target(1), target(2), target(3)],
            [checked(1, null), checked(2, null, noMechanicRate), checked(3, null, { ...noRates, contractId: null })],
        );

        const kept = withoutSkipped(plan, [2, 3]);

        expect(kept.targets.map((t) => t.lineMaintenanceId)).toEqual([1]);
        expect(kept.rows.map((r) => r.lineMaintenanceId)).toEqual([1]);
        expect(kept.autoSelections).toEqual([]);
        expect(kept.ready).toEqual([]);
    });
});

describe("findThfsNeedingServices", () => {
    it("picks the THFs where some offered role lacks a rate", () => {
        const targets = [target(1), target(2), target(3), target(4)];
        const items = [
            checked(1, null),
            checked(2, null, { onCallMechanicRate: 0 }),
            checked(3, null, noMechanicRate),
            checked(4, null, { requiresRoleSelection: false, ...noRates }),
        ];

        expect(findThfsNeedingServices(targets, items, roles).map((t) => t.lineMaintenanceId)).toEqual([2]);
    });

    it("includes a sole role that has just one rate", () => {
        const items = [checked(1, 1, { ...noMechanicRate, onCallEngineerRate: 0 })];

        expect(findThfsNeedingServices([target(1)], items, roles)).toHaveLength(1);
    });
});

describe("getRoleChanges", () => {
    const { rows } = planFor(
        [target(1, { isRemap: true }), target(2), target(3, { isRemap: true }), target(4)],
        [checked(1, 1), checked(2, null), checked(3, 2), checked(4, null, { ...noMechanicRate, onCallEngineerRate: 0 })],
    );

    it("returns only new or different roles", () => {
        expect(getRoleChanges(rows, { 1: 1, 2: 2, 3: 1, 4: 1 })).toEqual([
            { lineMaintenanceId: 2, thfNumber: "THF-2", serviceTypeRoleId: 2 },
            { lineMaintenanceId: 3, thfNumber: "THF-3", serviceTypeRoleId: 1 },
            { lineMaintenanceId: 4, thfNumber: "THF-4", serviceTypeRoleId: 1 },
        ]);
    });

    it("refuses a THF without a role", () => {
        expect(() => getRoleChanges(rows, { 1: 1, 3: 2, 4: 1 })).toThrow("THF-2");
    });

    it("refuses a role that has no rate", () => {
        expect(() => getRoleChanges(rows, { 1: 1, 2: 2, 3: 1, 4: 2 })).toThrow("THF-4");
    });
});

describe("saveRoleChanges", () => {
    const changes = [
        { lineMaintenanceId: 1, thfNumber: "THF-1", serviceTypeRoleId: 1 },
        { lineMaintenanceId: 2, thfNumber: "THF-2", serviceTypeRoleId: 2 },
        { lineMaintenanceId: 3, thfNumber: "THF-3", serviceTypeRoleId: 1 },
    ];

    it("saves every change", async () => {
        axiosMock.post.mockResolvedValue({ data: { message: "success" } });

        await saveRoleChanges(changes);

        expect(axiosMock.post.mock.calls.map(([url]) => url)).toEqual([
            "/lineMaintenances/1/update-serviceTypeRole",
            "/lineMaintenances/2/update-serviceTypeRole",
            "/lineMaintenances/3/update-serviceTypeRole",
        ]);
    });

    it("stops at the first failure and names the THF", async () => {
        axiosMock.post
            .mockResolvedValueOnce({ data: { message: "success" } })
            .mockRejectedValueOnce({ response: { data: { message: "error", error: "THF is locked" } } });

        await expect(saveRoleChanges(changes)).rejects.toThrow("THF-2: THF is locked");
        expect(axiosMock.post).toHaveBeenCalledTimes(2);
    });
});

describe("saveSelectedRoles", () => {
    // ids as on staging /master/ThfStates
    const states = [
        { id: 3, code: "submitted" },
        { id: 4, code: "revision_required" },
        { id: 5, code: "pending_unlock" },
        { id: 6, code: "locked" },
    ];
    const serverRow = (id: number, mappingStatus = "NONE", thfStateId = 3) => ({
        flightsObj: null,
        lineMaintenancesObj: { id, thfNumber: `THF-${id}`, thfStateId },
        contractsObj: null,
        isMapping: mappingStatus !== "NONE",
        mappingStatus,
    });

    const serverHas = (...rows: ReturnType<typeof serverRow>[]) => {
        axiosMock.get.mockResolvedValue({ data: { message: "success", responseData: states } });
        axiosMock.post.mockImplementation(async (url: string, body: { thfNumber?: string }) =>
            url.endsWith("list-done-or-mapped")
                ? {
                      data: {
                          message: "success",
                          responseData: rows.filter((r) => r.lineMaintenancesObj.thfNumber === body.thfNumber),
                      },
                  }
                : { data: { message: "success" } },
        );
    };
    const saved = () =>
        axiosMock.post.mock.calls.map(([url]) => String(url)).filter((url) => url.endsWith("update-serviceTypeRole"));

    const rows = (count: number) => {
        const ids = Array.from({ length: count }, (_, i) => i + 1);
        return planFor(ids.map((id) => target(id)), ids.map((id) => checked(id, null)));
    };
    const allEngineer = (count: number) => Object.fromEntries(Array.from({ length: count }, (_, i) => [i + 1, 1]));

    it("saves when every THF can still be invoiced", async () => {
        serverHas(serverRow(1), serverRow(2, "MAPPED"), serverRow(3, "REVISED"));

        await saveSelectedRoles(rows(3), allEngineer(3));

        expect(saved()).toHaveLength(3);
    });

    it.each([
        ["locked", serverRow(2, "LOCKED", 6), "THF-2 is already locked."],
        ["locked by state only", serverRow(2, "MAPPED", 6), "THF-2 is already locked."],
        ["waiting for an unlock review", serverRow(2, "MAPPED", 5), "THF-2 has an unlock request waiting for review."],
        ["sent back for revision", serverRow(2, "REVISION_REQUESTED", 4), "A revision was requested for THF-2."],
    ])("saves nothing when a THF is %s", async (_case, blocked, message) => {
        serverHas(serverRow(1), blocked);

        await expect(saveSelectedRoles(rows(2), allEngineer(2))).rejects.toThrow(message);
        expect(saved()).toHaveLength(0);
    });

    it("checks a THF even when its role does not change", async () => {
        serverHas(serverRow(1, "LOCKED", 6));
        const remap = planFor([target(1, { isRemap: true })], [checked(1, 1)]);

        await expect(saveSelectedRoles(remap, { 1: 1 })).rejects.toThrow("THF-1 is already locked.");
    });

    it("names every THF that blocks the save", async () => {
        serverHas(serverRow(1, "LOCKED", 6), serverRow(2, "LOCKED", 6));

        await expect(saveSelectedRoles(rows(2), allEngineer(2))).rejects.toThrow(
            "THF-1 is already locked. THF-2 is already locked. No role was saved.",
        );
    });

    it("also checks the THFs that were not shown in the dialog", async () => {
        serverHas(serverRow(1), serverRow(2, "LOCKED", 6));
        const plan = planFor([target(1), target(2)], [checked(1, null), checked(2, 1)]);

        await expect(saveSelectedRoles(plan, { 1: 1 })).rejects.toThrow("THF-2 is already locked.");
        expect(saved()).toHaveLength(0);
    });

    it("saves the automatic selections together with the chosen ones", async () => {
        serverHas(serverRow(1), serverRow(2));
        const plan = planFor([target(1), target(2)], [checked(1, null), checked(2, null, noMechanicRate)]);

        await saveSelectedRoles(plan, { 1: 2 });

        expect(saved()).toEqual([
            "/lineMaintenances/2/update-serviceTypeRole",
            "/lineMaintenances/1/update-serviceTypeRole",
        ]);
    });

    it("re-checks the status before an automatic selection", async () => {
        serverHas(serverRow(1, "LOCKED", 6));
        const plan = planFor([target(1)], [checked(1, null, noMechanicRate)]);

        await expect(saveSelectedRoles(plan, {})).rejects.toThrow("THF-1 is already locked.");
        expect(saved()).toHaveLength(0);
    });

    it("saves nothing when a THF is no longer in the list", async () => {
        serverHas(serverRow(1));

        await expect(saveSelectedRoles(rows(2), allEngineer(2))).rejects.toThrow(
            "Could not confirm the latest status of THF-2.",
        );
        expect(saved()).toHaveLength(0);
    });

    it("saves nothing when the status cannot be read", async () => {
        serverHas(serverRow(1));
        axiosMock.get.mockRejectedValue(new Error("Network Error"));

        await expect(saveSelectedRoles(rows(1), allEngineer(1))).rejects.toThrow("Network Error");
        expect(saved()).toHaveLength(0);
    });

    it("asks for a missing role before reading anything", async () => {
        serverHas(serverRow(1));

        await expect(saveSelectedRoles(rows(1), {})).rejects.toThrow("Select Engineer or Mechanic for THF-1.");
        expect(axiosMock.post).not.toHaveBeenCalled();
        expect(axiosMock.get).not.toHaveBeenCalled();
    });

    it("checks many THFs a few at a time, reading the state master once", async () => {
        const many = Array.from({ length: 12 }, (_, i) => serverRow(i + 1));
        serverHas(...many);
        const respond = axiosMock.post.getMockImplementation()!;
        let running = 0;
        let most = 0;
        axiosMock.post.mockImplementation(async (url: string, body: { thfNumber?: string }) => {
            most = Math.max(most, ++running);
            await new Promise((resolve) => setTimeout(resolve, 1));
            running--;
            return respond(url, body);
        });

        await saveSelectedRoles(rows(12), allEngineer(12));

        expect(most).toBe(5);
        expect(axiosMock.get).toHaveBeenCalledTimes(1);
        expect(saved()).toHaveLength(12);
    });
});

describe("describeAutoSelections", () => {
    const auto = (id: number, roleName: string) => ({
        lineMaintenanceId: id,
        thfNumber: `THF-${id}`,
        serviceTypeRoleId: 1,
        roleName,
    });

    it("groups the THFs by role", () => {
        expect(describeAutoSelections([auto(1, "Engineer"), auto(2, "Mechanic"), auto(3, "Engineer")])).toBe(
            "Engineer for THF-1, THF-3. Mechanic for THF-2.",
        );
    });

    it("shortens a long list", () => {
        const many = Array.from({ length: 8 }, (_, i) => auto(i + 1, "Engineer"));

        expect(describeAutoSelections(many)).toBe("Engineer for THF-1, THF-2, THF-3, THF-4, THF-5 and 3 more.");
    });
});
