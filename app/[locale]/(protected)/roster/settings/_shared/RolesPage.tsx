"use client";

/** Roles & access (prototype 32d): what each role can do, and who holds it. */
import { Fragment, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { useRosterAccess, useRosterContext } from "@/components/roster";
import { useMenuPermission } from "@/hooks/use-menu-permission";
import { useDebounce } from "@/hooks/useDebounce";
import { MENU } from "@/lib/permission-codes";
import * as api from "@/lib/api/roster-platform/settings/api";
import { useSettings } from "@/lib/api/roster-platform/settings/hooks";
import type { Reason, RosterRole } from "@/lib/api/roster-platform/common/types";
import type { MatrixLevel, RoleAssignment } from "@/lib/api/roster-platform/settings/types";
import { stationToday } from "@/lib/roster/time";
import { EMPTY_REASON, EmptyState, QueryState, ReasonPicker, cleanReason, fieldClass, useReasonValid } from "../../flights/_shared/AssignBits";
import { CancelButton, Card, Field, Modal } from "../../schedule/_shared/common";
import { ApproveReject, Chips, ConfirmModal, DataTable, EditButton, Tag, fullDay, useCodeLabel, useSave, type Tone } from "./common";

const ROLES: RosterRole[] = ["PLANNER", "STATION_MANAGER", "SHIFT_LEAD", "QA", "HR", "TRAINING", "COMMERCIAL", "EXECUTIVE", "TECHNICIAN", "LM_MANAGER", "SENIOR_MANAGER", "COMPLIANCE", "IT_ADMIN"];
const LEVEL: Record<MatrixLevel, Tone> = { NONE: "grey", VIEW: "grey", EDIT: "blue", APPROVE: "green" };

export function RolesPage() {
  const t = useTranslations("RosterPlatform.settings.roles");
  const role = useCodeLabel("roleName");
  const group = useCodeLabel("roles.group");
  const code = useCodeLabel("roles.permission");
  const q = useSettings(["matrix"], api.getPermissionMatrix);
  const [showing, setShowing] = useState<RosterRole | "" | null>(null);
  if (!q.data) return <QueryState isError={q.isError} onRetry={() => void q.refetch()} />;
  return (
    <div className="space-y-4">
      <Acting />
      <Card title={t("matrix")} action={<Button type="button" size="md" variant="outline" onClick={() => setShowing("")}>{t("allUsers", { count: q.data.totalUsers })}</Button>}>
        <p className="text-sm text-muted-foreground">{t("matrixHint")}</p>
        <div className="max-h-[70vh] overflow-auto rounded-md border border-border">
          <table className="w-full border-separate border-spacing-0 text-sm">
            <thead><tr><th className="sticky left-0 top-0 z-20 min-w-48 border-b border-border bg-muted px-3 py-2 text-left font-medium">{t("action")}</th>{q.data.roles.map((r) => <th key={r.role} className="sticky top-0 z-10 border-b border-border bg-muted px-2 py-2 text-xs font-medium"><button type="button" className="hover:underline" onClick={() => setShowing(r.role)}>{role(r.role)}<span className="block font-normal text-primary">{t("people", { count: r.userCount })}</span></button></th>)}</tr></thead>
            <tbody>
              {q.data.groups.map((g) => (
                <Fragment key={g.group}>
                  <tr><th colSpan={q.data.roles.length + 1} className="border-b border-border bg-muted/40 px-3 py-1 text-left text-xs font-semibold">{group(g.group)}</th></tr>
                  {g.rows.map((r) => <tr key={r.permissionCode}><td className="sticky left-0 border-b border-border bg-card px-3 py-1.5">{code(r.permissionCode)}</td>{q.data.roles.map((x) => { const c = r.cells[x.role]; return <td key={x.role} className="border-b border-border px-2 py-1.5 text-center">{!c || c.level === "NONE" ? <span className="text-muted-foreground">–</span> : <Tag tone={LEVEL[c.level]} title={c.ownStationOnly ? t("ownStation") : undefined}>{t(`level.${c.level}`)}{c.ownStationOnly && " *"}</Tag>}</td>; })}</tr>)}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-muted-foreground">{t("star")}</p>
      </Card>
      {showing !== null && <UsersDialog role={showing} onClose={() => setShowing(null)} />}
    </div>
  );
}

function usePerms() {
  const menu = useMenuPermission(MENU.ROSTER_ROLES);
  const { can } = useRosterAccess(null);
  return { create: menu.canCreate && can("ROLE_ASSIGN"), edit: menu.canEdit && can("ROLE_ASSIGN"), revoke: menu.canDelete && can("ROLE_ASSIGN"), approve: menu.canEdit && can("ROLE_APPROVE") };
}

/** Roles given in this system: acting roles and requests */
function Acting() {
  const t = useTranslations("RosterPlatform.settings.roles");
  const perms = usePerms();
  const [adding, setAdding] = useState(false);
  const q = useSettings(["assignments", "", "", ""], () => api.searchRoleAssignments({ q: "", roles: [], stationCodes: [] }));
  const items = q.data?.filter((a) => a.source === "PLATFORM");
  return (
    <Card title={t("acting")} action={perms.create && <Button type="button" size="md" onClick={() => setAdding(true)}>{t("add")}</Button>}>
      <p className="text-sm text-muted-foreground">{t("actingHint")}</p>
      {!items ? <QueryState isError={q.isError} onRetry={() => void q.refetch()} rows={2} /> : !items.length ? <EmptyState>{t("none")}</EmptyState> : <Assignments items={items} />}
      {adding && <RoleDialog item={null} onClose={() => setAdding(false)} />}
    </Card>
  );
}

function Assignments({ items }: { items: RoleAssignment[] }) {
  const t = useTranslations("RosterPlatform.settings.roles");
  const role = useCodeLabel("roleName");
  const perms = usePerms();
  const [editing, setEditing] = useState<RoleAssignment | null>(null);
  const [revoking, setRevoking] = useState<RoleAssignment | null>(null);
  const act = useSave((v: { id: number; action: "approve" | "reject" | "revoke"; reason?: Reason }) => api.actOnRoleAssignment(v.id, v.action, v.reason));
  return (
    <>
      <DataTable head={[t("person"), t("role"), t("stations"), t("dates"), t("status"), ""]}>
        {items.map((a) => (
          <tr key={a.id}>
            <td><b className="font-medium">{a.userName}</b><span className="block text-xs text-muted-foreground">{a.employeeNo}</span></td>
            <td>{role(a.role)} {a.isActing && <Tag tone="violet">{t("actingTag")}</Tag>}</td>
            <td>{a.stationCodes.includes("*") ? t("allStations") : a.stationCodes.join(", ")}</td>
            <td className="whitespace-nowrap">{a.validFrom || a.validTo ? `${fullDay(a.validFrom)} – ${a.validTo ? fullDay(a.validTo) : t("noEnd")}` : "—"}</td>
            <td>{a.source === "SSO" ? <Tag>SSO</Tag> : <Tag tone={a.status === "ACTIVE" ? "green" : "amber"}>{t.has(`state.${a.status}`) ? t(`state.${a.status}`) : a.status}</Tag>}</td>
            <td className="whitespace-nowrap text-right">
              <span className="inline-flex gap-1">
                {a.canApprove && perms.approve && <ApproveReject pending={act.pending} onApprove={() => act.save({ id: a.id, action: "approve" })} onReject={(reason, close) => act.save({ id: a.id, action: "reject", reason }, close)} />}
                {a.source === "PLATFORM" && perms.edit && <EditButton onClick={() => setEditing(a)} />}
                {a.source === "PLATFORM" && a.status === "ACTIVE" && perms.revoke && <Button type="button" size="sm" variant="outline" color="destructive" onClick={() => setRevoking(a)}>{t("revoke")}</Button>}
              </span>
            </td>
          </tr>
        ))}
      </DataTable>
      {editing && <RoleDialog item={editing} onClose={() => setEditing(null)} />}
      {revoking && <ConfirmModal title={t("revokeTitle", { name: revoking.userName, role: role(revoking.role) })} confirm={t("revoke")} danger reasonContext="ACCESS" pending={act.pending} onClose={() => setRevoking(null)} onConfirm={(reason) => act.save({ id: revoking.id, action: "revoke", reason }, () => setRevoking(null))} />}
    </>
  );
}

function UsersDialog({ role: start, onClose }: { role: RosterRole | ""; onClose: () => void }) {
  const t = useTranslations("RosterPlatform.settings.roles");
  const ts = useTranslations("RosterPlatform.settings");
  const name = useCodeLabel("roleName");
  const { stations } = useRosterContext();
  const [q, setQ] = useState("");
  const [role, setRole] = useState<string>(start);
  const [station, setStation] = useState("");
  const text = useDebounce(q, 300);
  const list = useSettings(["assignments", text, role, station], () => api.searchRoleAssignments({ q: text, roles: role ? [role] : [], stationCodes: station ? [station] : [] }), { keep: true });
  return (
    <Modal wide title={t("users")} onClose={onClose} footer={<CancelButton onClick={onClose}>{ts("close")}</CancelButton>}>
      <div className="grid gap-2 sm:grid-cols-3">
        <input type="search" aria-label={t("search")} placeholder={t("search")} value={q} onChange={(e) => setQ(e.target.value)} className={fieldClass} />
        <select aria-label={t("role")} value={role} onChange={(e) => setRole(e.target.value)} className={fieldClass}><option value="">{t("allRoles")}</option>{ROLES.map((r) => <option key={r} value={r}>{name(r)}</option>)}</select>
        <select aria-label={t("stations")} value={station} onChange={(e) => setStation(e.target.value)} className={fieldClass}><option value="">{t("allStations")}</option>{stations.map((s) => <option key={s.code}>{s.code}</option>)}</select>
      </div>
      {!list.data ? <QueryState isError={list.isError} onRetry={() => void list.refetch()} /> : !list.data.length ? <EmptyState>{t("noUsers")}</EmptyState> : <Assignments items={list.data} />}
    </Modal>
  );
}

function RoleDialog({ item, onClose }: { item: RoleAssignment | null; onClose: () => void }) {
  const t = useTranslations("RosterPlatform.settings.roles");
  const ts = useTranslations("RosterPlatform.settings");
  const name = useCodeLabel("roleName");
  const { stations, timezone } = useRosterContext();
  const [q, setQ] = useState("");
  const text = useDebounce(q, 300);
  // There is no user directory endpoint yet, so people are found through the roles they already hold
  const found = useSettings(["assignments", text, "", ""], () => api.searchRoleAssignments({ q: text, roles: [], stationCodes: [] }), { keep: true, enabled: !item });
  const users = [...new Map((found.data ?? []).map((a) => [a.userId, a])).values()];
  const [f, setF] = useState({ userId: 0, role: (item?.role ?? "STATION_MANAGER") as RosterRole, stationCodes: item?.stationCodes ?? [], isActing: item?.isActing ?? true, validFrom: item?.validFrom ?? stationToday(timezone), validTo: item?.validTo ?? "" });
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const [reason, setReason] = useState<Reason>(EMPTY_REASON);
  const valid = useReasonValid("ACCESS", reason, !item);
  const save = useSave(() => (item ? api.updateRoleAssignment(item.id, { stationCodes: f.stationCodes, validTo: f.validTo || null, rowVersion: item.rowVersion }) : api.createRoleAssignment({ ...f, validFrom: f.validFrom || null, validTo: f.validTo || null, reason: cleanReason(reason) })), t("sent"));
  const ok = (item || (f.userId && valid)) && f.stationCodes.length && (!f.isActing || f.validTo) && (!f.validTo || !f.validFrom || f.validTo >= f.validFrom);
  return (
    <Modal title={item ? t("editTitle", { name: item.userName }) : t("add")} description={t("needsApproval")} onClose={onClose} footer={<><CancelButton onClick={onClose} /><Button type="button" size="md" disabled={!ok || save.pending} onClick={() => save.save(undefined, onClose)}>{ts("sendForApproval")}</Button></>}>
      {!item && (
        <>
          <Field label={t("person")} required><input type="search" placeholder={t("search")} value={q} onChange={(e) => setQ(e.target.value)} className={fieldClass} /></Field>
          <select aria-label={t("person")} size={5} value={f.userId || ""} onChange={(e) => set({ userId: Number(e.target.value) })} className={`${fieldClass} h-auto`}>{users.map((u) => <option key={u.userId} value={u.userId}>{u.userName} · {u.employeeNo}</option>)}</select>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t("role")} required><select value={f.role} onChange={(e) => set({ role: e.target.value as RosterRole })} className={fieldClass}>{ROLES.map((r) => <option key={r} value={r}>{name(r)}</option>)}</select></Field>
            <label className="flex items-center gap-2 text-sm sm:mt-6"><input type="checkbox" checked={f.isActing} onChange={(e) => set({ isActing: e.target.checked })} />{t("isActing")}</label>
          </div>
        </>
      )}
      <div className="space-y-1 text-sm"><span className="font-medium">{t("stations")} <span className="text-red-600">*</span></span><Chips label={t("stations")} options={[{ value: "*", label: t("allStations") }, ...stations.map((s) => ({ value: s.code, label: s.code }))]} value={f.stationCodes} onChange={(v) => set({ stationCodes: v.includes("*") && !f.stationCodes.includes("*") ? ["*"] : v.length > 1 ? v.filter((x) => x !== "*") : v })} /></div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("from")}><input type="date" disabled={!!item} value={f.validFrom} onChange={(e) => set({ validFrom: e.target.value })} className={fieldClass} /></Field>
        <Field label={t("to")} required={f.isActing}><input type="date" min={f.validFrom} value={f.validTo} onChange={(e) => set({ validTo: e.target.value })} className={fieldClass} /></Field>
      </div>
      {!item && <ReasonPicker context="ACCESS" value={reason} onChange={setReason} />}
    </Modal>
  );
}
