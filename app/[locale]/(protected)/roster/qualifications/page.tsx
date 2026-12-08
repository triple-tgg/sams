"use client";

import { BadgeCheck } from "lucide-react";
import { RosterPlaceholderPage } from "@/components/roster/RosterPlaceholderPage";

// Placeholder until plan step 5 builds this page (documents/roster-platform/01-analysis-and-plan.md §5)
export default function Page() {
  return (
    <RosterPlaceholderPage
      pageKey="qualifications"
      icon={<BadgeCheck className="h-5 w-5" />}
      step={5}
      prototype={["35", "35a", "35b", "35c", "4"]}
      allowAllStations
    />
  );
}
