"use client";

/** Work Schedule (plan step 2): who works which shift · ?view=week|month|summary */
import { useTranslations } from "next-intl";
import { CalendarDays } from "lucide-react";
import { RosterPageShell } from "@/components/roster";
import { ScheduleBoard } from "./_shared/ScheduleBoard";

export default function Page() {
  const t = useTranslations("RosterPlatform.pages.schedule");
  return (
    <RosterPageShell icon={<CalendarDays className="h-5 w-5" />} title={t("title")} subtitle={t("subtitle")}>
      <ScheduleBoard />
    </RosterPageShell>
  );
}
