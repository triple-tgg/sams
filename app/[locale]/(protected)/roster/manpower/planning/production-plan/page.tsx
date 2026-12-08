"use client";

/** Production Plan import (prototype 21c). Opened from the Trend tab of Manpower Planning. */
import { useTranslations } from "next-intl";
import { FileUp } from "lucide-react";
import { RosterPageShell } from "@/components/roster";
import { ImportPlan } from "../_shared/ImportPlan";

export default function Page() {
  const t = useTranslations("RosterPlatform.pages.productionPlan");
  return (
    <RosterPageShell icon={<FileUp className="h-5 w-5" />} title={t("title")} subtitle={t("subtitle")} hideStation>
      <ImportPlan />
    </RosterPageShell>
  );
}
