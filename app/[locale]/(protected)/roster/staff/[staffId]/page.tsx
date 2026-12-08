"use client";

import { Contact } from "lucide-react";
import { RosterPlaceholderPage } from "@/components/roster/RosterPlaceholderPage";

// Placeholder until plan step 5 builds the profile (prototype 14b)
export default function StaffProfilePage() {
  return (
    <RosterPlaceholderPage
      pageKey="staffProfile"
      icon={<Contact className="h-5 w-5" />}
      step={5}
      prototype={["14b"]}
      hideStation
    />
  );
}
