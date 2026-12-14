"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { Info } from "lucide-react";
import { useMenuPermission } from "@/hooks/use-menu-permission";
import { MENU } from "@/lib/permission-codes";
import { useHref } from "../../staff/_shared/common";

/** How a number is counted (glossary); only for people who can open Settings */
export function InfoLink() {
  const t = useTranslations("RosterPlatform.staff");
  const href = useHref();
  const { canView } = useMenuPermission(MENU.ROSTER_SETTINGS);
  return canView ? <Link href={href("/roster/settings/glossary")} title={t("howCounted")} aria-label={t("howCounted")} className="inline-block align-middle text-muted-foreground hover:text-primary"><Info className="h-3.5 w-3.5" /></Link> : null;
}
