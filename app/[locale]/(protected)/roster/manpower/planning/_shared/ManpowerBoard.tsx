"use client";

/** Manpower Planning (prototypes 21–23): the plan in use, then five tabs. Tab, plan, station and view are kept in the URL. */
import { useState } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import * as api from "@/lib/api/roster-platform/manpower/api";
import { useManpower, usePlans } from "@/lib/api/roster-platform/manpower/hooks";
import type { ManpowerPlan, PlanStatus } from "@/lib/api/roster-platform/manpower/types";
import { EmptyState, fieldClass } from "../../../flights/_shared/AssignBits";
import { useFlightNav } from "../../../flights/_shared/useFlightFilter";
import { Notice } from "../../../schedule/_shared/common";
import { ConfirmModal, Tag, fullDay, useDateTime, type Tone } from "../../../settings/_shared/common";
import { Loaded, TabBar, useStationScope, useTab } from "../../../staff/_shared/common";
import { AssumptionsTab } from "./AssumptionsTab";
import { PlanTab } from "./PlanTab";
import { ScenariosTab } from "./ScenariosTab";
import { SummaryTab } from "./SummaryTab";
import { TrendTab } from "./TrendTab";
import { CommentModal, useMpMenu, useMpSave, useParam } from "./common";

const TABS = ["summary", "scenarios", "plan", "assumptions", "trend"] as const;
const TONE: Record<PlanStatus, Tone> = { DRAFT: "amber", PENDING_APPROVAL: "blue", APPROVED: "green", REJECTED: "red", SUPERSEDED: "grey" };

export function ManpowerBoard() {
  const t = useTranslations("RosterPlatform.manpower");
  const menu = useMpMenu();
  const { today } = useStationScope();
  const picked = Number(useParam("plan"));
  const tab = useTab(TABS);
  const q = usePlans();
  const nextYear = Number(today.slice(0, 4)) + 1;
  const create = useMpSave(() => api.createPlan(nextYear, null));
  return (
    <Loaded q={q} rows={8}>
      {(plans) => {
        // The next plan year (or the latest one), newest version
        const newest = [...plans].sort((a, b) => b.version - a.version);
        const plan = plans.find((p) => p.planId === picked) ?? newest.find((p) => p.planYear === nextYear) ?? newest[0];
        if (!plan) return <EmptyState action={menu.canCreate && <Button type="button" size="md" disabled={create.pending} onClick={() => create.save(undefined)}>{t("createPlan", { year: nextYear })}</Button>}>{t("noPlan")}</EmptyState>;
        return (
          <div className="space-y-4">
            <PlanHeader key={plan.planId} plan={plan} plans={plans} />
            <TabBar tabs={TABS.map((v) => ({ value: v, label: t(`tab.${v}`) }))} value={tab} label={t("tabs")} />
            {tab === "summary" && <SummaryTab plan={plan} />}
            {tab === "scenarios" && <ScenariosTab plan={plan} />}
            {tab === "plan" && <PlanTab plan={plan} />}
            {tab === "assumptions" && <AssumptionsTab plan={plan} />}
            {tab === "trend" && <TrendTab plan={plan} />}
          </div>
        );
      }}
    </Loaded>
  );
}

function PlanHeader({ plan, plans }: { plan: ManpowerPlan; plans: ManpowerPlan[] }) {
  const t = useTranslations("RosterPlatform.manpower");
  const menu = useMpMenu();
  const nav = useFlightNav();
  const at = useDateTime();
  const file = useManpower(["plan-file-status"], api.getPlanFileStatus);
  const [dialog, setDialog] = useState<"submit" | "approve" | "reject" | null>(null);
  const act = useMpSave((v: { action: "submit" | "approve" | "reject" | "recalculate"; comment?: string }) => api.actOnPlan(plan.planId, v.action, { rowVersion: plan.rowVersion, comment: v.comment }));
  const draft = useMpSave(() => api.createPlan(plan.planYear, plan.planId));
  const can = (a: ManpowerPlan["allowedActions"][number]) => plan.allowedActions.includes(a);
  const readOnly = plan.status === "APPROVED" || plan.status === "SUPERSEDED";
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label={t("planLabel")} value={plan.planId} onChange={(e) => nav({ plan: e.target.value })} className={cn(fieldClass, "w-auto")}>
          {plans.map((p) => <option key={p.planId} value={p.planId}>{t("planName", { year: p.planYear, version: p.version })} · {t(`planStatus.${p.status}`)}</option>)}
        </select>
        <Tag tone={TONE[plan.status]}>{t(`planStatus.${plan.status}`)}</Tag>
        <span className="text-xs text-muted-foreground">{plan.calculatedAt && t("calculated", { at: at(plan.calculatedAt) })}{file.data?.activeVersion && ` · ${t("planFile", { date: fullDay(file.data.activeVersion.effectiveLabel) })}`}</span>
        <span className="ml-auto flex flex-wrap gap-2">
          {menu.canEdit && can("RECALCULATE") && <Button type="button" size="sm" variant="outline" disabled={act.pending || plan.calcStatus === "CALCULATING"} onClick={() => act.save({ action: "recalculate" })}>{t("recalculate")}</Button>}
          {menu.canEdit && can("SUBMIT") && <Button type="button" size="sm" onClick={() => setDialog("submit")}>{t("submitPlan")}</Button>}
          {menu.canEdit && can("REJECT") && <Button type="button" size="sm" variant="outline" color="destructive" onClick={() => setDialog("reject")}>{t("reject")}</Button>}
          {menu.canEdit && can("APPROVE") && <Button type="button" size="sm" onClick={() => setDialog("approve")}>{t("approve")}</Button>}
          {menu.canCreate && can("NEW_DRAFT") && <Button type="button" size="sm" variant="outline" disabled={draft.pending} onClick={() => draft.save(undefined, (p) => nav({ plan: String(p.planId) }))}>{t("newDraft")}</Button>}
        </span>
      </div>
      {plan.calcStatus === "CALCULATING" && <Notice>{t("calculating")}</Notice>}
      {(plan.calcStatus === "STALE" || plan.calcStatus === "FAILED") && <Notice tone="warn">{t(plan.calcStatus === "STALE" ? "stale" : "calcFailed")}</Notice>}
      {readOnly && <Notice>{t("readOnly")}</Notice>}
      {plan.status === "REJECTED" && plan.rejectReason && <Notice tone="warn">{t("rejected", { reason: plan.rejectReason })}</Notice>}
      {(dialog === "submit" || dialog === "approve") && <ConfirmModal title={t(`${dialog}Title`, { plan: t("planName", { year: plan.planYear, version: plan.version }) })} description={t(`${dialog}Hint`)} confirm={t(dialog === "submit" ? "submitPlan" : "approve")} pending={act.pending} onClose={() => setDialog(null)} onConfirm={() => act.save({ action: dialog }, () => setDialog(null))} />}
      {dialog === "reject" && <CommentModal title={t("rejectTitle")} confirm={t("reject")} pending={act.pending} onClose={() => setDialog(null)} onConfirm={(comment) => act.save({ action: "reject", comment }, () => setDialog(null))} />}
    </div>
  );
}
