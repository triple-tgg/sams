"use client";

/** AMEL matrix: people × aircraft type and engine. Certifying Staff (14) and Mech with an AMEL (18) share it. */
import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useDebounce } from "@/hooks/useDebounce";
import * as api from "@/lib/api/roster-platform/staff/api";
import { useStaff } from "@/lib/api/roster-platform/staff/hooks";
import type * as T from "@/lib/api/roster-platform/staff/types";
import { useFlightNav } from "../../flights/_shared/useFlightFilter";
import { Chips, Tag, type Tone } from "../../settings/_shared/common";
import { Check, EmptyState, Loaded, Pager, PersonLink, QualCell, QualLegend, SearchInput, Sources, fieldClass, fullDay, useHref, useLabel, useStationScope } from "./common";

const SIZE = 50;
export const PROMOTION_TONE: Record<T.PromotionStatus, Tone> = { READY_FOR_CS: "green", NEEDS_TRAINING: "amber", PENDING_QA_ASSESSMENT: "blue", NO_TYPE_RATING: "grey", CAT_A: "grey" };
const PROMOTIONS = Object.keys(PROMOTION_TONE) as T.PromotionStatus[];

export function AmelTab({ position }: { position: T.Position }) {
  const t = useTranslations("RosterPlatform.staff");
  const family = useLabel("family");
  const alert = useLabel("alert");
  const href = useHref();
  const nav = useFlightNav();
  const params = useSearchParams();
  const { station } = useStationScope();
  const [text, setText] = useState("");
  const search = useDebounce(text, 400);
  const [cat, setCat] = useState<T.AmelRequest["licenseCategory"]>("ALL");
  const [families, setFamilies] = useState<string[]>([]);
  const [only, setOnly] = useState(position === "CS");
  const [promotion, setPromotion] = useState<T.PromotionStatus | "">("");
  const type = params.get("type") ?? "";
  const filter = JSON.stringify([station, search, cat, families, only, promotion, type]);
  const [at, setAt] = useState({ filter, page: 1 });
  const page = at.filter === filter ? at.page : 1;
  const body: T.AmelRequest = { search, station, aircraftType: type, page, pageSize: SIZE, licenseCategory: cat, familyGroupCodes: families, onlyWithTypeRating: only, promotionStatus: promotion || null };
  const q = useStaff(["amel", position, body], () => api.getAmel(position, body), { keep: true });
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <SearchInput value={text} onChange={setText} placeholder={t("searchPeople")} />
        <select aria-label={t("category")} value={cat} onChange={(e) => setCat(e.target.value as typeof cat)} className={`${fieldClass} !w-auto`}><option value="ALL">B1 + B2</option><option>B1</option><option>B2</option></select>
        {position === "MECH" && <select aria-label={t("col.status")} value={promotion} onChange={(e) => setPromotion(e.target.value as typeof promotion)} className={`${fieldClass} !w-auto`}><option value="">{t("allStatuses")}</option>{PROMOTIONS.map((p) => <option key={p} value={p}>{t(`promotion.${p}`)}</option>)}</select>}
        <Chips label={t("familyGroup")} options={["A320_FAMILY", "B737_FAMILY", "WIDEBODY", "ATR_FAMILY"].map((v) => ({ value: v, label: family(v) }))} value={families} onChange={setFamilies} />
        <Check checked={only} onChange={setOnly}>{t("onlyRated")}</Check>
        {type && <button type="button" className="rounded-full border border-primary px-2.5 py-1 text-xs font-medium text-primary" onClick={() => nav({ type: null })} aria-label={t("clearType", { type })}>{type} ✕</button>}
      </div>
      <QualLegend statuses={["VALID", "EXPIRING", "EXPIRED"]} notAuthorized={position === "MECH"} />
      <Loaded q={q} rows={8}>
        {(d) => {
          const cols = d.columns.groups.flatMap((g) => g.columns);
          if (!d.rows.length) return <EmptyState>{t("noMatch")}</EmptyState>;
          return (
            <div className="space-y-2">
              <div className="relative max-h-[70dvh] overflow-auto rounded-md border border-border">
                <table className="text-sm [&_td]:border-t [&_td]:border-border [&_td]:px-2 [&_td]:py-1.5 [&_th]:px-2 [&_th]:py-1.5">
                  <thead className="sticky top-0 z-20 bg-muted text-xs text-muted-foreground">
                    <tr>
                      <th rowSpan={2} className="sticky left-0 z-10 min-w-40 bg-muted text-left font-medium sm:min-w-56">{t("col.name")}</th>
                      <th rowSpan={2} className="font-medium">{t("category")}</th>
                      {position === "MECH" && <th rowSpan={2} className="font-medium">{t("col.status")}</th>}
                      {d.columns.groups.map((g) => <th key={g.id} colSpan={g.columns.length} className="border-l border-border font-semibold text-foreground">{g.aircraft}</th>)}
                    </tr>
                    <tr>{cols.map((c) => <th key={c.id} className="whitespace-nowrap border-l border-border font-medium">{c.engineCode}</th>)}</tr>
                    <tr className="bg-card">
                      <th className="sticky left-0 z-10 bg-card text-left font-medium">{position === "CS" ? t("countAll") : t("mechRated")}</th>
                      <th colSpan={position === "MECH" ? 2 : 1} />
                      {cols.map((c) => <th key={c.id} className="whitespace-nowrap border-l border-border font-medium tabular-nums">B1 {c.b1Count} · B2 {c.b2Count}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {d.rows.map((r) => (
                      <tr key={r.staffId} className="hover:bg-muted/30">
                        <td className="sticky left-0 z-10 bg-card">
                          <PersonLink id={r.staffId}>{r.name}</PersonLink>
                          <span className="block text-xs text-muted-foreground">{[r.staffNo, r.position, r.homeStationCode ?? t("noStation")].join(" · ")}</span>
                          {r.alerts.map((a, i) => {
                            const label = alert(a.code, { ...a.params, training: a.trainingCode ?? "", date: fullDay(a.validTo) });
                            return a.code === "DUPLICATE_SOURCE_ROWS" ? <Link key={i} href={href("/roster/settings/data-sync")} className="hover:underline"><Tag tone="violet">{label}</Tag></Link> : <Tag key={i} tone={a.code.endsWith("EXPIRED") ? "red" : "amber"}>{label}</Tag>;
                          })}
                        </td>
                        <td className="whitespace-nowrap text-center">{r.licenseCategories.map((c) => (c === "CAT_A" ? "Cat A" : c)).join(" + ")}</td>
                        {position === "MECH" && <td>{r.promotionStatus && <Tag tone={PROMOTION_TONE[r.promotionStatus]}>{t(`promotion.${r.promotionStatus}`)}</Tag>}</td>}
                        {cols.map((c) => {
                          const cell = r.qualifications[c.id];
                          return <td key={c.id} className="border-l border-border text-center">{cell && <QualCell status={cell.status} text={cell.category.replace("+", " + ")} validTo={cell.validTo} notAuthorized={!cell.authorized} />}</td>;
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
