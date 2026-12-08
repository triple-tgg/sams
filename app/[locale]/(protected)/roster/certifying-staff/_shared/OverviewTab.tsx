"use client";

/** Type rating overview (prototype 13B): headcount on the cards, capability per type and engine in the table. */
import Link from "next/link";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api/roster-platform/staff/api";
import { useStaff } from "@/lib/api/roster-platform/staff/hooks";
import type * as T from "@/lib/api/roster-platform/staff/types";
import { useFlightNav } from "../../flights/_shared/useFlightFilter";
import { Card } from "../../schedule/_shared/common";
import { CompareBar, EmptyState, Loaded, NotifyButton, PersonLink, Sources, StatCards, fullDay, useHref, useLabel } from "../../staff/_shared/common";
import { InfoLink } from "./InfoLink";

export function OverviewTab({ scope }: { scope: T.StationScope }) {
  const t = useTranslations("RosterPlatform.staff.overview");
  const href = useHref();
  const summary = useStaff(["cs-summary", scope], () => api.getCsSummary(scope), { keep: true });
  const engines = useStaff(["engine-summary", scope], () => api.getEngineSummary(scope), { keep: true });
  const place = scope.stationCode || t("allStations");
  return (
    <div className="space-y-4">
      <Loaded q={summary} rows={2}>
        {({ headcount: h }) => (
          <section className="space-y-2">
            <h2 className="text-sm font-semibold">{t("headcount", { place })} <InfoLink /></h2>
            <StatCards items={[
              { label: t("home"), value: h.home, hint: t("homeHint") },
              { label: t("actual"), value: h.actual, hint: t("actualHint", { out: h.rotatedOut, in: h.rotatedIn, leave: h.onLeave }) },
              { label: t("qualified"), value: h.fullyQualified, hint: t("qualifiedHint", { count: h.fullyQualifiedOf }) },
              { label: t("expiring"), value: h.expiring, tone: h.expiring ? "amber" : undefined, href: href(`/roster/qualifications?tab=expiring&station=${scope.stationCode || "ALL"}`) },
            ]} />
          </section>
        )}
      </Loaded>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0"><Loaded q={engines} rows={8}>{(d) => <Capability d={d} place={place} station={scope.stationCode} />}</Loaded></div>
        <div className="space-y-4">
          {engines.data && <Actions d={engines.data} place={place} station={scope.stationCode} />}
          {summary.data && (
            <Card title={t("rotated")}>
              {!summary.data.rotatedOut.length && <p className="text-sm text-muted-foreground">{t("noneRotated")}</p>}
              <ul className="space-y-2 text-sm">
                {summary.data.rotatedOut.map((r) => <li key={r.staff.staffId}><PersonLink id={r.staff.staffId}>{r.staff.shortName}</PersonLink> → {r.toStationCode}<span className="block text-xs text-muted-foreground">{r.until ? t("until", { date: fullDay(r.until) }) : t("noEnd")} · {r.typeLabels.map((l) => l.aircraftTypeCode).join(", ")}</span></li>)}
              </ul>
              <Link href={href("/roster/manpower/planning")} className="text-sm font-medium text-primary hover:underline">{t("allRotations")}</Link>
            </Card>
          )}
        </div>
      </div>
      {summary.data && <Sources list={summary.data.sources} />}
    </div>
  );
}

function Capability({ d, place, station }: { d: T.EngineSummary; place: string; station: string }) {
  const t = useTranslations("RosterPlatform.staff.overview");
  const href = useHref();
  const nav = useFlightNav();
  const groups = [...d.familyGroups].sort((a, b) => a.sortOrder - b.sortOrder).map((g) => ({ ...g, rows: d.families.filter((f) => f.familyGroupCode === g.code).flatMap((f) => f.engines.map((e) => ({ ...e, type: f.familyCode }))) })).filter((g) => g.rows.length);
  if (!groups.some((g) => g.rows.some((r) => r.capability.unique || r.capability.mechWithAmel))) return <EmptyState>{t("noStaff")}</EmptyState>;
  const num = "text-right tabular-nums";
  return (
    <section className="space-y-2">
      <h2 className="text-sm font-semibold">{t("capability", { place })} <InfoLink /></h2>
      <p className="text-xs text-muted-foreground">{t("capabilityHint")}</p>
      <div className="relative overflow-x-auto rounded-md border border-border">
        <table className="w-full text-sm [&_td]:px-2 [&_td]:py-1.5 [&_th]:whitespace-nowrap [&_th]:px-2 [&_th]:py-2 [&_tr]:border-t [&_tr]:border-border">
          <thead className="bg-muted/50 text-xs text-muted-foreground">
            <tr>{["type", "b1", "b2", "both", "unique", "customer", "mech", "expiringCol", "minimum"].map((k, i) => <th key={k} className={i && i < 8 ? "text-right font-medium" : "text-left font-medium"}>{t(k)}</th>)}</tr>
          </thead>
          <tbody>
            {groups.flatMap((g) => [
              <tr key={g.code} className="bg-muted/40"><td colSpan={9} className="text-xs font-semibold">{g.name}</td></tr>,
              ...g.rows.map(({ type, engineCode, capability: c, minimum: m, comparison }) => {
                const go = (tab: string, n: number) => (n ? <button type="button" className="font-medium text-primary hover:underline" onClick={() => nav({ tab, type })} aria-label={t("openTab", { count: n, type })}>{n}</button> : 0);
                return (
                  <tr key={`${type}${engineCode}`}>
                    <td className="whitespace-nowrap"><span className="font-medium">{type}</span> <span className="text-muted-foreground">{engineCode}</span></td>
                    <td className={num}>{go("amel", c.b1)}</td><td className={num}>{go("amel", c.b2)}</td><td className={num}>{c.both}</td><td className={num}>{go("amel", c.unique)}</td><td className={num}>{go("customer", c.customerAuth)}</td>
                    <td className={num}>{c.mechWithAmel ? <Link href={href(`/roster/mech-staff?tab=amel&type=${type}&station=${station || "ALL"}`)} className="font-medium text-primary hover:underline">{c.mechWithAmel}</Link> : 0}</td>
                    <td className={num}>{c.expiring}</td>
                    <td className="min-w-40">{m ? <><CompareBar label="B1" actual={c.b1} minimum={m.b1} status={comparison.b1} /><CompareBar label="B2" actual={c.b2} minimum={m.b2} status={comparison.b2} /><CompareBar label={t("people")} actual={c.unique} minimum={m.combined} status={comparison.combined} /></> : <span className="text-xs text-muted-foreground">{t("noMinimum")}</span>}</td>
                  </tr>
                );
              }),
            ])}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">{t("lineHint")}</p>
    </section>
  );
}

function Actions({ d, place, station }: { d: T.EngineSummary; place: string; station: string }) {
  const t = useTranslations("RosterPlatform.staff.overview");
  const text = useLabel("overview.action");
  const why = useLabel("overview.why");
  return (
    <Card title={t("actions", { place })}>
      {!d.actionItems.length && <p className="text-sm text-muted-foreground">{t("noActions")}</p>}
      <ul className="max-h-[32rem] space-y-3 overflow-y-auto text-sm">
        {d.actionItems.map((a, i) => {
          const type = `${a.aircraftTypeCode} ${a.engineCode}`;
          return (
            <li key={i} className={`space-y-1 border-l-4 pl-2 ${a.code === "TYPE_TIGHT" ? "border-amber-400" : "border-red-500"}`}>
              <p>{text(a.code, { ...a.params, type })}</p>
              {a.relatedStaff?.map((s) => <p key={s.staffId} className="text-xs"><PersonLink id={s.staffId}>{s.shortName}</PersonLink> <span className="text-muted-foreground">{why(s.reason, { station: s.toStationCode ?? "", date: fullDay(s.until) })}</span></p>)}
              {a.suggestedNotice && !!a.relatedStaff?.length && <NotifyButton stationCode={station || null} {...a.suggestedNotice} label={t("propose")} targets={a.relatedStaff.map((s) => ({ refType: "STAFF", staffId: s.staffId, params: { aircraftTypeCode: a.aircraftTypeCode, engineCode: a.engineCode } }))} items={a.relatedStaff.map((s) => `${s.shortName} · ${type}`)} />}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
