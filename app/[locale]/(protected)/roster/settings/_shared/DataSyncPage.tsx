"use client";

/** Data sync (prototype 16): how fresh each source is, and the data problems its owner has to fix. */
import { useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import * as api from "@/lib/api/roster-platform/settings/api";
import { useSettings } from "@/lib/api/roster-platform/settings/hooks";
import type { DataSource } from "@/lib/api/roster-platform/common/types";
import type { DataIssue, SourceStatus } from "@/lib/api/roster-platform/settings/types";
import { EmptyState, QueryState, fieldClass } from "../../flights/_shared/AssignBits";
import { CancelButton, Card, Field, Modal } from "../../schedule/_shared/common";
import { DataTable, EditButton, Tag, useCodeLabel, useDateTime, useSave, useSettingsPerm, type Tone } from "./common";

const STATUS: Record<SourceStatus["status"], Tone> = { OK: "green", STALE: "amber", ERROR: "red", NOT_CONNECTED: "grey" };
const ISSUE: Record<DataIssue["status"], Tone> = { OPEN: "red", NOTIFIED: "blue", RESOLVED: "green" };

export function DataSyncPage() {
  const t = useTranslations("RosterPlatform.settings.sync");
  const name = useCodeLabel("sync.source");
  const feed = useCodeLabel("sync.feed");
  const impact = useCodeLabel("sync.impact");
  const at = useDateTime();
  const { menu } = useSettingsPerm(null);
  const sources = useSettings(["sources"], api.getDataSources, { refetchInterval: 60_000 });
  const recheck = useSave(() => api.recheckSources(), t("checking"));
  const [source, setSource] = useState<DataSource | null>(null);
  const [week, setWeek] = useState(false);
  const [hide, setHide] = useState(true);
  const [open, setOpen] = useState<number | null>(null);
  const issues = useSettings(["issues", source, week, hide], () => api.searchIssues({ sources: source ? [source] : [], affectsCurrentWeekOnly: week, hideResolved: hide }), { keep: true });
  const facets = issues.data?.facets.bySource ?? {};
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm text-muted-foreground">{t("hint")}</p>{menu.canEdit && <Button type="button" size="md" variant="outline" disabled={recheck.pending} onClick={() => recheck.save(undefined)}><RefreshCw className="mr-1 h-4 w-4" />{t("recheck")}</Button>}</div>
      {!sources.data ? <QueryState isError={sources.isError} onRetry={() => void sources.refetch()} /> : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {sources.data.map((s) => (
            <section key={s.source} className="space-y-1 rounded-lg border border-border p-3 text-sm">
              <div className="flex items-center justify-between gap-2"><h3 className="font-semibold">{name(s.source)}</h3><Tag tone={STATUS[s.status]}>{t(`status.${s.status}`)}</Tag></div>
              <p className="text-muted-foreground">{feed(s.feedName)} · {t(`direction.${s.direction}`)}</p>
              <p>{s.lastInboundAt ? t("received", { time: at(s.lastInboundAt) }) : t("never")}</p>
              {s.lastOutbound && <p>{t("sent", { time: at(s.lastOutbound.at), ref: s.lastOutbound.ref })}</p>}
              {s.staleSubFeeds?.map((f) => <p key={f.feed} className="text-amber-800">{t("stale", { feed: f.feed, time: at(f.lastAt) })}</p>)}
              {s.impact && <p className="text-muted-foreground">{impact(s.impact.code, s.impact.params)}</p>}
              {s.openIssues > 0 && <button type="button" className="font-medium text-primary hover:underline" onClick={() => setSource(s.source)}>{t("issues", { count: s.openIssues })}</button>}
            </section>
          ))}
        </div>
      )}
      <Card title={t("issuesTitle")}>
        <div className="flex flex-wrap items-center gap-2">
          {[null, ...Object.keys(facets).filter((k) => k !== "ALL")].map((k) => <button key={k ?? "ALL"} type="button" aria-pressed={source === k} onClick={() => setSource(k as DataSource | null)} className={cn("rounded-full border px-3 py-1 text-xs font-medium", source === k ? "border-primary bg-primary text-primary-foreground" : "border-border hover:bg-muted")}>{k ? name(k) : t("all")} {facets[k ?? "ALL"] ?? 0}</button>)}
          <label className="ml-2 flex items-center gap-1.5 text-sm"><input type="checkbox" checked={week} onChange={(e) => setWeek(e.target.checked)} />{t("thisWeek")}</label>
          <label className="flex items-center gap-1.5 text-sm"><input type="checkbox" checked={hide} onChange={(e) => setHide(e.target.checked)} />{t("hideResolved")}</label>
        </div>
        {!issues.data ? <QueryState isError={issues.isError} onRetry={() => void issues.refetch()} /> : !issues.data.items.length ? <EmptyState>{t("none")}</EmptyState> : <Issues items={issues.data.items} onOpen={setOpen} />}
      </Card>
      {open && <IssueDialog id={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

function Issues({ items, onOpen }: { items: DataIssue[]; onOpen: (id: number) => void }) {
  const t = useTranslations("RosterPlatform.settings.sync");
  const name = useCodeLabel("sync.source");
  const text = useCodeLabel("sync.issue");
  const impact = useCodeLabel("sync.impact");
  const team = useCodeLabel("sync.team");
  const at = useDateTime();
  return (
    <DataTable head={[t("problem"), t("effect"), t("owner"), t("found"), t("state"), ""]}>
      {items.map((i) => (
        <tr key={i.id}>
          <td className="min-w-56"><b className="font-medium">{text(i.issueCode, i.detail)}</b><span className="block text-xs text-muted-foreground">{name(i.source)}{i.affectsCurrentWeek && ` · ${t("thisWeekTag")}`}</span></td>
          <td className="min-w-40">{impact(i.impact.code, i.impact.params)}</td>
          <td>{team(i.ownerTeam)}</td>
          <td className="whitespace-nowrap">{at(i.detectedAt)}</td>
          <td><Tag tone={ISSUE[i.status]}>{t(`issueStatus.${i.status}`)}</Tag>{i.notifiedAt && <span className="block text-xs text-muted-foreground">{at(i.notifiedAt)}</span>}{i.fixedAtSourceAt && i.status !== "RESOLVED" && <span className="block text-xs text-emerald-700">{t("fixed")}</span>}</td>
          <td className="text-right"><EditButton onClick={() => onOpen(i.id)}>{t("open")}</EditButton></td>
        </tr>
      ))}
    </DataTable>
  );
}

function IssueDialog({ id, onClose }: { id: number; onClose: () => void }) {
  const t = useTranslations("RosterPlatform.settings.sync");
  const ts = useTranslations("RosterPlatform.settings");
  const text = useCodeLabel("sync.issue");
  const impact = useCodeLabel("sync.impact");
  const team = useCodeLabel("sync.team");
  const at = useDateTime();
  const perm = useSettingsPerm(null);
  const q = useSettings(["issue", id], () => api.getIssue(id));
  const [message, setMessage] = useState("");
  const notify = useSave(() => api.notifyIssue(id, message.trim()), t("notified"));
  const note = useSave(() => api.addIssueNote(id, message.trim()));
  const i = q.data;
  const can = perm.edit("DATA_ISSUE_NOTIFY") && i?.status !== "RESOLVED";
  return (
    <Modal
      title={i ? text(i.issueCode, i.detail) : t("problem")}
      description={i && impact(i.impact.code, i.impact.params)}
      onClose={onClose}
      footer={<><CancelButton onClick={onClose}>{ts("close")}</CancelButton>{can && <><Button type="button" size="md" variant="outline" disabled={!message.trim() || note.pending} onClick={() => note.save(undefined, () => setMessage(""))}>{t("addNote")}</Button><Button type="button" size="md" disabled={notify.pending} onClick={() => notify.save(undefined, () => setMessage(""))}>{t("notify", { team: i ? team(i.ownerTeam) : "" })}</Button></>}</>}
    >
      {!i ? <QueryState isError={q.isError} onRetry={() => void q.refetch()} rows={2} /> : (
        <>
          <p className="text-sm text-muted-foreground">{t("fixAtSource", { team: team(i.ownerTeam) })}</p>
          <div className="flex gap-3 text-sm">{i.links.map((l) => <Link key={l.href} href={l.href} className="font-medium text-primary hover:underline">{t(`link.${l.kind}`)}</Link>)}</div>
          {can && <Field label={t("message")}><textarea rows={3} value={message} onChange={(e) => setMessage(e.target.value)} className={cn(fieldClass, "h-auto py-2")} /></Field>}
          <section className="space-y-1"><h3 className="text-sm font-semibold">{t("history")}</h3><ul className="space-y-1 text-sm">{i.history.map((h, n) => <li key={n}>{at(h.at)} · {t(`historyAction.${h.action}`)}{h.by && ` · ${h.by}`}{h.text && <span className="block text-muted-foreground">{h.text}</span>}</li>)}</ul></section>
        </>
      )}
    </Modal>
  );
}
