"use client";

/** Body of a Roster Platform page that a later plan step builds. */
import { useTranslations } from "next-intl";
import { Hammer } from "lucide-react";

export function RosterPlaceholder({ step, prototype }: { step: number; prototype: string[] }) {
  const t = useTranslations("RosterPlatform");
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border py-16 text-center">
      <Hammer className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
      <p className="text-sm font-medium">{t("placeholder.title")}</p>
      <p className="max-w-md text-xs text-muted-foreground">{t("placeholder.detail", { step, screens: prototype.join(", ") })}</p>
    </div>
  );
}
