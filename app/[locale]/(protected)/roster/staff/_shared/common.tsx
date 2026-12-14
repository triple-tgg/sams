"use client";

/** Small pieces shared by the staff and qualification pages. The roster reads this data; QA, Training and HR own it. */
import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import type { UseQueryResult } from "@tanstack/react-query";
import { useMutation } from "@tanstack/react-query";
import { Download, Lock } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useRosterContext } from "@/components/roster";
import { useMenuPermission } from "@/hooks/use-menu-permission";
import { MENU } from "@/lib/permission-codes";
import { hasRole } from "@/lib/roster/access";
import { stationToday } from "@/lib/roster/time";
import { RosterApiError, isRosterMock } from "@/lib/api/roster-platform/common/client";
import type { RosterRole } from "@/lib/api/roster-platform/common/types";
import * as api from "@/lib/api/roster-platform/staff/api";
import { useStaffWrite } from "@/lib/api/roster-platform/staff/hooks";
import type * as T from "@/lib/api/roster-platform/staff/types";
import { EmptyState, QueryState, fieldClass } from "../../flights/_shared/AssignBits";
import { useFlightNav } from "../../flights/_shared/useFlightFilter";
import { CancelButton, Field, Modal, Notice, useDryRun } from "../../schedule/_shared/common";
import { Tag, fullDay, useDateTime, type Tone } from "../../settings/_shared/common";

// ── Text, links and the station ────────────────────────────

/** Server code as text, or the code itself when there is no text for it */
export function useLabel(ns: string) {
  const t = useTranslations(`RosterPlatform.staff.${ns}`);
  return (code: string, params?: T.Params) => (t.has(code) ? t(code, params) : code);
}
/** Turns date parameters into "5 Jan 2027" before they go into a sentence */
export const dateParams = (p: T.Params): T.Params => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? fullDay(v) : v]));
export function useHref() {
  const locale = useLocale();
  return (path: string) => `/${locale}${path}`;
}
/** "" = every station, as the staff endpoints expect */
export function useStationScope() {
  const { stationCode, timezone } = useRosterContext();
  return { station: !stationCode || stationCode === "ALL" ? "" : stationCode, today: stationToday(timezone) };
}
export function useTab<V extends string>(tabs: readonly V[]): V {
  const raw = useSearchParams().get("tab") as V | null;
  return raw && tabs.includes(raw) ? raw : tabs[0];
}
export function useOpenPerson() {
  const nav = useFlightNav();
  return (id: number | null) => nav({ person: id ? String(id) : null });
}
export function PersonLink({ id, children, className }: { id: number; children: ReactNode; className?: string }) {
  const open = useOpenPerson();
  return <button type="button" className={cn("text-left font-medium text-primary hover:underline", className)} onClick={() => open(id)}>{children}</button>;
}

// ── Layout ─────────────────────────────────────────────────

/** Loading, no access, not found and error states of a query */
export function Loaded<R>({ q, children, rows }: { q: UseQueryResult<R>; children: (data: R) => ReactNode; rows?: number }) {
  const t = useTranslations("RosterPlatform.staff");
  const status = q.error instanceof RosterApiError ? q.error.status : 0;
  if (q.isError && status === 403) return <EmptyState>{t("noAccess")}</EmptyState>;
  if (q.isError && status === 404) return <EmptyState>{t("notFound")}</EmptyState>;
  if (q.data === undefined) return <QueryState isError={q.isError} onRetry={() => void q.refetch()} rows={rows} />;
  return (
    <div className={cn("transition-opacity", q.isPlaceholderData && "opacity-60")} aria-busy={q.isPlaceholderData}>
      {q.isError && <div className="mb-3"><QueryState isError onRetry={() => void q.refetch()} /></div>}
      {children(q.data)}
    </div>
  );
}

export function TabBar<V extends string>({ tabs, value, extra, label }: { tabs: { value: V; label: string; count?: number }[]; value: V; extra?: ReactNode; label: string }) {
  const nav = useFlightNav();
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border">
      <div className="-mb-px flex max-w-full overflow-x-auto overflow-y-hidden" role="tablist" aria-label={label}>
        {tabs.map((o) => (
          <button key={o.value} type="button" role="tab" aria-selected={value === o.value} onClick={() => nav({ tab: o.value, page: null })} className={cn("h-10 shrink-0 border-b-2 px-3 text-sm font-medium", value === o.value ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground")}>
            {o.label} {o.count !== undefined && <span className="tabular-nums opacity-75">{o.count}</span>}
          </button>
        ))}
      </div>
      {extra}
    </div>
  );
}

export function StatCards({ items }: { items: { label: string; value: ReactNode; hint?: string; tone?: "red" | "amber"; href?: string }[] }) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-[repeat(auto-fit,minmax(9rem,1fr))]">
      {items.map((i) => {
        const body = (
          <>
            <div className="text-xs font-medium text-muted-foreground">{i.label}</div>
            <div className={cn("text-2xl font-semibold tabular-nums", i.tone === "red" && "text-red-700", i.tone === "amber" && "text-amber-700")}>{i.value}</div>
            {i.hint && <div className="text-xs text-muted-foreground">{i.hint}</div>}
          </>
        );
        const cls = "block rounded-lg border border-border p-3";
        return i.href ? <Link key={i.label} href={i.href} className={cn(cls, "hover:bg-muted/50")}>{body}</Link> : <div key={i.label} className={cls}>{body}</div>;
      })}
    </div>
  );
}

/** "Data from QA 8 Dec 06:00 · HR ..."; orange when a source is older than 24 hours */
export function Sources({ list }: { list: T.SyncStamp[] }) {
  const t = useTranslations("RosterPlatform.staff");
  const name = useLabel("source");
  const at = useDateTime();
  const stale = list.some((s) => s.isStale);
  return <p className={cn("text-xs", stale ? "font-medium text-orange-700" : "text-muted-foreground")}>{stale ? t("staleFrom") : t("dataFrom")} {list.map((s) => `${name(s.source)} ${at(s.syncedAt)}`).join(" · ")}</p>;
}

export function Pager({ page, size, total, onPage }: { page: number; size: number; total: number; onPage: (p: number) => void }) {
  const t = useTranslations("RosterPlatform.staff");
  const last = Math.max(1, Math.ceil(total / size));
  if (last === 1) return null;
  return (
    <div className="flex items-center justify-end gap-2 pt-2 text-sm">
      <span className="tabular-nums text-muted-foreground">{t("pageOf", { page, last, total })}</span>
      <Button type="button" size="sm" variant="outline" disabled={page <= 1} onClick={() => onPage(page - 1)}>{t("prev")}</Button>
      <Button type="button" size="sm" variant="outline" disabled={page >= last} onClick={() => onPage(page + 1)}>{t("next")}</Button>
    </div>
  );
}

export function SearchInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} className={cn(fieldClass, "w-full sm:w-64")} />;
}
export function Check({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return <label className="flex h-9 cursor-pointer items-center gap-1.5 text-sm"><input type="checkbox" className="accent-primary" checked={checked} onChange={(e) => onChange(e.target.checked)} />{children}</label>;
}

// ── Qualification values ───────────────────────────────────

export const QUAL_TONE: Record<T.QualCellStatus, Tone> = { VALID: "green", EXPIRING: "amber", EXPIRED: "red", PENDING: "grey", NO_TYPE_RATING: "violet", NONE: "grey" };
const CELL: Record<T.QualCellStatus, string> = { VALID: "bg-emerald-100 text-emerald-900", EXPIRING: "bg-amber-100 text-amber-900", EXPIRED: "bg-red-100 text-red-800", PENDING: "bg-slate-100 text-slate-700", NO_TYPE_RATING: "bg-violet-100 text-violet-800", NONE: "" };
const MARK: Record<T.QualCellStatus, string> = { VALID: "✓", EXPIRING: "✓", EXPIRED: "✕", PENDING: "…", NO_TYPE_RATING: "!", NONE: "" };

export function QualCell({ status, text, validTo, notAuthorized }: { status: T.QualCellStatus; text?: string; validTo?: string | null; notAuthorized?: boolean }) {
  const t = useTranslations("RosterPlatform.staff");
  if (status === "NONE") return null;
  const dated = validTo && (status === "EXPIRING" || status === "EXPIRED");
  const title = [t(`qual.${status}`), notAuthorized && t("notAuthorized"), validTo && t("validTo", { date: fullDay(validTo) })].filter(Boolean).join(" · ");
  return (
    <span title={title} className={cn("inline-block min-w-8 rounded px-1.5 py-0.5 text-center text-xs font-semibold leading-tight", notAuthorized ? "bg-sky-50 text-sky-800" : CELL[status])}>
      {text ?? MARK[status]}
      <span className="sr-only"> {title}</span>
      {dated && <span className="block text-[10px] font-normal">{fullDay(validTo).replace(/ \d\d(\d\d)$/, " $1")}</span>}
    </span>
  );
}
export function QualLegend({ statuses, notAuthorized }: { statuses: T.QualCellStatus[]; notAuthorized?: boolean }) {
  const t = useTranslations("RosterPlatform.staff");
  return (
    <ul className="flex flex-wrap gap-3 text-xs text-muted-foreground">
      {statuses.map((s) => <li key={s} className="flex items-center gap-1"><span className={cn("inline-block h-4 min-w-5 rounded px-1 text-center font-semibold", CELL[s])} aria-hidden="true">{MARK[s]}</span>{t(`qual.${s}`)}</li>)}
      {notAuthorized && <li className="flex items-center gap-1"><span className="inline-block h-4 w-5 rounded bg-sky-50 ring-1 ring-sky-200" aria-hidden="true" />{t("notAuthorized")}</li>}
    </ul>
  );
}
export function QualTag({ status }: { status: T.QualCellStatus }) {
  const t = useTranslations("RosterPlatform.staff.qual");
  return <Tag tone={QUAL_TONE[status]}>{t(status)}</Tag>;
}

const COMPARE: Record<T.ComparisonStatus, string> = { ENOUGH: "bg-emerald-500", TIGHT: "bg-amber-500", SHORT: "bg-red-500", NO_MINIMUM: "bg-slate-300" };
export const COMPARE_TONE: Record<T.ComparisonStatus, Tone> = { ENOUGH: "green", TIGHT: "amber", SHORT: "red", NO_MINIMUM: "grey" };
/** Bar of the actual number with a black line at the minimum */
export function CompareBar({ actual, minimum, status, label }: { actual: number; minimum: number; status: T.ComparisonStatus; label?: string }) {
  const t = useTranslations("RosterPlatform.staff");
  const max = Math.max(actual, minimum, 1) * 1.15;
  const pct = (n: number) => `${(n / max) * 100}%`;
  return (
    <div className="flex items-center gap-2 text-xs" title={`${t(`compare.${status}`)} · ${t("actualOfMin", { actual, minimum })}`}>
      {label && <span className="w-9 shrink-0 text-muted-foreground">{label}</span>}
      <span className="relative h-2.5 min-w-12 flex-1 rounded bg-muted" aria-hidden="true">
        <span className={cn("absolute inset-y-0 left-0 rounded", COMPARE[status])} style={{ width: pct(actual) }} />
        <span className="absolute -inset-y-0.5 w-0.5 bg-black" style={{ left: pct(minimum) }} />
      </span>
      <span className="w-12 shrink-0 tabular-nums">{actual}/{minimum}</span>
      <span className="sr-only">{t(`compare.${status}`)}</span>
    </div>
  );
}

/** A value the viewer's role may not see (not the same as "no value") */
export function Masked() {
  const t = useTranslations("RosterPlatform.staff");
  return <span title={t("masked")} className="inline-flex text-muted-foreground"><Lock className="h-3.5 w-3.5" aria-hidden="true" /><span className="sr-only">{t("masked")}</span></span>;
}

/** A qualification as short text, e.g. "B737 CFM56-7B · B1" */
export function useQualName() {
  const kind = useLabel("kind");
  const training = useLabel("training");
  return (q: Partial<T.Qualification> & { kind: string }) => {
    if (q.kind === "TRAINING") return training(q.trainingCode ?? "");
    return [kind(q.kind), [q.airlineCode, q.aircraftTypeCode, q.engineCode].filter(Boolean).join(" "), q.category].filter(Boolean).join(" · ");
  };
}

// ── Errors, exports and notices ────────────────────────────

const KNOWN = ["FORBIDDEN", "VALIDATION_FAILED", "VERSION_CONFLICT", "READ_ONLY_SOURCE", "UPSTREAM_UNAVAILABLE", "NETWORK_ERROR", "NOT_FOUND"];
export function useStaffError() {
  const t = useTranslations("RosterPlatform.staff.errors");
  return (err: unknown) => {
    const code = err instanceof RosterApiError ? err.errorCode : "";
    toast.error(KNOWN.includes(code) ? t(code) : err instanceof Error && err.message ? err.message : t("generic"));
  };
}
export function ExportButton({ run, children }: { run: () => Promise<T.ExportFile>; children: ReactNode }) {
  const t = useTranslations("RosterPlatform.flights");
  const onError = useStaffError();
  const m = useMutation({ mutationFn: run, onError, onSuccess: (f) => (isRosterMock() ? void toast.info(t("exportMock")) : window.location.assign(f.fileUrl)) });
  return <Button type="button" size="md" variant="outline" disabled={m.isPending} onClick={() => m.mutate()}><Download className="mr-1 h-4 w-4" aria-hidden="true" />{children}</Button>;
}

const NOTIFY_ROLES: RosterRole[] = ["PLANNER", "STATION_MANAGER", "SHIFT_LEAD"];
/** Qualification Tracking menu permission AND a role at the person's station */
export function useCanNotify(stationCode: string | null, roles = NOTIFY_ROLES) {
  const { me } = useRosterContext();
  const { canEdit } = useMenuPermission(MENU.ROSTER_QUALIFICATIONS);
  return canEdit && roles.some((r) => hasRole(me, r, stationCode || null));
}

export interface NotifyProps {
  ownerRole: T.OwnerRole;
  topic: T.NoticeTopic;
  targets: T.NoticeTarget[];
  /** What the owner is told about, one line per target */
  items: string[];
}
export function NotifyButton({ stationCode, state, label, roles, onSent, disabled, ...req }: NotifyProps & { stationCode: string | null; state?: T.NoticeState | null; label?: string; roles?: RosterRole[]; onSent?: () => void; disabled?: boolean }) {
  const t = useTranslations("RosterPlatform.staff.notify");
  const at = useDateTime();
  const can = useCanNotify(stationCode, roles);
  const [open, setOpen] = useState(false);
  return (
    <span className="inline-flex flex-col items-start gap-0.5">
      {can && <Button type="button" size="sm" variant="outline" disabled={disabled} onClick={() => setOpen(true)}>{label ?? t(`to.${req.ownerRole}`)}</Button>}
      {state && <span className="text-xs text-muted-foreground">{t("sentOn", { time: at(state.lastNotifiedAt) })}</span>}
      {open && <NotifyDialog {...req} onClose={() => setOpen(false)} onSent={onSent} />}
    </span>
  );
}
function NotifyDialog({ ownerRole, topic, targets, items, onClose, onSent }: NotifyProps & { onClose: () => void; onSent?: () => void }) {
  const t = useTranslations("RosterPlatform.staff.notify");
  const tc = useTranslations("RosterPlatform.staff");
  const at = useDateTime();
  const onError = useStaffError();
  const [message, setMessage] = useState("");
  const [attachImpact, setImpact] = useState(true);
  const [picked, setPicked] = useState(() => targets.map((_, i) => i));
  const chosen = targets.filter((_, i) => picked.includes(i));
  const body = { ownerRole, topic, targets: chosen, message: message.trim(), attachImpact, force: false };
  const preview = useDryRun(["notice", ownerRole, topic, chosen], () => api.sendNotice({ ...body, message: "", dryRun: true }), chosen.length > 0);
  const send = useStaffWrite(api.sendNotice);
  const already = preview.data?.status === "ALREADY_NOTIFIED" ? preview.data : null;
  const go = () =>
    send.mutate({ ...body, force: !!already }, {
      onError,
      onSuccess: (r) => {
        if (r.status === "ALREADY_NOTIFIED") return void preview.refetch();
        toast.success(t("done", { owner: tc(`owner.${ownerRole}`) }));
        onSent?.();
        onClose();
      },
    });
  return (
    <Modal title={t(`to.${ownerRole}`)} description={t(`topic.${topic}`)} onClose={onClose} footer={<><CancelButton onClick={onClose} /><Button type="button" size="md" disabled={send.isPending || !chosen.length || !preview.data} onClick={go}>{already ? t("again") : t("send")}</Button></>}>
      {already && <Notice tone="warn">{t("already", { time: at(already.alreadyNotifiedAt) })}</Notice>}
      {preview.isError && <QueryState isError onRetry={() => void preview.refetch()} />}
      <ul className="space-y-1 text-sm">
        {items.map((text, i) => <li key={i}>{targets.length > 1 ? <Check checked={picked.includes(i)} onChange={(on) => setPicked(on ? [...picked, i].sort((a, b) => a - b) : picked.filter((x) => x !== i))}>{text}</Check> : text}</li>)}
      </ul>
      <Field label={t("message")}><textarea rows={3} maxLength={1000} value={message} onChange={(e) => setMessage(e.target.value)} className={cn(fieldClass, "h-auto py-2")} /></Field>
      <Check checked={attachImpact} onChange={setImpact}>{t("attach")}</Check>
      {preview.data && <p className="text-xs text-muted-foreground">{t("recipients", { count: preview.data.recipients.count, channels: preview.data.recipients.channel.map((c) => t(`channel.${c}`)).join(" + ") })}</p>}
      <p className="text-xs text-muted-foreground">{t("readOnly")}</p>
    </Modal>
  );
}

export { EmptyState, fieldClass, fullDay };
