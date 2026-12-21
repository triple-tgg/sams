"use client";

import { Suspense, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { UserCheck } from "lucide-react";
import { RosterPageShell } from "@/components/roster";
import { isRosterMock } from "@/lib/api/roster-platform/common/client";
import { useFlightNav } from "../../flights/_shared/useFlightFilter";

interface Props {
  pageKey: "certifyingStaff" | "mechStaff" | "manpower";
  icon?: ReactNode;
  /** The real backend has the new endpoints of this page */
  isOn?: boolean;
  board: ReactNode;
  current: ReactNode;
}

function Choose({ pageKey, icon, board, current }: Props) {
  const t = useTranslations("RosterPlatform.pages");
  const ts = useTranslations("RosterPlatform.staff.switch");
  const live = useSearchParams().get("live") === "1";
  const nav = useFlightNav();
  if (live) return <><button type="button" className="mb-2 text-sm font-medium text-primary hover:underline" onClick={() => nav({ live: null })}>{ts("toNew")}</button>{current}</>;
  return (
    <RosterPageShell
      icon={icon ?? <UserCheck className="h-5 w-5" />}
      title={t(`${pageKey}.title`)}
      subtitle={<>{t(`${pageKey}.subtitle`)}{isRosterMock() && <> · <button type="button" className="font-medium text-primary hover:underline" onClick={() => nav({ live: "1" })}>{ts("toCurrent")}</button></>}</>}
      allowAllStations
    >
      {board}
    </RosterPageShell>
  );
}

export function NewStaffPage(props: Props) {
  const isNew = isRosterMock() || (props.isOn ?? process.env.NEXT_PUBLIC_ROSTER_STAFF === "1");
  return isNew ? <Suspense fallback={null}><Choose {...props} /></Suspense> : <>{props.current}</>;
}
