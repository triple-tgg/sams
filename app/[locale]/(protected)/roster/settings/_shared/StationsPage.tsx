"use client";

/** Stations (prototype 32) and the steps that open a new one (32c). */
import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useRosterContext } from "@/components/roster";
import * as api from "@/lib/api/roster-platform/settings/api";
import { useSettings, useSettingsWrite } from "@/lib/api/roster-platform/settings/hooks";
import type { ApproverRole, ProfileWrite, SetupStep, StationProfile, StationSetup, StationSetupStatus, StepStatus } from "@/lib/api/roster-platform/settings/types";
import { formatDuration, utcOffsetLabel } from "@/lib/roster/time";
import { QueryState, fieldClass } from "../../flights/_shared/AssignBits";
import { CancelButton, Card, Field, Modal } from "../../schedule/_shared/common";
import { CheckList, Chips, ConfirmModal, NumberInput, Row, Tag, fullDay, useCodeLabel, useErrorText, useSave, useSettingsPerm, useUnsaved, type Tone } from "./common";

const OVERALL: Record<StationSetupStatus["overall"], Tone> = { COMPLETE: "green", MISSING: "amber", NO_STAFF: "grey", PENDING_COMPLIANCE: "violet" };

export function StationsPage() {
  const t = useTranslations("RosterPlatform.settings.stations");
  const { stations, station, stationCode, setStationCode } = useRosterContext();
  const perm = useSettingsPerm(null);
  const [adding, setAdding] = useState(false);
  const status = useSettings(["setup-status"], api.getSetupStatus);
  const mine = status.data?.find((s) => s.stationCode === stationCode);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t("pick")}>
        {stations.map((s) => {
          const o = status.data?.find((x) => x.stationCode === s.code);
          return (
            <button key={s.code} type="button" aria-pressed={s.code === stationCode} onClick={() => setStationCode(s.code)} className={cn("flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm font-semibold", s.code === stationCode ? "border-primary bg-primary/10" : "border-border hover:bg-muted")}>
              {s.code}
              {o && <Tag tone={OVERALL[o.overall]}>{t(`overall.${o.overall}`, { count: o.missingCount ?? 0 })}</Tag>}
            </button>
          );
        })}
        {perm.create("COUNTRY_EDIT") && <Button type="button" size="md" variant="outline" className="ml-auto" onClick={() => setAdding(true)}>{t("add")}</Button>}
      </div>
      {station && (station.status === "ACTIVE" || station.status === "INACTIVE" ? <Profile key={station.code} code={station.code} status={mine} /> : <Wizard key={station.code} code={station.code} />)}
      {adding && <NewStation onClose={() => setAdding(false)} onDone={(code) => (setAdding(false), setStationCode(code))} />}
    </div>
  );
}

// ── Settings of a station ──────────────────────────────────

const LINK: Record<string, string> = { SHIFTS_PATTERNS: "shifts", MANNING: "manning", TEAMS: "teams", HOLIDAYS_BLACKOUTS: "holidays", SOFT_WEIGHTS: "rules" };

function Profile({ code, status }: { code: string; status?: StationSetupStatus }) {
  const q = useSettings(["profile", code], () => api.getProfile(code));
  if (!q.data) return <QueryState isError={q.isError} onRetry={() => void q.refetch()} />;
  return <ProfileForm key={q.data.rowVersion} code={code} data={q.data} status={status} />;
}

const writable = ({ cycle, approvers, swapAutoApprove, assignment, rotateAndEmergency, rowVersion }: ProfileWrite): ProfileWrite => ({ cycle, approvers, swapAutoApprove, assignment, rotateAndEmergency, rowVersion });

function ProfileForm({ code, data, status }: { code: string; data: StationProfile; status?: StationSetupStatus }) {
  const t = useTranslations("RosterPlatform.settings.stations");
  const ts = useTranslations("RosterPlatform.settings");
  const item = useCodeLabel("stations.item");
  const source = useCodeLabel("stations.source");
  const rule = useCodeLabel("stations.ruleValue");
  const role = useCodeLabel("roleName");
  const perm = useSettingsPerm();
  const errorText = useErrorText();
  const { stations } = useRosterContext();
  const canEdit = perm.edit("STATION_PROFILE_EDIT");
  const [f, setF] = useState<ProfileWrite>(() => writable(data));
  const [copyFrom, setCopyFrom] = useState("");
  const dirty = JSON.stringify(f) !== JSON.stringify(writable(data));
  useUnsaved(dirty);
  const save = useSave(() => api.saveProfile(code, f));
  const copy = useSettingsWrite((from: string) => api.copyProfile(code, from));
  const ms = f.cycle.milestones;
  const setMs = (p: Partial<typeof ms>) => setF({ ...f, cycle: { ...f.cycle, milestones: { ...ms, ...p } } });
  const setA = (p: Partial<ProfileWrite["assignment"]>) => setF({ ...f, assignment: { ...f.assignment, ...p } });
  const setR = (p: Partial<ProfileWrite["rotateAndEmergency"]>) => setF({ ...f, rotateAndEmergency: { ...f.rotateAndEmergency, ...p } });
  const numbers = [f.cycle.publishLeadDays, f.cycle.freezeDaysBeforeStart, f.assignment.standTravelMin, f.rotateAndEmergency.maxOutbound, f.rotateAndEmergency.responseTimeMin].every((n) => Number.isFinite(n) && n >= 0);
  const orderOk = ms.draftByDay >= 1 && ms.draftByDay < ms.approveByDay && ms.approveByDay < ms.publishByDay && ms.publishByDay < ms.acknowledgeByDay && ms.acknowledgeByDay <= 28;
  const forecastOk = f.assignment.forecastDays >= 7 && f.assignment.forecastDays <= 60;
  const windowOk = f.assignment.dutyEngineerEditWindow.maxHours >= 12 && f.assignment.dutyEngineerEditWindow.maxHours <= 48;
  const num = (value: number, onChange: (n: number) => void) => <NumberInput value={value} disabled={!canEdit} onChange={onChange} />;
  const approver = (k: "roster" | "swap" | "ot") => (
    <select disabled={!canEdit} value={f.approvers[k] ?? ""} onChange={(e) => setF({ ...f, approvers: { ...f.approvers, [k]: (e.target.value || null) as ApproverRole } })} className={fieldClass}>
      {k === "ot" && <option value="">{t("notSet")}</option>}
      {(["SHIFT_LEAD", "STATION_MANAGER", "LM_MANAGER"] as const).map((r) => <option key={r} value={r}>{role(r)}</option>)}
    </select>
  );
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><h2 className="font-semibold">{code} · {data.master.name}</h2><p className="text-sm text-muted-foreground">{utcOffsetLabel(data.master.timezone)} · {data.master.stationManager && t("manager", { name: data.master.stationManager })} · {data.master.orgApprovals.map((a) => `${a.regulator}: ${a.aircraftTypes.join(", ")}`).join(" · ")}</p></div>
        {canEdit && (
          <span className="flex flex-wrap items-center gap-2">
            <select aria-label={t("copyFrom")} value={copyFrom} disabled={copy.isPending} onChange={(e) => { const from = e.target.value; setCopyFrom(from); if (from) copy.mutate(from, { onSuccess: (r) => { setF((x) => ({ ...x, cycle: r.cycle, approvers: r.approvers, assignment: r.assignment })); setCopyFrom(""); toast.info(t("copied", { station: from })); }, onError: (err) => (setCopyFrom(""), toast.error(errorText(err))) }); }} className={cn(fieldClass, "w-auto")}><option value="">{t("copyFrom")}</option>{stations.filter((s) => s.code !== code && s.status === "ACTIVE").map((s) => <option key={s.code}>{s.code}</option>)}</select>
            {dirty && <CancelButton onClick={() => setF(writable(data))} />}
            <Button type="button" size="md" disabled={!dirty || !numbers || !orderOk || !forecastOk || !windowOk || save.pending} onClick={() => save.save(undefined)}>{ts("save")}</Button>
          </span>
        )}
      </div>
      {status && status.items.length > 0 && <Card title={t("completeness")}><CheckList items={status.items.map((i) => ({ ...i, severity: "WARN" as const }))} text={(i) => (LINK[i.code] ? <Link className="text-primary hover:underline" href={`/roster/settings/${LINK[i.code]}?station=${code}`}>{item(i.code)}</Link> : item(i.code))} /></Card>}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card title={t("cycle")}>
          <div>
            <Row label={t("leadDays")}>{num(f.cycle.publishLeadDays, (n) => setF({ ...f, cycle: { ...f.cycle, publishLeadDays: n } }))}</Row>
            {(["draftByDay", "approveByDay", "publishByDay", "acknowledgeByDay"] as const).map((k) => <Row key={k} label={t(k)}>{num(ms[k], (n) => setMs({ [k]: n }))}</Row>)}
            <Row label={t("freeze")}>{num(f.cycle.freezeDaysBeforeStart, (n) => setF({ ...f, cycle: { ...f.cycle, freezeDaysBeforeStart: n } }))}</Row>
          </div>
          {!orderOk && <p role="alert" className="text-sm text-red-700">{t("orderError")}</p>}
        </Card>
        <Card title={t("approvers")}>
          <div>
            <Row label={t("approveRoster")}>{approver("roster")}</Row>
            <Row label={t("approveSwap")}>{approver("swap")}</Row>
            <Row label={t("approveOt")}>{approver("ot")}</Row>
            <Row label={t("approveLeave")}>Human OS</Row>
            <Row label={t("swapAuto")}><input type="checkbox" disabled={!canEdit} checked={f.swapAutoApprove.enabled} onChange={(e) => setF({ ...f, swapAutoApprove: { enabled: e.target.checked } })} /></Row>
          </div>
        </Card>
        <Card title={t("assignment")}>
          <div>
            <Row label={t("forecastDays")}>{num(f.assignment.forecastDays, (n) => setA({ forecastDays: n }))}</Row>
            <Row label={t("confirmAt")}>{t("confirmFirstDay")}</Row>
            <Row label={t("mode")}><select disabled={!canEdit} value={f.assignment.mode} onChange={(e) => setA({ mode: e.target.value as ProfileWrite["assignment"]["mode"] })} className={fieldClass}>{(["PROPOSE_THEN_CONFIRM", "CONFIRM_FIRST"] as const).map((m) => <option key={m} value={m}>{t(`modeName.${m}`)}</option>)}</select></Row>
            <Row label={t("travel")}>{num(f.assignment.standTravelMin, (n) => setA({ standTravelMin: n }))}</Row>
            <Row label={t("editScope")}><select disabled={!canEdit} value={f.assignment.dutyEngineerEditWindow.scope} onChange={(e) => setA({ dutyEngineerEditWindow: { ...f.assignment.dutyEngineerEditWindow, scope: e.target.value as "OWN_SHIFT" } })} className={fieldClass}>{(["OWN_SHIFT", "OWN_AND_NEXT_SHIFT"] as const).map((m) => <option key={m} value={m}>{t(`scope.${m}`)}</option>)}</select></Row>
            <Row label={t("editHours")}>{num(f.assignment.dutyEngineerEditWindow.maxHours, (n) => setA({ dutyEngineerEditWindow: { ...f.assignment.dutyEngineerEditWindow, maxHours: n } }))}</Row>
            <Row label={t("overlap")}>{formatDuration(f.assignment.ruleBacked.maxOverlapMin.value)} <Link className="text-xs text-primary hover:underline" href="/roster/settings/rules">{t("fromRules")}</Link></Row>
            <Row label={t("csAsMech")}>{rule(f.assignment.ruleBacked.csAsMech.value)}</Row>
          </div>
          <div className="space-y-1 text-sm">
            <span className="text-muted-foreground">{t("briefings")}</span>
            <div className="flex flex-wrap gap-2">
              {f.assignment.briefingTimes.map((b, i) => <span key={i} className="inline-flex items-center gap-1"><input type="time" aria-label={t("briefings")} disabled={!canEdit} value={b} onChange={(e) => setA({ briefingTimes: f.assignment.briefingTimes.map((x, n) => (n === i ? e.target.value : x)) })} className={cn(fieldClass, "w-auto")} />{canEdit && <IconButton label={ts("delete")} onClick={() => setA({ briefingTimes: f.assignment.briefingTimes.filter((_, n) => n !== i) })}><X className="h-4 w-4" /></IconButton>}</span>)}
              {canEdit && <IconButton label={t("addBriefing")} onClick={() => setA({ briefingTimes: [...f.assignment.briefingTimes, "12:00"] })}><Plus className="h-4 w-4" /></IconButton>}
            </div>
          </div>
          {(!forecastOk || !windowOk) && <p role="alert" className="text-sm text-red-700">{!forecastOk ? t("forecastError") : t("windowError")}</p>}
        </Card>
        <Card title={t("rotate")}>
          <div>
            <Row label={t("maxOutbound")}>{num(f.rotateAndEmergency.maxOutbound, (n) => setR({ maxOutbound: n }))}</Row>
            <Row label={t("response")}>{num(f.rotateAndEmergency.responseTimeMin, (n) => setR({ responseTimeMin: n }))}</Row>
          </div>
          <div className="space-y-1 text-sm"><span className="text-muted-foreground">{t("accept")}</span><Chips label={t("accept")} disabled={!canEdit} options={stations.filter((s) => s.code !== code && s.status === "ACTIVE").map((s) => ({ value: s.code, label: s.code }))} value={f.rotateAndEmergency.acceptFromStations} onChange={(v) => setR({ acceptFromStations: v })} /></div>
          <OrderList title={t("emergency")} items={f.rotateAndEmergency.emergencySourceOrder} label={source} disabled={!canEdit} onChange={(v) => setR({ emergencySourceOrder: v })} />
          <OrderList title={t("contacts")} items={f.rotateAndEmergency.contactChain} label={role} disabled={!canEdit} onChange={(v) => setR({ contactChain: v })} />
        </Card>
        <Card title={t("teams")} action={<Link className="text-sm font-medium text-primary hover:underline" href={`/roster/settings/teams?station=${code}`}>{t("open")}</Link>}>
          <ul className="space-y-1 text-sm">{data.teamsSummary.map((x) => <li key={x.teamId} className="flex justify-between"><span>{x.name} · {x.shiftLead ?? t("notSet")}</span><span>{t("people", { count: x.memberCount })}</span></li>)}</ul>
          <p className="text-sm text-muted-foreground">{t("patterns")}: {data.patternSummary.map((p) => p.name).join(", ") || "—"}</p>
        </Card>
      </div>
    </div>
  );
}

function IconButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick} className="rounded border border-border p-1 hover:bg-muted disabled:opacity-40">{children}</button>;
}

function OrderList({ title, items, label, disabled, onChange }: { title: string; items: string[]; label: (c: string) => string; disabled: boolean; onChange: (v: string[]) => void }) {
  const t = useTranslations("RosterPlatform.settings.stations");
  const swap = (i: number, j: number) => {
    const next = [...items];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  return (
    <div className="space-y-1 text-sm">
      <span className="text-muted-foreground">{title}</span>
      <ol className="space-y-1">
        {items.map((c, i) => (
          <li key={c} className="flex items-center gap-2"><span className="flex-1">{i + 1}. {label(c)}</span>{!disabled && <><IconButton label={t("up", { name: label(c) })} disabled={!i} onClick={() => swap(i, i - 1)}><ArrowUp className="h-3.5 w-3.5" /></IconButton><IconButton label={t("down", { name: label(c) })} disabled={i === items.length - 1} onClick={() => swap(i, i + 1)}><ArrowDown className="h-3.5 w-3.5" /></IconButton></>}</li>
        ))}
      </ol>
    </div>
  );
}

// ── New station ────────────────────────────────────────────

const STEP_TONE: Record<StepStatus, Tone> = { NOT_STARTED: "grey", IN_PROGRESS: "blue", PENDING_APPROVAL: "amber", WAITING_EXTERNAL: "violet", DONE: "green" };

function Wizard({ code }: { code: string }) {
  const t = useTranslations("RosterPlatform.settings.setup");
  const complete = useCodeLabel("setup.complete");
  const dev = useCodeLabel("setup.dev");
  const perm = useSettingsPerm();
  const q = useSettings(["setup", code], () => api.getStationSetup(code));
  const [open, setOpen] = useState<number | null>(null);
  const [activating, setActivating] = useState(false);
  const activate = useSave(() => api.activateStation(code), t("activated"));
  if (!q.data) return <QueryState isError={q.isError} onRetry={() => void q.refetch()} />;
  const s: StationSetup = q.data;
  const ready = s.completeness.every((c) => c.ok);
  const done = s.steps.filter((x) => x.status === "DONE").length;
  const current = open ?? s.steps.find((x) => x.status !== "DONE")?.stepNo ?? 1;
  const step = s.steps.find((x) => x.stepNo === current)!;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">{t("title", { code, date: fullDay(s.goLiveDate) })}</h2><span className="text-sm text-muted-foreground">{t("progress", { done, total: s.steps.length })}</span></div>
      <div className="grid items-start gap-4 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <ol className="space-y-1">
          {s.steps.map((x) => (
            <li key={x.stepNo}><button type="button" aria-current={x.stepNo === current ? "step" : undefined} onClick={() => setOpen(x.stepNo)} className={cn("w-full rounded-md border px-3 py-2 text-left text-sm", x.stepNo === current ? "border-primary bg-primary/10" : "border-border hover:bg-muted")}><span className="block font-medium">{x.stepNo}. {t(`step.${x.code}`)}</span><Tag tone={STEP_TONE[x.status]}>{t(`status.${x.status}`)}</Tag></button></li>
          ))}
        </ol>
        <div className="space-y-4">
          <StepCard key={`${step.stepNo}${s.rowVersion}`} setup={s} step={step} />
          <Card title={t("completeTitle")} action={perm.edit("STATION_ACTIVATE") && s.canActivate && <Button type="button" size="md" disabled={!ready} onClick={() => setActivating(true)}>{t("activate")}</Button>}><CheckList items={s.completeness.map((c) => ({ ...c, severity: "WARN" as const }))} text={(i) => complete(i.code)} /></Card>
          <Card title={t("devTitle")}><ul className="space-y-1 text-sm">{s.devWork.map((d) => <li key={d.code} className="flex justify-between gap-2"><span>{dev(d.code)}</span><Tag tone={d.status === "REQUESTED" ? "amber" : d.status === "DONE" ? "green" : "grey"}>{t(`devStatus.${d.status}`)}</Tag></li>)}</ul></Card>
        </div>
      </div>
      {activating && <ConfirmModal title={t("activateTitle", { code })} description={t("activateHint")} confirm={t("activate")} pending={activate.pending} onClose={() => setActivating(false)} onConfirm={() => activate.save(undefined, () => setActivating(false))} />}
    </div>
  );
}

const STEP_LINKS: Record<string, string[]> = { LABOR_RULE_SET: ["rules"], HOLIDAYS_EMPLOYMENT_GROUPS: ["holidays"], SHIFTS_TEAMS_MANNING: ["shifts", "teams", "manning"] };

function StepCard({ setup, step }: { setup: StationSetup; step: SetupStep }) {
  const t = useTranslations("RosterPlatform.settings.setup");
  const ts = useTranslations("RosterPlatform.settings");
  const role = useCodeLabel("roleName");
  const wait = useCodeLabel("setup.wait");
  const { menu } = useSettingsPerm();
  const [notes, setNotes] = useState(step.notes ?? "");
  const [reopening, setReopening] = useState(false);
  const [requesting, setRequesting] = useState(false);
  useUnsaved(notes !== (step.notes ?? ""));
  const { stationCode: code } = setup;
  const save = useSave((submit: boolean) => {
    const draft = api.saveSetupStep(code, step.stepNo, { notes, status: step.status === "WAITING_EXTERNAL" ? "WAITING_EXTERNAL" : "IN_PROGRESS", refs: [], rowVersion: setup.rowVersion });
    return submit ? draft.then(() => api.actOnSetupStep(code, step.stepNo, "submit")) : draft;
  });
  const act = useSave((v: { action: "approve" | "reopen"; reason?: { code: string; text?: string } }) => api.actOnSetupStep(code, step.stepNo, v.action, v.reason));
  const canEdit = menu.canEdit && setup.canEditStep.includes(step.stepNo) && step.status !== "DONE";
  const canApprove = menu.canEdit && setup.canApproveStep.includes(step.stepNo);
  const canReopen = menu.canEdit && step.status === "DONE" && setup.canEditStep.includes(step.stepNo) && setup.stationStatus !== "ACTIVE";
  return (
    <Card title={`${step.stepNo}. ${t(`step.${step.code}`)}`} action={<Tag tone={STEP_TONE[step.status]}>{t(`status.${step.status}`)}</Tag>}>
      <p className="text-sm">{t(`hint.${step.code}`)}</p>
      <p className="text-sm text-muted-foreground">{t("owner", { role: role(step.ownerRole) })}{step.approverRole && ` · ${t("approver", { role: role(step.approverRole) })}`}{step.waitingFor && ` · ${wait(step.waitingFor.code)}`}</p>
      <div className="flex flex-wrap gap-3 text-sm">{(STEP_LINKS[step.code] ?? []).map((x) => <Link key={x} href={`/roster/settings/${x}?station=${code}`} className="font-medium text-primary hover:underline">{t(`link.${x}`)}</Link>)}</div>
      {step.stepNo < 7 && <Field label={t("notes")}><textarea rows={3} value={notes} disabled={!canEdit} onChange={(e) => setNotes(e.target.value)} className={cn(fieldClass, "h-auto py-2")} /></Field>}
      <div className="flex flex-wrap gap-2">
        {canEdit && <><Button type="button" size="md" variant="outline" disabled={save.pending} onClick={() => save.save(false)}>{ts("saveDraft")}</Button><Button type="button" size="md" disabled={save.pending || step.status === "WAITING_EXTERNAL"} onClick={() => save.save(true)}>{step.approverRole ? ts("sendForApproval") : t("markDone")}</Button></>}
        {canApprove && <Button type="button" size="md" disabled={act.pending} onClick={() => act.save({ action: "approve" })}>{ts("approve")}</Button>}
        {(canReopen || canApprove) && <Button type="button" size="md" variant="outline" onClick={() => setReopening(true)}>{canApprove ? ts("sendBack") : t("reopen")}</Button>}
        {step.code === "LABOR_RULE_SET" && menu.canCreate && <Button type="button" size="md" variant="outline" onClick={() => setRequesting(true)}>{t("requestTemplate")}</Button>}
      </div>
      {reopening && <ConfirmModal title={canApprove ? ts("sendBack") : t("reopen")} confirm={canApprove ? ts("sendBack") : t("reopen")} reasonContext="SETTING" pending={act.pending} onClose={() => setReopening(false)} onConfirm={(reason) => act.save({ action: "reopen", reason }, () => setReopening(false))} />}
      {requesting && <TemplateRequest setup={setup} onClose={() => setRequesting(false)} />}
    </Card>
  );
}

function TemplateRequest({ setup, onClose }: { setup: StationSetup; onClose: () => void }) {
  const t = useTranslations("RosterPlatform.settings.setup");
  const ts = useTranslations("RosterPlatform.settings");
  const [f, setF] = useState({ title: "", description: "", sourceRef: "" });
  const send = useSave(() => api.requestRuleTemplate({ ...f, ruleSetId: setup.ruleSetId, stationCode: setup.stationCode }), ts("sent"));
  return (
    <Modal title={t("requestTemplate")} description={t("requestHint")} onClose={onClose} footer={<><CancelButton onClick={onClose} /><Button type="button" size="md" disabled={!f.title.trim() || !f.description.trim() || !f.sourceRef.trim() || send.pending} onClick={() => send.save(undefined, onClose)}>{ts("send")}</Button></>}>
      <Field label={t("reqTitle")} required><input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} className={fieldClass} /></Field>
      <Field label={t("reqText")} required><textarea rows={3} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} className={cn(fieldClass, "h-auto py-2")} /></Field>
      <Field label={t("reqSource")} required><input value={f.sourceRef} onChange={(e) => setF({ ...f, sourceRef: e.target.value })} className={fieldClass} /></Field>
    </Modal>
  );
}

export function NewStation({ onClose, onDone }: { onClose: () => void; onDone: (code: string) => void }) {
  const t = useTranslations("RosterPlatform.settings.stations");
  const ts = useTranslations("RosterPlatform.settings");
  const { stations } = useRosterContext();
  const q = useSettings(["countries"], api.searchCountries);
  const countries = q.data ?? [];
  const zones = [...new Set([...countries.map((c) => c.timezone), ...stations.map((s) => s.timezone)])];
  const zoneOf = (c: string) => countries.find((x) => x.code === c)?.timezone ?? zones[0] ?? "";
  // Empty until the user picks: the first country and its time zone are then used
  const [v, setF] = useState({ stationCode: "", name: "", countryCode: "", timezone: "", goLiveDate: "" });
  const countryCode = v.countryCode || (countries[0]?.code ?? "");
  const f = { ...v, countryCode, timezone: v.timezone || zoneOf(countryCode) };
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const taken = stations.some((s) => s.code === f.stationCode);
  const create = useSave(() => api.createStationSetup(f));
  return (
    <Modal title={t("add")} description={t("addHint")} onClose={onClose} footer={<><CancelButton onClick={onClose} /><Button type="button" size="md" disabled={!/^[A-Z]{3}$/.test(f.stationCode) || taken || !f.name.trim() || !f.countryCode || !f.goLiveDate || create.pending} onClick={() => create.save(undefined, (r) => onDone(r.stationCode))}>{ts("create")}</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("code")} required><input maxLength={3} value={f.stationCode} onChange={(e) => set({ stationCode: e.target.value.toUpperCase() })} className={fieldClass} /></Field>
        <Field label={t("name")} required><input value={f.name} onChange={(e) => set({ name: e.target.value })} className={fieldClass} /></Field>
        <Field label={t("country")}><select value={f.countryCode} onChange={(e) => set({ countryCode: e.target.value, timezone: zoneOf(e.target.value) })} className={fieldClass}>{countries.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</select></Field>
        <Field label={t("timezone")}><select value={f.timezone} onChange={(e) => set({ timezone: e.target.value })} className={fieldClass}>{zones.map((z) => <option key={z}>{z}</option>)}</select></Field>
        <Field label={t("goLive")} required><input type="date" value={f.goLiveDate} onChange={(e) => set({ goLiveDate: e.target.value })} className={fieldClass} /></Field>
      </div>
      {taken && <p role="alert" className="text-sm text-red-700">{t("taken")}</p>}
      <p className="text-xs text-muted-foreground">{t("countryHint")}</p>
    </Modal>
  );
}
