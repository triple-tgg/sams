"use client";

/**
 * Frame for every Roster Platform page: Suspense boundary (the context reads ?station=),
 * station / time context, page header with station picker, LT/UTC switch, live clock and
 * Ctrl K search.
 */
import { Suspense, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { RosterProvider, useRosterContext } from "./RosterContext";
import { StationClock, StationPicker, TimeDisplayToggle } from "./StationControls";
import { GlobalSearch } from "./GlobalSearch";

interface ShellProps {
  icon: ReactNode;
  title: string;
  subtitle?: ReactNode;
  /** Buttons at the right of the header */
  actions?: ReactNode;
  /** Pages that cover several stations offer "All stations" */
  allowAllStations?: boolean;
  /** Pages that do not depend on a station hide the picker and clock */
  hideStation?: boolean;
  children: ReactNode;
}

function Loading() {
  const t = useTranslations("RosterPlatform");
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
      <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
      {t("loading")}
    </div>
  );
}

function ShellBody({ icon, title, subtitle, actions, allowAllStations, hideStation, children }: ShellProps) {
  const t = useTranslations("RosterPlatform");
  const { isLoading, error } = useRosterContext();

  return (
    <div className="rounded-lg border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 md:px-5 md:py-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            {icon}
          </div>
          <div className="min-w-0">
            <h1 className="text-lg font-semibold text-foreground">{title}</h1>
            {subtitle && <div className="text-sm text-muted-foreground">{subtitle}</div>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <GlobalSearch />
          {!hideStation && (
            <>
              <StationPicker allowAll={allowAllStations} />
              <TimeDisplayToggle />
              <StationClock />
            </>
          )}
          {actions}
        </div>
      </div>
      <div className="p-4 md:p-5">
        {isLoading ? (
          <Loading />
        ) : error ? (
          <p className="py-10 text-center text-sm text-destructive">{t("loadError")}</p>
        ) : (
          children
        )}
      </div>
    </div>
  );
}

export function RosterPageShell(props: ShellProps) {
  return (
    <Suspense fallback={<Loading />}>
      <RosterProvider allowAllStations={props.allowAllStations}>
        <ShellBody {...props} />
      </RosterProvider>
    </Suspense>
  );
}
