"use client";

/** Export a report (R-14), send it on a schedule (R-17, R-18) and the list of saved reports (R-16, R-19). */
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Bookmark } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useRosterContext } from "@/components/roster";
import { isRosterMock } from "@/lib/api/roster-platform/common/client";
import * as api from "@/lib/api/roster-platform/reports/api";
import { useReport, useReportWrite } from "@/lib/api/roster-platform/reports/hooks";
import type * as T from "@/lib/api/roster-platform/reports/types";
import { useExportJob } from "@/lib/api/roster-platform/schedule/hooks";
import { addDays, addMonths } from "@/lib/roster/schedule/grid";
import { fieldClass } from "../../flights/_shared/AssignBits";
import { CancelButton, Field, Modal, Segmented } from "../../schedule/_shared/common";
import { Chips, ConfirmModal, EditButton } from "../../settings/_shared/common";
import { Loaded, useHref, useStaffError, useStationScope } from "../../staff/_shared/common";

type Format = T.ReportExport["format"];
type Lang = T.ReportExport["lang"];
const FORMATS: Format[] = ["XLSX", "CSV", "PDF"];

function FormatFields({ format, lang, onFormat, onLang }: { format: Format; lang: Lang; onFormat: (f: Format) => void; onLang: (l: Lang) => void }) {
  const t = useTranslations("RosterPlatform.reports.dialog");
  return (
    <div className="flex flex-wrap gap-4">
      <div className="space-y-1 text-sm"><div className="font-medium">{t("format")}</div><Segmented label={t("format")} value={format} options={FORMATS.map((f) => ({ value: f, label: f }))} onChange={onFormat} /></div>
      <div className="space-y-1 text-sm"><div className="font-medium">{t("language")}</div><Segmented label={t("language")} value={lang} options={[{ value: "en", label: "English" }, { value: "th", label: "ไทย" }]} onChange={onLang} /></div>
    </div>
  );
}

export function ExportDialog({ code, filter, onClose }: { code: T.ReportCode; filter: object; onClose: () => void }) {
  const t = useTranslations("RosterPlatform.reports.dialog");
  const tr = useTranslations("RosterPlatform.reports");
  const onError = useStaffError();
  const { me, timeDisplay: shown } = useRosterContext();
  // Executives always get short names (PDPA); the server enforces it too
  const shortOnly = !!me?.roles.length && me.roles.every((r) => r.role === "EXECUTIVE");
  const [format, setFormat] = useState<Format>("XLSX");
  const [lang, setLang] = useState<Lang>("en");
  const [time, setTime] = useState(shown);
  const [names, setNames] = useState<"FULL" | "SHORT">(shortOnly ? "SHORT" : "FULL");
  const [jobId, setJobId] = useState<number | null>(null);
  const start = useReportWrite(api.createReportExport);
  const job = useExportJob(jobId);
  const done = useRef<number | null>(null);

  // Opens the file once, when the server has finished it
  useEffect(() => {
    if (!jobId || done.current === jobId) return;
    const status = job.isError ? "FAILED" : job.data?.status;
    if (status === "READY") {
      done.current = jobId;
      if (isRosterMock()) toast.info(t("mock", { file: job.data?.fileName ?? "" }));
      else if (job.data?.downloadUrl) window.location.assign(job.data.downloadUrl);
      onClose();
    } else if (status === "FAILED" || status === "EXPIRED") {
      done.current = jobId;
      toast.error(t("failed"));
      setJobId(null);
    }
  }, [jobId, job.data, job.isError, onClose, t]);

  const busy = start.isPending || !!jobId;
  const go = () => start.mutate({ reportCode: code, filter, format, lang, timeDisplay: time, nameDisplay: names }, { onError, onSuccess: (r) => setJobId(r.exportId) });
  return (
    <Modal title={t("exportTitle")} description={tr(`code.${code}`)} onClose={onClose} footer={<><CancelButton onClick={onClose} /><Button type="button" size="md" disabled={busy} onClick={go}>{busy ? t("working") : t("exportNow")}</Button></>}>
      <FormatFields format={format} lang={lang} onFormat={setFormat} onLang={setLang} />
      <div className="flex flex-wrap gap-4">
        <div className="space-y-1 text-sm"><div className="font-medium">{t("time")}</div><Segmented label={t("time")} value={time} options={[{ value: "LT", label: "LT" }, { value: "UTC", label: "UTC" }]} onChange={setTime} /></div>
        {!shortOnly && <div className="space-y-1 text-sm"><div className="font-medium">{t("names")}</div><Segmented label={t("names")} value={names} options={(["FULL", "SHORT"] as const).map((v) => ({ value: v, label: t(`name.${v}`) }))} onChange={setNames} /></div>}
      </div>
      <p className="text-xs text-muted-foreground">{t("logged")}</p>
    </Modal>
  );
}

const ROLES = ["PLANNER", "STATION_MANAGER", "QA", "HR", "TRAINING", "COMMERCIAL", "EXECUTIVE", "COMPLIANCE"];
export function ScheduleDialog({ code, filter, edit, onClose }: { code: T.ReportCode; filter: Omit<T.ReportFilter, "period">; edit?: T.Subscription; onClose: () => void }) {
  const t = useTranslations("RosterPlatform.reports.dialog");
  const tr = useTranslations("RosterPlatform.reports");
  const role = useTranslations("RosterPlatform.settings.roleName");
  const onError = useStaffError();
  const { timezone } = useRosterContext();
  const save = useReportWrite(api.saveSubscription);
  const s = edit?.schedule;
  const [name, setName] = useState(edit?.name ?? "");
  const [kind, setKind] = useState<"MONTHLY" | "WEEKLY">(s?.kind ?? "MONTHLY");
  const [day, setDay] = useState(s?.kind === "MONTHLY" ? s.dayOfMonth : 1);
  const [dow, setDow] = useState(s?.kind === "WEEKLY" ? s.dayOfWeek : 1);
  const [time, setTime] = useState(s?.time ?? "08:00");
  const periods: T.RelativePeriod[] = code === "AUDIT_LOG" ? ["LAST_7_DAYS", "LAST_MONTH"] : ["LAST_MONTH", "LAST_6_MONTHS"];
  const [relative, setRelative] = useState<T.RelativePeriod>(edit?.filter.relative ?? periods[1]);
  const [roles, setRoles] = useState<string[]>(edit?.recipients.roles ?? []);
  const [format, setFormat] = useState<Format>(edit?.format ?? "PDF");
  const [lang, setLang] = useState<Lang>(edit?.lang ?? "en");
  const at = { time, timezone: s?.timezone ?? timezone };
  const go = () =>
    save.mutate(
      { id: edit?.id, rowVersion: edit?.rowVersion, name: name.trim(), reportCode: code, filter: { ...filter, relative }, schedule: kind === "MONTHLY" ? { kind, dayOfMonth: day, ...at } : { kind, dayOfWeek: dow, ...at }, recipients: { roles }, format, lang, isActive: edit?.isActive ?? true },
      { onError, onSuccess: () => { toast.success(t("saved")); onClose(); } },
    );
  return (
    <Modal title={edit ? t("editTitle") : t("scheduleTitle")} description={tr(`code.${code}`)} onClose={onClose} footer={<><CancelButton onClick={onClose} /><Button type="button" size="md" disabled={save.isPending || !name.trim() || !roles.length || !time} onClick={go}>{t("save")}</Button></>}>
      <Field label={t("nameLabel")} required><input value={name} maxLength={100} onChange={(e) => setName(e.target.value)} className={fieldClass} /></Field>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label={t("often")}><select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className={fieldClass}><option value="MONTHLY">{t("monthly")}</option><option value="WEEKLY">{t("weekly")}</option></select></Field>
        {kind === "MONTHLY"
          ? <Field label={t("day")}><select value={day} onChange={(e) => setDay(Number(e.target.value))} className={fieldClass}>{Array.from({ length: 28 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select></Field>
          : <Field label={t("day")}><select value={dow} onChange={(e) => setDow(Number(e.target.value))} className={fieldClass}>{[1, 2, 3, 4, 5, 6, 7].map((d) => <option key={d} value={d}>{t(`dow.${d}`)}</option>)}</select></Field>}
        <Field label={t("at", { zone: at.timezone })}><input type="time" value={time} onChange={(e) => setTime(e.target.value)} className={fieldClass} /></Field>
      </div>
      <Field label={t("covers")}><select value={relative} onChange={(e) => setRelative(e.target.value as T.RelativePeriod)} className={fieldClass}>{periods.map((p) => <option key={p} value={p}>{t(`relative.${p}`)}</option>)}</select></Field>
      <div className="space-y-1 text-sm"><div className="font-medium">{t("to")} <span className="text-red-600">*</span></div><Chips label={t("to")} options={ROLES.map((r) => ({ value: r, label: role(r) }))} value={roles} onChange={setRoles} /></div>
      <FormatFields format={format} lang={lang} onFormat={setFormat} onLang={setLang} />
      <p className="text-xs text-muted-foreground">{t("linkOnly")}</p>
    </Modal>
  );
}

const PATH: Record<T.ReportCode, string> = { COVERAGE_SLA: "coverage", OT_HOURS: "ot", OT_BY_PERSON: "ot?view=people", OT_PERSON_DETAIL: "ot?view=people", HR_PAYROLL: "ot?view=people", FAIRNESS: "fairness", FATIGUE: "fatigue", QUALIFICATIONS: "qualifications", AUDIT_LOG: "audit" };

export function SavedReports({ canEdit }: { canEdit: boolean }) {
  const t = useTranslations("RosterPlatform.reports");
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(true)}><Bookmark className="mr-1 h-4 w-4" aria-hidden="true" />{t("saved")}</Button>
      {open && <SavedDialog canEdit={canEdit} onClose={() => setOpen(false)} />}
    </>
  );
}
function SavedDialog({ canEdit, onClose }: { canEdit: boolean; onClose: () => void }) {
  const t = useTranslations("RosterPlatform.reports");
  const td = useTranslations("RosterPlatform.reports.dialog");
  const router = useRouter();
  const href = useHref();
  const onError = useStaffError();
  const { me } = useRosterContext();
  const { today } = useStationScope();
  const q = useReport(["subscriptions"], api.searchSubscriptions);
  const remove = useReportWrite(api.deleteSubscription);
  const [edit, setEdit] = useState<T.Subscription | null>(null);
  const [del, setDel] = useState<T.Subscription | null>(null);
  const openReport = (s: T.Subscription) => {
    const [path, query] = PATH[s.reportCode].split("?");
    const p = new URLSearchParams(query);
    const f = s.filter;
    const month = (n: number) => addMonths(`${today.slice(0, 7)}-01`, n);
    if (s.reportCode === "AUDIT_LOG") {
      p.set("dfrom", f.relative === "LAST_MONTH" ? month(-1) : addDays(today, -6));
      p.set("dto", f.relative === "LAST_MONTH" ? addDays(month(0), -1) : today);
    } else {
      p.set("from", month(f.relative === "LAST_MONTH" ? -1 : -5).slice(0, 7));
      p.set("to", month(f.relative === "LAST_MONTH" ? -1 : 0).slice(0, 7));
    }
    p.set("station", f.stationCodes?.length === 1 ? f.stationCodes[0] : "ALL");
    if (f.positions?.length === 1) p.set("pos", f.positions[0]);
    if (f.airlineCodes?.length) p.set("airline", f.airlineCodes[0]);
    if (f.teamIds?.length) p.set("team", String(f.teamIds[0]));
    if (f.qualificationKinds?.length) p.set("kind", f.qualificationKinds[0]);
    onClose();
    router.push(href(`/roster/reports/${path}?${p}`));
  };
  const when = (s: T.Subscription["schedule"]) => (s.kind === "MONTHLY" ? td("everyMonth", { day: s.dayOfMonth, time: s.time }) : td("everyWeek", { day: td(`dow.${s.dayOfWeek}`), time: s.time }));
  if (edit) {
    const { relative, ...filter } = edit.filter;
    return <ScheduleDialog code={edit.reportCode} filter={filter} edit={edit} onClose={() => setEdit(null)} />;
  }
  if (del) return <ConfirmModal title={td("deleteTitle")} description={del.name} confirm={td("delete")} danger pending={remove.isPending} onClose={() => setDel(null)} onConfirm={() => remove.mutate(del.id, { onError, onSuccess: () => { toast.success(td("deleted")); setDel(null); } })} />;
  return (
    <Modal title={t("saved")} onClose={onClose}>
      <Loaded q={q} rows={2}>
        {(list) => !list.length ? <p className="text-sm text-muted-foreground">{td("none")}</p> : (
          <ul className="divide-y divide-border text-sm">
            {list.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span><button type="button" className="font-medium text-primary hover:underline" onClick={() => openReport(s)}>{s.name}</button><span className="block text-xs text-muted-foreground">{t(`code.${s.reportCode}`)} · {when(s.schedule)} · {s.ownerName}</span></span>
                {canEdit && s.ownerId === me?.user.userId && <span className="flex gap-1"><EditButton onClick={() => setEdit(s)} /><Button type="button" size="sm" variant="outline" color="destructive" onClick={() => setDel(s)}>{td("delete")}</Button></span>}
              </li>
            ))}
          </ul>
        )}
      </Loaded>
    </Modal>
  );
}
