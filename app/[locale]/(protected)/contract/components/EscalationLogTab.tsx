"use client";

import { Fragment, useState } from "react";
import { CalendarClock, CheckCircle2, ChevronDown, ChevronRight, Clock, History, Loader2, TrendingUp } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatDMY } from "@/lib/utils/contractEscalation";
import { formatUtcToLocalDisplay } from "@/lib/utils/flightDatetime";
import { RATE_GROUPS } from "@/lib/utils/preInvoiceAudit";
import { useContractEscalationLog } from "@/lib/api/hooks/useContractEscalationLog";
import type { EscalationPriceChange, EscalationRateSummary, EscalationRoundInfo } from "@/lib/api/contract/escalationLog";

const fmtPct = (n: number | null | undefined) => {
  const v = Number(n) || 0;
  return `${Number.isInteger(v) ? v : v.toFixed(2)}%`;
};

const fmtPrice = (n: number | null | undefined) =>
  n === null || n === undefined ? "—" : n.toLocaleString("en-US", { maximumFractionDigits: 2 });

/** Rate field name → label as on the pricing form, e.g. "Transit Checks - With Certificate · <2hrs". */
const FIELD_LABELS = new Map<string, string>(
  RATE_GROUPS.flatMap((g) => g.rates.map((r) => [r.key.toLowerCase(), `${g.title} · ${r.label}`] as const))
);
const fieldLabel = (name: string) => FIELD_LABELS.get(name.toLowerCase()) ?? name;

const isAdditional = (roundType: string | null | undefined) => /add/i.test(roundType ?? "");

function RoundTypeTag({ roundType }: { roundType: string | null | undefined }) {
  const additional = isAdditional(roundType);
  return (
    <span
      className={cn(
        "inline-flex rounded px-1.5 py-0.5 text-[11px] font-medium",
        additional ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
      )}
    >
      {additional ? "Additional" : roundType && !/year/i.test(roundType) ? roundType : "Yearly"}
    </span>
  );
}

function Stat({ label, value, sub, icon: Icon }: { label: string; value: React.ReactNode; sub?: React.ReactNode; icon: React.ElementType }) {
  return (
    <div className="rounded-lg border bg-background p-3">
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icon className="h-3.5 w-3.5" />
        {label}
      </div>
      <div className="mt-1 text-lg font-semibold">{value}</div>
      {sub && <div className="text-xs text-muted-foreground">{sub}</div>}
    </div>
  );
}

const rateLabel = (rate: EscalationRateSummary | undefined, index: number) => {
  if (!rate) return `Rate #${index + 1}`;
  const parts = [(rate.stationCodes ?? []).join(", "), (rate.aircraftTypeCodes ?? []).join(", ")].filter(Boolean);
  return parts.length ? `Rate #${index + 1} · ${parts.join(" · ")}` : `Rate #${index + 1}`;
};

/** Escalation % of a round: one value when every change used the same %, otherwise null. */
const singlePercent = (changes: EscalationPriceChange[]) => {
  const pcts = Array.from(new Set(changes.map((c) => Number(c.escalationPercentage) || 0)));
  return pcts.length === 1 ? pcts[0] : null;
};

function PriceChanges({ changes, rateName }: { changes: EscalationPriceChange[]; rateName: (pricingId: number) => string }) {
  const byRate = new Map<number, EscalationPriceChange[]>();
  changes.forEach((c) => byRate.set(c.contractPricingId, [...(byRate.get(c.contractPricingId) ?? []), c]));

  return (
    <div className="space-y-3">
      {Array.from(byRate.entries()).map(([pricingId, rows]) => (
        <div key={pricingId} className="overflow-x-auto rounded-md border bg-background">
          <div className="border-b bg-muted/30 px-3 py-1.5 text-xs font-medium">{rateName(pricingId)}</div>
          <table className="w-full text-xs">
            <thead className="text-muted-foreground">
              <tr>
                <th className="px-3 py-1.5 text-left font-medium">Rate</th>
                <th className="px-3 py-1.5 text-right font-medium">Before</th>
                <th className="px-3 py-1.5 text-right font-medium">After</th>
                <th className="px-3 py-1.5 text-right font-medium">Escalation</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id} className="border-t">
                  <td className="px-3 py-1.5">{fieldLabel(c.fieldName)}</td>
                  <td className="px-3 py-1.5 text-right font-mono text-muted-foreground">{fmtPrice(c.beforePrice)}</td>
                  <td className="px-3 py-1.5 text-right font-mono font-semibold">{fmtPrice(c.afterPrice)}</td>
                  <td className="px-3 py-1.5 text-right font-mono">+{fmtPct(c.escalationPercentage)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}

export function EscalationLogTab({ contractId, additionalRoundCount }: { contractId?: number; additionalRoundCount: number }) {
  const { data, isLoading, isError, error } = useContractEscalationLog(contractId);
  const [openRounds, setOpenRounds] = useState<Set<number>>(new Set());

  if (isLoading) {
    return (
      <div className="flex h-32 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="p-6 text-center text-sm text-destructive">
        Could not load the escalation log. {error instanceof Error ? error.message : ""}
      </div>
    );
  }

  const rates = data.rates ?? [];
  const rateIndex = new Map(rates.map((r, i) => [r.contractPricingId, i]));
  const rateName = (pricingId: number) => {
    const index = rateIndex.get(pricingId);
    return index !== undefined ? rateLabel(rates[index], index) : `Rate set #${pricingId}`;
  };

  // Applied rounds, newest first
  const log = [...(data.escalationLog ?? [])].sort(
    (a, b) => (b.appliedDate ?? b.escalationDate ?? "").localeCompare(a.appliedDate ?? a.escalationDate ?? "") || b.id - a.id
  );
  const lastApplied = log[0];
  const current = data.thisRound;
  const next = data.nextRound;
  const upcoming = data.upcomingRounds ?? [];

  const toggleRound = (id: number) =>
    setOpenRounds((prev) => {
      const nextSet = new Set(prev);
      if (nextSet.has(id)) nextSet.delete(id);
      else nextSet.add(id);
      return nextSet;
    });

  return (
    <div className="mx-auto max-w-5xl space-y-5 p-4 md:p-6">
      {/* Summary */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          icon={History}
          label="Rounds applied"
          value={data.roundsApplied ?? log.length}
          sub={lastApplied?.appliedDate ? `Last: ${formatDMY(lastApplied.appliedDate)}` : "None yet"}
        />
        <Stat
          icon={current?.isApplied ? CheckCircle2 : Clock}
          label="This round"
          value={current?.escalationDate ? formatDMY(current.escalationDate) : "—"}
          sub={
            !current ? (
              "No escalation due yet"
            ) : current.isApplied ? (
              <span className="text-emerald-700">Applied{current.appliedDate ? ` ${formatDMY(current.appliedDate)}` : ""}</span>
            ) : (
              <span className="text-amber-700">Not applied yet</span>
            )
          }
        />
        <Stat
          icon={CalendarClock}
          label="Next round"
          value={next?.escalationDate ? formatDMY(next.escalationDate) : "—"}
          sub={next ? <RoundTypeTag roundType={next.roundType} /> : "No more rounds in contract period"}
        />
        <Stat
          icon={CalendarClock}
          label="Yearly date"
          value={data.yearlyDate ? formatDMY(data.yearlyDate).slice(0, 6) : "—"}
          sub={additionalRoundCount ? `${additionalRoundCount} additional round(s)` : "No additional rounds"}
        />
      </div>

      {/* Per rate */}
      <section className="space-y-2">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold">
          <TrendingUp className="h-4 w-4 text-primary" />
          Escalation by rate
        </h3>
        {rates.length === 0 ? (
          <p className="text-sm text-muted-foreground">This contract has no pricing rates.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 text-left font-medium">Rate</th>
                  <th className="px-3 py-2 text-right font-medium">Escalation / round</th>
                  <th className="px-3 py-2 text-right font-medium">Rounds applied</th>
                  <th className="px-3 py-2 text-right font-medium">Total increase</th>
                </tr>
              </thead>
              <tbody>
                {rates.map((r, i) => (
                  <tr key={r.contractPricingId} className="border-t">
                    <td className="px-3 py-2">{rateLabel(r, i)}</td>
                    <td className="px-3 py-2 text-right font-mono">{fmtPct(r.escalationPercentage)}</td>
                    <td className="px-3 py-2 text-right font-mono">{r.roundsApplied ?? 0}</td>
                    <td className="px-3 py-2 text-right font-mono font-semibold">
                      {(r.roundsApplied ?? 0) > 0 ? `+${fmtPct(r.totalIncreasePercentage)}` : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="border-t bg-muted/20 px-3 py-1.5 text-[11px] text-muted-foreground">
              Total increase is compounded across applied rounds.
            </p>
          </div>
        )}
      </section>

      {/* Log */}
      <section className="space-y-2">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold">
          <History className="h-4 w-4 text-primary" />
          Escalation log
        </h3>
        {log.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed py-10 text-muted-foreground">
            <History className="mb-2 h-8 w-8 opacity-40" />
            <p className="text-sm font-medium">No escalation applied yet</p>
            <p className="mt-1 text-xs">Applied rounds will be listed here.</p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 text-left font-medium">#</th>
                  <th className="px-3 py-2 text-left font-medium">Round date</th>
                  <th className="px-3 py-2 text-left font-medium">Type</th>
                  <th className="px-3 py-2 text-left font-medium">Applied on</th>
                  <th className="px-3 py-2 text-left font-medium">By</th>
                  <th className="px-3 py-2 text-left font-medium">Escalation</th>
                  <th className="px-3 py-2 text-left font-medium">Price changes</th>
                </tr>
              </thead>
              <tbody>
                {log.map((round: EscalationRoundInfo, i) => {
                  const changes = round.priceChanges ?? [];
                  const pct = singlePercent(changes);
                  const isOpen = openRounds.has(round.id);
                  return (
                    <Fragment key={round.id}>
                      <tr className="border-t align-top">
                        <td className="px-3 py-2 font-mono text-muted-foreground">{log.length - i}</td>
                        <td className="px-3 py-2 font-mono">{formatDMY(round.escalationDate)}</td>
                        <td className="px-3 py-2"><RoundTypeTag roundType={round.roundType} /></td>
                        <td className="px-3 py-2 font-mono">{formatDMY(round.appliedDate)}</td>
                        <td className="px-3 py-2">{round.appliedBy || "System"}</td>
                        <td className="px-3 py-2 font-mono font-semibold">
                          {changes.length === 0 ? "—" : pct !== null ? `+${fmtPct(pct)}` : "Varies by rate"}
                        </td>
                        <td className="px-3 py-2">
                          {changes.length === 0 ? (
                            <span className="text-muted-foreground">—</span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => toggleRound(round.id)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                              aria-expanded={isOpen}
                            >
                              {isOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                              {changes.length} {changes.length === 1 ? "rate" : "rates"}
                            </button>
                          )}
                        </td>
                      </tr>
                      {isOpen && (
                        <tr className="bg-muted/20">
                          <td colSpan={7} className="px-3 py-3">
                            <PriceChanges changes={changes} rateName={rateName} />
                            {changes[0]?.appliedAt && (
                              <p className="mt-2 text-[11px] text-muted-foreground">
                                Applied at {formatUtcToLocalDisplay(changes[0].appliedAt)} (local time)
                              </p>
                            )}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Upcoming */}
      {upcoming.length > 0 && (
        <section className="space-y-2">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold">
            <CalendarClock className="h-4 w-4 text-primary" />
            Upcoming rounds
          </h3>
          <ul className="divide-y rounded-lg border text-sm">
            {upcoming.map((round) => (
              <li key={`${round.id}-${round.escalationDate}`} className="flex items-center gap-3 px-3 py-2">
                <span className="font-mono">{formatDMY(round.escalationDate)}</span>
                <RoundTypeTag roundType={round.roundType} />
                <span className="ml-auto text-xs text-muted-foreground">Uses each rate&apos;s Escalation %</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
