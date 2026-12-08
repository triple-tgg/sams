"use client";

import { notFound, useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { BarChart3 } from "lucide-react";
import { RosterPlaceholderPage } from "@/components/roster/RosterPlaceholderPage";
import { ROSTER_REPORT_SECTIONS, findSection } from "@/lib/roster/sections";

// Placeholder until plan step 6 builds the reports; slugs come from ROSTER_REPORT_SECTIONS
export default function RosterReportPage() {
  const { report } = useParams<{ report: string }>();
  const t = useTranslations("Menu");
  const section = findSection(ROSTER_REPORT_SECTIONS, report);
  if (!section) notFound();
  return (
    <RosterPlaceholderPage
      pageKey="reports"
      title={t(section.labelKey)}
      icon={<BarChart3 className="h-5 w-5" />}
      step={section.step}
      prototype={section.prototype}
      allowAllStations
    />
  );
}
