"use client";

/** Mech Staff: skills and training (prototype 17B) and Mech with an AMEL (18). */
import { useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { useDebounce } from "@/hooks/useDebounce";
import { useMenuPermission } from "@/hooks/use-menu-permission";
import { useRosterAccess } from "@/components/roster";
import { MENU } from "@/lib/permission-codes";
import * as api from "@/lib/api/roster-platform/staff/api";
import { useStaff } from "@/lib/api/roster-platform/staff/hooks";
import type * as T from "@/lib/api/roster-platform/staff/types";
import { dayMonth, mondayOf } from "@/lib/roster/schedule/grid";
import { Card, Notice } from "../../schedule/_shared/common";
import { Chips, Tag } from "../../settings/_shared/common";
import { AmelTab, PROMOTION_TONE } from "../../staff/_shared/AmelTab";
import { ColumnPicker, useColumns } from "../../staff/_shared/ColumnPicker";
import { COMPARE_TONE, EmptyState, Loaded, NotifyButton, Pager, PersonLink, QualCell, SearchInput, Sources, StatCards, TabBar, fullDay, useHref, useLabel, useStationScope, useTab } from "../../staff/_shared/common";
import { StaffDrawer } from "../../staff/_shared/StaffDrawer";

const TABS = ["skills", "amel"] as const;
const SIZE = 50;

export function MechStaffBoard() {
  const t = useTranslations("RosterPlatform.staff");
  const tab = useTab(TABS);
  const href = useHref();
  const { station, today } = useStationScope();
  const { canView: canSeeSettings } = useMenuPermission(MENU.ROSTER_SETTINGS);
  const summary = useStaff(["mech-summary", station], () => api.getMechSummary(station), { keep: true });
  const counts = summary.data?.tabCounts;
  return (
    <div className="space-y-4">
      <TabBar label={t("tabsLabel")} value={tab} tabs={[{ value: "skills", label: t("mech.skills"), count: counts?.skills }, { value: "amel", label: t("mech.holders"), count: counts?.amel }]} extra={canSeeSettings && <Link href={href("/roster/settings/data-sync")} className="px-2 text-sm font-medium text-primary hover:underline">{t("dataIssues", { count: counts?.dataIssues ?? 0 })}</Link>} />
      {tab === "skills" ? <Skills station={station} today={today} summary={summary} /> : <Holders station={station} today={today} />}
      <StaffDrawer />
    </div>
  );
}

function Skills({ station, today, summary }: { station: string; today: string; summary: ReturnType<typeof useStaff<T.MechSummary>> }) {
  const t = useTranslations("RosterPlatform.staff.mech");
  const tc = useTranslations("RosterPlatform.staff");
  const column = useLabel("column");
  const href = useHref();
  const access = useRosterAccess(station || null);
  const cols = useColumns("MECH_SKILLS");
  const [text, setText] = useState("");
  const q = useDebounce(text.trim(), 400);
  const [titles, setTitles] = useState<string[]>([]);
  const [quick, setQuick] = useState<T.MechQuickFilter[]>([]);
  const familiarizationTypes = cols.selected.filter((c) => c.startsWith("fam:")).map((c) => c.slice(4));
  const filter = JSON.stringify([station, q, titles, quick]);
  const [at, setAt] = useState({ filter, page: 1 });
  const page = at.filter === filter ? at.page : 1;
  const body: T.MechSkillsRequest = { stationCode: station, stationBasis: "HOME", q, jobTitleCodes: titles, quickFilters: quick, familiarizationTypes, page, perPage: SIZE };
  const list = useStaff(["mech-skills", body], () => api.searchMechSkills(body), { keep: true, enabled: !!cols.set });
  const on = (k: string) => cols.selected.includes(k);
  const showCoverage = station && (["PLANNER", "STATION_MANAGER", "SHIFT_LEAD"] as const).some((r) => access.hasRole(r));
  return (
    <div className="space-y-4">
      {showCoverage && <Coverage station={station} today={today} />}
      <Loaded q={summary} rows={2}>
        {(s) => <StatCards items={[
          { label: t("all"), value: s.total, hint: s.noStation ? t("noStation", { count: s.noStation }) : undefined },
          { label: t("ready"), value: s.ready },
          { label: t("ojt"), value: s.inOjt, hint: t("ojtHint") },
          { label: t("expiring"), value: s.expiring, tone: s.expiring ? "amber" : undefined },
          { label: t("withAmel"), value: s.withAmel, hint: t("readyAsCs", { count: s.readyAsCs }), href: href(`/roster/mech-staff?tab=amel&station=${station || "ALL"}`) },
        ]} />}
      </Loaded>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput value={text} onChange={setText} placeholder={tc("searchPeople")} />
          <Chips label={t("position")} options={["LM004", "LM005", "LM006"].map((v) => ({ value: v, label: v }))} value={titles} onChange={setTitles} />
          <Chips label={t("quickLabel")} options={(["HAS_AMEL", "OJT", "EXPIRING"] as const).map((v) => ({ value: v, label: t(`quick.${v}`) }))} value={quick} onChange={setQuick} />
        </div>
        <ColumnPicker screen="MECH_SKILLS" cols={cols} />
      </div>
      <Loaded q={cols.q}>{() => (
        <Loaded q={list} rows={8}>
          {(d) => !d.rows.length ? <EmptyState>{tc("noMatch")}</EmptyState> : (
            <div className="space-y-2">
              <div className="relative max-h-[70dvh] overflow-auto rounded-md border border-border">
                <table className="w-full text-sm [&_td]:border-t [&_td]:border-border [&_td]:px-2 [&_td]:py-1.5 [&_th]:px-2 [&_th]:py-1.5 [&_th]:font-medium">
                  <thead className="sticky top-0 z-20 bg-muted text-left text-xs text-muted-foreground">
                    <tr>
                      <th className="sticky left-0 z-10 min-w-40 bg-muted">{tc("col.name")}</th><th>{t("position")}</th>
                      {on("amel") && <th>AMEL</th>}
                      {familiarizationTypes.map((f) => <th key={f} className="text-center" title={t("fam")}>{f}</th>)}
                      {on("basicSkills") && <th>{column("basicSkills")}</th>}
                      {on("mandatoryTraining") && <th>{column("mandatoryTraining")}</th>}
                    </tr>
                    <tr className="bg-card tabular-nums">
                      <th className="sticky left-0 z-10 bg-card">{t("capable")}</th><th />
                      {on("amel") && <th>{d.columns.amel.count}</th>}
                      {familiarizationTypes.map((f) => <th key={f} className="text-center">{d.columns.familiarization.find((c) => c.aircraftTypeCode === f)?.capableCount}</th>)}
                      {on("basicSkills") && <th>{t("complete", { count: d.columns.basicSkills.completeCount })}</th>}
                      {on("mandatoryTraining") && <th>{t("complete", { count: d.columns.mandatoryTraining.completeCount })}</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {d.rows.map((r) => (
                      <tr key={r.staff.staffId} className="hover:bg-muted/30">
                        <td className="sticky left-0 z-10 bg-card"><PersonLink id={r.staff.staffId}>{r.staff.displayName}</PersonLink><span className="block text-xs text-muted-foreground">{[r.staff.employeeNo, r.staff.homeStationCode].filter(Boolean).join(" · ")}</span>{r.tags.map((x) => <Tag key={x.code} tone={x.code === "OJT" ? "blue" : "grey"}>{t(`tag.${x.code}`, x.params)}</Tag>)}</td>
                        <td>{r.staff.jobTitleCode}</td>
                        {on("amel") && <td>{r.amel && <span className="space-y-0.5"><span className="block whitespace-nowrap">{[r.amel.subcategory === "CAT_A" ? "Cat A" : r.amel.subcategory, r.amel.family].filter(Boolean).join(" · ")}</span><Tag tone={PROMOTION_TONE[r.amel.promotionStatus]}>{tc(`promotion.${r.amel.promotionStatus}`)}</Tag></span>}</td>}
                        {familiarizationTypes.map((f) => <td key={f} className="text-center"><QualCell status={r.familiarization[f]?.status ?? "NONE"} /></td>)}
                        {on("basicSkills") && <td>{!r.basicSkills ? <span className="text-muted-foreground">{t("noData")}</span> : r.basicSkills.status === "COMPLETE" ? t("ok") : r.basicSkills.status === "OJT" ? <Tag tone="blue">{t("ojtTasks", { done: r.basicSkills.progress?.done ?? 0, total: r.basicSkills.progress?.total ?? 0 })}</Tag> : <Tag tone="amber">{t("missing", { items: r.basicSkills.missing.map((m) => t.has(`skill.${m.code}`) ? t(`skill.${m.code}`) : m.code).join(", ") })}</Tag>}</td>}
                        {on("mandatoryTraining") && <td>{r.mandatoryTraining.earliest ? <Tag tone={r.mandatoryTraining.status === "EXPIRED" ? "red" : "amber"}>{r.mandatoryTraining.earliest.trainingCode} {fullDay(r.mandatoryTraining.earliest.validTo)}</Tag> : t("ok")}</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pager page={page} size={SIZE} total={d.total} onPage={(p) => setAt({ filter, page: p })} />
              <p className="text-xs text-muted-foreground">{t("footnote")}</p>
              <Sources list={d.sources} />
            </div>
          )}
        </Loaded>
      )}</Loaded>
    </div>
  );
}

function Coverage({ station, today }: { station: string; today: string }) {
  const t = useTranslations("RosterPlatform.staff.mech");
  const work = useLabel("mech.work");
  const weekStart = mondayOf(today);
  const q = useStaff(["mech-coverage", station, weekStart], () => api.getShiftCoverage(station, weekStart), { keep: true });
  return (
    <Card title={t("coverage", { station })}>
      <Loaded q={q} rows={1}>
        {(d) => !d.shifts.length ? <p className="text-sm text-muted-foreground">{t("noRoster")}</p> : (
          <div className="space-y-2">
            <div className="grid gap-2 md:grid-cols-2">
              {d.shifts.map((s) => (
                <div key={s.shiftCode} className={cn("rounded-md border p-2 text-sm", s.status === "SHORT" ? "border-red-200 bg-red-50" : "border-border")}>
                  <span className="font-semibold">{t("shift", { code: s.shiftCode })}</span> {t("shiftLine", { available: s.available, peak: s.peakConcurrentDemand })} <Tag tone={COMPARE_TONE[s.status]}>{s.status === "SHORT" ? t("short", { count: s.peakConcurrentDemand - s.available }) : t(`level.${s.status}`)}</Tag>
                  {s.peakWindow && <span className="block text-xs text-muted-foreground">{dayMonth(s.peakWindow.date)} {s.peakWindow.start}–{s.peakWindow.end}{s.breakdown && ` · ${s.breakdown.map((b) => `${work(b.workType)} ${b.mech}`).join(" + ")}`}</span>}
                </div>
              ))}
            </div>
            {d.shifts.some((s) => s.status === "SHORT" && s.csAsMechPossible) && <p className="text-xs text-muted-foreground">{t("csAsMech")}</p>}
          </div>
        )}
      </Loaded>
    </Card>
  );
}

function Holders({ station, today }: { station: string; today: string }) {
  const t = useTranslations("RosterPlatform.staff.mech");
  const tc = useTranslations("RosterPlatform.staff");
  const missing = useLabel("mech.need");
  const q = useStaff(["cs-candidates", station, today], () => api.getCsCandidates(station, today), { keep: true });
  return (
    <div className="space-y-4">
      <Notice>{t("holdersHint")}</Notice>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0"><AmelTab position="MECH" /></div>
        <Loaded q={q}>
          {(d) => {
            // One proposal per person, for the first type that is short
            const ready = new Map<number, { name: string; type: string; engine: string }>();
            for (const g of d.gaps) for (const c of g.candidates) if (c.promotionStatus === "READY_FOR_CS" && !ready.has(c.staffId)) ready.set(c.staffId, { name: c.shortName, type: g.aircraftTypeCode, engine: g.engineCode });
            const list = Array.from(ready);
            return (
              <div className="space-y-4">
                <Card title={t("stepUp")}>
                  {!d.gaps.length && <p className="text-sm text-muted-foreground">{t("noGaps")}</p>}
                  <ul className="max-h-96 space-y-3 overflow-y-auto text-sm">
                    {d.gaps.map((g) => (
                      <li key={g.aircraftTypeCode + g.engineCode} className="space-y-1">
                        <p className="font-medium">{g.aircraftTypeCode} {g.engineCode} <Tag tone={COMPARE_TONE[g.csComparison.status]}>{t("csCount", { actual: g.csComparison.actual, minimum: g.csComparison.minimum })}</Tag></p>
                        {!g.candidates.length && <p className="text-xs text-muted-foreground">{t("noCandidates")}</p>}
                        {g.candidates.map((c) => <p key={c.staffId} className="text-xs"><PersonLink id={c.staffId}>{c.shortName}</PersonLink> <span className="text-muted-foreground">{c.promotionStatus === "PENDING_QA_ASSESSMENT" ? tc("promotion.PENDING_QA_ASSESSMENT") : t("needs", { items: c.missing.map((m) => missing(m)).join(", ") })}</span></p>)}
                      </li>
                    ))}
                  </ul>
                  {list.length > 0 && <div className="space-y-1"><NotifyButton stationCode={station || null} roles={["PLANNER", "STATION_MANAGER"]} state={d.noticeState} ownerRole="QA" topic="PROPOSE_COMPANY_AUTH" label={t("sendList")} targets={list.slice(0, 50).map(([staffId, c]) => ({ refType: "STAFF", staffId, params: { aircraftTypeCode: c.type, engineCode: c.engine } }))} items={list.slice(0, 50).map(([, c]) => `${c.name} · ${c.type} ${c.engine}`)} /><p className="text-xs text-muted-foreground">{t("sendHint")}</p></div>}
                </Card>
                <Card title={t("groupStatus")}>
                  <ul className="space-y-1 text-sm">{(Object.keys(d.statusCounts) as T.PromotionStatus[]).map((k) => <li key={k} className="flex justify-between gap-2"><Tag tone={PROMOTION_TONE[k]}>{tc(`promotion.${k}`)}</Tag><span className="tabular-nums">{d.statusCounts[k]}</span></li>)}</ul>
                </Card>
              </div>
            );
          }}
        </Loaded>
      </div>
    </div>
  );
}
