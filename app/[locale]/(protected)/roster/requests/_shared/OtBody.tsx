"use client";

/** Planned OT (limits and rest), and the table that confirms OT from the time clock. Never shows money. */
import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import * as api from "@/lib/api/roster-platform/requests/api";
import { useRequestDetails, useRequestWrite } from "@/lib/api/roster-platform/requests/hooks";
import type { Reason } from "@/lib/api/roster-platform/common/types";
import type { OtActualItem, OtMetrics, RequestListItem, RequestOf } from "@/lib/api/roster-platform/requests/types";
import { useReasonCodes } from "@/lib/api/roster-platform/lookups/hooks";
import { hours } from "@/lib/roster/schedule/grid";
import { Notice, Segmented } from "../../schedule/_shared/common";
import { QueryState, StatCard, cleanReason, fieldClass } from "../../flights/_shared/AssignBits";
import type { BodyProps } from "./RequestDetail";
import { KeyValues, Pill, TypeBadge, dateText, nameFrom, useCode, useRequestError, useStationTimes } from "./common";

export function OtMetricCards({ metrics: m, stationCode }: { metrics: OtMetrics; stationCode: string }) {
  const t = useTranslations("RosterPlatform.requests.ot");
  const { time } = useStationTimes(stationCode);
  const share = m.ot7dNetOver48 / m.ot7dCap;
  return (
    <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
      <StatCard label={t("month")} value={`${hours(m.otMonthBefore)} → ${hours(m.otMonthAfter)} h`} />
      <StatCard label={t("week")} value={`${hours(m.ot7dNetOver48)} / ${hours(m.ot7dCap)} h`} tone={share > 1 ? "bad" : share >= 0.8 ? "warn" : undefined}>
        <span className="block h-1.5 w-full rounded bg-muted"><span className={cn("block h-1.5 rounded", share > 1 ? "bg-red-600" : share >= 0.8 ? "bg-orange-500" : "bg-emerald-600")} style={{ width: `${Math.min(100, share * 100)}%` }} /></span>
      </StatCard>
      <StatCard label={t("next")} value={m.nextShift ? `${m.nextShift.shiftCode} ${time(m.nextShift.startAt)}` : "—"}>{m.nextShift && dateText(m.nextShift.date)}</StatCard>
      <StatCard label={t("rest")} value={m.restBeforeNextMin === undefined ? "—" : `${hours(m.restBeforeNextMin)} h`} />
    </div>
  );
}

export function OtBody({ detail, can }: BodyProps) {
  const t = useTranslations("RosterPlatform.requests.ot");
  const r = detail.request as RequestOf<"OT">;
  const p = r.payload;
  const { dateTime, time } = useStationTimes(r.stationCode);
  const origin = useCode("origin");
  const role = useCode("approver");
  const showError = useRequestError();
  const resend = useRequestWrite(() => api.exportOt(r.requestId));
  return (
    <div className="space-y-4">
      {r.approverRole === "SENIOR_MANAGER" && r.status === "PENDING" && <Notice tone="warn">{t("senior")}</Notice>}
      <KeyValues
        items={[
          [t("person"), nameFrom(detail.people)(p.staffId)],
          [t("kind"), `${t(`kinds.${p.kind}`)} · ${t(`planning.${p.planning}`)}`],
          [t("time"), `${dateTime(p.startAt)} – ${time(p.endAt)} (${hours(p.minutes)} h)`],
          [t("cause"), p.cause.text],
          [t("requestedBy"), r.requestedBy?.shortName ?? origin(r.origin)],
          [t("approver"), r.approverRole ? role(r.approverRole) : ""],
          [t("export"), <span key="e" className="inline-flex items-center gap-2"><Pill className={p.exportStatus === "FAILED" ? "bg-red-100 text-red-800" : "bg-slate-100 text-slate-700"}>{t(`exportStatus.${p.exportStatus}`)}</Pill>{can("EXPORT") && <Button type="button" size="sm" variant="outline" disabled={resend.isPending} onClick={() => resend.mutate(undefined, { onSuccess: () => toast.success(t("resent")), onError: showError })}>{t("resend")}</Button>}</span>],
        ]}
      />
      <OtMetricCards metrics={p.metrics} stationCode={r.stationCode} />
    </div>
  );
}

interface Row {
  decision: "CONFIRM" | "REJECT";
  reason: Reason;
}

/** OT from the time clock that nobody has confirmed yet */
export function ActualOtPanel({ items, canEdit }: { items: RequestListItem[]; canEdit: boolean }) {
  const t = useTranslations("RosterPlatform.requests");
  const errorText = useCode("errors");
  const { data: codes = [] } = useReasonCodes("DEFAULT");
  const queries = useRequestDetails(items.map((i) => i.requestId));
  const [edits, setEdits] = useState<Record<number, Row>>({});
  const [failed, setFailed] = useState<Record<number, string>>({});
  const showError = useRequestError();
  const save = useRequestWrite((list: OtActualItem[]) => api.confirmActualOt(list));
  const { dateTime } = useStationTimes(items[0]?.stationCode ?? "BKK");
  if (!items.length) return <p className="py-8 text-center text-sm text-muted-foreground">{t("actualOt.none")}</p>;
  const bad = queries.find((q) => q.isError);
  if (bad) return <QueryState isError onRetry={() => void bad.refetch()} />;
  if (queries.some((q) => !q.data)) return <QueryState isError={false} onRetry={() => {}} rows={3} />;

  const rows = queries.map((q) => q.data!).filter((d) => d.request.status === "PENDING");
  const rowOf = (d: (typeof rows)[number]): Row => edits[d.request.requestId] ?? { decision: "CONFIRM", reason: d.request.reason ?? { code: "", text: "" } };
  const set = (d: (typeof rows)[number], patch: Partial<Row>) => setEdits((e) => ({ ...e, [d.request.requestId]: { ...rowOf(d), ...patch } }));
  const valid = (r: Row) => {
    const c = codes.find((x) => x.code === r.reason.code);
    return !!c && (!c.requiresText || !!r.reason.text?.trim());
  };
  const mine = rows.filter((d) => canEdit && d.myActions.includes("CONFIRM_ACTUAL"));
  const submit = () =>
    save.mutate(
      mine.map((d) => ({ requestId: d.request.requestId, rowVersion: d.request.rowVersion, decision: rowOf(d).decision, reason: cleanReason(rowOf(d).reason) })),
      {
        onSuccess: ({ results }) => {
          const bad = results.filter((x) => !x.ok);
          setFailed(Object.fromEntries(bad.map((x) => [x.requestId, x.errorCode ?? "generic"])));
          if (results.length > bad.length) toast.success(t("actualOt.saved", { count: results.length - bad.length }));
          if (bad.length) toast.error(t("actualOt.failed", { count: bad.length }));
        },
        onError: showError,
      },
    );

  return (
    <div className="space-y-4">
      <header className="space-y-1 pr-8 lg:pr-0">
        <TypeBadge type="OT" />
        <h2 className="text-lg font-semibold">{t("actualOt.card", { count: rows.length })}</h2>
        <p className="text-sm text-muted-foreground">{t("actualOt.hint")}</p>
      </header>
      {rows.map((d) => {
        const r = d.request as RequestOf<"OT">;
        const row = rowOf(d);
        const editable = mine.includes(d);
        return (
          <div key={r.requestId} className={cn("space-y-2 rounded-md border p-3 text-sm", editable && !valid(row) ? "border-amber-300 bg-amber-50/50" : "border-border")}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>
                <span className="font-semibold">{nameFrom(d.people)(r.payload.staffId)}</span> <span className="text-muted-foreground">· {dateTime(r.payload.startAt)} · {t("actualOt.hours", { planned: hours(r.payload.plannedMinutes ?? 0), actual: hours(r.payload.actualMinutes ?? r.payload.minutes) })}</span>
              </span>
              {editable && <Segmented label={t("actualOt.decision")} value={row.decision} options={[{ value: "CONFIRM", label: t("actualOt.confirm") }, { value: "REJECT", label: t("actualOt.notOt") }]} onChange={(decision) => set(d, { decision })} />}
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <select disabled={!editable} aria-label={t("actualOt.reason")} value={row.reason.code} onChange={(e) => set(d, { reason: { ...row.reason, code: e.target.value } })} className={fieldClass}>
                <option value="">{t("actualOt.chooseReason")}</option>
                {codes.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
              </select>
              <input disabled={!editable} aria-label={t("actualOt.note")} placeholder={t("actualOt.note")} value={row.reason.text ?? ""} onChange={(e) => set(d, { reason: { ...row.reason, text: e.target.value } })} className={fieldClass} />
            </div>
            {failed[r.requestId] && <p role="alert" className="text-xs text-red-700">{errorText(failed[r.requestId])}</p>}
          </div>
        );
      })}
      {mine.length > 0 ? (
        <div className="flex justify-end">
          <Button type="button" size="md" disabled={save.isPending || !mine.every((d) => valid(rowOf(d)))} onClick={submit}>{t("actualOt.save", { count: mine.length })}</Button>
        </div>
      ) : (
        <Notice>{t("actualOt.readOnly")}</Notice>
      )}
    </div>
  );
}
