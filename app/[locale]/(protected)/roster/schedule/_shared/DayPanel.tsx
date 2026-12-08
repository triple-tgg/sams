"use client";

/** The selected day (prototype 25d): who is on each shift, what is missing, who is away. */
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { Check, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useDayDetail } from "@/lib/api/roster-platform/schedule/hooks";
import type { CellChange, ShiftCode } from "@/lib/api/roster-platform/schedule/types";
import { SHIFT_STYLE, fullDate, shiftTimes } from "@/lib/roster/schedule/grid";
import { EmptyState, QueryState } from "../../flights/_shared/AssignBits";

export function DayPanel({ station, date, shifts, teamName, nameOf, canEdit, onApply, onClose }: {
  station: string;
  date: string;
  shifts: ShiftCode[];
  teamName: (teamId: number) => string;
  nameOf: (id: number) => string;
  canEdit: boolean;
  onApply: (changes: CellChange[]) => void;
  onClose: () => void;
}) {
  const t = useTranslations("RosterPlatform.schedule.day");
  const ts = useTranslations("RosterPlatform.schedule.suggestion");
  const locale = useLocale();
  const { data, isError, refetch } = useDayDetail(station, date);
  return (
    <aside className="space-y-3 rounded-lg border-2 border-primary bg-card p-3" aria-label={t("title")}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs text-muted-foreground">{t("title")}</p>
          <h2 className="font-semibold">{fullDate(date)}</h2>
          <Link href={`/${locale}/roster/flights?station=${station}&date=${date}`} className="text-sm font-medium text-primary hover:underline">{t("flights")}</Link>
        </div>
        <button type="button" onClick={onClose} aria-label={t("close")} className="rounded p-1 hover:bg-muted"><X className="h-4 w-4" /></button>
      </div>
      {!data ? <QueryState isError={isError} onRetry={() => void refetch()} rows={4} /> : !data.shifts.length ? <EmptyState>{t("none")}</EmptyState> : (
        <>
          {data.shifts.map((s) => (
            <section key={s.shiftCode} className="overflow-hidden rounded-md border border-border">
              <h3 className={cn("flex justify-between px-3 py-1.5 text-sm font-semibold", SHIFT_STYLE[shifts.find((x) => x.code === s.shiftCode)?.type ?? "OFF"])}>
                <span>{t("shift", { code: s.shiftCode })} · {shiftTimes(s.segments)}</span>
                <span>{s.teamIds.map(teamName).filter(Boolean).join(", ")}</span>
              </h3>
              <ul className="max-h-48 overflow-y-auto px-3 py-1.5 text-sm">
                {s.members.map((m) => (
                  <li key={m.staffId} className="flex justify-between gap-2">
                    <span>{m.shortName}</span>
                    <span className="text-xs text-muted-foreground">{m.teamRole === "OJT" ? t("ojt") : m.position === "CS" ? `${m.licenseCategories.join("/")} ${m.typeRatings[0] ?? ""}` : "Mech"}</span>
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-1 border-t border-border p-2">
                {s.coverage.requirements.map((r) => (
                  <span key={r.key} className={cn("inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-semibold", r.status === "OK" ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800")}>
                    {r.status === "OK" ? <Check className="h-3 w-3" aria-hidden="true" /> : <X className="h-3 w-3" aria-hidden="true" />}
                    {r.label} {r.actual}/{r.required}
                  </span>
                ))}
                <span className={cn("rounded px-1.5 py-0.5 text-xs font-semibold", s.coverage.headcount < s.coverage.minimum ? "bg-red-100 text-red-800" : "bg-muted")}>{t("people", { count: s.coverage.headcount, minimum: s.coverage.minimum })}</span>
              </div>
            </section>
          ))}
          <section>
            <h3 className="text-sm font-semibold">{t("absent")}</h3>
            <ul className="text-sm">
              {data.absent.map((a, i) => (
                <li key={i} className="flex justify-between gap-2"><span>{a.shortName ?? t("teamCount", { team: teamName(a.teamId ?? 0), count: a.staffCount ?? 0 })}</span><span className="text-xs text-muted-foreground">{t(`reason.${a.reason}`, { station: a.toStationCode ?? "" })}</span></li>
              ))}
            </ul>
          </section>
          {data.suggestions.map((s) => {
            const p = s.summary.params;
            return (
              <div key={s.suggestionId} className="space-y-2 rounded-md bg-blue-50 p-3 text-sm">
                <p><b className="text-blue-800">{t("suggestion")}</b> {ts.has(s.summary.code) ? ts(s.summary.code, { from: nameOf(p.fromStaffId ?? 0), to: nameOf(p.toStaffId ?? 0), date: p.date ? fullDate(p.date) : "", code: p.shiftCode ?? "" }) : s.summary.code} · {ts(`outcome.${s.checkResult.outcome}`)}</p>
                {canEdit && <Button type="button" size="sm" onClick={() => onApply(s.changes)}>{t("apply")}</Button>}
              </div>
            );
          })}
        </>
      )}
    </aside>
  );
}
