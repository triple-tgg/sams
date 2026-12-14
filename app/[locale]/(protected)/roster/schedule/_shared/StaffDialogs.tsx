"use client";

/** Training (book a course, or in-station) and temporary rotation to another station. */
import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { CheckResultPanel, useRosterContext } from "@/components/roster";
import type { OverrideReason } from "@/lib/api/roster-platform/common/types";
import { bookTraining, cancelRotation, cancelTrainingBooking, createRotation, createTrainingBlock, updateRotation } from "@/lib/api/roster-platform/schedule/api";
import { usePeriod, useRotations, useScheduleWrite, useTrainingBookings } from "@/lib/api/roster-platform/schedule/hooks";
import type { PersonRow } from "@/lib/api/roster-platform/schedule/types";
import { addDays, dayMonth, fullDate, isDate, monthEnd, monthStart } from "@/lib/roster/schedule/grid";
import { Checking, EMPTY_REASON, ReasonPicker, cleanReason, fieldClass, useGuardedSave, useReasonValid } from "../../flights/_shared/AssignBits";
import { CancelButton, Field, Modal, Notice, Segmented, useDryRun, useScheduleError } from "./common";
import { useEditReason } from "./EditDialogs";

// TODO(roster): the course list comes from the Training system once its lookup exists (api-spec/02 §7.1)
const COURSES = ["HF", "EWIS", "SMS", "FTS", "TYPE"];
const errorText = (e: unknown) => (e instanceof Error ? e.message : "");

export function TrainingDialog({ periodId, row, date, rows, nameOf, onClose }: { periodId: number; row: PersonRow; date: string; rows: PersonRow[]; nameOf: (id: number) => string; onClose: () => void }) {
  const t = useTranslations("RosterPlatform.schedule.training");
  const { stationCode } = useRosterContext();
  const station = stationCode ?? "";
  const showError = useScheduleError();
  const reason = useEditReason(periodId);
  const [kind, setKind] = useState<"course" | "station">("course");
  const [course, setCourse] = useState(COURSES[0]);
  const [topic, setTopic] = useState("");
  const [days, setDays] = useState(1);
  const [people, setPeople] = useState<number[]>([row.staff.staffId]);
  const [allDay, setAllDay] = useState(true);
  const [start, setStart] = useState("13:00");
  const [end, setEnd] = useState("15:00");
  const [cancelId, setCancelId] = useState<number | null>(null);
  const bookings = useTrainingBookings(station, row.staff.staffId, monthStart(date), monthEnd(date));

  const isCourse = kind === "course";
  const partDay = !isCourse || !allDay;
  const ready = (!partDay || (!!start && end > start)) && (isCourse || (topic.trim() !== "" && people.length > 0)) && days > 0;
  const send = (dryRun: boolean, overrideReasons: OverrideReason[] = []) => {
    const common = { dryRun, stationCode: station, reason: reason.value, overrideReasons };
    return isCourse
      ? bookTraining({ ...common, staffId: row.staff.staffId, courseCode: course, dates: Array.from({ length: days }, (_, i) => addDays(date, i)), start: allDay ? null : start, end: allDay ? null : end })
      : createTrainingBlock({ ...common, staffIds: people, topic: topic.trim(), date, start, end });
  };
  // The topic text does not change the check
  const dry = useDryRun(["training", station, kind, row.staff.staffId, date, days, allDay, start, end, people], () => send(true), ready);
  const check = dry.data?.checkResult;
  const write = useScheduleWrite((r: OverrideReason[]) => send(false, r));
  const guard = useGuardedSave(check, (r) => write.mutate(r, { onSuccess: () => { toast.success(t(isCourse ? "booked" : "added")); onClose(); }, onError: showError }), write.isPending);

  return (
    <Modal
      title={t("title", { name: row.staff.shortName })}
      description={fullDate(date)}
      onClose={onClose}
      footer={
        <>
          <CancelButton onClick={onClose} />
          <Button type="button" size="md" disabled={!ready || !check || ["CANNOT_SAVE", "SEND_FOR_APPROVAL"].includes(guard.action) || !reason.ok || write.isPending} onClick={guard.start}>
            {t(isCourse ? "book" : "add")}
          </Button>
        </>
      }
    >
      <Segmented label={t("kind")} value={kind} onChange={setKind} options={[{ value: "course", label: t("course") }, { value: "station", label: t("inStation") }]} />
      {isCourse ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("course")}>
            <select value={course} onChange={(e) => setCourse(e.target.value)} className={fieldClass}>
              {COURSES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </Field>
          <Field label={t("days")}>
            <input type="number" min={1} max={14} value={days} onChange={(e) => setDays(Math.min(14, Math.max(1, Number(e.target.value) || 1)))} className={fieldClass} />
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} /> {t("allDay")}
          </label>
        </div>
      ) : (
        <>
          <Field label={t("topic")} required>
            <input value={topic} onChange={(e) => setTopic(e.target.value)} className={fieldClass} maxLength={100} />
          </Field>
          <fieldset>
            <legend className="text-sm font-medium">{t("people", { count: people.length })}</legend>
            <div className="mt-1 grid max-h-40 grid-cols-2 gap-1 overflow-y-auto rounded-md border border-border p-2 text-sm">
              {rows.map((r) => (
                <label key={r.staff.staffId} className="flex items-center gap-1.5">
                  <input type="checkbox" checked={people.includes(r.staff.staffId)} onChange={() => setPeople((p) => (p.includes(r.staff.staffId) ? p.filter((x) => x !== r.staff.staffId) : [...p, r.staff.staffId]))} />
                  {r.staff.shortName} <span className="text-xs text-muted-foreground">{r.staff.employeeNo}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </>
      )}
      {partDay && (
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("start")}><input type="time" value={start} onChange={(e) => setStart(e.target.value)} className={fieldClass} /></Field>
          <Field label={t("end")}><input type="time" value={end} onChange={(e) => setEnd(e.target.value)} className={fieldClass} /></Field>
        </div>
      )}
      {ready && (dry.isError ? <Notice tone="warn">{errorText(dry.error)}</Notice> : dry.isFetching ? <Checking /> : <CheckResultPanel result={check} staffName={nameOf} />)}
      {reason.field}
      {isCourse && <p className="text-xs text-muted-foreground">{t("pendingHint")}</p>}
      {(bookings.data?.length ?? 0) > 0 && (
        <div className="border-t border-border pt-3">
          <p className="text-sm font-semibold">{t("existing")}</p>
          {bookings.data!.map((b) => (
            <div key={b.bookingId} className="flex items-center justify-between gap-2 py-1 text-sm">
              <span>{b.courseCode} · {b.dates.map(dayMonth).join(", ")}{b.start ? ` ${b.start}–${b.end}` : ""} · {t(`status.${b.status}`)}</span>
              <Button type="button" size="sm" variant="outline" color="destructive" onClick={() => setCancelId(b.bookingId)}>{t("cancelBooking")}</Button>
            </div>
          ))}
        </div>
      )}
      {cancelId !== null && (
        <ReasonDialog
          title={t("cancelTitle")}
          confirm={t("cancelBooking")}
          onClose={() => setCancelId(null)}
          run={(r) => cancelTrainingBooking(cancelId, { reason: r, rowVersion: bookings.data?.find((b) => b.bookingId === cancelId)?.rowVersion ?? 1 })}
        />
      )}
      {guard.dialog}
    </Modal>
  );
}

/** Asks for a reason, then runs one write */
export function ReasonDialog({ title, confirm, context = "ROSTER_EDIT", run, onClose, description }: { title: string; confirm: string; context?: string; run: (r: ReturnType<typeof cleanReason>) => Promise<unknown>; onClose: () => void; description?: string }) {
  const showError = useScheduleError();
  const [reason, setReason] = useState(EMPTY_REASON);
  const ok = useReasonValid(context, reason);
  const write = useScheduleWrite(() => run(cleanReason(reason)));
  return (
    <Modal
      title={title}
      description={description}
      onClose={onClose}
      footer={
        <>
          <CancelButton onClick={onClose} />
          <Button type="button" size="md" color="destructive" disabled={!ok || write.isPending} onClick={() => write.mutate(undefined, { onSuccess: onClose, onError: showError })}>{confirm}</Button>
        </>
      }
    >
      <ReasonPicker context={context} value={reason} onChange={setReason} />
    </Modal>
  );
}

/** Person panel: send someone to another station for a while, or change / end that */
export function RotateDialog({ row, date, canEdit, nameOf, onClose }: { row: PersonRow; date: string; canEdit: boolean; nameOf: (id: number) => string; onClose: () => void }) {
  const t = useTranslations("RosterPlatform.schedule.rotate");
  const locale = useLocale();
  const { stations, stationCode, me } = useRosterContext();
  const showError = useScheduleError();
  const s = row.staff;
  const home = s.homeStationCode;
  const list = useRotations({ stationCode: home, direction: "OUT" });
  const current = list.data?.filter((r) => r.staffId === s.staffId && r.endDate >= date) ?? [];
  const planner = canEdit && !!me?.permissions.some((p) => p.code === "ROSTER_EDIT" && (p.stationCodes.includes("*") || p.stationCodes.includes(home)));

  const [to, setTo] = useState("");
  const [from, setFrom] = useState(date);
  const [until, setUntil] = useState(monthEnd(date));
  const [reason, setReason] = useState(EMPTY_REASON);
  const [cancelId, setCancelId] = useState<number | null>(null);
  const [edit, setEdit] = useState<{ id: number; end: string } | null>(null);
  const reasonOk = useReasonValid("ROSTER_EDIT", reason);
  const ready = !!to && isDate(from) && isDate(until) && from <= until;
  const body = { staffId: s.staffId, toStationCode: to, startDate: from, endDate: until };
  const dry = useDryRun(["rotate", body], () => createRotation({ ...body, dryRun: true }), ready);
  const check = dry.data?.checkResult;
  const write = useScheduleWrite((overrideReasons: OverrideReason[]) => createRotation({ ...body, dryRun: false, reason: cleanReason(reason), overrideReasons }));
  const guard = useGuardedSave(check, (r) => write.mutate(r, { onSuccess: () => { toast.success(t("saved")); onClose(); }, onError: showError }), write.isPending);
  const change = useScheduleWrite((v: { id: number; start: string; end: string; rowVersion: number }) => updateRotation(v.id, { startDate: v.start, endDate: v.end, rowVersion: v.rowVersion }));

  return (
    <Modal
      title={s.nameEn ?? s.shortName}
      description={[s.employeeNo, s.position === "CS" ? s.licenseCategories.join("/") : "Mech", s.typeRatings.join(", "), t("home", { station: home })].filter(Boolean).join(" · ")}
      onClose={onClose}
      footer={
        <>
          <CancelButton onClick={onClose} />
          {planner && (
            <Button type="button" size="md" disabled={!ready || !check || ["CANNOT_SAVE", "SEND_FOR_APPROVAL"].includes(guard.action) || !reasonOk || write.isPending} onClick={guard.start}>{t("save")}</Button>
          )}
        </>
      }
    >
      {current.map((r) => (
        <div key={r.rotationId} className="space-y-2 rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm">
          <p className="font-medium text-emerald-900">{t("current", { station: r.toStationCode, from: dayMonth(r.startDate), to: dayMonth(r.endDate) })}</p>
          <p className="text-xs text-emerald-900">{t("headcount", { station: home })}</p>
          <div className="flex flex-wrap items-center gap-2">
            {r.toStationCode !== stationCode && <Link className="font-medium text-primary hover:underline" href={`/${locale}/roster/schedule?station=${r.toStationCode}&from=${date}`}>{t("open", { station: r.toStationCode })}</Link>}
            {planner && (edit?.id === r.rotationId ? (
              <>
                <input type="date" aria-label={t("to")} value={edit.end} min={r.startDate} onChange={(e) => setEdit({ id: r.rotationId, end: e.target.value })} className="h-7 rounded border border-border bg-card px-1" />
                <Button type="button" size="sm" disabled={!isDate(edit.end) || edit.end < r.startDate || change.isPending} onClick={() => change.mutate({ id: r.rotationId, start: r.startDate, end: edit.end, rowVersion: r.rowVersion }, { onSuccess: () => setEdit(null), onError: showError })}>{t("saveDate")}</Button>
              </>
            ) : (
              <Button type="button" size="sm" variant="outline" onClick={() => setEdit({ id: r.rotationId, end: r.endDate })}>{t("changeEnd")}</Button>
            ))}
            {planner && <Button type="button" size="sm" variant="outline" color="destructive" onClick={() => setCancelId(r.rotationId)}>{t("cancelRotation")}</Button>}
          </div>
        </div>
      ))}
      {planner && (
        <>
          <p className="text-sm font-semibold">{t("title")}</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label={t("station")} required>
              <select value={to} onChange={(e) => setTo(e.target.value)} className={fieldClass}>
                <option value="">{t("choose")}</option>
                {stations.filter((x) => x.code !== home && x.status === "ACTIVE").map((x) => <option key={x.code} value={x.code}>{x.code}</option>)}
              </select>
            </Field>
            <Field label={t("from")} required><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={fieldClass} /></Field>
            <Field label={t("to")} required><input type="date" value={until} min={from} onChange={(e) => setUntil(e.target.value)} className={fieldClass} /></Field>
          </div>
          {ready && (dry.isError ? <Notice tone="warn">{errorText(dry.error)}</Notice> : !dry.data ? <Checking /> : (
            <>
              <CheckResultPanel result={check} staffName={nameOf} />
              {check?.outcome !== "BLOCK" && (
                <p className="text-sm">
                  {t("clears", { count: dry.data.home.cellsToClear.length, station: home })}
                  {dry.data.home.coverageDelta.length > 0 && <span className="block text-red-700">{t("short", { count: dry.data.home.coverageDelta.length, station: home })}</span>}
                </p>
              )}
            </>
          ))}
          <ReasonPicker context="ROSTER_EDIT" value={reason} onChange={setReason} />
        </>
      )}
      {!planner && !current.length && <p className="text-sm text-muted-foreground">{t("none")}</p>}
      {cancelId !== null && (
        <ReasonDialog title={t("cancelTitle")} confirm={t("cancelRotation")} onClose={() => setCancelId(null)} run={(r) => cancelRotation(cancelId, { reason: r, rowVersion: current.find((x) => x.rotationId === cancelId)?.rowVersion ?? 1 })} />
      )}
      {guard.dialog}
    </Modal>
  );
}

export const useCanImport = (periodId: number | null) => {
  const { data } = usePeriod(periodId);
  return data?.period.status === "DRAFT" && data.myPermissions.editMode === "DIRECT";
};
