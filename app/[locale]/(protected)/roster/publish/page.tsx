"use client";

/** Draft & Publish (plan step 2): versions, approval, publishing · ?month=YYYY-MM&periodId= */
import { useTranslations } from "next-intl";
import { Send } from "lucide-react";
import { RosterPageShell } from "@/components/roster";
import { PublishBoard } from "./_shared/PublishBoard";

export default function Page() {
  const t = useTranslations("RosterPlatform.pages.publish");
  return (
    <RosterPageShell icon={<Send className="h-5 w-5" />} title={t("title")} subtitle={t("subtitle")} allowAllStations>
      <PublishBoard />
    </RosterPageShell>
  );
}
