"use client";

import type { ComponentType } from "react";
import { notFound, useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Settings } from "lucide-react";
import { RosterPageShell } from "@/components/roster";
import { RosterPlaceholderPage } from "@/components/roster/RosterPlaceholderPage";
import { ROSTER_SETTINGS_SECTIONS, findSection } from "@/lib/roster/sections";
import { CountriesPage } from "../_shared/CountriesPage";
import { DataSyncPage } from "../_shared/DataSyncPage";
import { GlossaryPage } from "../_shared/GlossaryPage";
import { HolidaysPage } from "../_shared/HolidaysPage";
import { ManningPage } from "../_shared/ManningPage";
import { NotificationsPage } from "../_shared/NotificationsPage";
import { RulesPage } from "../_shared/RulesPage";
import { ShiftsPage } from "../_shared/ShiftsPage";
import { StationsPage } from "../_shared/StationsPage";
import { TeamsPage } from "../_shared/TeamsPage";

const PAGES: Record<string, ComponentType> = {
  rules: RulesPage,
  shifts: ShiftsPage,
  teams: TeamsPage,
  manning: ManningPage,
  holidays: HolidaysPage,
  stations: StationsPage,
  countries: CountriesPage,
  "data-sync": DataSyncPage,
  notifications: NotificationsPage,
  glossary: GlossaryPage,
};
/** Pages that do not follow the station picked in the header */
const NO_STATION = ["holidays", "stations", "countries", "data-sync", "glossary"];

// Slugs come from ROSTER_SETTINGS_SECTIONS.
// /roster/settings/roles is its own page (ROSTER_ROLES), so it never reaches this route.
export default function RosterSettingsPage() {
  const { section: slug } = useParams<{ section: string }>();
  const t = useTranslations("Menu");
  const tp = useTranslations("RosterPlatform.settings.subtitle");
  const section = findSection(ROSTER_SETTINGS_SECTIONS, slug);
  if (!section) notFound();
  const Page = PAGES[section.slug];
  const icon = <Settings className="h-5 w-5" />;
  if (!Page) return <RosterPlaceholderPage pageKey="settings" title={t(section.labelKey)} icon={icon} step={section.step} prototype={section.prototype} />;
  return (
    <RosterPageShell icon={icon} title={t(section.labelKey)} subtitle={tp(section.slug)} hideStation={NO_STATION.includes(section.slug)}>
      <Page />
    </RosterPageShell>
  );
}
