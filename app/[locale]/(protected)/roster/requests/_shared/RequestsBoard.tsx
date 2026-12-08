"use client";

/** Inbox: type tabs, quick filters, the list and the opened request (a sheet on narrow screens). */
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Plus, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { useDebounce } from "@/hooks/useDebounce";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { useRosterAccess, useRosterContext } from "@/components/roster";
import { useMenuPermission } from "@/hooks/use-menu-permission";
import { MENU } from "@/lib/permission-codes";
import { useRequests } from "@/lib/api/roster-platform/requests/hooks";
import type { QuickFilter, RequestListItem, RequestType } from "@/lib/api/roster-platform/requests/types";
import { EmptyState, QueryState, fieldClass } from "../../flights/_shared/AssignBits";
import { useFlightNav } from "../../flights/_shared/useFlightFilter";
import { CreateDialog, type CreateKind, type CreatePrefill } from "./CreateDialogs";
import { LeaveView } from "./LeaveBody";
import { ActualOtPanel } from "./OtBody";
import { RequestDetailPanel } from "./RequestDetail";
import { OutcomePill, Pill, REQUEST_TYPES, RequestStatusPill, TypeBadge, dateText, useCodeText } from "./common";

const QUICK: QuickFilter[] = ["ALL", "URGENT", "PENDING_APPROVAL", "RULE_ISSUE"];
/** ?id= of the card that groups OT from the time clock */
const ACTUAL_OT = "actual-ot";

const CREATE: { kind: CreateKind; types: (RequestType | "ALL")[] }[] = [
  { kind: "SWAP", types: ["SWAP"] },
  { kind: "OPEN_SHIFT", types: ["OPEN_SHIFT"] },
  { kind: "OT", types: ["OT"] },
  { kind: "URGENT", types: ["ALL", "CALLOUT"] },
  { kind: "SCHEDULE_CHANGE", types: ["SCHEDULE_CHANGE"] },
];

function useWide() {
  const [wide, setWide] = useState(true);
  useEffect(() => {
    const q = window.matchMedia("(min-width: 1024px)");
    const on = () => setWide(q.matches);
    on();
    q.addEventListener("change", on);
    return () => q.removeEventListener("change", on);
  }, []);
  return wide;
}

export function RequestsBoard() {
  const t = useTranslations("RosterPlatform.requests");
  const params = useSearchParams();
  const nav = useFlightNav();
  const { stationCode } = useRosterContext();
  const access = useRosterAccess();
  const perm = useMenuPermission(MENU.ROSTER_REQUESTS);
  const wide = useWide();
  const [quick, setQuick] = useState<QuickFilter>("ALL");
  const [mine, setMine] = useState(false);
  const [text, setText] = useState("");
  const [create, setCreate] = useState<{ kind: CreateKind; prefill?: CreatePrefill } | null>(null);

  const rawType = params.get("type") as RequestType | null;
  const type = rawType && REQUEST_TYPES.includes(rawType) ? rawType : "ALL";
  const id = params.get("id");
  const leaveRef = params.get("leaveRef");
  const q = useDebounce(text, 300);
  const list = useRequests({ stationCodes: stationCode ? [stationCode] : [], types: type === "ALL" ? [] : [type], quickFilter: quick, needsMyAction: mine, scope: "STATION", q: q.trim() || undefined }, !!stationCode && !leaveRef);

  const canCreate = perm.canCreate && (["PLANNER", "STATION_MANAGER", "SHIFT_LEAD"] as const).some((r) => access.hasRole(r));
  const open = (next: string | null) => nav({ id: next });
  const openCreate = (kind: CreateKind, prefill?: CreatePrefill) => setCreate({ kind, prefill });

  // A link from Human OS: only the impact of one leave
  if (leaveRef) return <LeaveView leaveRef={leaveRef} onBack={() => nav({ leaveRef: null })} />;

  const items = list.data?.items ?? [];
  const actual = items.filter((i) => i.origin === "SYSTEM_ATTENDANCE" && i.status === "PENDING");
  const cards = items.filter((i) => !actual.includes(i));
  const counters = list.data?.counters;

  const isUrgent = (i: RequestListItem) => i.priority === "URGENT" && i.status === "PENDING";
  const card = (i: RequestListItem) => <RequestCard key={i.requestId} item={i} selected={id === String(i.requestId)} onClick={() => open(String(i.requestId))} />;

  const detail =
    id === ACTUAL_OT ? (
      <ActualOtPanel key={ACTUAL_OT} items={actual} canEdit={perm.canEdit} />
    ) : id && Number(id) ? (
      <RequestDetailPanel key={id} id={Number(id)} canEdit={perm.canEdit} canCreate={canCreate} onOpen={(n) => open(String(n))} onCreate={openCreate} />
    ) : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex max-w-full gap-1 overflow-x-auto" role="group" aria-label={t("types")}>
          {(["ALL", ...REQUEST_TYPES] as const).map((k) => (
            <button key={k} type="button" aria-pressed={type === k} onClick={() => nav({ type: k === "ALL" ? null : k, id: null })} className={cn("h-9 shrink-0 rounded-md px-3 text-sm font-medium", type === k ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted")}>
              {t(`type.${k}`)} <span className="tabular-nums opacity-75">{counters?.byType[k] ?? ""}</span>
            </button>
          ))}
        </div>
        {canCreate && (
          <div className="flex gap-2">
            {CREATE.filter((c) => c.types.includes(type) && (c.kind !== "SCHEDULE_CHANGE" || access.hasRole("SHIFT_LEAD"))).map((c) => (
              <Button key={c.kind} type="button" size="md" onClick={() => openCreate(c.kind)}>
                <Plus className="mr-1 h-4 w-4" aria-hidden="true" />
                {t(`create.${c.kind}`)}
              </Button>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {QUICK.map((k) => (
          <button key={k} type="button" aria-pressed={quick === k} onClick={() => setQuick(k)} className={cn("h-8 rounded-full border px-3 text-xs font-medium", quick === k ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:bg-muted")}>
            {t(`quick.${k}`)} <span className="tabular-nums">{counters?.byQuick[k] ?? ""}</span>
          </button>
        ))}
        <label className="flex h-8 cursor-pointer items-center gap-1.5 text-sm">
          <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} className="accent-primary" />
          {t("needsMyAction")} {!!counters?.needsMyAction && <Pill className="bg-red-100 text-red-800">{counters.needsMyAction}</Pill>}
        </label>
        <div className="relative w-full sm:ml-auto sm:w-64">
          <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" aria-hidden="true" />
          <input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder={t("search")} aria-label={t("search")} className={cn(fieldClass, "pl-8")} />
        </div>
      </div>

      {!list.data ? (
        <QueryState isError={list.isError} onRetry={() => void list.refetch()} />
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <div className={cn("space-y-2", list.isPlaceholderData && "opacity-60")}>
            {list.isError && <QueryState isError onRetry={() => void list.refetch()} />}
            {!items.length && <EmptyState>{t("empty")}</EmptyState>}
            {cards.filter((i) => isUrgent(i)).map(card)}
            {actual.length > 0 && (
              <CardButton selected={id === ACTUAL_OT} onClick={() => open(ACTUAL_OT)}>
                <span className="flex flex-wrap items-center gap-2">
                  <TypeBadge type="OT" />
                  <span className="font-semibold">{t("actualOt.card", { count: actual.length })}</span>
                </span>
                <span className="block text-xs text-muted-foreground">{t("actualOt.from")}</span>
              </CardButton>
            )}
            {cards.filter((i) => !isUrgent(i)).map(card)}
          </div>
          {wide && <div className="sticky top-4 max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-lg border border-border p-4">{detail ?? <p className="py-12 text-center text-sm text-muted-foreground">{t("pick")}</p>}</div>}
        </div>
      )}

      {!wide && (
        <Sheet open={!!detail} onOpenChange={(o) => !o && open(null)}>
          <SheetContent side="right" className="w-full overflow-y-auto p-4 sm:max-w-xl" aria-describedby={undefined}>
            <SheetTitle className="sr-only">{t("detail")}</SheetTitle>
            {detail}
          </SheetContent>
        </Sheet>
      )}

      {create && stationCode && <CreateDialog kind={create.kind} prefill={create.prefill} stationCode={stationCode} onClose={() => setCreate(null)} onCreated={(n) => open(String(n))} />}
    </div>
  );
}

function CardButton({ selected, onClick, children, faded }: { selected: boolean; onClick: () => void; children: React.ReactNode; faded?: boolean }) {
  return (
    <button type="button" aria-pressed={selected} onClick={onClick} className={cn("block w-full space-y-1 rounded-lg border p-3 text-left text-sm hover:bg-muted/50 focus:outline-none focus:ring-2 focus:ring-primary/30", selected ? "border-primary bg-primary/5" : "border-border", faded && "opacity-70")}>
      {children}
    </button>
  );
}

function RequestCard({ item: i, selected, onClick }: { item: RequestListItem; selected: boolean; onClick: () => void }) {
  const t = useTranslations("RosterPlatform.requests");
  const title = useCodeText("title");
  const subtitle = useCodeText("subtitle");
  return (
    <CardButton selected={selected} onClick={onClick} faded={i.status !== "PENDING"}>
      <span className="flex flex-wrap items-center gap-2">
        <TypeBadge type={i.type} />
        <span className="min-w-0 flex-1 font-semibold">{title(i.title)}</span>
        <RequestStatusPill status={i.status} stage={i.stage} type={i.type} />
      </span>
      <span className="block text-xs text-muted-foreground">{[dateText(i.dateFrom, i.dateTo), subtitle(i.subtitle), i.requestedBy?.shortName].filter(Boolean).join(" · ")}</span>
      {i.status === "PENDING" && (
        <span className="flex flex-wrap gap-1">
          {i.priority === "URGENT" && <Pill className="bg-red-100 text-red-800">{t("urgent")}</Pill>}
          {i.checkOutcome && <OutcomePill outcome={i.checkOutcome} />}
          {i.needsMyAction && <Pill className="bg-blue-100 text-blue-800">{t("yourTurn")}</Pill>}
        </span>
      )}
    </CardButton>
  );
}
