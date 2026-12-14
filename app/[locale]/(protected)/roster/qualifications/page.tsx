"use client";

/** Qualification Tracking (plan step 5) · ?tab=expiring|recency|training|pending */
import { useTranslations } from "next-intl";
import { BadgeCheck } from "lucide-react";
import { RosterPageShell } from "@/components/roster";
import { TrackingBoard } from "./_shared/TrackingBoard";

export default function Page() {
  const t = useTranslations("RosterPlatform.pages.qualifications");
  return (
    <RosterPageShell icon={<BadgeCheck className="h-5 w-5" />} title={t("title")} subtitle={t("subtitle")} allowAllStations>
      <TrackingBoard />
    </RosterPageShell>
  );
}
