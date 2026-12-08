"use client";

/**
 * Flight Roster (plan step 1): one page with views Day | Week | Table | People | Confirm assign,
 * chosen by ?view= (day by default) and ?mode=heatmap|timeline for the week. With station ALL the
 * day and table views show the all-stations view. ?view=presentation opens presentation mode.
 * Each view lives in ./views/<name>; shared pieces in ./_shared.
 */
import { useState } from "react";
import { useTranslations } from "next-intl";
import { MonitorPlay, PlaneTakeoff } from "lucide-react";
import { cn } from "@/lib/utils";
import { RosterPageShell, useRosterAccess, useRosterContext } from "@/components/roster";
import { useAssignConfirmations } from "@/lib/api/roster-platform/flight-roster/hooks";
import type { FlightView } from "@/lib/roster/flight-roster/filterQuery";
import { FlightDetailPanel, FlightFilterBar, ReassignDialog, useFlightFilter, useFlightSelection, useFlightView } from "./_shared";
import { DayView } from "./views/day/DayView";
import { WeekView } from "./views/week/WeekView";
import { TableView } from "./views/table/TableView";
import { PeopleView } from "./views/people/PeopleView";
import { ConfirmView } from "./views/confirm/ConfirmView";
import { StationsView } from "./views/stations/StationsView";
import { PresentationView } from "./views/presentation/PresentationView";

const TABS: FlightView[] = ["day", "week", "table", "people", "confirm"];

function ViewTabs() {
  const t = useTranslations("RosterPlatform.flights");
  const { view, mode, setView, setMode } = useFlightView();
  const { stationCode } = useRosterContext();
  const access = useRosterAccess();
  // Confirm assign is for shift leads, station managers and planners (screens/01 §4)
  const canConfirm =
    access.can("ASSIGNMENT_CONFIRM") || access.hasRole("SHIFT_LEAD") || access.hasRole("STATION_MANAGER") || access.hasRole("PLANNER");
  const single = !!stationCode && stationCode !== "ALL";
  const { data } = useAssignConfirmations({ stationCode: stationCode ?? "" }, { enabled: canConfirm && single });
  const due = (data?.blocks ?? []).filter((b) => b.status === "PENDING" || b.status === "OVERDUE").length;
  const tabs = TABS.filter((v) => v !== "confirm" || canConfirm);

  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="-mx-1 flex max-w-full overflow-x-auto px-1" role="tablist" aria-label={t("viewTabs")}>
        <div className="inline-flex rounded-lg border border-border bg-muted/40 p-0.5">
          {tabs.map((v) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={view === v}
              onClick={() => setView(v)}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md px-3 text-sm font-medium transition-colors",
                view === v ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {v === "day" && stationCode === "ALL" ? t("views.stations") : t(`views.${v}`)}
              {v === "confirm" && due > 0 && (
                <span className="rounded-full bg-red-600 px-1.5 text-[11px] font-bold leading-4 text-white">{due}</span>
              )}
            </button>
          ))}
        </div>
      </div>
      {view === "week" && (
        <div className="inline-flex overflow-hidden rounded-md border border-border" role="group" aria-label={t("weekMode.label")}>
          {(["heatmap", "timeline"] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              onClick={() => setMode(m)}
              className={cn("h-8 px-3 text-sm font-medium", mode === m ? "bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:bg-muted")}
            >
              {t(`weekMode.${m}`)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function FlightRosterBody() {
  const { view } = useFlightView();
  const [filter, setFilter] = useFlightFilter();
  const { stationCode } = useRosterContext();
  const { flightId, closeFlight } = useFlightSelection();
  const [reassign, setReassign] = useState<{ assignmentId: number; segmentId: number; flightId: number } | null>(null);
  const allStations = stationCode === "ALL";
  const props = { filter, onFilterChange: setFilter };

  if (view === "presentation") return <PresentationView {...props} />;

  const body = (() => {
    switch (view) {
      case "week":
        return <WeekView {...props} />;
      case "table":
        return allStations ? <StationsView {...props} /> : <TableView {...props} />;
      case "people":
        return <PeopleView {...props} />;
      case "confirm":
        return <ConfirmView {...props} />;
      default:
        return allStations ? <StationsView {...props} /> : <DayView {...props} />;
    }
  })();

  return (
    <div className="space-y-3">
      <ViewTabs />
      {(view === "day" || view === "week" || view === "table") && <FlightFilterBar />}
      {body}
      <FlightDetailPanel
        flightId={flightId}
        onClose={closeFlight}
        onOpenReassign={(assignmentId, segmentId) => flightId && setReassign({ assignmentId, segmentId, flightId })}
      />
      <ReassignDialog
        open={!!reassign}
        onOpenChange={(open) => !open && setReassign(null)}
        assignmentId={reassign?.assignmentId ?? null}
        segmentId={reassign?.segmentId ?? null}
        flightId={reassign?.flightId ?? null}
      />
    </div>
  );
}

function PresentationButton() {
  const t = useTranslations("RosterPlatform.flights");
  const { view, setView } = useFlightView();
  if (view === "presentation") return null;
  return (
    <button
      type="button"
      onClick={() => setView("presentation")}
      className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-sm font-medium hover:bg-muted"
    >
      <MonitorPlay className="h-4 w-4" aria-hidden="true" />
      <span className="hidden sm:inline">{t("openPresentation")}</span>
    </button>
  );
}

export default function Page() {
  const t = useTranslations("RosterPlatform.pages.flights");
  return (
    <RosterPageShell
      icon={<PlaneTakeoff className="h-5 w-5" />}
      title={t("title")}
      subtitle={t("subtitle")}
      allowAllStations
      actions={<PresentationButton />}
    >
      <FlightRosterBody />
    </RosterPageShell>
  );
}
