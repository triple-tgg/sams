"use client";

/** Auto-roster (plan step 7, prototype 3a): the list of runs, or one run with ?run= */
import { useTranslations } from "next-intl";
import { Wand2 } from "lucide-react";
import { RosterPageShell } from "@/components/roster";
import { AutoRoster } from "./_shared/AutoRoster";

export default function Page() {
  const t = useTranslations("RosterPlatform.pages.autoRoster");
  return (
    <RosterPageShell icon={<Wand2 className="h-5 w-5" />} title={t("title")} subtitle={t("subtitle")} allowAllStations>
      <AutoRoster />
    </RosterPageShell>
  );
}
