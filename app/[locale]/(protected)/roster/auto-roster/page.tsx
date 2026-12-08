"use client";

import { Wand2 } from "lucide-react";
import { RosterPlaceholderPage } from "@/components/roster/RosterPlaceholderPage";

// Placeholder until plan step 7 builds this page (documents/roster-platform/01-analysis-and-plan.md §5)
export default function Page() {
  return <RosterPlaceholderPage pageKey="autoRoster" icon={<Wand2 className="h-5 w-5" />} step={7} prototype={["3a"]} />;
}
