"use client";

import { useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useMenuPermission } from "@/hooks/use-menu-permission";
import { MENU } from "@/lib/permission-codes";
import * as api from "@/lib/api/roster-platform/staff/api";
import { useStaff } from "@/lib/api/roster-platform/staff/hooks";
import type { StationBasis } from "@/lib/api/roster-platform/staff/types";
import { isDate } from "@/lib/roster/schedule/grid";
import { Segmented } from "../../schedule/_shared/common";
import { AmelTab } from "../../staff/_shared/AmelTab";
import { ExportButton, TabBar, fieldClass, useHref, useStationScope, useTab } from "../../staff/_shared/common";
import { StaffDrawer } from "../../staff/_shared/StaffDrawer";
import { CustomerTab } from "./CustomerTab";
import { ListTab } from "./ListTab";
import { OverviewTab } from "./OverviewTab";

const TABS = ["overview", "amel", "customer", "list"] as const;

export function CertifyingStaffBoard() {
  const t = useTranslations("RosterPlatform.staff");
  const tab = useTab(TABS);
  const href = useHref();
  const { station, today } = useStationScope();
  const { canExport } = useMenuPermission(MENU.CERTIFYING_STAFF);
  const { canView: canSeeSettings } = useMenuPermission(MENU.ROSTER_SETTINGS);
  const [basis, setBasis] = useState<StationBasis>("ACTUAL");
  const [picked, setPicked] = useState("");
  const date = isDate(picked) ? picked : today;
  const scope = { stationCode: station, stationBasis: basis, date };
  const { data } = useStaff(["cs-summary", scope], () => api.getCsSummary(scope), { keep: true });
  const counts: Record<string, number | undefined> = { amel: data?.tabCounts.amelHolders, customer: data?.tabCounts.customerAuthHolders };
  return (
    <div className="space-y-4">
      <TabBar label={t("tabsLabel")} value={tab} tabs={TABS.map((v) => ({ value: v, label: t(`tabs.${v}`), count: counts[v] }))} extra={canSeeSettings && <Link href={href("/roster/settings/data-sync")} className="px-2 text-sm font-medium text-primary hover:underline">{t("dataIssues", { count: data?.tabCounts.dataIssues ?? 0 })}</Link>} />
      {(tab === "overview" || tab === "customer") && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Segmented label={t("basis")} value={basis} onChange={setBasis} options={[{ value: "HOME", label: t("basisHome") }, { value: "ACTUAL", label: t("basisActual") }]} />
            {basis === "ACTUAL" && <input type="date" aria-label={t("date")} value={date} onChange={(e) => setPicked(e.target.value)} className={`${fieldClass} !w-auto`} />}
          </div>
          {tab === "overview" && canExport && <ExportButton run={() => api.exportEngineSummary(scope)}>{t("exportExcel")}</ExportButton>}
        </div>
      )}
      {tab === "overview" && <OverviewTab scope={scope} />}
      {tab === "amel" && <AmelTab position="CS" />}
      {tab === "customer" && <CustomerTab scope={scope} />}
      {tab === "list" && <ListTab />}
      <StaffDrawer />
    </div>
  );
}
