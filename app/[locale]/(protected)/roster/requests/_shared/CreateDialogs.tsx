"use client";

/** New swap, open shift, OT, urgent event and (shift lead) roster change. The server checks every one before it is saved. */
import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Plus, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useDebounce } from "@/hooks/useDebounce";
import { Button } from "@/components/ui/button";
import { CheckResultPanel } from "@/components/roster";
import * as api from "@/lib/api/roster-platform/requests/api";
import { useRequestWrite, useSwapCandidates } from "@/lib/api/roster-platform/requests/hooks";
import type { EventKind, Need, NeedRole, OtPayload, SwapCandidate } from "@/lib/api/roster-platform/requests/types";
import type { Reason } from "@/lib/api/roster-platform/common/types";
import { useFlightSearch } from "@/lib/api/roster-platform/flight-roster/hooks";
import { addDays, isDate } from "@/lib/roster/schedule/grid";
import { flightLabel } from "@/lib/roster/flight-roster/timeline";
import { stationLocalToUtc, stationToday } from "@/lib/roster/time";
import { CancelButton, Field, Modal, Notice, Segmented, ShiftChip, useDryRun } from "../../schedule/_shared/common";
import { Checking, EMPTY_REASON, QueryState, ReasonPicker, cleanReason, fieldClass, useGuardedSave, useReasonValid } from "../../flights/_shared/AssignBits";
import { OtMetricCards } from "./OtBody";
import { BeforeAfterGrid, CheckedDialog, DryRunError, OutcomePill, dateText, usePeople, useRequestError, useStationTimes } from "./common";

export type CreateKind = "SWAP" | "OPEN_SHIFT" | "OT" | "URGENT" | "SCHEDULE_CHANGE";
export interface CreatePrefill {
  date?: string;
  linkedRequestId?: number;
  eventKind?: EventKind;
  subjectStaffId?: number;
  text?: string;
}
interface Props {
  stationCode: string;
  prefill?: CreatePrefill;
  onClose: () => void;
  onCreated: (requestId: number) => void;
}

export function CreateDialog({ kind, ...props }: Props & { kind: CreateKind }) {
  if (kind === "SWAP") return <SwapDialog {...props} />;
  if (kind === "OPEN_SHIFT") return <OpenShiftDialog {...props} />;
  if (kind === "OT") return <OtDialog {...props} />;
  if (kind === "URGENT") return <UrgentDialog {...props} />;
  return <ChangeDialog {...props} />;
}

const useToday = (stationCode: string) => stationToday(useStationTimes(stationCode).tz);

function PersonSelect({ people, value, onChange }: { people: ReturnType<typeof usePeople>["people"]; value: number | null; onChange: (id: number | null) => void }) {
  const t = useTranslations("RosterPlatform.requests.form");
  return (
    <select value={value ?? ""} onChange={(e) => onChange(Number(e.target.value) || null)} className={fieldClass}>
      <option value="">{t("choosePerson")}</option>
      {people.map((p) => <option key={p.staffId} value={p.staffId}>{p.label}{p.shiftCode ? ` · ${p.shiftCode}` : ""}</option>)}
    </select>
  );
}

function FormModal({ title, onClose, submit, disabled, onSubmit, children, description }: { title: string; description?: string; onClose: () => void; submit: string; disabled: boolean; onSubmit: () => void; children: ReactNode }) {
  return (
    <Modal title={title} description={description} onClose={onClose} footer={<><CancelButton onClick={onClose} /><Button type="button" size="md" disabled={disabled} onClick={onSubmit}>{submit}</Button></>}>
      {children}
    </Modal>
  );
}

// ── Swap ───────────────────────────────────────────────────

function SwapDialog({ stationCode, onClose, onCreated }: Props) {
  const t = useTranslations("RosterPlatform.requests.form");
  const today = useToday(stationCode);
  const [date, setDate] = useState(addDays(today, 1));
  const [a, setA] = useState<number | null>(null);
  const [pick, setPick] = useState<SwapCandidate | null>(null);
  const { people } = usePeople(stationCode, isDate(date) ? date : "");
  const list = useSwapCandidates(a, isDate(date) ? date : null, date, isDate(date) ? addDays(date, 7) : date);
  const working = people.filter((p) => p.shiftCode && p.shiftCode !== "OFF" && p.shiftCode !== "T");
  const reset = () => setPick(null);
  const body = pick && a ? { stationCode, requester: { staffId: a, date }, counterparty: { staffId: pick.staffId, date: pick.theirDate }, counterpartyPreAccepted: true } : null;
  if (body && pick) return <SwapConfirm body={body} name={(id) => (id === a ? (people.find((p) => p.staffId === a)?.shortName ?? "") : pick.shortName)} onBack={reset} onCreated={onCreated} onClose={onClose} />;
  return (
    <Modal title={t("swap")} description={t("swapHint")} onClose={onClose} footer={<CancelButton onClick={onClose} />}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("date")} required><input type="date" min={today} value={date} onChange={(e) => { setDate(e.target.value); setA(null); }} className={fieldClass} /></Field>
        <Field label={t("personA")} required><PersonSelect people={working} value={a} onChange={setA} /></Field>
      </div>
      {a && (
        <div className="space-y-1.5">
          <p className="text-sm font-semibold">{t("swapWith")}</p>
          {!list.data ? <QueryState isError={list.isError} onRetry={() => void list.refetch()} rows={3} /> : !list.data.items.length ? <Notice>{t("noSwap")}</Notice> : <SwapList items={list.data.items} onPick={setPick} />}
        </div>
      )}
    </Modal>
  );
}

export function SwapList({ items, onPick }: { items: SwapCandidate[]; onPick: (c: SwapCandidate) => void }) {
  const t = useTranslations("RosterPlatform.requests.form");
  return (
    <div className="space-y-1.5">
      {items.map((c) => (
        <button key={`${c.staffId}${c.theirDate}`} type="button" onClick={() => onPick(c)} className="flex min-h-11 w-full items-center gap-2 rounded-md border border-border px-3 py-2 text-left text-sm hover:bg-muted">
          <span className="min-w-0 flex-1"><span className="font-medium">{c.shortName}</span> <span className="text-muted-foreground">· {t("team", { team: c.teamName })}</span></span>
          <ShiftChip code={c.theirShiftCode} /> <span className="text-xs">{dateText(c.theirDate)}</span>
          <OutcomePill outcome={c.outcome} />
        </button>
      ))}
    </div>
  );
}

function SwapConfirm({ body, name, onBack, onCreated, onClose }: { body: Omit<Parameters<typeof api.createSwap>[0], "dryRun">; name: (id: number) => string; onBack: () => void; onCreated: (id: number) => void; onClose: () => void }) {
  const t = useTranslations("RosterPlatform.requests.form");
  const preview = useDryRun(["swap-preview", body], () => api.createSwap({ ...body, dryRun: true }));
  return (
    <CheckedDialog title={`${name(body.requester.staffId)} ↔ ${name(body.counterparty.staffId)}`} description={t("swapConfirm")} dryKey={["swap", body]} run={(b) => api.createSwap({ ...body, ...b })} reasonContext="SWAP" confirm={t("swapCreate")} done={t("created")} onClose={onBack} onDone={(r) => { onClose(); if (r.request) onCreated(r.request.requestId); }}>
      {preview.data && <BeforeAfterGrid rows={preview.data.beforeAfter} name={name} />}
      {preview.data?.autoApproveEligible && <Notice>{t("swapAuto")}</Notice>}
    </CheckedDialog>
  );
}

// ── Open shift ─────────────────────────────────────────────

const ROLES: NeedRole[] = ["B1", "B2", "MECH"];

function OpenShiftDialog({ stationCode, prefill, onClose, onCreated }: Props) {
  const t = useTranslations("RosterPlatform.requests.form");
  const today = useToday(stationCode);
  const { tz } = useStationTimes(stationCode);
  const [date, setDate] = useState(prefill?.date ?? addDays(today, 2));
  const [shiftCode, setShift] = useState("D");
  const [role, setRole] = useState<NeedRole>("B1");
  const [type, setType] = useState("");
  const [slots, setSlots] = useState(1);
  const [closeDate, setCloseDate] = useState(addDays(today, 1));
  const [closeTime, setCloseTime] = useState("18:00");
  const [offerNow, setOffer] = useState(true);
  const showError = useRequestError();
  const write = useRequestWrite(api.createOpenShift);
  const { grid } = usePeople(stationCode, isDate(date) ? date : "");
  const codes = (grid?.shiftCodes ?? []).filter((s) => s.dutyMinutes > 0 && s.type !== "TRAINING");
  const okDates = isDate(date) && date >= today && isDate(closeDate) && /^\d{2}:\d{2}$/.test(closeTime);
  const valid = okDates && slots >= 1 && slots <= 20;
  const body = { stationCode, date, shiftCode, slots, requirement: { role, aircraftTypeCode: type.trim().toUpperCase() || undefined }, closesAt: okDates ? stationLocalToUtc(closeDate, closeTime, tz) : "", offerNow, linkedRequestId: prefill?.linkedRequestId ?? null };
  const closesOk = okDates && Date.parse(body.closesAt) > Date.now();
  const dryBody = useDebounce(JSON.stringify(body), 500);
  const dry = useDryRun(["open", dryBody], () => api.createOpenShift({ ...JSON.parse(dryBody), dryRun: true }), valid);
  return (
    <FormModal title={t("openShift")} onClose={onClose} submit={offerNow ? t("openShiftSend") : t("openShiftCreate")} disabled={!valid || !closesOk || !dry.data || dry.isFetching || dryBody !== JSON.stringify(body) || write.isPending} onSubmit={() => write.mutate({ ...body, dryRun: false }, { onSuccess: (r) => { toast.success(t("created")); onClose(); if (r.request) onCreated(r.request.requestId); }, onError: showError })}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("date")} required><input type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} className={fieldClass} /></Field>
        <Field label={t("shift")} required><select value={shiftCode} onChange={(e) => setShift(e.target.value)} className={fieldClass}>{(codes.length ? codes : [{ code: "D", name: "Day" }, { code: "N", name: "Night" }]).map((s) => <option key={s.code} value={s.code}>{s.code} · {s.name}</option>)}</select></Field>
        <Field label={t("role")} required><select value={role} onChange={(e) => setRole(e.target.value as NeedRole)} className={fieldClass}>{ROLES.map((r) => <option key={r} value={r}>{r}</option>)}</select></Field>
        <Field label={t("aircraftType")}><input value={type} onChange={(e) => setType(e.target.value)} placeholder="A320" className={fieldClass} /></Field>
        <Field label={t("slots")} required><input type="number" min={1} max={20} value={slots} onChange={(e) => setSlots(Number(e.target.value))} className={fieldClass} /></Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label={t("closeDate")} required><input type="date" min={today} value={closeDate} onChange={(e) => setCloseDate(e.target.value)} className={fieldClass} /></Field>
          <Field label={t("closeTime")} required><input type="time" value={closeTime} onChange={(e) => setCloseTime(e.target.value)} className={fieldClass} /></Field>
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={offerNow} onChange={(e) => setOffer(e.target.checked)} className="accent-primary" /> {t("sendNow")}</label>
      {okDates && !closesOk && <Notice tone="warn">{t("closePast")}</Notice>}
      {valid && (dry.isError ? <DryRunError error={dry.error} onRetry={() => void dry.refetch()} /> : dry.data ? <Notice tone={dry.data.candidateCount ? "info" : "warn"}>{t("candidates", { count: dry.data.candidateCount })}</Notice> : <Checking />)}
    </FormModal>
  );
}

// ── OT ─────────────────────────────────────────────────────

function OtDialog({ stationCode, prefill, onClose, onCreated }: Props) {
  const t = useTranslations("RosterPlatform.requests.form");
  const today = useToday(stationCode);
  const { tz } = useStationTimes(stationCode);
  const [date, setDate] = useState(prefill?.date ?? today);
  const [kind, setKind] = useState<"EXTEND_SHIFT" | "CALL_IN_OFF_DUTY">("EXTEND_SHIFT");
  const [staffId, setStaff] = useState<number | null>(null);
  const [from, setFrom] = useState("19:00");
  const [to, setTo] = useState("21:00");
  const [cause, setCause] = useState(prefill?.text ?? "");
  const showError = useRequestError();
  const write = useRequestWrite(api.createOt);
  const { people } = usePeople(stationCode, isDate(date) ? date : "");
  const valid = isDate(date) && !!staffId && !!from && !!to && from !== to;
  // An end time at or before the start is on the next day
  const body = { stationCode, planning: "PLANNED" as const, kind, staffId: staffId ?? 0, startAt: valid ? stationLocalToUtc(date, from, tz) : "", endAt: valid ? stationLocalToUtc(to <= from ? addDays(date, 1) : date, to, tz) : "", cause: { text: cause.trim() }, linkedRequestId: prefill?.linkedRequestId ?? null };
  // The reason text does not change the check
  const checkKey = JSON.stringify({ ...body, cause: { text: "" } });
  const dryBody = useDebounce(checkKey, 500);
  const dry = useDryRun(["ot", dryBody], () => api.createOt({ ...JSON.parse(dryBody), dryRun: true }), valid && JSON.parse(dryBody).staffId > 0 && !!JSON.parse(dryBody).startAt);
  const metrics = (dry.data?.request?.payload as OtPayload | undefined)?.metrics;
  const guard = useGuardedSave(dry.data?.checkResult, (overrideReasons) => write.mutate({ ...body, dryRun: false, overrideReasons }, { onSuccess: (r) => { toast.success(t("created")); onClose(); if (r.request) onCreated(r.request.requestId); }, onError: showError }), write.isPending);
  return (
    <>
      <FormModal title={t("ot")} onClose={onClose} submit={t("otCreate")} disabled={!valid || !cause.trim() || !dry.data || dry.isFetching || dryBody !== checkKey || guard.action === "CANNOT_SAVE" || write.isPending} onSubmit={guard.start}>
        <Segmented label={t("otKind")} value={kind} options={[{ value: "EXTEND_SHIFT", label: t("extend") }, { value: "CALL_IN_OFF_DUTY", label: t("callIn") }]} onChange={setKind} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("date")} required><input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={fieldClass} /></Field>
          <Field label={t("person")} required><PersonSelect people={people} value={staffId} onChange={setStaff} /></Field>
          <Field label={t("start")} required><input type="time" value={from} onChange={(e) => setFrom(e.target.value)} className={fieldClass} /></Field>
          <Field label={t("end")} required><input type="time" value={to} onChange={(e) => setTo(e.target.value)} className={fieldClass} /></Field>
        </div>
        <Field label={t("cause")} required><input value={cause} onChange={(e) => setCause(e.target.value)} className={fieldClass} /></Field>
        {valid && (dry.isError ? <DryRunError error={dry.error} onRetry={() => void dry.refetch()} /> : dry.data ? <>{metrics && <OtMetricCards metrics={metrics} stationCode={stationCode} />}<CheckResultPanel result={dry.data.checkResult} /></> : <Checking />)}
      </FormModal>
      {guard.dialog}
    </>
  );
}

// ── Urgent event ───────────────────────────────────────────

const KINDS: EventKind[] = ["AOG", "CALLOUT", "SICK_LEAVE", "EMERGENCY_LEAVE", "DELAY", "OTHER"];

function UrgentDialog({ stationCode, prefill, onClose, onCreated }: Props) {
  const t = useTranslations("RosterPlatform.requests.form");
  const today = useToday(stationCode);
  const [kind, setKind] = useState<EventKind>(prefill?.eventKind ?? "AOG");
  const [flightId, setFlight] = useState<number | null>(null);
  const [registration, setReg] = useState("");
  const [bay, setBay] = useState("");
  const [defect, setDefect] = useState(prefill?.text ?? "");
  const [target, setTarget] = useState(45);
  const [needs, setNeeds] = useState<Need[]>([{ role: "B1", count: 1 }]);
  const [reason, setReason] = useState<Reason>(prefill?.eventKind ? { code: "SICK", text: "" } : EMPTY_REASON);
  const reasonOk = useReasonValid("DEFAULT", reason);
  const showError = useRequestError();
  const write = useRequestWrite(api.createUrgent);
  const flights = useFlightSearch({
    filter: { stationCodes: [stationCode], dateFrom: today, dateTo: today, timeBasis: "LT", airlineCodes: [], aircraftTypeCodes: [], aircraftFamilyCodes: [], airlineStatuses: [], serviceStatuses: [], workTypes: [], shortStaffedOnly: false, shortRoles: [], phases: [], flags: [], q: "" },
    groupBy: "NONE", perPage: 100,
  });
  const rows = (flights.data?.groups ?? []).flatMap((g) => g.rows);
  const pickFlight = (id: number | null) => {
    setFlight(id);
    const f = rows.find((r) => r.flight.flightId === id)?.flight;
    if (!f) return;
    setReg(f.registration ?? "");
    setBay(f.stand ?? "");
    setNeeds((n) => n.map((x) => ({ ...x, aircraftTypeCode: x.role === "MECH" ? undefined : f.aircraftTypeCodes[0] })));
  };
  const setNeed = (i: number, patch: Partial<Need>) => setNeeds((n) => n.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const aircraft = kind === "AOG" || kind === "CALLOUT" || kind === "DELAY";
  const valid = reasonOk && needs.length > 0 && needs.every((n) => n.count >= 1) && target >= 1 && (!aircraft || !!flightId || !!registration.trim());
  const submit = () =>
    write.mutate(
      { stationCode, eventKind: kind, flightId: flightId ?? undefined, registration: registration.trim().toUpperCase() || undefined, bay: bay.trim() || undefined, defectText: defect.trim() || undefined, needs: needs.map((n) => ({ ...n, aircraftTypeCode: n.aircraftTypeCode?.trim().toUpperCase() || undefined })), responseTargetMin: target, subjectStaffId: prefill?.subjectStaffId, linkedRequestId: prefill?.linkedRequestId ?? null, reason: cleanReason(reason) },
      { onSuccess: (r) => { toast.success(t("created")); onClose(); onCreated(r.request.requestId); }, onError: showError },
    );
  return (
    <FormModal title={t("urgent")} description={t("urgentHint")} onClose={onClose} submit={t("urgentCreate")} disabled={!valid || write.isPending} onSubmit={submit}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("kind")} required><select value={kind} onChange={(e) => setKind(e.target.value as EventKind)} className={fieldClass}>{KINDS.map((k) => <option key={k} value={k}>{t(`kinds.${k}`)}</option>)}</select></Field>
        <Field label={t("target")} required><input type="number" min={1} value={target} onChange={(e) => setTarget(Number(e.target.value))} className={fieldClass} /></Field>
        {aircraft && (
          <>
            <Field label={t("flight")}><select value={flightId ?? ""} onChange={(e) => pickFlight(Number(e.target.value) || null)} className={fieldClass}><option value="">{t("noFlight")}</option>{rows.map((r) => <option key={r.flight.flightId} value={r.flight.flightId}>{[flightLabel(r.flight), r.flight.registration].filter(Boolean).join(" · ")}</option>)}</select></Field>
            <Field label={t("registration")} required={!flightId}><input value={registration} onChange={(e) => setReg(e.target.value)} className={fieldClass} /></Field>
            <Field label={t("bay")}><input value={bay} onChange={(e) => setBay(e.target.value)} className={fieldClass} /></Field>
          </>
        )}
        <Field label={t("defect")}><input value={defect} onChange={(e) => setDefect(e.target.value)} className={fieldClass} /></Field>
      </div>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">{t("needs")}</legend>
        {needs.map((n, i) => (
          <div key={i} className="flex gap-2">
            <select aria-label={t("role")} value={n.role} onChange={(e) => setNeed(i, { role: e.target.value as NeedRole })} className={fieldClass}>{ROLES.map((r) => <option key={r} value={r}>{r}</option>)}</select>
            <input aria-label={t("aircraftType")} placeholder={t("aircraftType")} value={n.aircraftTypeCode ?? ""} onChange={(e) => setNeed(i, { aircraftTypeCode: e.target.value })} className={fieldClass} />
            <input aria-label={t("count")} type="number" min={1} value={n.count} onChange={(e) => setNeed(i, { count: Number(e.target.value) })} className={cn(fieldClass, "w-20")} />
            <button type="button" aria-label={t("removeNeed")} disabled={needs.length === 1} onClick={() => setNeeds((x) => x.filter((_, j) => j !== i))} className="px-1 disabled:opacity-30"><X className="h-4 w-4" /></button>
          </div>
        ))}
        <button type="button" onClick={() => setNeeds((n) => [...n, { role: "MECH", count: 1 }])} className="inline-flex items-center gap-1 text-sm font-medium text-primary"><Plus className="h-4 w-4" /> {t("addNeed")}</button>
      </fieldset>
      <ReasonPicker context="DEFAULT" value={reason} onChange={setReason} />
    </FormModal>
  );
}

// ── Roster change (shift lead) ─────────────────────────────

function ChangeDialog({ stationCode, onClose, onCreated }: Props) {
  const t = useTranslations("RosterPlatform.requests.form");
  const today = useToday(stationCode);
  const [date, setDate] = useState(addDays(today, 1));
  const [staffId, setStaff] = useState<number | null>(null);
  const [code, setCode] = useState("");
  const [confirm, setConfirm] = useState(false);
  const { people, grid } = usePeople(stationCode, isDate(date) ? date : "");
  const day = grid?.days.find((d) => d.date === date);
  const person = people.find((p) => p.staffId === staffId);
  const ready = !!person && !!code && code !== person.shiftCode && !!day?.periodId && !!day.versionNo;
  if (confirm && ready && day.periodId && day.versionNo) {
    const body = { stationCode, periodId: day.periodId, basedOnVersion: day.versionNo, changes: [{ staffId: person.staffId, date, toShiftCode: code }] };
    return (
      <CheckedDialog title={t("change")} dryKey={["change", body]} run={(b) => api.createScheduleChange({ ...body, ...b })} reasonContext="ROSTER_EDIT" confirm={t("changeCreate")} done={t("created")} onClose={() => setConfirm(false)} onDone={(r) => { onClose(); if (r.request) onCreated(r.request.requestId); }}>
        <BeforeAfterGrid rows={[{ staffId: person.staffId, date, before: person.shiftCode ?? "OFF", after: code }]} name={() => person.shortName} />
      </CheckedDialog>
    );
  }
  return (
    <FormModal title={t("change")} description={t("changeHint")} onClose={onClose} submit={t("next")} disabled={!ready} onSubmit={() => setConfirm(true)}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("date")} required><input type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} className={fieldClass} /></Field>
        <Field label={t("person")} required><PersonSelect people={people} value={staffId} onChange={setStaff} /></Field>
        <Field label={t("newShift")} required><select value={code} onChange={(e) => setCode(e.target.value)} className={fieldClass}><option value="">—</option>{(grid?.shiftCodes ?? []).filter((s) => s.type !== "TRAINING").map((s) => <option key={s.code} value={s.code}>{s.code} · {s.name}</option>)}</select></Field>
      </div>
    </FormModal>
  );
}
