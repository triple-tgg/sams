"use client";

import type { ComponentType } from "react";
import { notFound, useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { BarChart3 } from "lucide-react";
import { RosterPageShell } from "@/components/roster";
import { ROSTER_REPORT_SECTIONS, findSection } from "@/lib/roster/sections";
import { AuditLog } from "../_shared/AuditLog";
import { OtPage } from "../_shared/OtReport";
import { CoverageReport, FairnessReport, FatigueReport, QualificationReport } from "../_shared/Reports";

const PAGES: Record<string, ComponentType> = { coverage: CoverageReport, ot: OtPage, fairness: FairnessReport, fatigue: FatigueReport, qualifications: QualificationReport, audit: AuditLog };

// Slugs come from ROSTER_REPORT_SECTIONS
export default function RosterReportPage() {
  const { report } = useParams<{ report: string }>();
  const t = useTranslations("Menu");
  const ts = useTranslations("RosterPlatform.reports.subtitle");
  const section = findSection(ROSTER_REPORT_SECTIONS, report);
  const Page = section && PAGES[section.slug];
  if (!section || !Page) notFound();
  return (
    <RosterPageShell icon={<BarChart3 className="h-5 w-5" />} title={t(section.labelKey)} subtitle={ts(section.slug)} allowAllStations>
      <Page />
    </RosterPageShell>
  );
}
