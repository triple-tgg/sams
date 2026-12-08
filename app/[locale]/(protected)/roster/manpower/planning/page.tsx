"use client";

/**
 * Manpower Planning (plan step 7). Until the backend has the new endpoints, the new screen shows only with sample data
 * (NEXT_PUBLIC_ROSTER_MOCK=1) or NEXT_PUBLIC_ROSTER_MANPOWER=1. Without them, and with ?live=1, the page is the current one.
 */
import { Users } from "lucide-react";
import { NewStaffPage } from "../../staff/_shared/NewStaffPage";
import CurrentPlanning from "./CurrentPlanning";
import { ManpowerBoard } from "./_shared/ManpowerBoard";

export default function Page() {
  return <NewStaffPage pageKey="manpower" icon={<Users className="h-5 w-5" />} isOn={process.env.NEXT_PUBLIC_ROSTER_MANPOWER === "1"} board={<ManpowerBoard />} current={<CurrentPlanning />} />;
}
