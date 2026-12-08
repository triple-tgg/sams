"use client";

/** Today / Ops dashboard (prototype 34) and all stations (34b, ?station=ALL). Refreshes every minute. */
import { useTranslations } from "next-intl";
import { LayoutDashboard } from "lucide-react";
import { RosterPageShell, useRosterContext } from "@/components/roster";
import { AllStationsToday } from "./AllStationsToday";
import { StationToday } from "./StationToday";

function Body() {
  const { stationCode } = useRosterContext();
  return stationCode === "ALL" ? <AllStationsToday /> : stationCode ? <StationToday key={stationCode} stationCode={stationCode} /> : null;
}

export default function Page() {
  const t = useTranslations("RosterPlatform.pages.today");
  return (
    <RosterPageShell icon={<LayoutDashboard className="h-5 w-5" />} title={t("title")} subtitle={t("subtitle")} allowAllStations>
      <Body />
    </RosterPageShell>
  );
}
