"use client";

/**
 * Certifying Staff (plan step 5). Until the backend has the new staff endpoints, the new screen shows only with
 * sample data (NEXT_PUBLIC_ROSTER_MOCK=1) or NEXT_PUBLIC_ROSTER_STAFF=1. Without them, and with
 * ?live=1, the page is the current one with real data.
 */
import { NewStaffPage } from "../staff/_shared/NewStaffPage";
import CertifyingStaffView from "./CertifyingStaffView";
import { CertifyingStaffBoard } from "./_shared/CertifyingStaffBoard";

export default function Page() {
  return <NewStaffPage pageKey="certifyingStaff" board={<CertifyingStaffBoard />} current={<CertifyingStaffView variant="certifying" />} />;
}
