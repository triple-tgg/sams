import { describe, expect, it } from "vitest";
import {
  DEFAULT_AIRLINE_STATUSES,
  type FilterContext,
  activeFilterCount,
  addDays,
  applyFilterPatch,
  clearFilterParams,
  drilldownToHref,
  filterFromParams,
  parseView,
  parseWeekMode,
  weekRange,
} from "./filterQuery";

const ctx: FilterContext = { stationCode: "BKK", today: "2026-12-17", timeBasis: "LT", view: "day" };
const parse = (qs: string, over: Partial<FilterContext> = {}) => filterFromParams(new URLSearchParams(qs), { ...ctx, ...over });

describe("weekRange / addDays", () => {
  it("returns Monday to Sunday", () => {
    expect(weekRange("2026-12-17")).toEqual({ dateFrom: "2026-12-14", dateTo: "2026-12-20" });
    expect(weekRange("2026-12-14")).toEqual({ dateFrom: "2026-12-14", dateTo: "2026-12-20" });
    expect(weekRange("2026-12-20")).toEqual({ dateFrom: "2026-12-14", dateTo: "2026-12-20" });
  });
  it("crosses month and year ends", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
  });
});

describe("filterFromParams", () => {
  it("uses defaults for an empty query", () => {
    const f = parse("");
    expect(f.stationCodes).toEqual(["BKK"]);
    expect(f.dateFrom).toBe("2026-12-17");
    expect(f.dateTo).toBe("2026-12-17");
    expect(f.airlineStatuses).toEqual(DEFAULT_AIRLINE_STATUSES);
    expect(f.serviceStatuses).toHaveLength(4);
    expect(f.shortStaffedOnly).toBe(false);
    expect(f.q).toBe("");
  });
  it("reads every key and drops unknown values", () => {
    const f = parse("date=2026-12-18&airlines=XLA,XMB&types=A320&families=A320_FAMILY&astatus=CURRENT,BOGUS&svc=NOT_SERVICED&work=NIGHTSTOP&short=1&shortRoles=CS&phases=AWAITING_THF&flags=DELAYED,AOG&q=XL101");
    expect(f).toMatchObject({
      dateFrom: "2026-12-18",
      airlineCodes: ["XLA", "XMB"],
      aircraftTypeCodes: ["A320"],
      aircraftFamilyCodes: ["A320_FAMILY"],
      airlineStatuses: ["CURRENT"],
      serviceStatuses: ["NOT_SERVICED"],
      workTypes: ["NIGHTSTOP"],
      shortStaffedOnly: true,
      shortRoles: ["CS"],
      phases: ["AWAITING_THF"],
      flags: ["DELAYED", "AOG"],
      q: "XL101",
    });
  });
  it("gives the week range in the week view and every station for ALL", () => {
    const f = parse("date=2026-12-17", { view: "week", stationCode: "ALL" });
    expect([f.dateFrom, f.dateTo]).toEqual(["2026-12-14", "2026-12-20"]);
    expect(f.stationCodes).toEqual([]);
  });
  it("ignores a bad date", () => {
    expect(parse("date=2026-13-45").dateFrom).toBe("2026-12-17");
    expect(parse("date=yesterday").dateFrom).toBe("2026-12-17");
  });
  it("keeps 'none' as an empty status list", () => {
    expect(parse("astatus=none").airlineStatuses).toEqual([]);
  });
});

describe("applyFilterPatch", () => {
  it("round-trips a filter through the URL", () => {
    const patch = {
      dateFrom: "2026-12-19",
      airlineCodes: ["XLA"],
      airlineStatuses: ["CURRENT" as const],
      workTypes: ["TOWING" as const],
      shortStaffedOnly: true,
      flags: ["AOG" as const],
      q: " XL1 ",
    };
    const qs = applyFilterPatch("view=week&station=HKT", patch);
    expect(qs.get("view")).toBe("week");
    expect(qs.get("station")).toBe("HKT");
    const f = parse(qs.toString());
    expect(f).toMatchObject({ ...patch, q: "XL1" });
  });
  it("removes keys that go back to the default", () => {
    const qs = applyFilterPatch("airlines=XLA&short=1&q=abc&astatus=CURRENT", {
      airlineCodes: [],
      shortStaffedOnly: false,
      q: "",
      airlineStatuses: [...DEFAULT_AIRLINE_STATUSES].reverse(),
    });
    expect(qs.toString()).toBe("");
  });
  it("writes an emptied status list as 'none'", () => {
    expect(applyFilterPatch("", { serviceStatuses: [] }).get("svc")).toBe("none");
  });
  it("only touches keys in the patch", () => {
    const qs = applyFilterPatch("airlines=XLA&flight=123", { q: "x" });
    expect(qs.get("airlines")).toBe("XLA");
    expect(qs.get("flight")).toBe("123");
  });
});

describe("clearFilterParams / activeFilterCount", () => {
  it("keeps view, station, date and the open flight", () => {
    const qs = clearFilterParams("view=table&station=BKK&date=2026-12-18&flight=9&airlines=XLA&short=1&q=a&phases=ON_GROUND");
    expect(qs.toString()).toBe("view=table&station=BKK&date=2026-12-18&flight=9");
  });
  it("counts non-default filters", () => {
    expect(activeFilterCount(parse(""))).toBe(0);
    expect(activeFilterCount(parse("airlines=XLA&short=1&q=x&astatus=CURRENT"))).toBe(4);
  });
});

describe("parseView / parseWeekMode", () => {
  it("falls back to day and heatmap", () => {
    expect(parseView(new URLSearchParams("view=nope"))).toBe("day");
    expect(parseView(new URLSearchParams("view=confirm"))).toBe("confirm");
    expect(parseWeekMode(new URLSearchParams("mode=timeline"))).toBe("timeline");
    expect(parseWeekMode(new URLSearchParams(""))).toBe("heatmap");
  });
});

describe("drilldownToHref", () => {
  it("builds a filtered table link", () => {
    expect(drilldownToHref({ view: "TABLE", filter: { phases: ["AWAITING_THF"] } }, { stationCode: "BKK" })).toBe(
      "/roster/flights?view=table&station=BKK&phases=AWAITING_THF",
    );
  });
  it("keeps the date and shortStaffedOnly", () => {
    expect(drilldownToHref({ view: "DAY", filter: { shortStaffedOnly: true } }, { stationCode: "HKT", date: "2026-12-18" })).toBe(
      "/roster/flights?view=day&station=HKT&date=2026-12-18&short=1",
    );
  });
  it("links other modules", () => {
    expect(drilldownToHref({ view: "TODAY", params: { stationCode: "BKK", panel: "acknowledgements" } })).toBe(
      "/roster/today?station=BKK&panel=acknowledgements",
    );
    expect(drilldownToHref({ view: "REQUESTS", params: { type: "CALLOUT" } }, { stationCode: "BKK" })).toBe("/roster/requests?station=BKK&type=CALLOUT");
    expect(drilldownToHref({ view: "STATIONS" })).toBe("/roster/flights?view=table&station=ALL");
    expect(drilldownToHref({ view: "DATA_ISSUES", params: { stationCode: "CNX" } })).toBe("/roster/settings/data-sync?station=CNX");
  });
});
