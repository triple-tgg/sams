"use client";

import { useTranslations } from "next-intl";
import { KeyRound } from "lucide-react";
import { RosterPageShell } from "@/components/roster";
import { RolesPage } from "../_shared/RolesPage";

export default function Page() {
  const t = useTranslations("RosterPlatform.pages.roles");
  return (
    <RosterPageShell icon={<KeyRound className="h-5 w-5" />} title={t("title")} subtitle={t("subtitle")} hideStation>
      <RolesPage />
    </RosterPageShell>
  );
}
