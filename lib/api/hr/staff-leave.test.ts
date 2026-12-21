import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/axios.config", () => ({ default: {} }));

import { LEAVE_STATUS, countLeaveDays, toLeaveReviewRequest, toLeaveUpsertRequest, type StaffLeave } from "./staff-leave";

const leave: StaffLeave = {
  id: 7,
  staffId: 3,
  staffLeaveTypeId: 1,
  staffLeaveStatusId: LEAVE_STATUS.PENDING,
  reason: "Trip",
  startDate: "2026-12-24T00:00:00",
  endDate: "2026-12-26T00:00:00",
  amountDay: 3,
  approverNote: null,
  reviewedBy: null,
  reviewedDate: null,
};

describe("countLeaveDays", () => {
  it("counts both ends", () => {
    expect(countLeaveDays("2026-12-24", "2026-12-26")).toBe(3);
    expect(countLeaveDays("2026-12-24", "2026-12-24")).toBe(1);
    expect(countLeaveDays("2026-12-31", "2027-01-02")).toBe(3);
    expect(countLeaveDays("2026-12-26", "2026-12-24")).toBe(0);
    expect(countLeaveDays("", "2026-12-24")).toBe(0);
  });
});

describe("toLeaveUpsertRequest", () => {
  const values = { staffId: 3, staffLeaveTypeId: 2, startDate: "2026-12-24", endDate: "2026-12-24", amountDay: 0.5, reason: "  " };

  it("starts a new leave as Pending with dates at midnight", () => {
    expect(toLeaveUpsertRequest(values)).toEqual({
      id: 0,
      staffId: 3,
      staffLeaveTypeId: 2,
      staffLeaveStatusId: LEAVE_STATUS.PENDING,
      reason: null,
      startDate: "2026-12-24T00:00:00",
      endDate: "2026-12-24T00:00:00",
      amountDay: 0.5,
      approverNote: null,
      reviewedBy: null,
      reviewedDate: null,
    });
  });

  it("keeps the status and review of an existing leave", () => {
    const reviewed = { ...leave, staffLeaveStatusId: LEAVE_STATUS.APPROVED, reviewedBy: "navee", approverNote: "ok", reviewedDate: "2026-12-20T09:00:00" };
    expect(toLeaveUpsertRequest(values, reviewed)).toMatchObject({
      id: 7,
      staffLeaveStatusId: LEAVE_STATUS.APPROVED,
      reviewedBy: "navee",
      approverNote: "ok",
      reviewedDate: "2026-12-20T09:00:00",
    });
  });
});

describe("toLeaveReviewRequest", () => {
  it("changes only the status and the review", () => {
    const body = toLeaveReviewRequest(leave, LEAVE_STATUS.APPROVED, "navee", " fine ", new Date(2026, 11, 20, 9, 5, 7));
    expect(body).toEqual({
      id: 7,
      staffId: 3,
      staffLeaveTypeId: 1,
      staffLeaveStatusId: LEAVE_STATUS.APPROVED,
      reason: "Trip",
      startDate: "2026-12-24T00:00:00",
      endDate: "2026-12-26T00:00:00",
      amountDay: 3,
      approverNote: "fine",
      reviewedBy: "navee",
      reviewedDate: "2026-12-20T09:05:07",
    });
  });
});

describe("LEAVE_STATUS", () => {
  it("matches the backend ids (sheet _staffLeaveStatus of /migration/leaves-template)", () => {
    expect(LEAVE_STATUS).toEqual({ PENDING: 2, APPROVED: 3, REJECTED: 4 });
  });
});
