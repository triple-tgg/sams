"use client";

/** Teams (prototype 24b): who is in which team. Changes stay in the browser until saved with a start date. */
import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { DataFreshnessBadge, useRosterContext } from "@/components/roster";
import * as api from "@/lib/api/roster-platform/settings/api";
import { useSettings, useSettingsWrite } from "@/lib/api/roster-platform/settings/hooks";
import type { Reason } from "@/lib/api/roster-platform/common/types";
import type { SetupTeam, TeamGap, TeamMember, TeamSave, TeamSetup, TeamSuggestion } from "@/lib/api/roster-platform/settings/types";
import { addMonths, monthLabel, monthStart } from "@/lib/roster/schedule/grid";
import { stationToday } from "@/lib/roster/time";
import { EMPTY_REASON, EmptyState, QueryState, ReasonPicker, cleanReason, fieldClass, useReasonValid } from "../../flights/_shared/AssignBits";
import { CancelButton, Card, Field, Modal, Notice, useDryRun } from "../../schedule/_shared/common";
import { NumberInput, Tag, fullDay, useCodeLabel, useErrorText, useSave, useSettingsPerm, useUnsaved } from "./common";

export function TeamsPage() {
  const { stationCode } = useRosterContext();
  return stationCode ? <Station key={stationCode} stationCode={stationCode} /> : null;
}

function Station({ stationCode }: { stationCode: string }) {
  const q = useSettings(["teams", stationCode], () => api.searchTeams(stationCode));
  if (!q.data) return <QueryState isError={q.isError} onRetry={() => void q.refetch()} />;
  return <Board key={q.data.rowVersion} stationCode={stationCode} setup={q.data} />;
}

const toSave = (teams: SetupTeam[]): TeamSave["teams"] =>
  teams.map((x) => ({ teamId: x.teamId, name: x.name, shiftLeadStaffId: x.shiftLeadStaffId, rotationPatternId: x.rotationPatternId, patternStartDay: x.patternStartDay, members: x.members.map((m) => ({ staffId: m.staffId, role: m.role })) }));

/** A team that loses its shift lead has none until one is picked */
const move = (teams: SetupTeam[], staffId: number, toTeamId: number): SetupTeam[] => {
  const from = teams.find((x) => x.members.some((m) => m.staffId === staffId));
  const who = from?.members.find((m) => m.staffId === staffId);
  if (!from || !who || from.teamId === toTeamId) return teams;
  return teams.map((x) =>
    x.teamId === from.teamId
      ? { ...x, members: x.members.filter((m) => m !== who), shiftLeadStaffId: x.shiftLeadStaffId === staffId ? null : x.shiftLeadStaffId }
      : x.teamId === toTeamId
        ? { ...x, members: [...x.members, who] }
        : x,
  );
};

function Board({ stationCode, setup }: { stationCode: string; setup: TeamSetup }) {
  const t = useTranslations("RosterPlatform.settings.teams");
  const ts = useTranslations("RosterPlatform.settings");
  const gapText = useCodeLabel("teams.gap");
  const perm = useSettingsPerm();
  const { timezone, timeDisplay } = useRosterContext();
  const canEdit = perm.edit("TEAM_EDIT");
  const [teams, setTeams] = useState(setup.teams);
  const [from, setFrom] = useState(addMonths(monthStart(stationToday(timezone)), 1));
  const [saving, setSaving] = useState(false);
  const [drafting, setDrafting] = useState(false);
  const [over, setOver] = useState<number | null>(null);
  const payload = useMemo(() => toSave(teams), [teams]);
  const dirty = JSON.stringify(payload) !== JSON.stringify(toSave(setup.teams));
  useUnsaved(dirty);
  const patterns = useSettings(["patterns", stationCode], () => api.searchPatterns(stationCode));
  const month = from.slice(0, 7);
  const cover = useDryRun(["teams", stationCode, payload, month], () => api.checkTeams(stationCode, payload, month), teams.length > 0 && !!from);
  const [asked, setAsked] = useState<string | null>(null);
  const suggestKey = JSON.stringify([payload, month]);
  const suggest = useDryRun(["team-moves", stationCode, suggestKey], () => api.suggestMoves(stationCode, payload, month), asked === suggestKey);
  const home = new Map(setup.teams.flatMap((x) => x.members.map((m) => [m.staffId, x.teamId] as const)));
  const people = new Map(teams.flatMap((x) => x.members.map((m) => [m.staffId, m.shortName] as const)));
  const teamName = (id: number) => teams.find((x) => x.teamId === id)?.name ?? "";
  const patch = (id: number, p: Partial<SetupTeam>) => setTeams((all) => all.map((x) => (x.teamId === id ? { ...x, ...p } : x)));
  const moveTo = (staffId: number, teamId: number) => setTeams((all) => move(all, staffId, teamId));
  const gaps = cover.data?.gaps ?? [];
  const blocked = gaps.some((g) => g.severity === "BLOCK");
  const moved = [...home].filter(([id, team]) => teams.find((x) => x.members.some((m) => m.staffId === id))?.teamId !== team).length;
  if (!teams.length) return <EmptyState>{t("none")}</EmptyState>;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1 text-sm">
          <DataFreshnessBadge syncedAt={setup.source.syncedAt} sourceLabel="Human OS" timezone={timezone} timeDisplay={timeDisplay} />
          <p className="text-muted-foreground">{t("current", { date: fullDay(setup.effectiveFrom) })}</p>
        </div>
        {canEdit && (
          <div className="flex flex-wrap items-end gap-2">
            <Field label={t("from")}><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={fieldClass} /></Field>
            {perm.create("TEAM_EDIT") && <Button type="button" size="md" variant="outline" onClick={() => setDrafting(true)}>{t("autoDraft")}</Button>}
            {dirty && <CancelButton onClick={() => setTeams(setup.teams)}>{t("undo")}</CancelButton>}
            <Button type="button" size="md" disabled={!dirty || !from || blocked || !cover.data || cover.isFetching} onClick={() => setSaving(true)}>{ts("save")}</Button>
          </div>
        )}
      </div>
      {dirty && <Notice>{t("unsaved", { count: moved })}</Notice>}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
        {teams.map((x) => (
          <section
            key={x.teamId}
            aria-label={x.name}
            onDragOver={(e) => canEdit && (e.preventDefault(), setOver(x.teamId))}
            onDragLeave={() => setOver(null)}
            onDrop={(e) => {
              e.preventDefault();
              setOver(null);
              const id = Number(e.dataTransfer.getData("text/plain"));
              if (id && canEdit) moveTo(id, x.teamId);
            }}
            className={cn("min-w-0 space-y-3 rounded-lg border border-border p-3", over === x.teamId && "border-primary bg-primary/5")}
          >
            <div className="flex items-center justify-between"><h3 className="font-semibold">{x.name}</h3><Tag>{t("count", { cs: x.members.filter((m) => m.position === "CS").length, mech: x.members.filter((m) => m.position === "MECH").length })}</Tag></div>
            <div className="space-y-2">
              <Field label={t("lead")}><select disabled={!canEdit} value={x.shiftLeadStaffId ?? ""} onChange={(e) => patch(x.teamId, { shiftLeadStaffId: Number(e.target.value) || null })} className={fieldClass}><option value="">{t("noLead")}</option>{x.members.filter((m) => m.position === "CS").map((m) => <option key={m.staffId} value={m.staffId}>{m.shortName}</option>)}</select></Field>
              <div className="grid grid-cols-[minmax(0,1fr)_5rem] gap-2">
                <Field label={t("pattern")}><select disabled={!canEdit} value={x.rotationPatternId ?? ""} onChange={(e) => patch(x.teamId, { rotationPatternId: Number(e.target.value) || null })} className={fieldClass}><option value="">{t("noPattern")}</option>{patterns.data?.map((p) => <option key={p.patternId} value={p.patternId}>{p.name}</option>)}</select></Field>
                <Field label={t("startDay")}><NumberInput min={1} max={28} disabled={!canEdit} value={x.patternStartDay} onChange={(n) => patch(x.teamId, { patternStartDay: Number.isFinite(n) ? n : 1 })} /></Field>
              </div>
            </div>
            <div className="flex flex-wrap gap-1">{(cover.data?.teams.find((c) => c.teamId === x.teamId)?.capabilitySummary ?? x.capabilitySummary).map((c) => <Tag key={c.key} tone={c.ok ? "green" : "red"}>{c.ok ? "✓" : "✕"} {c.key === "OJT_WITH_MENTOR" ? t("ojtWithMentor") : c.key}</Tag>)}</div>
            <ul className="space-y-1">
              {x.members.map((m) => <Member key={m.staffId} m={m} teamId={x.teamId} teams={teams} canEdit={canEdit} isMoved={home.get(m.staffId) !== x.teamId} isLead={m.staffId === x.shiftLeadStaffId} onMove={moveTo} />)}
            </ul>
          </section>
        ))}
      </div>
      <Card title={t("coverage", { month: from ? monthLabel(from) : "" })} action={canEdit && gaps.length > 0 && <Button type="button" size="sm" variant="outline" disabled={suggest.isFetching} onClick={() => setAsked(suggestKey)}>{t("suggest")}</Button>}>
        {!cover.data ? <QueryState isError={cover.isError} onRetry={() => void cover.refetch()} rows={2} /> : !gaps.length ? <p className="text-sm text-emerald-700">✓ {t("noGaps")}</p> : (
          <ul className="space-y-1.5 text-sm">{gaps.map((g, i) => <li key={i} className="flex flex-wrap items-center gap-2"><Tag tone={g.severity === "BLOCK" ? "red" : "amber"}>{t(`severity.${g.severity}`)}</Tag><b>{teamName(g.teamId)}</b>{gapText(g.code, g.params)}</li>)}</ul>
        )}
        {asked === suggestKey && suggest.data && (
          <ul className="space-y-2 border-t border-border pt-3 text-sm">
            {!suggest.data.suggestions.length && <li className="text-muted-foreground">{t("noSuggestions")}</li>}
            {suggest.data.suggestions.map((s: TeamSuggestion) => (
              <li key={s.suggestionId} className="flex flex-wrap items-center justify-between gap-2">
                <span>{s.moves.map((m) => t("moveText", { name: people.get(m.staffId) ?? "", from: teamName(m.fromTeamId), to: teamName(m.toTeamId) })).join(" · ")} <Tag tone="green">{t("resolves", { count: s.resolves.length })}</Tag> {s.creates.length > 0 && <Tag tone="amber">{t("creates", { count: s.creates.length })}</Tag>}</span>
                <Button type="button" size="sm" variant="outline" onClick={() => setTeams((all) => s.moves.reduce((a, m) => move(a, m.staffId, m.toTeamId), all))}>{t("use")}</Button>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {saving && <SaveDialog stationCode={stationCode} payload={payload} from={from} gaps={gaps} rowVersion={setup.rowVersion} moved={moved} onClose={() => setSaving(false)} />}
      {drafting && <DraftDialog stationCode={stationCode} from={from} max={setup.teams.length} patterns={patterns.data ?? []} onClose={() => setDrafting(false)} onDraft={(x) => (setTeams(x), setDrafting(false))} />}
    </div>
  );
}

function Member({ m, teamId, teams, canEdit, isMoved, isLead, onMove }: { m: TeamMember; teamId: number; teams: SetupTeam[]; canEdit: boolean; isMoved: boolean; isLead: boolean; onMove: (staffId: number, teamId: number) => void }) {
  const t = useTranslations("RosterPlatform.settings.teams");
  return (
    <li draggable={canEdit} onDragStart={(e) => e.dataTransfer.setData("text/plain", String(m.staffId))} className={cn("flex items-center justify-between gap-2 rounded-md border border-border px-2 py-1 text-sm", canEdit && "cursor-grab", isMoved && "border-blue-300 bg-blue-50", !m.isActive && "opacity-60")}>
      <span className="min-w-0">
        <span className="block truncate font-medium">{m.shortName}{isLead && <span className="text-primary"> ★</span>}</span>
        <span className="block truncate text-xs text-muted-foreground">{[m.position === "CS" ? "CS" : "Mech", ...m.capabilities, m.role === "MEMBER" ? "" : t(`role.${m.role}`), m.isActive ? "" : t("inactive")].filter(Boolean).join(" · ")}</span>
      </span>
      {canEdit && (
        <select aria-label={t("moveOf", { name: m.shortName })} value="" onChange={(e) => onMove(m.staffId, Number(e.target.value))} className="h-7 w-16 shrink-0 rounded border border-border bg-card text-xs">
          <option value="">{t("move")}</option>
          {teams.filter((x) => x.teamId !== teamId).map((x) => <option key={x.teamId} value={x.teamId}>{x.name}</option>)}
        </select>
      )}
    </li>
  );
}

function SaveDialog({ stationCode, payload, from, gaps, rowVersion, moved, onClose }: { stationCode: string; payload: TeamSave["teams"]; from: string; gaps: TeamGap[]; rowVersion: number; moved: number; onClose: () => void }) {
  const t = useTranslations("RosterPlatform.settings.teams");
  const ts = useTranslations("RosterPlatform.settings");
  const gapText = useCodeLabel("teams.gap");
  const [why, setWhy] = useState<Reason>(EMPTY_REASON);
  const codes = [...new Set(gaps.map((g) => g.code))];
  const valid = useReasonValid("SETTING", why, codes.length > 0);
  const save = useSave(() => api.saveTeams(stationCode, { effectiveFrom: from, rowVersion, teams: payload, overrideReasons: codes.map((ruleCode) => ({ ruleCode, reasonCode: why.code, text: cleanReason(why).text })) }));
  return (
    <Modal title={t("saveTitle")} description={t("saveHint", { date: fullDay(from), count: moved })} onClose={onClose} footer={<><CancelButton onClick={onClose} /><Button type="button" size="md" disabled={save.pending || (codes.length > 0 && !valid)} onClick={() => save.save(undefined, (r) => { if (r.rosterDraftsAffected.length) toast.info(t("draftsAffected", { months: r.rosterDraftsAffected.map((d) => monthLabel(`${d.month}-01`)).join(", ") })); onClose(); })}>{ts("save")}</Button></>}>
      <Notice>{t("humanOs")}</Notice>
      {codes.length > 0 && <><Notice tone="warn">{t("needReason")}<ul className="mt-1 list-disc pl-5">{gaps.map((g, i) => <li key={i}>{payload.find((x) => x.teamId === g.teamId)?.name}: {gapText(g.code, g.params)}</li>)}</ul></Notice><ReasonPicker context="SETTING" value={why} onChange={setWhy} /></>}
    </Modal>
  );
}

function DraftDialog({ stationCode, from, max, patterns, onClose, onDraft }: { stationCode: string; from: string; max: number; patterns: { patternId: number; name: string }[]; onClose: () => void; onDraft: (t: SetupTeam[]) => void }) {
  const t = useTranslations("RosterPlatform.settings.teams");
  const errorText = useErrorText();
  const [count, setCount] = useState(max);
  const [patternId, setPatternId] = useState(patterns[0]?.patternId ?? 0);
  const [reason, setReason] = useState<"NEW_STATION" | "NEW_SEASON">("NEW_SEASON");
  const draft = useSettingsWrite(() => api.autoDraftTeams(stationCode, { teamCount: count, rotationPatternId: patternId || null, effectiveFrom: from, reason }));
  return (
    <Modal title={t("autoDraft")} description={t("autoHint")} onClose={onClose} footer={<><CancelButton onClick={onClose} /><Button type="button" size="md" disabled={!(count >= 1) || draft.isPending} onClick={() => draft.mutate(undefined, { onSuccess: (r) => onDraft(r.teams), onError: (e) => toast.error(errorText(e)) })}>{t("autoButton")}</Button></>}>
      <Field label={t("teamCount")} required><NumberInput min={1} max={max} value={count} onChange={setCount} /></Field>
      <Field label={t("pattern")}><select value={patternId || ""} onChange={(e) => setPatternId(Number(e.target.value))} className={fieldClass}><option value="">{t("noPattern")}</option>{patterns.map((p) => <option key={p.patternId} value={p.patternId}>{p.name}</option>)}</select></Field>
      <Field label={t("autoReason")}><select value={reason} onChange={(e) => setReason(e.target.value as typeof reason)} className={fieldClass}>{(["NEW_SEASON", "NEW_STATION"] as const).map((r) => <option key={r} value={r}>{t(`auto.${r}`)}</option>)}</select></Field>
    </Modal>
  );
}
