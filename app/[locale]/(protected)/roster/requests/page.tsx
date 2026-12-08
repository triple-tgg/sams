"use client";

/** Requests & events (plan step 3): leave, swaps, open shifts, OT and urgent events · ?type= &id= &leaveRef= */
import { useTranslations } from "next-intl";
import { Inbox } from "lucide-react";
import { RosterPageShell } from "@/components/roster";
import { RequestsBoard } from "./_shared/RequestsBoard";

export default function Page() {
  const t = useTranslations("RosterPlatform.pages.requests");
  return (
    <RosterPageShell icon={<Inbox className="h-5 w-5" />} title={t("title")} subtitle={t("subtitle")}>
      <RequestsBoard />
    </RosterPageShell>
  );
}
