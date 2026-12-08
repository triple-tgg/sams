"use client";

/** Staff list with the columns you choose (prototype 14a). Finds licence numbers typed with or without dashes. */
import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { useDebounce } from "@/hooks/useDebounce";
import * as api from "@/lib/api/roster-platform/staff/api";
import { useStaff } from "@/lib/api/roster-platform/staff/hooks";
import type * as T from "@/lib/api/roster-platform/staff/types";
import { DataTable } from "../../settings/_shared/common";
import { EmptyState, Loaded, Masked, Pager, PersonLink, SearchInput, Sources, fullDay, useLabel, useStationScope } from "../../staff/_shared/common";
import { ColumnPicker, useColumns } from "../../staff/_shared/ColumnPicker";

const SIZE = 50;
const unique = (list: string[]) => Array.from(new Set(list)).join(", ");

export function ListTab() {
  const t = useTranslations("RosterPlatform.staff");
  const name = useLabel("column");
  const { station } = useStationScope();
  const cols = useColumns("CS_LIST");
  const [text, setText] = useState("");
  const q = useDebounce(text.trim(), 400);
  const key = `${station}|${q}`;
  const [at, setAt] = useState({ key, page: 1 });
  const page = at.key === key ? at.page : 1;
  const body: T.StaffSearchRequest = { stationCode: station, stationBasis: "HOME", positions: ["CS"], q, columns: cols.selected, page, perPage: SIZE };
  const list = useStaff(["list", body], () => api.searchStaff(body), { keep: true, enabled: cols.selected.length > 0 });
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput value={text} onChange={setText} placeholder={t("searchList")} />
          {list.data && <span className="text-sm text-muted-foreground" aria-live="polite">{t("found", { total: list.data.total, all: list.data.totalAll })}</span>}
        </div>
        <ColumnPicker screen="CS_LIST" cols={cols} />
      </div>
      <Loaded q={cols.q}>{() => (
        <Loaded q={list} rows={8}>
          {(d) => !d.rows.length ? <EmptyState>{t("noMatch")}</EmptyState> : (
            <div className="space-y-2">
              <DataTable head={d.columns.map((c) => <span key={c.key} className="inline-flex items-center gap-1">{name(c.key)}{d.maskedColumns.includes(c.key) && <Masked />}</span>)}>
                {d.rows.map((r) => <tr key={r.staff.staffId}>{d.columns.map((c) => <td key={c.key} className={r.matchedOn.includes(c.key) ? "bg-yellow-100" : undefined}>{d.maskedColumns.includes(c.key) ? <Masked /> : <Value col={c.key} row={r} />}</td>)}</tr>)}
              </DataTable>
              <Pager page={page} size={SIZE} total={d.total} onPage={(p) => setAt({ key, page: p })} />
              <Sources list={d.sources} />
            </div>
          )}
        </Loaded>
      )}</Loaded>
    </div>
  );
}

function Value({ col, row: { staff, values } }: { col: string; row: T.StaffSearchData["rows"][number] }): ReactNode {
  const t = useTranslations("RosterPlatform.staff");
  const kind = useLabel("kind");
  switch (col) {
    case "employeeNo": return staff.employeeNo;
    case "name": return <PersonLink id={staff.staffId}>{staff.displayName}</PersonLink>;
    case "position": return [staff.jobTitleCode, staff.licenseCategories.join(" + ")].filter(Boolean).join(" · ");
    case "stationCode": return staff.homeStationCode ?? t("noStation");
    case "typeRatings": return unique((values.typeRatings ?? []).map((r) => r.aircraftTypeCode)) || "—";
    case "customerAuths": return unique((values.customerAuths ?? []).map((r) => r.airlineCode)) || "—";
    case "nearestExpiry": return values.nearestExpiry ? <span className="whitespace-nowrap">{fullDay(values.nearestExpiry.date)} <span className="text-muted-foreground">{kind(values.nearestExpiry.kind)} {values.nearestExpiry.code}</span></span> : "—";
    default: {
      const v = values[col as "amelNo"];
      return !v ? "—" : v.value ? <span className="whitespace-nowrap">{v.value}{v.validTo && <span className="block text-xs text-muted-foreground">{t("validTo", { date: fullDay(v.validTo) })}</span>}</span> : <span className="text-muted-foreground">{t("awaitingQa")}</span>;
    }
  }
}
