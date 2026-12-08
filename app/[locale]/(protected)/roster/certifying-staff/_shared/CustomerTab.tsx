"use client";

/** Customer authorizations (prototype 15): a card per airline, then people × airline, type and engine. */
import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { useDebounce } from "@/hooks/useDebounce";
import { useMenuPermission } from "@/hooks/use-menu-permission";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { useRosterAccess, useRosterContext } from "@/components/roster";
import { MENU } from "@/lib/permission-codes";
import * as api from "@/lib/api/roster-platform/staff/api";
import { useStaff } from "@/lib/api/roster-platform/staff/hooks";
import type * as T from "@/lib/api/roster-platform/staff/types";
import { useFlightNav } from "../../flights/_shared/useFlightFilter";
import { Chips, Tag } from "../../settings/_shared/common";
import { COMPARE_TONE, Check, CompareBar, EmptyState, ExportButton, Loaded, NotifyButton, Pager, PersonLink, QualCell, QualLegend, SearchInput, Sources, fullDay, useHref, useLabel, useStationScope } from "../../staff/_shared/common";

const SIZE = 50;
const CARDS = 4;

export function CustomerTab({ scope }: { scope: T.StationScope }) {
  const t = useTranslations("RosterPlatform.staff.customer");
  const tc = useTranslations("RosterPlatform.staff");
  const nav = useFlightNav();
  const params = useSearchParams();
  const { me } = useRosterContext();
  const [all, setAll] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const airline = params.get("airline");
  const cards = useStaff(["airlines", scope], () => api.searchAirlines(scope), { keep: true });
  // Executives and Commercial see numbers only; the server refuses the list too
  const numbersOnly = !!me?.roles.length && me.roles.every((r) => ["EXECUTIVE", "COMMERCIAL"].includes(r.role));
  return (
    <div className="space-y-4">
      <Loaded q={cards} rows={2}>
        {(list) => !list.length ? <EmptyState>{t("noAirlines")}</EmptyState> : (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
              {(all ? list : list.slice(0, CARDS)).map((a) => (
                <button key={a.airlineCode} type="button" onClick={() => { setPicked([a.airlineCode]); nav({ airline: a.airlineCode }); }} className="flex flex-col gap-1 rounded-lg border border-border p-3 text-left text-sm hover:bg-muted/50">
                  <span className="flex items-center justify-between gap-2"><span className="font-semibold">{a.airlineCode}</span><Tag tone={COMPARE_TONE[a.comparison]}>{tc(`compare.${a.comparison}`)}</Tag></span>
                  <span className="block truncate text-xs text-muted-foreground">{a.airlineName}</span>
                  <span className="block">{t("people", { count: a.authorizedCount })}{a.minimum !== null && <span className="text-muted-foreground"> · {t("min", { count: a.minimum })}</span>}</span>
                  <span className="block text-xs text-muted-foreground">{[a.expiringCount && t("expiring", { count: a.expiringCount }), a.expiredCount && t("expired", { count: a.expiredCount }), a.pendingCount && t("pending", { count: a.pendingCount })].filter(Boolean).join(" · ")}</span>
                </button>
              ))}
              {list.length > CARDS && <button type="button" onClick={() => setAll(!all)} className="rounded-lg border border-dashed border-border p-3 text-sm font-medium text-primary hover:bg-muted/50">{all ? t("less") : t("more", { count: list.length - CARDS })}</button>}
            </div>
            {numbersOnly ? <EmptyState>{t("namesHidden")}</EmptyState> : <Matrix scope={scope} airlines={list} picked={picked} setPicked={setPicked} />}
          </div>
        )}
      </Loaded>
      {airline && <AirlineDrawer code={airline} scope={scope} />}
    </div>
  );
}

function Matrix({ scope, airlines, picked, setPicked }: { scope: T.StationScope; airlines: T.AirlineCard[]; picked: string[]; setPicked: (v: string[]) => void }) {
  const t = useTranslations("RosterPlatform.staff.customer");
  const tc = useTranslations("RosterPlatform.staff");
  const nav = useFlightNav();
  const href = useHref();
  const type = useSearchParams().get("type") ?? "";
  const [text, setText] = useState("");
  const search = useDebounce(text, 400);
  const [positions, setPositions] = useState<string[]>([]);
  const [only, setOnly] = useState(true);
  // Without a choice, the first airlines only: every airline at once is too wide to read
  const known = picked.filter((c) => airlines.some((a) => a.airlineCode === c));
  const airlineCodes = known.length ? known : airlines.slice(0, CARDS).map((a) => a.airlineCode);
  const filter = JSON.stringify([scope, search, positions, only, airlineCodes, type]);
  const [at, setAt] = useState({ filter, page: 1 });
  const page = at.filter === filter ? at.page : 1;
  const body: T.LicenceRequest = { search, station: scope.stationCode, aircraftType: type, page, pageSize: SIZE, airlineCodes, positions, onlyWithAnyAuth: only, stationBasis: scope.stationBasis };
  const q = useStaff(["licences", body], () => api.getLicences(body), { keep: true });
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <SearchInput value={text} onChange={setText} placeholder={tc("searchPeople")} />
        <Chips label={t("positions")} options={["ACS", "SE", "MM", "ACI"].map((v) => ({ value: v, label: v }))} value={positions} onChange={setPositions} />
        <Check checked={only} onChange={setOnly}>{t("onlyAny")}</Check>
        {type && <button type="button" className="rounded-full border border-primary px-2.5 py-1 text-xs font-medium text-primary" onClick={() => nav({ type: null })} aria-label={tc("clearType", { type })}>{type} ✕</button>}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm"><span className="text-muted-foreground">{t("airlines", { count: airlineCodes.length, all: airlines.length })}</span><Chips label={t("airlinesLabel")} options={airlines.map((a) => ({ value: a.airlineCode, label: a.airlineCode }))} value={airlineCodes} onChange={setPicked} /></div>
      <QualLegend statuses={["VALID", "EXPIRING", "EXPIRED", "PENDING", "NO_TYPE_RATING"]} />
      <Loaded q={q} rows={8}>
        {(d) => {
          const list = d.columns.airlines.map((a) => ({ ...a, aircraftTypes: a.aircraftTypes.filter((x) => !type || x.typeId === type) })).filter((a) => a.aircraftTypes.length);
          const cols = list.flatMap((a) => a.aircraftTypes.flatMap((x) => x.subtypes.map((s) => ({ ...s, airline: a.airlineCode }))));
          if (!d.rows.length || !cols.length) return <EmptyState>{tc("noMatch")}</EmptyState>;
          const title = (code: string) => d.positionLegend.find((p) => p.code === code)?.name;
          const th = "border-l border-border font-medium";
          return (
            <div className="space-y-2">
              <div className="relative max-h-[70dvh] overflow-auto rounded-md border border-border">
                <table className="text-sm [&_td]:border-t [&_td]:border-border [&_td]:px-2 [&_td]:py-1.5 [&_th]:whitespace-nowrap [&_th]:px-2 [&_th]:py-1.5">
                  <thead className="sticky top-0 z-20 bg-muted text-xs text-muted-foreground">
                    <tr>
                      <th rowSpan={3} className="sticky left-0 z-10 min-w-40 bg-muted text-left font-medium sm:min-w-56">{tc("col.name")}</th>
                      <th rowSpan={3} className="font-medium">{t("positionCol")}</th>
                      {list.map((a) => <th key={a.airlineCode} colSpan={a.aircraftTypes.reduce((n, x) => n + x.subtypes.length, 0)} className={th}><button type="button" className="font-semibold text-primary hover:underline" title={a.airlineName} onClick={() => nav({ airline: a.airlineCode })}>{a.airlineCode} ▸</button></th>)}
                    </tr>
                    <tr>{list.flatMap((a) => a.aircraftTypes.map((x) => <th key={a.airlineCode + x.typeId} colSpan={x.subtypes.length} className={cn(th, "text-foreground")}>{x.typeName}</th>))}</tr>
                    <tr>{cols.map((c) => <th key={c.id} className={th}>{c.engineCode}</th>)}</tr>
                    <tr className="bg-card"><th className="sticky left-0 z-10 bg-card text-left font-medium">{t("authorized")}</th><th />{cols.map((c) => <th key={c.id} className={cn(th, "tabular-nums")}>{c.authorizedCount}</th>)}</tr>
                  </thead>
                  <tbody>
                    {d.rows.map((r) => (
                      <tr key={r.staffId} className="hover:bg-muted/30">
                        <td className="sticky left-0 z-10 bg-card"><PersonLink id={r.staffId}>{r.name}</PersonLink><span className="block text-xs text-muted-foreground">{[r.staffNo, r.licenseCategories.join(" + "), r.homeStationCode].filter(Boolean).join(" · ")}</span></td>
                        <td className="text-center" title={title(r.jobTitleCode)}>{r.jobTitleCode}</td>
                        {cols.map((c) => {
                          const cell = r.authorizations[c.airline]?.[c.id];
                          const el = cell && <QualCell status={cell.statusCode} validTo={cell.expiryDate} />;
                          return <td key={c.id} className="border-l border-border text-center">{cell?.statusCode === "NO_TYPE_RATING" ? <Link href={href("/roster/settings/data-sync")}>{el}</Link> : el}</td>;
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pager page={page} size={SIZE} total={d.pagination.totalRecords} onPage={(p) => setAt({ filter, page: p })} />
              <Sources list={d.sources} />
            </div>
          );
        }}
      </Loaded>
    </div>
  );
}

function AirlineDrawer({ code, scope }: { code: string; scope: T.StationScope }) {
  const t = useTranslations("RosterPlatform.staff.customer");
  const tc = useTranslations("RosterPlatform.staff");
  const head = useLabel("customer.headline");
  const pre = useLabel("customer.prerequisite");
  const follow = useLabel("customer.followUp");
  const nav = useFlightNav();
  const { station } = useStationScope();
  const access = useRosterAccess(station || null);
  const { canExport } = useMenuPermission(MENU.CERTIFYING_STAFF);
  const q = useStaff(["airline", code, scope], () => api.getAirline(code, scope.stationCode, scope.date));
  return (
    <Sheet open onOpenChange={(o) => !o && nav({ airline: null })}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-lg" aria-describedby={undefined}>
        <SheetTitle>{q.data ? `${code} · ${q.data.airline.airlineName}` : code}</SheetTitle>
        <div className="mt-3 text-sm">
          <Loaded q={q}>
            {(d) => (
              <div className="space-y-4">
                <p className="text-muted-foreground">{[t(`scope.${d.airline.serviceScope}`), d.airline.stationCode || tc("overview.allStations"), d.airline.contract?.validTo ? t("contractTo", { date: fullDay(d.airline.contract.validTo) }) : t("contractOpen")].join(" · ")}</p>
                {d.headline.length > 0 && <ul className="space-y-1">{d.headline.map((h, i) => <li key={i} className="rounded-md bg-amber-50 px-2 py-1 text-amber-900">{head(h.code, h.params)}</li>)}</ul>}
                <section className="space-y-1.5">
                  <h3 className="font-semibold">{t("againstMin")}</h3>
                  {d.byType.map((b) => <div key={b.aircraftTypeCode + b.engineCode} className="grid grid-cols-[8rem_minmax(0,1fr)] items-center gap-2"><span>{b.aircraftTypeCode} <span className="text-muted-foreground">{b.engineCode}</span></span>{b.minimum === null ? <span className="text-xs text-muted-foreground">{t("people", { count: b.authorized })} · {tc("compare.NO_MINIMUM")}</span> : <CompareBar actual={b.authorized} minimum={b.minimum} status={b.comparison} />}</div>)}
                </section>
                <section className="space-y-1">
                  <h3 className="font-semibold">{t("requirements", { airline: code })}</h3>
                  <ul className="list-disc pl-5">
                    {d.requirements.prerequisites.map((p) => <li key={p.code}>{pre(p.code, p.params)}</li>)}
                    <li>{d.requirements.training}</li>
                    <li>{d.requirements.assessment}</li>
                    <li>{t("renewal", { months: d.requirements.renewalMonths, days: d.requirements.renewalNoticeDays })}</li>
                  </ul>
                </section>
                {d.followUps && (
                  <section className="space-y-2">
                    <h3 className="font-semibold">{t("followUps")}</h3>
                    {!d.followUps.length && <p className="text-muted-foreground">{t("noFollowUps")}</p>}
                    {d.followUps.map((f) => (
                      <div key={f.qualificationId} className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2">
                        <div><PersonLink id={f.staff.staffId}>{f.staff.shortName}</PersonLink> · {f.aircraftTypeCode}<span className="block text-xs text-muted-foreground">{follow(f.code, { date: fullDay(f.date) })}</span></div>
                        <NotifyButton stationCode={station || null} ownerRole="QA" topic={f.code === "EXPIRED" ? "EXPIRED_NOT_RENEWED" : f.code === "PENDING_CUSTOMER_APPROVAL" ? "PENDING_CONFIRMATION" : "EXPIRING"} targets={[{ refType: "QUALIFICATION", refId: f.qualificationId, staffId: f.staff.staffId }]} items={[`${f.staff.shortName} · ${code} ${f.aircraftTypeCode}`]} />
                      </div>
                    ))}
                  </section>
                )}
                {d.lastConfirmedByCustomerAt && <p className="text-xs text-muted-foreground">{t("confirmed", { airline: code, date: fullDay(d.lastConfirmedByCustomerAt) })}</p>}
                <Sources list={d.sources} />
                {canExport && (access.hasRole("PLANNER") || access.hasRole("QA")) && <div className="flex flex-wrap gap-2"><ExportButton run={() => api.exportAirline(code, scope.stationCode, "XLSX")}>{t("exportXlsx")}</ExportButton><ExportButton run={() => api.exportAirline(code, scope.stationCode, "PDF")}>{t("exportPdf")}</ExportButton></div>}
                <Button type="button" size="md" variant="outline" onClick={() => nav({ airline: null })}>{t("close")}</Button>
              </div>
            )}
          </Loaded>
        </div>
      </SheetContent>
    </Sheet>
  );
}
