"use client";

/** Production Plan import (prototype 21c): choose a file, see what the server found, confirm. Numbers are never edited here. */
import { useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { AlertTriangle, Check, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import * as api from "@/lib/api/roster-platform/manpower/api";
import { useManpower } from "@/lib/api/roster-platform/manpower/hooks";
import type * as T from "@/lib/api/roster-platform/manpower/types";
import { Checking, fieldClass } from "../../../flights/_shared/AssignBits";
import { useFlightNav } from "../../../flights/_shared/useFlightFilter";
import { Num, ReportTable } from "../../../reports/_shared/common";
import { Card, Field, Modal, Notice } from "../../../schedule/_shared/common";
import { Tag, fullDay, useDateTime, type Tone } from "../../../settings/_shared/common";
import { Check as Tick, Loaded, useHref } from "../../../staff/_shared/common";
import { AirlineTag } from "./TrendTab";
import { FileButton, signed, useMpLabel, useMpMenu, useMpSave, useParam, ym } from "./common";

const DIFF_TONE: Record<T.PlanDiff["kind"], Tone> = { NEW_CUSTOMER: "green", STATUS_CHANGE: "blue", VOLUME_CHANGE: "amber", REMOVED: "red", DATE_CHANGE: "grey" };

export function ImportPlan() {
  const t = useTranslations("RosterPlatform.manpower.import");
  const menu = useMpMenu();
  const href = useHref();
  const nav = useFlightNav();
  const picked = Number(useParam("import"));
  const status = useManpower(["plan-file-status"], api.getPlanFileStatus);
  const files = useManpower(["plan-files"], api.searchPlanFiles);
  const canImport = menu.canCreate && !!status.data?.canImport;
  const id = picked || null;
  const unfinished = status.data?.unfinishedImportId;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><Link href={href("/roster/manpower/planning?tab=trend")} className="text-sm font-medium text-primary hover:underline">‹ {t("back")}</Link><FileButton run={api.getImportTemplate}>{t("template")}</FileButton></div>
      <Notice>{t("rule")}</Notice>
      {canImport && !id && unfinished && <Notice tone="warn">{t("unfinished")} <button type="button" className="font-medium underline" onClick={() => nav({ import: String(unfinished) })}>{t("continue")}</button></Notice>}
      {canImport && (id ? <Review key={id} id={id} onClose={() => nav({ import: null })} /> : <Upload onDone={(n) => nav({ import: String(n) })} />)}
      <Loaded q={files}>{(list) => <History list={list} />}</Loaded>
    </div>
  );
}

function Steps({ at }: { at: number }) {
  const t = useTranslations("RosterPlatform.manpower.import.step");
  return <ol className="flex flex-wrap text-center text-xs sm:text-sm">{(["file", "check", "review", "confirm"] as const).map((s, i) => <li key={s} aria-current={i === at ? "step" : undefined} className={cn("flex-1 border-t-4 px-1 pt-1.5", i <= at ? "border-primary font-medium" : "border-muted text-muted-foreground")}>{i + 1}. {t(s)}</li>)}</ol>;
}

function Upload({ onDone }: { onDone: (id: number) => void }) {
  const t = useTranslations("RosterPlatform.manpower.import");
  const [file, setFile] = useState<File | null>(null);
  const [date, setDate] = useState("");
  const send = useMpSave(() => api.uploadPlanFile(file!, date), t("uploaded"));
  const pick = (f: File | null) => {
    setFile(f);
    const found = f?.name.match(/\d{4}-\d{2}-\d{2}/)?.[0];
    if (found) setDate(found);
  };
  return (
    <Card title={t("title")}>
      <Steps at={0} />
      <div className="grid gap-3 sm:grid-cols-2" onDragOver={(e) => e.preventDefault()} onDrop={(e) => (e.preventDefault(), pick(e.dataTransfer.files[0] ?? null))}>
        <Field label={t("file")} required><input type="file" accept=".xlsx" onChange={(e) => pick(e.target.files?.[0] ?? null)} className={cn(fieldClass, "h-auto py-1.5")} /></Field>
        <Field label={t("date")} required><input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={fieldClass} /></Field>
      </div>
      {file && <p className="text-sm text-muted-foreground">{file.name}</p>}
      <Button type="button" size="md" disabled={!file || !date || send.pending} onClick={() => send.save(undefined, (r) => onDone(r.importId))}>{t("upload")}</Button>
    </Card>
  );
}

function Review({ id, onClose }: { id: number; onClose: () => void }) {
  const t = useTranslations("RosterPlatform.manpower.import");
  const href = useHref();
  const menu = useMpMenu();
  const label = useMpLabel("importCheck");
  const pos = useTranslations("RosterPlatform.manpower.position");
  const [note, setNote] = useState("");
  const [seen, setSeen] = useState(false);
  const [rows, setRows] = useState(false);
  const q = useManpower(["import", id], () => api.getImport(id), { poll: (d) => d.status === "VALIDATING" || d.status === "UPLOADED" });
  const confirm = useMpSave(() => api.confirmImport(id, note.trim(), seen), t("done"));
  const cancel = useMpSave(() => api.cancelImport(id), t("cancelled"));
  return (
    <Loaded q={q}>
      {(d) => {
        if (d.status === "UPLOADED" || d.status === "VALIDATING") return <Card title={d.fileName}><Steps at={1} /><Checking /></Card>;
        if (d.status === "CONFIRMED") return <Card title={d.fileName}><Notice>{t("done")}</Notice><div className="flex gap-4 text-sm font-medium text-primary"><Link className="hover:underline" href={href("/roster/manpower/planning?tab=trend")}>{t("toTrend")}</Link><Link className="hover:underline" href={href("/roster/manpower/planning?tab=plan")}>{t("toPlan")}</Link><button type="button" className="hover:underline" onClick={onClose}>{t("another")}</button></div></Card>;
        if (d.status === "CANCELLED" || d.status === "EXPIRED") return <Card title={d.fileName}><Notice tone="warn">{t(d.status === "EXPIRED" ? "expired" : "cancelled")}</Notice><Button type="button" size="md" onClick={onClose}>{t("another")}</Button></Card>;
        const warn = d.validation.some((v) => v.severity === "WARN");
        return (
          <div className="space-y-4">
            <Steps at={d.status === "INVALID" ? 1 : 2} />
            <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
              <div className="space-y-4">
                <Card title={t("changes", { date: fullDay(d.effectiveLabel), before: d.baseVersion ? fullDay(d.baseVersion.effectiveLabel) : "—" })} action={<Button type="button" size="sm" variant="outline" onClick={() => setRows(true)}>{t("rows")}</Button>}>
                  <p className="text-xs text-muted-foreground">{t("fileLine", { name: d.fileName, count: d.rowCount, stations: d.stationCodes.join(", ") })}</p>
                  <DiffList diff={d.diff} />
                  {d.impact.length > 0 && <div className="rounded-md bg-muted/50 p-3 text-sm"><b>{t("impact")}</b><ul>{d.impact.map((i, n) => <li key={n}>{t("impactLine", { station: i.stationCode, delta: signed(i.delta), what: [pos(i.position), i.category, i.aircraftTypeCode].filter(Boolean).join(" "), month: ym(i.month) })}</li>)}</ul></div>}
                </Card>
                <ReportTable title={t("aog")} hint={t("aogHint")} head={[[t("airline")], [t("month")], [t("plan"), true], ["AOG", true], [t("diff"), true], [""]]}>
                  {d.aogComparison.map((a) => <tr key={`${a.airlineCode}${a.stationCode}${a.month}`}><td>{a.airlineCode} · {a.stationCode}</td><td>{ym(a.month)}</td><Num>{a.planFlights}</Num><Num>{a.aogFlights}</Num><Num>{a.diffPct}%</Num><td>{a.exceedsThreshold ? <Tag tone="red">{t("ask")}</Tag> : <Tag tone="green">{t("match")}</Tag>}</td></tr>)}
                </ReportTable>
              </div>
              <div className="space-y-4">
                <Card title={t("checks")}>
                  <ul className="space-y-1.5 text-sm">{d.validation.map((v, i) => { const [Icon, cls] = v.severity === "PASS" ? ([Check, "text-emerald-700"] as const) : v.severity === "WARN" ? ([AlertTriangle, "text-amber-700"] as const) : ([X, "text-red-700"] as const); return <li key={i} className="flex gap-2"><Icon className={cn("mt-0.5 h-4 w-4 shrink-0", cls)} aria-label={t(`severity.${v.severity}`)} /><span>{label(`${v.code}_${v.severity}`, v.params) !== `${v.code}_${v.severity}` ? label(`${v.code}_${v.severity}`, v.params) : label(v.code, v.params)}</span></li>; })}</ul>
                </Card>
                <Card title={t("confirmTitle")}>
                  {d.status === "INVALID" ? <><Notice tone="warn">{t("invalid")}</Notice><Button type="button" size="md" disabled={cancel.pending} onClick={() => cancel.save(undefined, onClose)}>{t("another")}</Button></> : (
                    <>
                      <Field label={t("note")}><textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} className={cn(fieldClass, "h-auto py-2")} /></Field>
                      {warn && <Tick checked={seen} onChange={setSeen}>{t("seen")}</Tick>}
                      <p className="text-xs text-muted-foreground">{t("audit")}</p>
                      <div className="flex flex-wrap gap-2">
                        <Button type="button" size="md" disabled={!menu.canCreate || !d.canConfirm || (warn && !seen) || confirm.pending} onClick={() => confirm.save(undefined)}>{t("confirm", { date: fullDay(d.effectiveLabel) })}</Button>
                        <Button type="button" size="md" variant="outline" color="destructive" disabled={cancel.pending} onClick={() => cancel.save(undefined, onClose)}>{t("cancel")}</Button>
                      </div>
                    </>
                  )}
                </Card>
              </div>
            </div>
            {rows && <RowsModal id={id} onClose={() => setRows(false)} />}
          </div>
        );
      }}
    </Loaded>
  );
}

function DiffList({ diff }: { diff: T.PlanDiff[] }) {
  const t = useTranslations("RosterPlatform.manpower.import");
  const status = useMpLabel("airlineStatus");
  if (!diff.length) return <p className="text-sm text-muted-foreground">{t("noChanges")}</p>;
  return (
    <ul className="divide-y divide-border text-sm">
      {diff.map((x, i) => (
        <li key={i} className="flex items-start gap-3 py-2">
          <Tag tone={DIFF_TONE[x.kind]}>{t(`kind.${x.kind}`)}</Tag>
          <div className="min-w-0 flex-1"><b>{x.airlineName}</b> {x.aogMismatch && <Tag tone="amber">{t("mismatch")}</Tag>}<span className="block text-xs text-muted-foreground">{[x.stationCode, x.aircraftTypeCode, x.fromStatus && x.toStatus ? `${status(x.fromStatus)} → ${status(x.toStatus)}` : x.toStatus && status(x.toStatus), x.after !== undefined && t(`unit.${x.unit}`, { value: x.before !== undefined ? `${x.before} → ${x.after}` : x.after }), t("since", { month: ym(x.monthFrom) })].filter(Boolean).join(" · ")}</span></div>
          <span className={cn("tabular-nums", x.deltaFlights < 0 && "text-red-700")}>{signed(x.deltaFlights)}</span>
        </li>
      ))}
    </ul>
  );
}

function RowsModal({ id, onClose }: { id: number; onClose: () => void }) {
  const t = useTranslations("RosterPlatform.manpower.import");
  const [f, setF] = useState({ airlineCode: "", month: "" });
  const q = useManpower(["import-rows", id, f], () => api.searchImportRows(id, { airlineCode: f.airlineCode.trim() || undefined, month: f.month || undefined }), { keep: true });
  return (
    <Modal wide title={t("rows")} description={t("rowsHint")} onClose={onClose}>
      <div className="flex flex-wrap gap-2"><input aria-label={t("airline")} placeholder={t("airline")} value={f.airlineCode} onChange={(e) => setF({ ...f, airlineCode: e.target.value.toUpperCase() })} className={cn(fieldClass, "w-32")} /><input type="month" aria-label={t("month")} value={f.month} onChange={(e) => setF({ ...f, month: e.target.value })} className={cn(fieldClass, "w-40")} /></div>
      <Loaded q={q}>{(list) => <ReportTable title="" head={[[t("row")], [t("airline")], [t("station")], [t("type")], [t("status")], [t("month")], [t("flights"), true]]}>{list.map((r) => <tr key={r.rowNo}><td>{r.rowNo}</td><td>{r.airlineName}</td><td>{r.stationCode}</td><td>{r.aircraftTypeCode}</td><td><AirlineTag status={r.airlineStatus} /></td><td>{ym(r.month)}</td><Num>{r.flights}</Num></tr>)}</ReportTable>}</Loaded>
    </Modal>
  );
}

function History({ list }: { list: T.PlanFileVersion[] }) {
  const t = useTranslations("RosterPlatform.manpower.import");
  const at = useDateTime();
  const [open, setOpen] = useState<T.PlanFileVersion | null>(null);
  return (
    <>
      <ReportTable title={t("history")} head={[[t("version")], [t("by")], [t("summary")], [""]]}>
        {list.map((v) => (
          <tr key={v.versionId}>
            <td><b className="font-medium">{fullDay(v.effectiveLabel)}</b> {v.status === "ACTIVE" && <Tag tone="green">{t("inUse")}</Tag>}</td>
            <td>{v.importedByName}<span className="block text-xs text-muted-foreground">{at(v.importedAt)}</span></td>
            <td>{t("counts", { fresh: v.changeSummary.newCustomers, status: v.changeSummary.statusChanges, volume: v.changeSummary.volumeChanges, removed: v.changeSummary.removed })}{v.note && <span className="block text-xs text-muted-foreground">{v.note}</span>}</td>
            <td className="text-right"><span className="inline-flex gap-2"><Button type="button" size="sm" variant="outline" onClick={() => setOpen(v)}>{t("view")}</Button><FileButton run={() => api.getPlanFileLink(v.versionId)}>{t("download")}</FileButton></span></td>
          </tr>
        ))}
      </ReportTable>
      {open && <VersionModal v={open} onClose={() => setOpen(null)} />}
    </>
  );
}
function VersionModal({ v, onClose }: { v: T.PlanFileVersion; onClose: () => void }) {
  const q = useManpower(["plan-file", v.versionId], () => api.getPlanFile(v.versionId));
  return <Modal title={fullDay(v.effectiveLabel)} description={v.fileName} onClose={onClose}><Loaded q={q}>{(d) => <DiffList diff={d.diff} />}</Loaded></Modal>;
}
