"use client";

/** Draft & Publish (prototype 27): the list of roster periods and the selected one. */
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { DataFreshnessBadge, useRosterContext } from "@/components/roster";
import { useMenuPermission } from "@/hooks/use-menu-permission";
import { MENU } from "@/lib/permission-codes";
import { createPeriod } from "@/lib/api/roster-platform/schedule/api";
import { usePeriods, useScheduleWrite } from "@/lib/api/roster-platform/schedule/hooks";
import type { CreatePeriodRequest, PeriodListItem } from "@/lib/api/roster-platform/schedule/types";
import { addMonths, dayMonth, monthLabel, monthStart } from "@/lib/roster/schedule/grid";
import { stationToday } from "@/lib/roster/time";
import { EmptyState, QueryState } from "../../flights/_shared/AssignBits";
import { useFlightNav } from "../../flights/_shared/useFlightFilter";
import { CancelButton, Modal, StatusBadge, useScheduleError } from "../../schedule/_shared/common";
import { PeriodView } from "./PeriodView";

const TABS = ["ALL", "NOT_STARTED", "DRAFT", "IN_REVIEW", "APPROVED", "PUBLISHED", "CLOSED"] as const;

export function PublishBoard() {
  const t = useTranslations("RosterPlatform.publish");
  const ts = useTranslations("RosterPlatform.schedule.status");
  const { stationCode, timezone, timeDisplay, me } = useRosterContext();
  const params = useSearchParams();
  const nav = useFlightNav();
  const perm = useMenuPermission(MENU.ROSTER_PUBLISH);
  const today = stationToday(timezone);
  const rawMonth = params.get("month") ?? "";
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(rawMonth) ? rawMonth : "";
  const wantedId = Number(params.get("periodId")) || null;
  const [tab, setTab] = useState<(typeof TABS)[number]>("ALL");
  const [creating, setCreating] = useState<PeriodListItem | null>(null);

  const query = usePeriods({ stationCodes: stationCode && stationCode !== "ALL" ? [stationCode] : [], month: month || undefined, includeNotStarted: true });
  const all = query.data?.items ?? [];
  const items = all.filter((i) => tab === "ALL" || i.status === tab);
  // A link may name a period; otherwise open the first one that exists
  const selected = all.find((i) => i.periodId && i.periodId === wantedId) ?? items.find((i) => i.periodId) ?? null;
  const canCreate = (station: string) => perm.canCreate && !!me?.permissions.some((p) => p.code === "ROSTER_EDIT" && (p.stationCodes.includes("*") || p.stationCodes.includes(station)));
  const months = Array.from(new Set([month, ...[-2, -1, 0, 1, 2, 3].map((n) => addMonths(monthStart(today), n).slice(0, 7))].filter(Boolean))).sort();

  const line = (i: PeriodListItem) =>
    [
      i.currentVersion && `v${i.currentVersion}`,
      i.plannedPublishDate && ["NOT_STARTED", "DRAFT", "IN_REVIEW", "APPROVED"].includes(i.status) && t("list.due", { date: dayMonth(i.plannedPublishDate) }),
      ["DRAFT", "IN_REVIEW"].includes(i.status) && (i.hardRuleViolations ? t("list.broken", { count: i.hardRuleViolations }) : t("list.rulesOk")),
      i.status === "PUBLISHED" && !!i.postPublishEditCount && t("list.edits", { count: i.postPublishEditCount }),
      i.ack && t("list.ack", i.ack),
    ].filter(Boolean).join(" · ");

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm">
          {t("month")}
          <select value={month} onChange={(e) => nav({ month: e.target.value || null, periodId: null })} className="h-9 rounded-md border border-border bg-card px-2">
            <option value="">{t("allMonths")}</option>
            {months.map((m) => <option key={m} value={m}>{monthLabel(`${m}-01`)}</option>)}
          </select>
        </label>
        {query.data && <DataFreshnessBadge syncedAt={query.data.humanOsSyncedAt} sourceLabel="Human OS" timezone={timezone} timeDisplay={timeDisplay} />}
      </div>
      {!query.data ? (
        <QueryState isError={query.isError} onRetry={() => void query.refetch()} rows={6} />
      ) : (
        <div className={cn("grid items-start gap-4 lg:grid-cols-[280px_minmax(0,1fr)]", query.isPlaceholderData && "opacity-60")}>
          <div className="space-y-2">
            <div className="flex flex-wrap gap-1" role="group" aria-label={t("list.filter")}>
              {TABS.filter((k) => k === "ALL" || k === tab || all.some((i) => i.status === k)).map((k) => (
                <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)} className={cn("rounded-full border px-2.5 py-1 text-xs font-medium", tab === k ? "border-primary bg-primary text-primary-foreground" : "border-border hover:bg-muted")}>
                  {k === "ALL" ? t("list.all") : ts(k)} {k === "ALL" ? all.length : all.filter((i) => i.status === k).length}
                </button>
              ))}
            </div>
            <ul className="max-h-[75vh] space-y-1 overflow-y-auto">
              {items.map((i) => {
                const body = (
                  <>
                    <span className="flex items-center justify-between gap-2">
                      <b className="text-sm font-semibold">{i.stationCode} · {monthLabel(i.startDate)}</b>
                      <StatusBadge status={i.status} />
                    </span>
                    <span className="block text-xs text-muted-foreground">{line(i)}</span>
                  </>
                );
                return (
                  <li key={`${i.stationCode}${i.startDate}`}>
                    {i.periodId ? (
                      <button type="button" aria-current={i === selected || undefined} onClick={() => nav({ periodId: String(i.periodId) })} className={cn("w-full rounded-md border px-3 py-2 text-left", i === selected ? "border-primary bg-primary/5" : "border-border hover:bg-muted")}>
                        {body}
                      </button>
                    ) : (
                      <div className="rounded-md border border-dashed border-border px-3 py-2">
                        {body}
                        {canCreate(i.stationCode) && <Button type="button" size="sm" variant="outline" className="mt-2" onClick={() => setCreating(i)}>{t("create.button")}</Button>}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
            {!items.length && <EmptyState>{t("list.none")}</EmptyState>}
          </div>
          {selected?.periodId ? <PeriodView key={selected.periodId} periodId={selected.periodId} plannedPublishDate={selected.plannedPublishDate} ack={selected.ack} edits={selected.postPublishEditCount ?? 0} canEditMenu={perm.canEdit} /> : <EmptyState>{t("list.choose")}</EmptyState>}
        </div>
      )}
      {creating && <CreateDialog item={creating} onClose={() => setCreating(null)} onCreated={(id) => nav({ periodId: String(id) })} />}
    </div>
  );
}

function CreateDialog({ item, onClose, onCreated }: { item: PeriodListItem; onClose: () => void; onCreated: (id: number) => void }) {
  const t = useTranslations("RosterPlatform.publish.create");
  const showError = useScheduleError();
  const [source, setSource] = useState<CreatePeriodRequest["initialSource"]>("TEAM_PATTERN");
  const write = useScheduleWrite(createPeriod);
  return (
    <Modal
      title={t("title", { station: item.stationCode, month: monthLabel(item.startDate) })}
      onClose={onClose}
      footer={
        <>
          <CancelButton onClick={onClose} />
          <Button
            type="button"
            size="md"
            disabled={write.isPending}
            onClick={() =>
              write.mutate(
                { stationCode: item.stationCode, startDate: item.startDate, endDate: item.endDate, initialSource: source },
                { onSuccess: (r) => { toast.success(t("done")); onCreated(r.period.periodId); onClose(); }, onError: showError },
              )
            }
          >
            {t("button")}
          </Button>
        </>
      }
    >
      <fieldset className="space-y-2 text-sm">
        <legend className="mb-1 font-medium">{t("from")}</legend>
        {(["TEAM_PATTERN", "HUMAN_OS_PULL", "COPY_PREVIOUS"] as const).map((s) => (
          <label key={s} className="flex items-center gap-2"><input type="radio" name="source" checked={source === s} onChange={() => setSource(s)} />{t(`source.${s}`)}</label>
        ))}
      </fieldset>
    </Modal>
  );
}
