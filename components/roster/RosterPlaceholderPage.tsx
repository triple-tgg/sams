"use client";

/** A whole Roster Platform page that a later plan step replaces with the real screen. */
import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { RosterPageShell } from "./RosterPageShell";
import { RosterPlaceholder } from "./RosterPlaceholder";

export function RosterPlaceholderPage({
  pageKey,
  icon,
  step,
  prototype,
  allowAllStations,
  hideStation,
  title,
}: {
  /** Key under RosterPlatform.pages */
  pageKey: string;
  icon: ReactNode;
  step: number;
  prototype: string[];
  allowAllStations?: boolean;
  hideStation?: boolean;
  /** Overrides the page title (e.g. the selected report) */
  title?: string;
}) {
  const t = useTranslations("RosterPlatform.pages");
  return (
    <RosterPageShell
      icon={icon}
      title={title ?? t(`${pageKey}.title`)}
      subtitle={t(`${pageKey}.subtitle`)}
      allowAllStations={allowAllStations}
      hideStation={hideStation}
    >
      <RosterPlaceholder step={step} prototype={prototype} />
    </RosterPageShell>
  );
}
