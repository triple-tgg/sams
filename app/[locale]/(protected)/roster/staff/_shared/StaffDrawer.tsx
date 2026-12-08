"use client";

/** Summary of one person, opened from any staff table with ?person= (prototype 14). */
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import * as api from "@/lib/api/roster-platform/staff/api";
import { useStaff } from "@/lib/api/roster-platform/staff/hooks";
import type * as T from "@/lib/api/roster-platform/staff/types";
import { DataTable, Tag } from "../../settings/_shared/common";
import { Loaded, Masked, QualTag, Sources, fullDay, useHref, useLabel, useOpenPerson, useQualName } from "./common";

export function StaffDrawer() {
  const t = useTranslations("RosterPlatform.staff");
  const id = Number(useSearchParams().get("person")) || 0;
  const open = useOpenPerson();
  const href = useHref();
  const q = useStaff(["qualifications", id, "SUMMARY"], () => api.getQualifications(id, "SUMMARY"), { enabled: !!id });
  return (
    <Sheet open={!!id} onOpenChange={(o) => !o && open(null)}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-lg" aria-describedby={undefined}>
        <SheetTitle>{q.data?.staff.displayName ?? t("person")}</SheetTitle>
        <div className="mt-3 space-y-4 text-sm">
          <Loaded q={q}>
            {(d) => (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-muted-foreground">{[d.staff.employeeNo, t(`position.${d.staff.position}`), d.staff.homeStationCode ?? t("noStation")].join(" · ")}</span>
                  <OverallTag d={d} />
                </div>
                <Licences d={d} />
                <TypeRatings d={d} />
                <Layers layers={d.layers} />
                <Sources list={d.sources} />
                <p className="text-xs text-muted-foreground">{t("readOnly")}</p>
                <Link href={href(`/roster/staff/${id}`)} className="inline-block font-medium text-primary hover:underline">{t("fullProfile")}</Link>
              </div>
            )}
          </Loaded>
        </div>
      </SheetContent>
    </Sheet>
  );
}

export function OverallTag({ d }: { d: T.StaffQualifications }) {
  const t = useTranslations("RosterPlatform.staff.overall");
  const tone = { FULLY_QUALIFIED: "green", RESTRICTED: "amber", NOT_QUALIFIED: "red" } as const;
  return <Tag tone={tone[d.overall.status]}>{d.overall.crsSuspendedFrom ? t("crsFrom", { date: fullDay(d.overall.crsSuspendedFrom) }) : t(d.overall.status)}</Tag>;
}

export function Licences({ d }: { d: T.StaffQualifications }) {
  const t = useTranslations("RosterPlatform.staff");
  const masked = d.maskedFields.some((f) => f.startsWith("licence"));
  return (
    <section className="space-y-1">
      <h3 className="font-semibold">{t("licences")}</h3>
      <dl className="grid grid-cols-[4rem_minmax(0,1fr)] gap-x-2 gap-y-1">
        {d.licences.map((l) => (
          <div key={l.scheme} className="contents">
            <dt className="text-muted-foreground">{l.scheme}</dt>
            <dd>{masked ? <Masked /> : l.status === "NONE" ? "—" : l.number ?? t("awaitingQa")}{l.validTo && <span className="text-muted-foreground"> · {t("validTo", { date: fullDay(l.validTo) })}</span>}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function TypeRatings({ d }: { d: T.StaffQualifications }) {
  const t = useTranslations("RosterPlatform.staff");
  return (
    <section className="space-y-1">
      <h3 className="font-semibold">{t("typeRatings")}</h3>
      {!d.typeRatings.length && <p className="text-muted-foreground">{t("none")}</p>}
      <ul className="space-y-1">
        {d.typeRatings.map((r) => <li key={r.aircraftTypeCode} className="flex flex-wrap items-center gap-1.5"><span className="font-medium">{r.aircraftTypeCode}</span><span>{r.category}</span><span className="text-muted-foreground">{r.engines.join(", ")} · {t("since", { year: r.since.slice(0, 4) })}</span>{r.status !== "VALID" && <QualTag status={r.status} />}</li>)}
      </ul>
    </section>
  );
}

/** ① organisation ② customer ③ person */
export function Layers({ layers, evidence }: { layers: T.StaffQualifications["layers"]; evidence?: boolean }) {
  const t = useTranslations("RosterPlatform.staff");
  const source = useLabel("source");
  const name = useQualName();
  const renewal = useLabel("renewal");
  const order: T.LayerCode[] = ["ORG_APPROVAL", "CUSTOMER", "PERSON"];
  const sorted = [...layers].sort((a, b) => order.indexOf(a.layer) - order.indexOf(b.layer));
  return (
    <section className="space-y-1">
      <h3 className="font-semibold">{t("authorizations")}</h3>
      <DataTable head={[t("col.item"), t("col.expires"), t("col.status"), ...(evidence ? [t("col.evidence")] : [])]}>
        {sorted.flatMap((l) => [
          <tr key={l.layer} className="bg-muted/40"><td colSpan={evidence ? 4 : 3} className="text-xs font-semibold">{order.indexOf(l.layer) + 1}. {t(`layer.${l.layer}`)}{!l.items.length && <span className="font-normal text-muted-foreground"> · {t("notNeeded")}</span>}</td></tr>,
          ...l.items.map((i, n) => (
            <tr key={`${l.layer}${n}`}>
              <td>
                {i.qualification ? [i.label && `${i.label.regulator} ${i.label.approval} ${i.label.stationCode}`, i.label ? i.qualification.aircraftTypeCode : name(i.qualification)].filter(Boolean).join(" · ") : `${i.missing!.airlineCode} ${i.missing!.aircraftTypeCode}`}
                {i.recency && <span className="block text-xs text-muted-foreground">{t("months", { worked: i.recency.monthsWorked, window: i.recency.windowMonths })}{i.recency.estimated && ` · ${t("estimated")}`}</span>}
                {i.renewal && <span className="block text-xs text-muted-foreground">{renewal(i.renewal.status)}</span>}
              </td>
              <td className="whitespace-nowrap">{i.qualification?.validTo ? fullDay(i.qualification.validTo) : "—"}</td>
              <td>{i.qualification ? <QualTag status={i.qualification.status} /> : <Tag>{t("qual.NONE")}</Tag>}</td>
              {evidence && <td className="text-xs text-muted-foreground">{i.qualification && [source(i.qualification.source), i.qualification.sourceRef].filter(Boolean).join(" · ")}</td>}
            </tr>
          )),
        ])}
      </DataTable>
    </section>
  );
}
