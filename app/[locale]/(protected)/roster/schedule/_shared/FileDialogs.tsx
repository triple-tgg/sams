"use client";

/** CSV import and the Export window (prototype 25f). */
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Copy, Download, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { CheckResultPanel, useRosterContext } from "@/components/roster";
import { isRosterMock } from "@/lib/api/roster-platform/common/client";
import { createExport, importCsv, resetCalendarFeed } from "@/lib/api/roster-platform/schedule/api";
import { useCalendarFeed, useExportJob, usePeriod, useScheduleWrite } from "@/lib/api/roster-platform/schedule/hooks";
import type { ExportRequest, ExportType, GridPeriod, GroupBy, ImportResult, Position, VersionSelector } from "@/lib/api/roster-platform/schedule/types";
import { csvText, isDate, rangeLabel } from "@/lib/roster/schedule/grid";
import { stationToday } from "@/lib/roster/time";
import { EMPTY_REASON, ReasonPicker, fieldClass, useReasonValid } from "../../flights/_shared/AssignBits";
import { CancelButton, Field, Modal, Notice, downloadText, useScheduleError } from "./common";

const BAD = (s: string) => s !== "OK" && s !== "WARN";

export function ImportDialog({ periodId, versionNo, sample, nameOf, onClose }: { periodId: number; versionNo: number; sample: { employeeNo: string; date: string }; nameOf: (id: number) => string; onClose: () => void }) {
  const t = useTranslations("RosterPlatform.schedule.import");
  const showError = useScheduleError();
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [onlyIssues, setOnlyIssues] = useState(true);
  const [reason, setReason] = useState(EMPTY_REASON);
  const reasonOk = useReasonValid("ROSTER_EDIT", reason);
  const check = useScheduleWrite((v: { file: File; dryRun: boolean }) => importCsv(periodId, v.file, { dryRun: v.dryRun, expectedVersionNo: versionNo, warnOverride: !v.dryRun && hasWarn ? { reasonCode: reason.code, text: reason.text?.trim() || undefined } : undefined }));
  const hasWarn = !!result?.byStaff.some((b) => b.status === "WARNED");
  const savable = result ? result.rows.filter((r) => !BAD(r.status) && r.code !== "L").length : 0;
  const rows = result?.rows.filter((r) => !onlyIssues || r.status !== "OK") ?? [];

  const pick = (f: File | undefined) => {
    if (!f) return;
    setFile(f);
    setResult(null);
    check.mutate({ file: f, dryRun: true }, { onSuccess: setResult, onError: (e) => { setFile(null); showError(e); } });
  };
  return (
    <Modal
      wide
      title={t("title")}
      description={t("perPerson")}
      onClose={onClose}
      footer={
        <>
          <CancelButton onClick={onClose} />
          {result && (
            <Button
              type="button"
              size="md"
              disabled={!savable || check.isPending || (hasWarn && !reasonOk)}
              onClick={() => file && check.mutate({ file, dryRun: false }, { onSuccess: (r) => { toast.success(t("saved", { count: r.totals.saved })); onClose(); }, onError: showError })}
            >
              {t("save", { staff: result.totals.staffPassed, rows: savable })}
            </Button>
          )}
        </>
      }
    >
      <label
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          pick(e.dataTransfer.files[0]);
        }}
        className="flex cursor-pointer flex-col items-center gap-1 rounded-lg border-2 border-dashed border-border px-4 py-6 text-center text-sm focus-within:border-primary hover:bg-muted/50"
      >
        {check.isPending ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> : <span className="font-medium">{file?.name ?? t("drop")}</span>}
        <span className="text-xs text-muted-foreground">{t("format")}</span>
        <input type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
      </label>
      <button type="button" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline" onClick={() => downloadText("roster-template.csv", csvText([["employeeNo", "date", "code"], [sample.employeeNo, sample.date, "D"]]))}>
        <Download className="h-3.5 w-3.5" aria-hidden="true" /> {t("template")}
      </button>
      {result && (
        <>
          <p className="text-sm font-semibold">{t("totals", result.totals)}</p>
          {result.byStaff.filter((b) => b.status !== "PASSED").map((b) => (
            <details key={b.staffId} className="rounded-md border border-border p-2 text-sm">
              <summary className={cn("cursor-pointer font-medium", b.status === "FAILED" ? "text-red-700" : "text-amber-800")}>{nameOf(b.staffId)} · {b.employeeNo} · {t(`staff.${b.status}`)}</summary>
              <CheckResultPanel result={b.checkResult} className="mt-2" />
            </details>
          ))}
          <div className="flex items-center justify-between text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" checked={onlyIssues} onChange={(e) => setOnlyIssues(e.target.checked)} />{t("onlyIssues")}</label>
            <button type="button" className="font-medium text-primary hover:underline" onClick={() => downloadText("import-result.csv", csvText([["line", "employeeNo", "date", "code", "status"], ...result.rows.map((r) => [r.line, r.employeeNo, r.date, r.code, r.status])]))}>{t("downloadResult")}</button>
          </div>
          {rows.length > 0 && (
            <div className="max-h-56 overflow-auto rounded-md border border-border">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-muted text-left text-xs"><tr>{(["line", "employeeNo", "date", "code", "status"] as const).map((h) => <th key={h} className="px-2 py-1">{t(`col.${h}`)}</th>)}</tr></thead>
                <tbody>
                  {rows.slice(0, 200).map((r) => (
                    <tr key={r.line} className="border-t border-border"><td className="px-2">{r.line}</td><td className="px-2">{r.employeeNo}</td><td className="px-2">{r.date}</td><td className="px-2">{r.code}</td><td className={cn("px-2", BAD(r.status) && "text-red-700")}>{t(`status.${r.status}`)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {hasWarn && <ReasonPicker context="ROSTER_EDIT" value={reason} onChange={setReason} />}
        </>
      )}
    </Modal>
  );
}

const FORMATS: Record<ExportType, ExportRequest["format"][]> = { ROSTER: ["XLSX", "PDF"], PERSON_SUMMARY: ["XLSX"], HR_DATA: ["XLSX", "CSV"] };
type Choice = ExportType | "CALENDAR";

export function ExportDialog({ from: from0, to: to0, groupBy, positions, period, initial = "ROSTER", onClose }: { from: string; to: string; groupBy: GroupBy; positions: Position[]; period: GridPeriod | null; initial?: Choice; onClose: () => void }) {
  const t = useTranslations("RosterPlatform.schedule.export");
  const { stationCode, me, timezone } = useRosterContext();
  const showError = useScheduleError();
  const detail = usePeriod(period?.periodId);
  const [type, setType] = useState<Choice>(initial);
  const [format, setFormat] = useState<ExportRequest["format"]>("XLSX");
  const [paper, setPaper] = useState<"A4" | "A3">("A3");
  const [from, setFrom] = useState(from0);
  const [to, setTo] = useState(to0);
  const [pos, setPos] = useState<Position[]>(positions.length ? positions : ["CS", "MECH"]);
  const [hoursMode, setHoursMode] = useState<ExportRequest["hours"]>("PLAN_AND_ACTUAL");
  const [language, setLanguage] = useState<"en" | "th">("en");
  const [version, setVersion] = useState<VersionSelector>(period?.publishedVersion ? "PUBLISHED" : "WORKING");
  const [jobId, setJobId] = useState<number | null>(null);
  const job = useExportJob(jobId);
  const feed = useCalendarFeed(type === "CALENDAR");
  const reset = useScheduleWrite(resetCalendarFeed);
  const start = useScheduleWrite(createExport);
  const done = useRef<number | null>(null);

  // Opens the file once, when the server has finished it
  useEffect(() => {
    if (!jobId || done.current === jobId || !job.data) return;
    if (job.data.status === "READY") {
      done.current = jobId;
      if (isRosterMock()) toast.info(t("mock", { file: job.data.fileName ?? "" }));
      else if (job.data.downloadUrl) window.location.assign(job.data.downloadUrl);
      onClose();
    } else if (job.data.status === "FAILED" || job.data.status === "EXPIRED") {
      done.current = jobId;
      toast.error(t("failed"));
      setJobId(null);
    }
  }, [job.data, jobId, onClose, t]);

  const choices: Choice[] = ["ROSTER", "PERSON_SUMMARY", ...(detail.data?.myPermissions.canExportHr ? ["HR_DATA" as const] : []), ...(me?.user.staffId ? ["CALENDAR" as const] : [])];
  const isFile = type !== "CALENDAR";
  const fmt = isFile && FORMATS[type].includes(format) ? format : "XLSX";
  const valid = isDate(from) && isDate(to) && from <= to && pos.length > 0;
  const notClosed = isDate(to) && to >= stationToday(timezone);
  const busy = start.isPending || (!!jobId && !job.isError);

  return (
    <Modal
      wide
      title={t("title")}
      onClose={onClose}
      footer={
        isFile ? (
          <>
            <CancelButton onClick={onClose} />
            <Button
              type="button"
              size="md"
              disabled={!valid || busy}
              onClick={() =>
                start.mutate(
                  { type, format: fmt, ...(fmt === "PDF" ? { pdf: { paper, orientation: "LANDSCAPE" as const } } : {}), stationCode: stationCode ?? "", from, to, teamIds: [], positions: pos, hours: hoursMode, groupBy, versionSelector: version, language },
                  { onSuccess: (j) => setJobId(j.exportId), onError: showError },
                )
              }
            >
              {busy && <Loader2 className="mr-1 h-4 w-4 animate-spin" aria-hidden="true" />}
              {busy ? t("working") : t("run", { format: fmt })}
            </Button>
          </>
        ) : (
          <CancelButton onClick={onClose} />
        )
      }
    >
      <fieldset className="grid gap-2 sm:grid-cols-2">
        <legend className="mb-1 text-sm font-semibold">{t("choose")}</legend>
        {choices.map((c) => (
          <label key={c} className={cn("flex cursor-pointer gap-2 rounded-md border p-3 text-sm", type === c ? "border-primary bg-primary/5" : "border-border")}>
            <input type="radio" name="export-type" checked={type === c} onChange={() => setType(c)} className="mt-1" />
            <span><b className="font-semibold">{t(`type.${c}.title`)}</b><span className="block text-xs text-muted-foreground">{t(`type.${c}.detail`)}</span></span>
          </label>
        ))}
      </fieldset>
      {isFile ? (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label={t("from")}><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={fieldClass} /></Field>
            <Field label={t("to")}><input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} className={fieldClass} /></Field>
            <Field label={t("position")}>
              <select value={pos.length === 1 ? pos[0] : "ALL"} onChange={(e) => setPos(e.target.value === "ALL" ? ["CS", "MECH"] : [e.target.value as Position])} className={fieldClass}>
                <option value="ALL">CS + Mech</option><option value="CS">CS</option><option value="MECH">Mech</option>
              </select>
            </Field>
            <Field label={t("hours")}>
              <select value={hoursMode} onChange={(e) => setHoursMode(e.target.value as ExportRequest["hours"])} className={fieldClass}>
                {(["PLAN_AND_ACTUAL", "PLAN", "ACTUAL"] as const).map((h) => <option key={h} value={h}>{t(`hoursMode.${h}`)}</option>)}
              </select>
            </Field>
            <Field label={t("format")}>
              <select value={fmt} onChange={(e) => setFormat(e.target.value as ExportRequest["format"])} className={fieldClass}>{FORMATS[type].map((f) => <option key={f}>{f}</option>)}</select>
            </Field>
            {fmt === "PDF" && <Field label={t("paper")}><select value={paper} onChange={(e) => setPaper(e.target.value as "A4" | "A3")} className={fieldClass}><option>A3</option><option>A4</option></select></Field>}
            <Field label={t("language")}><select value={language} onChange={(e) => setLanguage(e.target.value as "en" | "th")} className={fieldClass}><option value="en">English</option><option value="th">ไทย</option></select></Field>
            {period?.publishedVersion && period.publishedVersion !== period.currentVersion && (
              <Field label={t("version")}><select value={String(version)} onChange={(e) => setVersion(e.target.value as VersionSelector)} className={fieldClass}><option value="PUBLISHED">{t("published")}</option><option value="WORKING">{t("workingDraft")}</option></select></Field>
            )}
          </div>
          {notClosed && <Notice tone="warn">{t("notClosed")}</Notice>}
          {valid && (
            <p className="rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">
              {t("header", { station: stationCode ?? "", range: rangeLabel(from, to), version: version === "PUBLISHED" ? (period?.publishedVersion ?? 1) : (period?.currentVersion ?? 1), name: me?.user.nameEn ?? "" })}
            </p>
          )}
          {job.isError && <Notice tone="warn">{t("failed")}</Notice>}
        </>
      ) : (
        <div className="space-y-3 text-sm">
          <p>{t("calendarHelp")}</p>
          <div className="flex gap-2">
            <input readOnly value={feed.data?.feedUrl ?? ""} aria-label={t("calendarLink")} className={fieldClass} />
            <Button type="button" size="md" variant="outline" disabled={!feed.data} onClick={() => navigator.clipboard.writeText(feed.data!.feedUrl).then(() => toast.success(t("copied")), () => toast.error(t("copyFailed")))}>
              <Copy className="h-4 w-4" aria-hidden="true" /><span className="sr-only">{t("copy")}</span>
            </Button>
          </div>
          <Button type="button" size="sm" variant="outline" color="destructive" disabled={reset.isPending} onClick={() => window.confirm(t("resetConfirm")) && reset.mutate(undefined, { onSuccess: () => toast.success(t("resetDone")), onError: showError })}>{t("reset")}</Button>
        </div>
      )}
    </Modal>
  );
}
